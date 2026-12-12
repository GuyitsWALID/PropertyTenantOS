import { database } from './auth.mjs';
import { isDate, isUuid, parseRecord, parseVoidReason, recordFields } from './records.mjs';
import { missingRentCharges, PortfolioError, saveRecord, validRentMonth } from '../portfolio.mjs';

const tables = Object.fromEntries(Object.entries(recordFields).map(([collection, fields]) => [
  collection, ['"id"', ...Object.keys(fields).map(field => '"' + field + '"')],
]));
const portfolioTables = {
  ...tables,
  charges: ['"leaseId"', '"month"', '"dueDate"', '"amount"', '"voidedAt"', '"voidedReason"'],
  payments: [...tables.payments, '"voidedAt"', '"voidedReason"'],
};
const loadQuery = 'select jsonb_build_object(' + Object.entries(portfolioTables).map(([collection, columns]) =>
  "'" + collection + "', (select coalesce(jsonb_agg(to_jsonb(r) - 'created_at' order by created_at, " +
  columns.slice(0, collection === 'charges' ? 2 : 1).join(', ') + "), '[]'::jsonb) " +
  'from (select ' + columns.join(', ') + ', created_at from propertyos_' + collection + ' where owner_id = $1) r)'
).join(', ') + ') as portfolio';

export async function loadPortfolio(ownerId, connection = database()) {
  const result = await connection.query(loadQuery, [ownerId]);
  return result.rows[0].portfolio;
}

export async function loadOrganization(ownerId) {
  const { rows } = await database().query('select name from propertyos_organizations where owner_id = $1', [ownerId]);
  return rows[0]?.name ?? null;
}

export async function createOrganization(ownerId, input) {
  const name = typeof input === 'string' ? input.trim() : '';
  if (!name || name.length > 100) throw new PortfolioError('Enter an organization name of 1 to 100 characters.');
  await withPortfolioOwner(ownerId, connection => connection.query(
    'insert into propertyos_organizations (owner_id, name) values ($1, $2) on conflict (owner_id) do nothing',
    [ownerId, name],
  ));
}

async function withPortfolioOwner(ownerId, update) {
  const connection = await database().connect();
  try {
    await connection.query('begin');
    // Managed identities need a local owner row for existing portfolio foreign keys.
    if (ownerId.startsWith('neon:')) {
      await connection.query(`insert into "user" (id, name, email, "emailVerified")
        values ($1, 'Neon Auth user', $2, false) on conflict (id) do nothing`,
      [ownerId, `${Buffer.from(ownerId).toString('hex')}@neon.invalid`]);
    }
    // Keep lease edits, charge generation, and payments consistent within each portfolio.
    const owner = await connection.query('select id from "user" where id = $1 for update', [ownerId]);
    if (!owner.rowCount) throw new PortfolioError('Sign in again to save this record.');
    const result = await update(connection);
    await connection.query('commit');
    return result;
  } catch (error) {
    await connection.query('rollback');
    throw error;
  } finally {
    connection.release();
  }
}

export async function persistRecord(ownerId, collection, input) {
  const record = parseRecord(collection, input);
  return withPortfolioOwner(ownerId, async connection => {
    const state = await loadPortfolio(ownerId, connection);
    const original = state[collection].find(item => item.id === record.id);
    if (collection === 'payments' && original) {
      if (Object.keys(record).some(key => record[key] !== original[key])) {
        throw new PortfolioError('This payment has already been recorded.');
      }
      return state;
    }

    const next = saveRecord(state, collection, record);
    const columns = tables[collection];
    const values = [ownerId, ...columns.map(column => record[column.slice(1, -1)])];
    await connection.query(
      'insert into propertyos_' + collection + ' (owner_id, ' + columns.join(', ') + ') values (' +
      values.map((_, index) => '$' + (index + 1)).join(', ') + ')' +
      (collection === 'payments' ? '' : ' on conflict (owner_id, id) do update set ' +
        columns.slice(1).map(column => column + ' = excluded.' + column).join(', ')),
      values,
    );
    return next;
  });
}

export async function voidPayment(ownerId, paymentId, inputReason) {
  if (!isUuid(paymentId)) throw new PortfolioError('Choose a valid payment.');
  const reason = parseVoidReason(inputReason);
  const id = paymentId.toLowerCase();
  return withPortfolioOwner(ownerId, async connection => {
    const state = await loadPortfolio(ownerId, connection);
    const payment = state.payments.find(item => item.id === id);
    if (!payment) throw new PortfolioError('This payment does not exist.');
    if (payment.voidedAt) return state;
    await connection.query(
      'update propertyos_payments set "voidedAt" = now(), "voidedReason" = $3 where owner_id = $1 and id = $2',
      [ownerId, id, reason],
    );
    return loadPortfolio(ownerId, connection);
  });
}

export async function voidRentCharge(ownerId, leaseId, month, inputReason) {
  if (!isUuid(leaseId) || !validRentMonth(month)) throw new PortfolioError('Choose a valid rent charge.');
  const reason = parseVoidReason(inputReason);
  const id = leaseId.toLowerCase();
  return withPortfolioOwner(ownerId, async connection => {
    const state = await loadPortfolio(ownerId, connection);
    const charge = state.charges.find(item => item.leaseId === id && item.month === month);
    if (!charge) throw new PortfolioError('This rent charge does not exist.');
    if (charge.voidedAt) return state;
    if (state.payments.some(payment => payment.leaseId === id && payment.month === month && !payment.voidedAt)) {
      throw new PortfolioError('Void the payments for this charge first.');
    }
    await connection.query(
      'update propertyos_charges set "voidedAt" = now(), "voidedReason" = $4 where owner_id = $1 and "leaseId" = $2 and month = $3',
      [ownerId, id, month, reason],
    );
    return loadPortfolio(ownerId, connection);
  });
}

export async function endLease(ownerId, leaseId, end) {
  if (!isUuid(leaseId) || !isDate(end)) throw new PortfolioError('Choose a valid lease end date.');
  const id = leaseId.toLowerCase();
  return withPortfolioOwner(ownerId, async connection => {
    const state = await loadPortfolio(ownerId, connection);
    const lease = state.leases.find(item => item.id === id);
    if (!lease) throw new PortfolioError('This lease does not exist.');
    if (end < lease.start || end > lease.end) throw new PortfolioError('Choose an end date within the current lease term.');
    const month = end.slice(0, 7);
    const future = state.charges.filter(charge => charge.leaseId === id && !charge.voidedAt && charge.month > month);
    if (future.some(charge => state.payments.some(payment =>
      payment.leaseId === id && payment.month === charge.month && !payment.voidedAt))) {
      throw new PortfolioError('Void the future payments before ending this lease.');
    }
    if (end === lease.end) return { state, voided: 0 };
    saveRecord({
      ...state,
      charges: state.charges.map(charge => future.some(item => item.leaseId === charge.leaseId && item.month === charge.month)
        ? { ...charge, voidedAt: 'pending' }
        : charge),
    }, 'leases', { ...lease, end });
    const { rowCount } = await connection.query(
      'update propertyos_charges set "voidedAt" = now(), "voidedReason" = \'Lease ended early\' where owner_id = $1 and "leaseId" = $2 and "voidedAt" is null and month > $3',
      [ownerId, id, month],
    );
    await connection.query('update propertyos_leases set "end" = $3 where owner_id = $1 and id = $2', [ownerId, id, end]);
    return { state: await loadPortfolio(ownerId, connection), voided: rowCount };
  });
}

export async function generateRentCharges(ownerId, month) {
  return withPortfolioOwner(ownerId, async connection => {
    const state = await loadPortfolio(ownerId, connection);
    const missing = missingRentCharges(state, month);
    if (!missing.length) return { state, count: 0 };
    const { rowCount } = await connection.query(
      `insert into propertyos_charges (owner_id, "leaseId", month, "dueDate", amount)
       select $1, "leaseId", month, "dueDate", amount
       from jsonb_to_recordset($2::jsonb) as charge("leaseId" uuid, month text, "dueDate" date, amount bigint)
       on conflict (owner_id, "leaseId", month) do nothing`, [ownerId, JSON.stringify(missing)],
    );
    return { state: await loadPortfolio(ownerId, connection), count: rowCount };
  });
}
