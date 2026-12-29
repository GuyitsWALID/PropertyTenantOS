import { cashReceipts, leaseLedger, localDate, PortfolioError, rentRoll } from '../portfolio.mjs';

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function sanitizeCsvCell(value) {
  const raw = value == null ? '' : String(value);
  const formula = FORMULA_PREFIX.test(raw);
  const safe = formula ? "'" + raw : raw;
  return formula || /[",\r\n]/.test(safe)
    ? '"' + safe.replaceAll('"', '""') + '"'
    : safe;
}

function csvCents(cents) {
  return ((Number.isFinite(cents) ? cents : 0) / 100).toFixed(2);
}

function buildCsv(headers, rows) {
  return [headers, ...rows]
    .map(row => row.map(sanitizeCsvCell).join(','))
    .join('\r\n') + '\r\n';
}

function lookups(state) {
  const properties = new Map(state.properties.map(item => [item.id, item]));
  const units = new Map(state.units.map(item => [item.id, item]));
  const tenants = new Map(state.tenants.map(item => [item.id, item]));
  return {
    propertyName: unitId => {
      const unit = units.get(unitId);
      return unit ? (properties.get(unit.propertyId)?.name ?? '') : '';
    },
    unitName: unitId => units.get(unitId)?.name ?? '',
    tenantName: tenantId => tenants.get(tenantId)?.name ?? '',
  };
}

export function buildRentRollCsv(state, month, today = localDate()) {
  const { propertyName, unitName, tenantName } = lookups(state);
  const rows = rentRoll(state, month, today).map(row => [
    row.charge.month,
    propertyName(row.lease?.unitId),
    unitName(row.lease?.unitId),
    tenantName(row.lease?.tenantId),
    row.charge.kind ?? 'Rent',
    row.charge.description ?? '',
    row.charge.dueDate,
    csvCents(row.isCredit ? 0 : row.charge.amount),
    csvCents(row.creditAmount),
    csvCents(row.paid),
    csvCents(row.balance),
    row.status,
  ]);
  return buildCsv([
    'Month',
    'Property',
    'Unit',
    'Tenant',
    'Type',
    'Description',
    'Due Date',
    'Charged (USD)',
    'Credit (USD)',
    'Collected (USD)',
    'Balance (USD)',
    'Status',
  ], rows);
}

export function buildCashReceiptsCsv(state, period, { includeVoided = false } = {}) {
  const { propertyName, unitName, tenantName } = lookups(state);
  const rows = cashReceipts(state, period, { includeVoided }).map(entry => [
    entry.payment.date,
    entry.obligationMonth,
    entry.isCrossPeriod ? 'Yes' : 'No',
    propertyName(entry.lease?.unitId),
    unitName(entry.lease?.unitId),
    tenantName(entry.lease?.tenantId),
    entry.charge?.kind ?? 'Rent',
    entry.payment.method,
    entry.payment.reference ?? '',
    csvCents(entry.payment.amount),
    entry.payment.voidedAt ? 'Voided' : 'Recorded',
    entry.payment.voidedReason ?? '',
  ]);
  return buildCsv([
    'Date Received',
    'Applied Rent Month',
    'Cross-Period',
    'Property',
    'Unit',
    'Tenant',
    'Charge Type',
    'Method',
    'Reference',
    'Amount (USD)',
    'Status',
    'Void Reason',
  ], rows);
}

export function buildLeaseStatementCsv(state, leaseId, { includeVoided = false, today = localDate() } = {}) {
  const ledger = leaseLedger(state, leaseId, today);
  if (!ledger) throw new PortfolioError('This lease does not exist.');
  const source = includeVoided ? ledger.allEntries : ledger.entries;
  const rows = source.map(entry => [
    entry.date,
    entry.period,
    entry.entryType === 'charge' ? 'Charge' : entry.entryType === 'credit' ? 'Credit' : 'Payment',
    entry.kind,
    entry.description,
    csvCents(entry.chargeAmount),
    csvCents(entry.entryType === 'credit' ? entry.creditAmount : entry.paymentAmount),
    entry.runningBalance === null ? '' : csvCents(entry.runningBalance),
    entry.voided ? 'Voided' : 'Active',
    entry.voidedAt ? String(entry.voidedAt).slice(0, 10) : '',
    entry.voidedReason ?? '',
  ]);
  return buildCsv([
    'Date',
    'Period',
    'Entry Type',
    'Category / Method',
    'Description',
    'Charge (USD)',
    'Credit / Payment (USD)',
    'Running Balance (USD)',
    'Status',
    'Voided On',
    'Void Reason',
  ], rows);
}

export function buildPortfolioBackupJson(state, organizationName, exportedAt = new Date().toISOString()) {
  return JSON.stringify({
    schemaVersion: 2,
    exportedAt,
    organizationName: organizationName ?? '',
    portfolio: state,
  }, null, 2);
}
