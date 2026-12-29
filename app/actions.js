'use server';

import 'server-only';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getAppSession } from '../lib/app-auth.js';
import {
  createOrganization,
  deleteRecord,
  endLease,
  generateRentCharges,
  persistRecord,
  voidPayment,
  voidRentCharge,
} from '../lib/portfolio-db.mjs';
import { isDate } from '../lib/records.mjs';
import { addDays, PortfolioError } from '../portfolio.mjs';

function resolveActionToday(clientToday) {
  const serverToday = new Date().toISOString().slice(0, 10);
  if (!clientToday || !isDate(clientToday)) return serverToday;
  const min = addDays(serverToday, -1);
  const max = addDays(serverToday, 1);
  return clientToday < min ? min : clientToday > max ? max : clientToday;
}

async function runPortfolioAction(update, failureMessage) {
  const session = await getAppSession();
  if (!session) redirect('/sign-in');
  try {
    const result = await update(session.user.id);
    revalidatePath('/');
    return result;
  } catch (error) {
    if (error instanceof PortfolioError) return { error: error.message };
    console.error('Portfolio write failed', error.code ?? error.name);
    return { error: failureMessage };
  }
}

export async function createWorkspace(_previous, formData) {
  const session = await getAppSession();
  if (!session) redirect('/sign-in');
  const name = formData.get('organization');
  try {
    await createOrganization(session.user.id, name);
  } catch (error) {
    if (error instanceof PortfolioError) return { error: error.message };
    console.error('Organization creation failed', error.code ?? error.name);
    return { error: 'Could not create your organization. Try again.' };
  }
  revalidatePath('/');
  redirect('/');
}

export async function savePortfolioRecord(collection, record, clientToday) {
  return runPortfolioAction(
    async ownerId => ({ state: await persistRecord(ownerId, collection, record, { today: resolveActionToday(clientToday) }) }),
    'Could not save this record. Please try again.',
  );
}

export async function deletePortfolioRecord(collection, id, expectedVersion) {
  return runPortfolioAction(
    async ownerId => ({ state: await deleteRecord(ownerId, collection, id, expectedVersion) }),
    'Could not delete this record. Please try again.',
  );
}

export async function generateMonthlyRent(month) {
  return runPortfolioAction(
    ownerId => generateRentCharges(ownerId, month),
    'Could not generate rent charges. Please try again.',
  );
}

export async function voidPortfolioPayment(paymentId, reason) {
  return runPortfolioAction(
    async ownerId => ({ state: await voidPayment(ownerId, paymentId, reason) }),
    'Could not void this payment. Please try again.',
  );
}

export async function voidPortfolioCharge(chargeIdOrLeaseId, monthOrReason, maybeReason) {
  return runPortfolioAction(
    async ownerId => ({ state: await voidRentCharge(ownerId, chargeIdOrLeaseId, monthOrReason, maybeReason) }),
    'Could not void this rent charge. Please try again.',
  );
}

export async function endPortfolioLease(leaseId, end) {
  return runPortfolioAction(
    ownerId => endLease(ownerId, leaseId, end),
    'Could not end this lease. Please try again.',
  );
}
