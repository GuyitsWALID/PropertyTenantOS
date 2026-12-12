import { PortfolioError, validRentMonth } from '../portfolio.mjs';

const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
export const isUuid = value => typeof value === 'string' && uuid.test(value);
export function parseVoidReason(value) {
  const reason = typeof value === 'string' ? value.trim() : '';
  if (reason.length < 3 || reason.length > 200 || reason.includes('\0')) {
    throw new PortfolioError('Enter a void reason of 3 to 200 characters.');
  }
  return reason;
}
const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const isDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && value.slice(0, 4) !== '0000' &&
  new Date(value + 'T00:00:00Z').toJSON()?.slice(0, 10) === value;
const among = (...values) => value => values.includes(value);

export const recordFields = {
  properties: { name: 'text', address: 'text' },
  units: { propertyId: uuid, name: 'text' },
  tenants: { name: 'text', email, phone: 'optional' },
  leases: { unitId: uuid, tenantId: uuid, start: isDate, end: isDate, rent: 'cents', dueDay: 'day' },
  payments: { leaseId: uuid, month: validRentMonth, date: isDate, amount: 'cents',
    method: among('Bank transfer', 'Check', 'Cash', 'Card', 'Other'), reference: 'optional' },
  maintenance: { title: 'text', unitId: uuid, priority: among('Low', 'Normal', 'High'),
    status: among('Open', 'In progress', 'Resolved'), assignee: 'optional', date: isDate },
};

export function parseRecord(collection, value) {
  if (typeof collection !== 'string' || !Object.hasOwn(recordFields, collection) || !value || typeof value !== 'object') {
    throw new PortfolioError('Choose a valid record type.');
  }
  return Object.fromEntries(Object.entries({ id: uuid, ...recordFields[collection] }).map(([field, rule]) => {
    const raw = value[field] ?? (rule === 'optional' ? '' : undefined);
    const clean = typeof raw === 'string' ? raw.trim() : raw;
    const valid = rule === 'day' ? Number.isInteger(clean) && clean >= 1 && clean <= 31
      : rule === 'cents' ? Number.isSafeInteger(clean) && clean > 0 && clean <= 10_000_000_000
      : typeof clean === 'string' && clean.length <= 200 && !clean.includes('\0') &&
        (rule === 'optional' || (clean !== '' && (
          rule === 'text' || (rule instanceof RegExp ? rule.test(clean) : rule(clean))
        )));
    if (!valid) throw new PortfolioError('Check the record fields and try again.');
    return [field, rule === uuid ? clean.toLowerCase() : clean];
  }));
}
