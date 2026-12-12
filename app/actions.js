'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { getAppSession } from '../lib/app-auth.js';
import { createOrganization, endLease, generateRentCharges, loadOrganization, persistRecord, voidPayment, voidRentCharge } from '../lib/portfolio-db.mjs';
import { PortfolioError } from '../portfolio.mjs';

async function runPortfolioAction(update, failureMessage) {
  const session = await getAppSession();
  if (!session) redirect('/sign-in');
  try {
    if (!await loadOrganization(session.user.id)) throw new PortfolioError('Create your organization before managing the portfolio.');
    return await update(session.user.id);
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

export async function savePortfolioRecord(collection, record) {
  return runPortfolioAction(async ownerId => ({ state: await persistRecord(ownerId, collection, record) }),
    'Could not save this record. Please try again.');
}

export async function generateMonthlyRent(month) {
  return runPortfolioAction(ownerId => generateRentCharges(ownerId, month),
    'Could not generate rent charges. Please try again.');
}

export async function voidPortfolioPayment(paymentId, reason) {
  return runPortfolioAction(async ownerId => ({ state: await voidPayment(ownerId, paymentId, reason) }),
    'Could not void this payment. Please try again.');
}

export async function voidPortfolioCharge(leaseId, month, reason) {
  return runPortfolioAction(async ownerId => ({ state: await voidRentCharge(ownerId, leaseId, month, reason) }),
    'Could not void this rent charge. Please try again.');
}

export async function endPortfolioLease(leaseId, end) {
  return runPortfolioAction(ownerId => endLease(ownerId, leaseId, end),
    'Could not end this lease. Please try again.');
}
