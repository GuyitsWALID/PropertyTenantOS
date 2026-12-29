export class PortfolioError extends Error {}

export const CHARGE_KINDS = [
  'Rent',
  'Prorated rent',
  'Late fee',
  'Utility',
  'Security deposit',
  'Credit',
  'Other',
];

export const MAINTENANCE_CATEGORIES = [
  'Plumbing',
  'Electrical',
  'HVAC',
  'Appliance',
  'Structural',
  'Pest',
  'Turn / Make-ready',
  'General',
];

export const PAYMENT_METHODS = ['Bank transfer', 'Check', 'Cash', 'Card', 'Other'];
export const MAINTENANCE_PRIORITIES = ['Low', 'Normal', 'High'];
export const MAINTENANCE_STATUSES = ['Open', 'In progress', 'Resolved'];

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMoney(cents) {
  const value = Number.isFinite(cents) ? cents / 100 : 0;
  return usdFormatter.format(Object.is(value, -0) ? 0 : value);
}

export function localDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part, index) => String(part).padStart(index ? 2 : 4, '0')).join('-');
}

export function addDays(isoDate, days) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const d = new Date(0);
  d.setUTCFullYear(year, month - 1, day + days);
  return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]
    .map((part, index) => String(part).padStart(index ? 2 : 4, '0')).join('-');
}

function toUtcDay(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const d = new Date(0);
  d.setUTCFullYear(year, month - 1, day);
  return Math.floor(d.getTime() / 86_400_000);
}

export function diffDays(fromIso, toIso) {
  return toUtcDay(toIso) - toUtcDay(fromIso);
}

export function monthOffset(date, offset) {
  const [year, month] = date.split('-').map(Number);
  const d = new Date(0);
  d.setUTCFullYear(year, month - 1 + offset, 1);
  return String(d.getUTCFullYear()).padStart(4, '0') + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
}

export const validRentMonth = value => typeof value === 'string' &&
  /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && !value.startsWith('0000-');

export const leaseStatus = (lease, today = localDate()) =>
  today < lease.start ? 'Upcoming' : today > lease.end ? 'Ended' : 'Active';

function chargeKey(charge) {
  return charge.id ?? `${charge.leaseId}/${charge.month}/${charge.kind ?? 'Rent'}`;
}

export function missingRentCharges(state, month) {
  if (!validRentMonth(month)) throw new PortfolioError('Choose a valid rent month.');
  const [year, number] = month.split('-').map(Number);
  const end = new Date(0);
  end.setUTCFullYear(year, number, 0);
  const existing = new Set(state.charges
    .filter(charge => !charge.voidedAt && (charge.kind ?? 'Rent') === 'Rent' && charge.month === month)
    .map(charge => charge.leaseId));
  return state.leases
    .filter(lease => lease.start.slice(0, 7) <= month && lease.end.slice(0, 7) >= month && !existing.has(lease.id))
    .map(lease => {
      const due = month + '-' + String(Math.min(lease.dueDay, end.getUTCDate())).padStart(2, '0');
      return {
        leaseId: lease.id,
        month,
        dueDate: due < lease.start ? lease.start : due > lease.end ? lease.end : due,
        amount: lease.rent,
        kind: 'Rent',
        description: '',
      };
    });
}

export function rentRoll(state, month, today = localDate()) {
  const leases = new Map(state.leases.map(lease => [lease.id, lease]));
  const activeCharges = state.charges.filter(charge => !charge.voidedAt && (!month || charge.month === month));
  const rentKeyByLeaseMonth = new Map();
  for (const charge of activeCharges) {
    if ((charge.kind ?? 'Rent') === 'Rent') {
      rentKeyByLeaseMonth.set(`${charge.leaseId}/${charge.month}`, chargeKey(charge));
    }
  }
  const totals = new Map();
  for (const payment of state.payments) {
    if (payment.voidedAt) continue;
    if (month && payment.month !== month) continue;
    const key = payment.chargeId ?? rentKeyByLeaseMonth.get(`${payment.leaseId}/${payment.month}`);
    if (!key) continue;
    totals.set(key, (totals.get(key) ?? 0) + payment.amount);
  }
  return activeCharges.map(charge => {
    const kind = charge.kind ?? 'Rent';
    const isCredit = kind === 'Credit';
    const lease = leases.get(charge.leaseId);
    if (isCredit) {
      return {
        charge,
        lease,
        paid: 0,
        balance: 0,
        isCredit: true,
        creditAmount: charge.amount,
        status: 'Credit',
      };
    }
    const paid = totals.get(chargeKey(charge)) ?? 0;
    const balance = Math.max(0, charge.amount - paid);
    const status = balance === 0 ? 'Paid' : charge.dueDate < today ? 'Overdue' : paid > 0 ? 'Partial' : 'Open';
    return {
      charge,
      lease,
      paid,
      balance,
      isCredit: false,
      creditAmount: 0,
      status,
    };
  });
}

export function rentRollTotals(rows) {
  let charged = 0;
  let credits = 0;
  let collected = 0;
  const byLease = new Map();

  for (const row of rows) {
    const leaseId = row.charge.leaseId;
    let leaseBucket = byLease.get(leaseId);
    if (!leaseBucket) {
      leaseBucket = new Map();
      byLease.set(leaseId, leaseBucket);
    }
    let monthBucket = leaseBucket.get(row.charge.month);
    if (!monthBucket) {
      monthBucket = { overdue: 0, nonOverdue: 0, credits: 0 };
      leaseBucket.set(row.charge.month, monthBucket);
    }
    if (row.isCredit) {
      credits += row.creditAmount;
      monthBucket.credits += row.creditAmount;
    } else {
      charged += row.charge.amount;
      collected += row.paid;
      if (row.status === 'Overdue') monthBucket.overdue += row.balance;
      else monthBucket.nonOverdue += row.balance;
    }
  }

  let outstanding = 0;
  let overdue = 0;
  for (const leaseBucket of byLease.values()) {
    let leaseOverdue = 0;
    let leaseNonOverdue = 0;
    let excessCredits = 0;
    for (const bucket of leaseBucket.values()) {
      let remaining = bucket.credits;
      const cutOverdue = Math.min(bucket.overdue, remaining);
      remaining -= cutOverdue;
      const cutNonOverdue = Math.min(bucket.nonOverdue, remaining);
      remaining -= cutNonOverdue;
      leaseOverdue += bucket.overdue - cutOverdue;
      leaseNonOverdue += bucket.nonOverdue - cutNonOverdue;
      excessCredits += remaining;
    }
    const cutLeaseOverdue = Math.min(leaseOverdue, excessCredits);
    leaseOverdue -= cutLeaseOverdue;
    excessCredits -= cutLeaseOverdue;
    const cutLeaseNonOverdue = Math.min(leaseNonOverdue, excessCredits);
    leaseNonOverdue -= cutLeaseNonOverdue;
    overdue += leaseOverdue;
    outstanding += leaseOverdue + leaseNonOverdue;
  }

  return {
    charged,
    credits,
    netCharged: Math.max(0, charged - credits),
    collected,
    outstanding,
    overdue,
  };
}

export function cashReceipts(state, period, { includeVoided = false } = {}) {
  const leases = new Map(state.leases.map(lease => [lease.id, lease]));
  const charges = new Map(state.charges.map(charge => [chargeKey(charge), charge]));
  const entries = [];
  for (const payment of state.payments) {
    if (!includeVoided && payment.voidedAt) continue;
    const date = payment.date ?? '';
    if (period) {
      if (period.length === 7 && date.slice(0, 7) !== period) continue;
      else if (period.length === 4 && date.slice(0, 4) !== period) continue;
      else if (period.length !== 7 && period.length !== 4 && !date.startsWith(period)) continue;
    }
    const receiptMonth = date.slice(0, 7);
    const charge = (payment.chargeId ? charges.get(payment.chargeId) : null)
      ?? charges.get(`${payment.leaseId}/${payment.month}/Rent`)
      ?? null;
    entries.push({
      payment,
      charge,
      lease: leases.get(payment.leaseId) ?? null,
      receiptMonth,
      obligationMonth: payment.month,
      isCrossPeriod: Boolean(receiptMonth) && payment.month !== receiptMonth,
    });
  }
  entries.sort((a, b) => (b.payment.date ?? '').localeCompare(a.payment.date ?? ''));
  return entries;
}

export function cashReceiptsTotal(entries) {
  return entries.reduce((sum, entry) => sum + (entry.payment.voidedAt ? 0 : entry.payment.amount), 0);
}

export function portfolioSummary(state, today = localDate()) {
  const currentMonth = today.slice(0, 7);
  const allRoll = rentRoll(state, null, today);
  const currentRoll = allRoll.filter(row => row.charge.month === currentMonth);
  const allTotals = rentRollTotals(allRoll);
  const currentTotals = rentRollTotals(currentRoll);
  const missingChargesCount = missingRentCharges(state, currentMonth).length;
  const currentCashReceived = cashReceiptsTotal(cashReceipts(state, currentMonth));
  const activeLeases = state.leases.filter(lease => leaseStatus(lease, today) === 'Active');
  const occupiedUnits = new Set(activeLeases.map(lease => lease.unitId)).size;
  const totalUnits = state.units.length;
  const occupancyRate = totalUnits ? Math.round((occupiedUnits / totalUnits) * 100) : 0;
  const openWorkOrders = state.maintenance.filter(ticket => ticket.status !== 'Resolved');
  const highPriorityWorkOrdersCount = openWorkOrders.filter(ticket => ticket.priority === 'High').length;
  const totalRepairSpend = state.maintenance.reduce((sum, ticket) => sum + (ticket.cost ?? 0), 0);
  const yearPrefix = today.slice(0, 4);
  const ytdRepairSpend = state.maintenance
    .filter(ticket => (ticket.resolvedAt || ticket.date || '').startsWith(yearPrefix))
    .reduce((sum, ticket) => sum + (ticket.cost ?? 0), 0);

  const periods = Array.from({ length: 6 }, (_, index) => monthOffset(today, index - 5));
  const historyByPeriod = new Map(periods.map(period => [period, { period, obligation: 0, cash: 0 }]));
  for (const payment of state.payments) {
    if (payment.voidedAt) continue;
    const ob = historyByPeriod.get(payment.month);
    if (ob) ob.obligation += payment.amount;
    const cashBucket = historyByPeriod.get((payment.date ?? '').slice(0, 7));
    if (cashBucket) cashBucket.cash += payment.amount;
  }

  return {
    currentMonth,
    currentCharged: currentTotals.charged,
    currentCredits: currentTotals.credits,
    currentNetCharged: currentTotals.netCharged,
    currentCollected: currentTotals.collected,
    currentOutstanding: currentTotals.outstanding,
    currentCashReceived,
    missingChargesCount,
    totalCharged: allTotals.charged,
    totalCredits: allTotals.credits,
    totalNetCharged: allTotals.netCharged,
    totalCollected: allTotals.collected,
    totalOutstanding: allTotals.outstanding,
    totalOverdue: allTotals.overdue,
    overdueChargesCount: allRoll.filter(row => row.status === 'Overdue').length,
    occupiedUnits,
    totalUnits,
    occupancyRate,
    openWorkOrdersCount: openWorkOrders.length,
    highPriorityWorkOrdersCount,
    totalRepairSpend,
    ytdRepairSpend,
    monthlyHistory: periods.map(period => historyByPeriod.get(period)),
  };
}

export function leaseLedger(state, leaseId, today = localDate()) {
  const lease = state.leases.find(item => item.id === leaseId);
  if (!lease) return null;
  const unit = state.units.find(item => item.id === lease.unitId) ?? null;
  const property = unit ? state.properties.find(item => item.id === unit.propertyId) ?? null : null;
  const tenant = state.tenants.find(item => item.id === lease.tenantId) ?? null;
  const chargesById = new Map(state.charges.filter(c => c.leaseId === leaseId).map(c => [chargeKey(c), c]));

  const rawEntries = [];
  let order = 0;

  for (const charge of state.charges) {
    if (charge.leaseId !== leaseId) continue;
    const kind = charge.kind ?? 'Rent';
    const isCredit = kind === 'Credit';
    const voided = Boolean(charge.voidedAt);
    rawEntries.push({
      id: `charge:${chargeKey(charge)}`,
      sourceId: charge.id ?? chargeKey(charge),
      entryType: isCredit ? 'credit' : 'charge',
      date: charge.dueDate,
      period: charge.month,
      kind,
      description: charge.description || kind,
      chargeAmount: isCredit ? 0 : charge.amount,
      creditAmount: isCredit ? charge.amount : 0,
      paymentAmount: 0,
      delta: voided ? 0 : (isCredit ? -charge.amount : charge.amount),
      isCrossPeriod: false,
      voided,
      voidedAt: charge.voidedAt ?? null,
      voidedReason: charge.voidedReason ?? '',
      record: charge,
      _sortKind: isCredit ? 1 : 0,
      _order: order++,
    });
  }

  for (const payment of state.payments) {
    if (payment.leaseId !== leaseId) continue;
    const voided = Boolean(payment.voidedAt);
    const linkedCharge = (payment.chargeId ? chargesById.get(payment.chargeId) : null)
      ?? chargesById.get(`${payment.leaseId}/${payment.month}/Rent`)
      ?? null;
    const date = payment.date ?? '';
    rawEntries.push({
      id: `payment:${payment.id}`,
      sourceId: payment.id,
      entryType: 'payment',
      date,
      period: payment.month,
      kind: payment.method ?? 'Payment',
      chargeKind: linkedCharge?.kind ?? 'Rent',
      description: payment.reference ? `${payment.method} · ${payment.reference}` : (payment.method ?? 'Payment'),
      chargeAmount: 0,
      creditAmount: 0,
      paymentAmount: payment.amount,
      delta: voided ? 0 : -payment.amount,
      isCrossPeriod: Boolean(date) && payment.month !== date.slice(0, 7),
      voided,
      voidedAt: payment.voidedAt ?? null,
      voidedReason: payment.voidedReason ?? '',
      record: payment,
      _sortKind: 2,
      _order: order++,
    });
  }

  rawEntries.sort((a, b) =>
    a.date.localeCompare(b.date) ||
    a._sortKind - b._sortKind ||
    a.period.localeCompare(b.period) ||
    Number(a.voided) - Number(b.voided) ||
    a._order - b._order,
  );

  let running = 0;
  const allEntries = rawEntries.map(({ _sortKind, _order, ...entry }) => {
    if (entry.voided) {
      return { ...entry, runningBalance: null, rawRunningBalance: null };
    }
    running += entry.delta;
    return {
      ...entry,
      runningBalance: Math.max(0, running),
      rawRunningBalance: running,
    };
  });

  const leaseRoll = rentRoll(state, null, today).filter(row => row.charge.leaseId === leaseId);
  const totals = rentRollTotals(leaseRoll);

  return {
    lease,
    unit,
    property,
    tenant,
    entries: allEntries.filter(entry => !entry.voided),
    voidedEntries: allEntries.filter(entry => entry.voided),
    allEntries,
    summary: {
      charged: totals.charged,
      credits: totals.credits,
      netCharged: totals.netCharged,
      paid: totals.collected,
      balance: totals.outstanding,
      overdue: totals.overdue,
      status: leaseStatus(lease, today),
    },
  };
}

export function attentionQueue(state, today = localDate()) {
  const propertiesById = new Map(state.properties.map(item => [item.id, item]));
  const unitsById = new Map(state.units.map(item => [item.id, item]));
  const tenantsById = new Map(state.tenants.map(item => [item.id, item]));
  const unitLabel = unitId => {
    const unit = unitsById.get(unitId);
    if (!unit) return 'Unknown unit';
    const property = propertiesById.get(unit.propertyId);
    return property ? `${property.name} / ${unit.name}` : unit.name;
  };
  const tenantLabel = tenantId => tenantsById.get(tenantId)?.name ?? 'Unknown tenant';

  const items = [];

  // 1. Overdue rent charges
  const overdueRows = rentRoll(state, null, today).filter(row => row.status === 'Overdue');
  for (const row of overdueRows) {
    const daysOverdue = Math.max(1, diffDays(row.charge.dueDate, today));
    items.push({
      id: `overdue:${chargeKey(row.charge)}`,
      kind: 'overdue-rent',
      category: 'rent',
      severity: 'high',
      priorityRank: 1,
      sortMetric: -daysOverdue,
      secondaryMetric: -row.balance,
      title: `${tenantLabel(row.lease?.tenantId)} · ${unitLabel(row.lease?.unitId)}`,
      detail: `${formatMoney(row.balance)} overdue · ${daysOverdue} ${daysOverdue === 1 ? 'day' : 'days'} past due`,
      actionLabel: 'Record payment',
      actionType: 'record-payment',
      meta: {
        chargeId: row.charge.id ?? null,
        leaseId: row.charge.leaseId,
        month: row.charge.month,
        balance: row.balance,
        dueDate: row.charge.dueDate,
        daysOverdue,
        chargeKind: row.charge.kind ?? 'Rent',
      },
    });
  }

  // 2. Missing current-month rent charges
  const currentMonth = today.slice(0, 7);
  const missing = missingRentCharges(state, currentMonth);
  if (missing.length > 0) {
    const totalAmount = missing.reduce((sum, item) => sum + item.amount, 0);
    items.push({
      id: `missing:${currentMonth}`,
      kind: 'missing-charges',
      category: 'rent',
      severity: 'medium',
      priorityRank: 2,
      sortMetric: -missing.length,
      secondaryMetric: -totalAmount,
      title: `${missing.length} ${missing.length === 1 ? 'lease missing' : 'leases missing'} ${currentMonth} rent charge`,
      detail: `${formatMoney(totalAmount)} ready to generate`,
      actionLabel: 'Generate charges',
      actionType: 'generate-charges',
      meta: {
        month: currentMonth,
        count: missing.length,
        totalAmount,
        leaseIds: missing.map(item => item.leaseId),
      },
    });
  }

  // 3. Leases expiring within 60 days
  for (const lease of state.leases) {
    if (lease.start > today || lease.end < today) continue;
    const daysRemaining = diffDays(today, lease.end);
    if (daysRemaining > 60) continue;
    items.push({
      id: `expiring:${lease.id}`,
      kind: 'expiring-lease',
      category: 'leases',
      severity: daysRemaining <= 14 ? 'high' : 'medium',
      priorityRank: 4,
      sortMetric: daysRemaining,
      secondaryMetric: 0,
      title: `${tenantLabel(lease.tenantId)} · ${unitLabel(lease.unitId)}`,
      detail: daysRemaining === 0
        ? `Ends today (${lease.end})`
        : `Ends in ${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'} (${lease.end})`,
      actionLabel: 'Open lease ledger',
      actionType: 'open-lease-ledger',
      meta: {
        leaseId: lease.id,
        unitId: lease.unitId,
        tenantId: lease.tenantId,
        end: lease.end,
        daysRemaining,
      },
    });
  }

  // 4. Open / in-progress maintenance work orders
  const maintenanceRank = { High: 3, Normal: 5, Low: 6 };
  const maintenanceSeverity = { High: 'high', Normal: 'medium', Low: 'low' };
  for (const ticket of state.maintenance) {
    if (ticket.status === 'Resolved') continue;
    const priority = ticket.priority ?? 'Normal';
    const daysOpen = ticket.date ? Math.max(0, diffDays(ticket.date, today)) : 0;
    const ageLabel = ticket.date
      ? (daysOpen === 0 ? 'opened today' : `open ${daysOpen} ${daysOpen === 1 ? 'day' : 'days'}`)
      : '';
    items.push({
      id: `maintenance:${ticket.id}`,
      kind: 'maintenance',
      category: 'maintenance',
      severity: maintenanceSeverity[priority] ?? 'medium',
      priorityRank: maintenanceRank[priority] ?? 5,
      sortMetric: -daysOpen,
      secondaryMetric: 0,
      title: ticket.title,
      detail: [unitLabel(ticket.unitId), `${priority} priority`, ticket.status, ageLabel].filter(Boolean).join(' · '),
      actionLabel: 'Open work order',
      actionType: 'edit-maintenance',
      meta: {
        ticketId: ticket.id,
        unitId: ticket.unitId,
        priority,
        status: ticket.status,
        category: ticket.category ?? 'General',
        daysOpen,
      },
    });
  }

  items.sort((a, b) =>
    a.priorityRank - b.priorityRank ||
    a.sortMetric - b.sortMetric ||
    a.secondaryMetric - b.secondaryMetric ||
    a.id.localeCompare(b.id),
  );

  return items.map(({ sortMetric, secondaryMetric, ...item }) => item);
}

export function deleteBlockReason(state, collection, id) {
  if (collection === 'properties') {
    if (state.units.some(unit => unit.propertyId === id)) {
      return 'Delete or move this property\'s units before deleting the property.';
    }
    return null;
  }
  if (collection === 'units') {
    if (state.leases.some(lease => lease.unitId === id) || state.maintenance.some(ticket => ticket.unitId === id)) {
      return 'This unit has lease or maintenance history and cannot be deleted.';
    }
    return null;
  }
  if (collection === 'tenants') {
    if (state.leases.some(lease => lease.tenantId === id)) {
      return 'This tenant has lease history and cannot be deleted.';
    }
    return null;
  }
  if (collection === 'maintenance') return null;
  return 'Ledger records cannot be deleted. Use Void or End lease instead.';
}

export function saveRecord(state, collection, record, { today = localDate() } = {}) {
  const exists = (list, id) => state[list].some(item => item.id === id);
  let stored = record;

  if (collection === 'units') {
    if (!exists('properties', record.propertyId)) throw new PortfolioError('Choose a property.');
    if (state.units.some(unit => unit.id !== record.id && unit.propertyId === record.propertyId &&
      unit.name.toLowerCase() === record.name.toLowerCase())) {
      throw new PortfolioError('This property already has a unit with that name.');
    }
    const original = state.units.find(unit => unit.id === record.id);
    if (original && original.propertyId !== record.propertyId &&
        (state.leases.some(lease => lease.unitId === record.id) ||
         state.maintenance.some(ticket => ticket.unitId === record.id))) {
      throw new PortfolioError('This unit has rental or maintenance history and cannot move to another property.');
    }
  }

  if (collection === 'leases') {
    if (!exists('units', record.unitId) || !exists('tenants', record.tenantId)) {
      throw new PortfolioError('Choose a unit and a tenant.');
    }
    if (!Number.isSafeInteger(record.rent) || record.rent <= 0) {
      throw new PortfolioError('Enter a positive monthly rent.');
    }
    if (record.start > record.end) {
      throw new PortfolioError('The end date must be on or after the start date.');
    }
    if (state.leases.some(lease => lease.id !== record.id && lease.unitId === record.unitId &&
      lease.start <= record.end && record.start <= lease.end)) {
      throw new PortfolioError('This unit already has a lease for those dates.');
    }
    const original = state.leases.find(lease => lease.id === record.id);
    if (original && state.payments.some(payment => payment.leaseId === record.id && !payment.voidedAt)) {
      if (['unitId', 'tenantId', 'start', 'rent'].some(key => original[key] !== record[key])) {
        throw new PortfolioError('This lease has active payments. Its unit, tenant, start date, and rent are locked.');
      }
    }
    // Lock unitId/tenantId whenever any historical (active or voided) charge or payment exists.
    if (original && (state.charges.some(charge => charge.leaseId === record.id) ||
        state.payments.some(payment => payment.leaseId === record.id))) {
      if (original.unitId !== record.unitId || original.tenantId !== record.tenantId) {
        throw new PortfolioError('This lease has rent history. Its unit and tenant are locked.');
      }
    }
    const activeCharges = state.charges.filter(charge => charge.leaseId === record.id && !charge.voidedAt);
    if (activeCharges.some(charge => charge.month < record.start.slice(0, 7) || charge.month > record.end.slice(0, 7))) {
      throw new PortfolioError('This change would leave active rent charges outside the lease term. Void those charges first.');
    }
  }

  if (collection === 'charges') {
    const lease = state.leases.find(item => item.id === record.leaseId);
    if (!lease) throw new PortfolioError('Choose an existing lease.');
    if (!validRentMonth(record.month)) throw new PortfolioError('Choose a valid charge month.');
    const kind = record.kind ?? 'Rent';
    if (!CHARGE_KINDS.includes(kind)) throw new PortfolioError('Choose a valid charge type.');
    if (!Number.isSafeInteger(record.amount) || record.amount <= 0) {
      throw new PortfolioError('Enter a positive charge amount.');
    }
    if (record.month < lease.start.slice(0, 7) || record.month > lease.end.slice(0, 7)) {
      throw new PortfolioError('Charge month must be within the lease term.');
    }
    if (record.id && exists('charges', record.id)) {
      throw new PortfolioError('This charge already exists.');
    }
    if (kind === 'Rent' && state.charges.some(charge =>
      !charge.voidedAt && (charge.kind ?? 'Rent') === 'Rent' &&
      charge.leaseId === record.leaseId && charge.month === record.month)) {
      throw new PortfolioError('An active base rent charge already exists for this lease and month.');
    }
    stored = {
      ...record,
      kind,
      description: record.description ?? '',
      voidedAt: record.voidedAt ?? null,
      voidedReason: record.voidedReason ?? '',
    };
  }

  if (collection === 'payments') {
    if (record.date && record.date > addDays(today, 1)) {
      throw new PortfolioError('Manual payment dates cannot be in the future.');
    }
    const roll = rentRoll(state, null, today);
    let row;
    if (record.chargeId) {
      row = roll.find(entry => entry.charge.id === record.chargeId);
      if (!row) throw new PortfolioError('Choose an existing charge and enter a positive payment up to its remaining balance.');
      if (row.isCredit) throw new PortfolioError('Payments cannot be recorded against a credit entry.');
      if ((record.leaseId && row.charge.leaseId !== record.leaseId) || (record.month && row.charge.month !== record.month)) {
        throw new PortfolioError('Payment lease and month must match the selected charge.');
      }
    } else {
      const candidates = roll.filter(entry =>
        !entry.isCredit && entry.charge.leaseId === record.leaseId && entry.charge.month === record.month);
      row = candidates.find(entry => (entry.charge.kind ?? 'Rent') === 'Rent')
        ?? (candidates.length === 1 ? candidates[0] : null);
    }
    if (!row || row.isCredit || !Number.isSafeInteger(record.amount) || record.amount <= 0 || record.amount > row.balance) {
      throw new PortfolioError('Choose an existing charge and enter a positive payment up to its remaining balance.');
    }
    stored = {
      ...record,
      chargeId: record.chargeId ?? row.charge.id ?? null,
      leaseId: row.charge.leaseId,
      month: row.charge.month,
      voidedAt: record.voidedAt ?? null,
      voidedReason: record.voidedReason ?? '',
    };
  }

  if (collection === 'maintenance') {
    if (!exists('units', record.unitId)) throw new PortfolioError('Choose a unit.');
    const original = state.maintenance.find(item => item.id === record.id);
    const resolvedAt = record.status === 'Resolved'
      ? (record.resolvedAt || today)
      : null;
    stored = {
      ...record,
      description: record.description ?? original?.description ?? '',
      category: record.category ?? original?.category ?? 'General',
      cost: record.cost === undefined ? (original?.cost ?? null) : record.cost,
      vendorContact: record.vendorContact ?? original?.vendorContact ?? '',
      resolvedAt,
      resolutionNotes: record.resolutionNotes ?? original?.resolutionNotes ?? '',
    };
  }

  return {
    ...state,
    [collection]: exists(collection, stored.id)
      ? state[collection].map(item => item.id === stored.id ? stored : item)
      : [...state[collection], stored],
  };
}

export function emptyPortfolio() {
  return { properties: [], units: [], tenants: [], leases: [], charges: [], payments: [], maintenance: [] };
}
