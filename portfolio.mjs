export class PortfolioError extends Error {}

export function localDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, index) => String(part).padStart(index ? 2 : 4, '0')).join('-');
}

export function monthOffset(date, offset) {
  const [year, month] = date.split('-').map(Number);
  return localDate(new Date(year, month - 1 + offset, 1)).slice(0, 7);
}

export const validRentMonth = value => typeof value === 'string' &&
  /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && !value.startsWith('0000-');

export function missingRentCharges(state, month) {
  if (!validRentMonth(month)) throw new PortfolioError('Choose a valid rent month.');
  const [year, number] = month.split('-').map(Number);
  const end = new Date(0);
  end.setUTCFullYear(year, number, 0);
  const existing = new Set(state.charges.filter(charge => charge.month === month).map(charge => charge.leaseId));
  return state.leases.filter(lease => lease.start.slice(0, 7) <= month && lease.end.slice(0, 7) >= month &&
    !existing.has(lease.id)).map(lease => {
    const due = month + '-' + String(Math.min(lease.dueDay, end.getUTCDate())).padStart(2, '0');
    return { leaseId: lease.id, month, dueDate: due < lease.start ? lease.start : due > lease.end ? lease.end : due, amount: lease.rent };
  });
}

export function rentRoll(state, month, today = localDate()) {
  const leases = new Map(state.leases.map(lease => [lease.id, lease]));
  const totals = new Map();
  for (const payment of state.payments) {
    if (payment.voidedAt || (month && payment.month !== month)) continue;
    const key = payment.leaseId + '/' + payment.month;
    totals.set(key, (totals.get(key) ?? 0) + payment.amount);
  }
  return state.charges.filter(charge => !charge.voidedAt && (!month || charge.month === month)).map(charge => {
    const paid = totals.get(charge.leaseId + '/' + charge.month) ?? 0;
    const balance = Math.max(0, charge.amount - paid);
    const status = balance === 0 ? 'Paid' : charge.dueDate < today ? 'Overdue' : paid > 0 ? 'Partial' : 'Open';
    return { charge, lease: leases.get(charge.leaseId), paid, balance, status };
  });
}

export function saveRecord(state, collection, record) {
  const exists = (list, id) => state[list].some(item => item.id === id);
  if (collection === 'units') {
    if (!exists('properties', record.propertyId)) throw new PortfolioError('Choose a property.');
    if (state.units.some(unit => unit.id !== record.id && unit.propertyId === record.propertyId &&
      unit.name.toLowerCase() === record.name.toLowerCase())) throw new PortfolioError('This property already has a unit with that name.');
    const original = state.units.find(unit => unit.id === record.id);
    if (original && original.propertyId !== record.propertyId &&
        (state.leases.some(lease => lease.unitId === record.id) ||
         state.maintenance.some(ticket => ticket.unitId === record.id))) {
      throw new PortfolioError('This unit has rental or maintenance history and cannot move to another property.');
    }
  }
  if (collection === 'leases') {
    if (!exists('units', record.unitId) || !exists('tenants', record.tenantId)) throw new PortfolioError('Choose a unit and a tenant.');
    if (!Number.isSafeInteger(record.rent) || record.rent <= 0) throw new PortfolioError('Enter a positive monthly rent.');
    if (record.start > record.end) throw new PortfolioError('The end date must be on or after the start date.');
    if (state.leases.some(lease => lease.id !== record.id && lease.unitId === record.unitId &&
      lease.start <= record.end && record.start <= lease.end)) throw new PortfolioError('This unit already has a lease for those dates.');
    if (state.payments.some(payment => payment.leaseId === record.id && !payment.voidedAt)) {
      const original = state.leases.find(lease => lease.id === record.id);
      if (['unitId', 'tenantId', 'start', 'rent'].some(key => original[key] !== record[key])) {
        throw new PortfolioError('This lease has active payments. Its unit, tenant, start date, and rent are locked.');
      }
    }
    const charges = state.charges.filter(charge => charge.leaseId === record.id && !charge.voidedAt);
    if (charges.length) {
      const original = state.leases.find(lease => lease.id === record.id);
      if (original.unitId !== record.unitId || original.tenantId !== record.tenantId) {
        throw new PortfolioError('This lease has rent history. Its unit and tenant are locked.');
      }
      if (charges.some(charge => charge.month < record.start.slice(0, 7) || charge.month > record.end.slice(0, 7))) {
        throw new PortfolioError('This change would leave active rent charges outside the lease term. Void those charges first.');
      }
    }
  }
  if (collection === 'payments') {
    const row = rentRoll(state, record.month).find(entry => entry.lease.id === record.leaseId);
    if (!row || !Number.isSafeInteger(record.amount) || record.amount <= 0 || record.amount > row.balance) {
      throw new PortfolioError('Choose an existing charge and enter a positive payment up to its remaining balance.');
    }
  }
  if (collection === 'maintenance' && !exists('units', record.unitId)) throw new PortfolioError('Choose a unit.');
  return {
    ...state,
    [collection]: exists(collection, record.id)
      ? state[collection].map(item => item.id === record.id ? record : item)
      : [...state[collection], record],
  };
}

export function emptyPortfolio() {
  return { properties: [], units: [], tenants: [], leases: [], charges: [], payments: [], maintenance: [] };
}
