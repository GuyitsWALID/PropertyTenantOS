import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addDays,
  attentionQueue,
  cashReceipts,
  cashReceiptsTotal,
  deleteBlockReason,
  emptyPortfolio,
  formatMoney,
  leaseLedger,
  missingRentCharges,
  monthOffset,
  portfolioSummary,
  rentRoll,
  rentRollTotals,
  saveRecord,
} from './portfolio.mjs';
import {
  buildCashReceiptsCsv,
  buildLeaseStatementCsv,
  buildPortfolioBackupJson,
  buildRentRollCsv,
  sanitizeCsvCell,
} from './lib/export.mjs';
import { parseDeleteId, parseRecord, parseVersion, parseVoidReason } from './lib/records.mjs';

function fixture() {
  return {
    ...emptyPortfolio(),
    properties: [{ id: 'property', name: 'Harbor House', address: '10 Main St', version: 1 }],
    units: [{ id: 'unit', propertyId: 'property', name: '101', version: 1 }],
    tenants: [{ id: 'tenant', name: 'Casey West', email: 'casey@example.com', phone: '', version: 1 }],
    leases: [{ id: 'lease', unitId: 'unit', tenantId: 'tenant', start: '2025-01-01', end: '2027-12-31', rent: 100000, dueDay: 12, version: 1 }],
    maintenance: [{
      id: 'work-order',
      title: 'Fix leak',
      unitId: 'unit',
      priority: 'Normal',
      status: 'Open',
      assignee: '',
      date: '2026-01-05',
      description: '',
      category: 'Plumbing',
      cost: null,
      vendorContact: '',
      resolvedAt: null,
      resolutionNotes: '',
      version: 1,
    }],
  };
}

test('rent rolls track partial payments against one lease and rent month', () => {
  const state = fixture();
  assert.equal(monthOffset('2026-01-15', -1), '2025-12');
  const month = '2026-01';
  const [lease] = state.leases;
  const payment = { id: 'payment', leaseId: lease.id, month, date: '2026-01-12', amount: 25000 };
  assert.throws(() => saveRecord(state, 'payments', payment, { today: '2026-01-12' }), /existing charge/);
  state.charges = missingRentCharges(state, month).map((charge, i) => ({ ...charge, id: `charge-${i}` }));
  assert.equal(rentRoll(state, month, '2026-01-12')[0].status, 'Open');
  const updated = saveRecord(state, 'payments', payment, { today: '2026-01-12' });
  const [row] = rentRoll(updated, month, '2026-01-12');
  assert.equal(row.paid, 25000);
  assert.equal(row.status, 'Partial');
  assert.equal(rentRoll(updated, month, '2026-01-13')[0].status, 'Overdue');
  assert.equal(row.balance, lease.rent - 25000);
  assert.throws(
    () => saveRecord(updated, 'payments', { ...payment, id: 'extra', amount: row.balance + 1 }, { today: '2026-01-12' }),
    /remaining balance/,
  );
  assert.throws(() => saveRecord(updated, 'leases', { ...lease, rent: lease.rent - 100 }), /active payments/);
  const voided = { ...updated, payments: updated.payments.map(item => ({ ...item, voidedAt: '2026-01-13T00:00:00Z' })) };
  assert.equal(rentRoll(voided, month, '2026-01-13')[0].paid, 0);
  assert.equal(rentRoll(voided, month, '2026-01-13')[0].status, 'Overdue');
  assert.doesNotThrow(() => saveRecord(voided, 'leases', { ...lease, rent: lease.rent - 100 }));
  assert.equal(state.payments.some(item => item.id === payment.id), false);
});

test('leases can follow one another but cannot overlap on the same unit', () => {
  const state = fixture();
  const lease = state.leases[0];
  assert.throws(() => saveRecord(state, 'leases', { ...lease, id: 'next', start: lease.end }), /already has a lease/);
  const next = { ...lease, id: 'next', start: '2028-01-01', end: '2028-12-31' };
  const updated = saveRecord(state, 'leases', next);
  assert.deepEqual(missingRentCharges(updated, '2028-01').map(row => row.leaseId), [next.id]);
});

test('generation respects the lease term, clamps dates, and leaves issued charges unchanged', () => {
  const state = fixture();
  const lease = { ...state.leases[0], start: '2026-01-19', end: '2026-02-23', dueDay: 5 };
  state.leases = [lease];
  assert.deepEqual(missingRentCharges(state, '2025-12'), []);
  assert.deepEqual(missingRentCharges(state, '2026-03'), []);
  state.charges = missingRentCharges(state, '2026-01');
  assert.equal(state.charges[0].dueDate, '2026-01-19');
  const updated = saveRecord(state, 'leases', { ...lease, dueDay: 31, rent: 120000 });
  assert.equal(missingRentCharges(updated, '2026-02')[0].dueDate, '2026-02-23');
  assert.equal(missingRentCharges({ ...updated, leases: [{ ...updated.leases[0], end: '2027-12-31' }] }, '2026-02')[0].dueDate, '2026-02-28');
  assert.equal(rentRoll(updated, '2026-01')[0].charge.amount, lease.rent);
  assert.deepEqual(missingRentCharges(updated, '2026-01'), []);
  assert.throws(() => saveRecord(state, 'leases', { ...lease, start: '2026-02-01' }), /outside the lease term/);
});

test('voided charges stop billing, allow shortening a lease, and allow recoverable regeneration', () => {
  const state = fixture();
  const lease = state.leases[0];
  state.charges = [
    { id: 'c1', leaseId: lease.id, month: '2026-01', dueDate: '2026-01-12', amount: lease.rent, kind: 'Rent', description: '', voidedAt: null, voidedReason: '' },
    { id: 'c2', leaseId: lease.id, month: '2026-02', dueDate: '2026-02-12', amount: lease.rent, kind: 'Rent', description: '', voidedAt: '2026-01-20T00:00:00Z', voidedReason: 'Mistake' },
  ];
  assert.equal(rentRoll(state, null, '2026-01-12').length, 1);
  // Voided base rent charge can be cleanly regenerated (AC-1).
  assert.deepEqual(missingRentCharges(state, '2026-02').map(row => row.leaseId), [lease.id]);
  assert.throws(() => saveRecord({ ...state, charges: state.charges.map(charge => ({ ...charge, voidedAt: null })) },
    'leases', { ...lease, end: '2026-01-31' }), /outside the lease term/);
  assert.equal(saveRecord(state, 'leases', { ...lease, end: '2026-01-31' }).leases[0].end, '2026-01-31');
  const paid = { ...state, payments: [{ id: 'p1', chargeId: 'c1', leaseId: lease.id, month: '2026-01', date: '2026-01-12', amount: 1000 }] };
  assert.equal(saveRecord(paid, 'leases', { ...lease, end: '2026-01-31' }).leases[0].end, '2026-01-31');
  assert.throws(() => saveRecord(paid, 'leases', { ...lease, start: '2026-01-02' }), /active payments/);
  assert.throws(() => saveRecord(paid, 'leases', { ...lease, rent: lease.rent - 1 }), /active payments/);
});

test('multi-line typed charges and credits calculate balances and totals accurately', () => {
  let state = fixture();
  const [lease] = state.leases;
  state = saveRecord(state, 'charges', {
    id: 'rent-may',
    leaseId: lease.id,
    month: '2026-05',
    dueDate: '2026-05-01',
    amount: 120000,
    kind: 'Rent',
    description: '',
  });
  // Duplicate active base Rent charge in same month is blocked.
  assert.throws(() => saveRecord(state, 'charges', {
    id: 'rent-may-dup',
    leaseId: lease.id,
    month: '2026-05',
    dueDate: '2026-05-01',
    amount: 120000,
    kind: 'Rent',
    description: '',
  }), /active base rent charge already exists/);

  // Late fee coexists alongside base Rent.
  state = saveRecord(state, 'charges', {
    id: 'late-may',
    leaseId: lease.id,
    month: '2026-05',
    dueDate: '2026-05-06',
    amount: 5000,
    kind: 'Late fee',
    description: '5 days past due',
  });
  // Credit adjustment coexists and cannot be directly paid.
  state = saveRecord(state, 'charges', {
    id: 'credit-may',
    leaseId: lease.id,
    month: '2026-05',
    dueDate: '2026-05-07',
    amount: 10000,
    kind: 'Credit',
    description: 'Repair concession',
  });
  assert.throws(() => saveRecord(state, 'payments', {
    id: 'pay-credit',
    chargeId: 'credit-may',
    leaseId: lease.id,
    month: '2026-05',
    date: '2026-05-07',
    amount: 5000,
    method: 'Cash',
    reference: '',
  }, { today: '2026-05-10' }), /credit entry/);

  // Paying the Late fee reduces only the Late fee balance.
  state = saveRecord(state, 'payments', {
    id: 'pay-late',
    chargeId: 'late-may',
    leaseId: lease.id,
    month: '2026-05',
    date: '2026-05-08',
    amount: 5000,
    method: 'Bank transfer',
    reference: 'Late fee',
  }, { today: '2026-05-10' });

  const rows = rentRoll(state, '2026-05', '2026-05-10');
  assert.equal(rows.length, 3);
  assert.equal(rows.find(r => r.charge.id === 'late-may').balance, 0);
  assert.equal(rows.find(r => r.charge.id === 'late-may').status, 'Paid');
  assert.equal(rows.find(r => r.charge.id === 'rent-may').balance, 120000);
  assert.equal(rows.find(r => r.charge.id === 'rent-may').status, 'Overdue');
  assert.equal(rows.find(r => r.charge.id === 'credit-may').isCredit, true);
  assert.equal(rows.find(r => r.charge.id === 'credit-may').status, 'Credit');

  const totals = rentRollTotals(rows);
  assert.deepEqual(totals, {
    charged: 125000,
    credits: 10000,
    netCharged: 115000,
    collected: 5000,
    outstanding: 110000,
    overdue: 110000,
  });
  assert.ok(totals.outstanding >= totals.overdue);

  // Over-credit clamps lease balance at 0 without offsetting another lease.
  const twoLeaseState = {
    ...state,
    units: [...state.units, { id: 'unit-2', propertyId: 'property', name: '102', version: 1 }],
    tenants: [...state.tenants, { id: 'tenant-2', name: 'Jordan Lee', email: 'jordan@example.com', phone: '', version: 1 }],
    leases: [...state.leases, { id: 'lease-2', unitId: 'unit-2', tenantId: 'tenant-2', start: '2025-01-01', end: '2027-12-31', rent: 90000, dueDay: 1, version: 1 }],
    charges: [
      ...state.charges,
      { id: 'big-credit', leaseId: lease.id, month: '2026-05', dueDate: '2026-05-08', amount: 200000, kind: 'Credit', description: 'Big credit', voidedAt: null, voidedReason: '' },
      { id: 'rent-2', leaseId: 'lease-2', month: '2026-05', dueDate: '2026-05-01', amount: 90000, kind: 'Rent', description: '', voidedAt: null, voidedReason: '' },
    ],
  };
  const multiTotals = rentRollTotals(rentRoll(twoLeaseState, '2026-05', '2026-05-10'));
  assert.equal(multiTotals.outstanding, 90000);
  assert.equal(multiTotals.overdue, 90000);
});

test('future manual payments are rejected and voided history locks lease unit and tenant', () => {
  const state = fixture();
  const [lease] = state.leases;
  state.units.push({ id: 'unit-2', propertyId: 'property', name: '102', version: 1 });
  state.tenants.push({ id: 'tenant-2', name: 'Second Tenant', email: 'second@example.com', phone: '', version: 1 });
  state.charges = [{
    id: 'c1',
    leaseId: lease.id,
    month: '2026-05',
    dueDate: '2026-05-01',
    amount: 100000,
    kind: 'Rent',
    description: '',
    voidedAt: null,
    voidedReason: '',
  }];

  // Tomorrow (+1 day) is allowed for timezone offset; +2 days and +30 days are rejected.
  assert.doesNotThrow(() => saveRecord(state, 'payments', {
    id: 'p-tz',
    chargeId: 'c1',
    leaseId: lease.id,
    month: '2026-05',
    date: addDays('2026-05-10', 1),
    amount: 10000,
    method: 'Cash',
    reference: '',
  }, { today: '2026-05-10' }));
  assert.throws(() => saveRecord(state, 'payments', {
    id: 'p-future',
    chargeId: 'c1',
    leaseId: lease.id,
    month: '2026-05',
    date: '2026-06-10',
    amount: 10000,
    method: 'Cash',
    reference: '',
  }, { today: '2026-05-10' }), /cannot be in the future/);

  // Even when all charges are voided, unitId and tenantId remain locked to protect audit trail (F-08).
  const onlyVoided = {
    ...state,
    charges: [{ ...state.charges[0], voidedAt: '2026-05-02T00:00:00Z', voidedReason: 'Voided' }],
  };
  assert.throws(() => saveRecord(onlyVoided, 'leases', { ...lease, tenantId: 'tenant-2' }), /unit and tenant are locked/);
  assert.throws(() => saveRecord(onlyVoided, 'leases', { ...lease, unitId: 'unit-2' }), /unit and tenant are locked/);
  assert.doesNotThrow(() => saveRecord(onlyVoided, 'leases', { ...lease, rent: 110000 }));
});

test('dual-basis reporting, portfolio summary, lease ledger, and formatting reconcile accurately', () => {
  assert.equal(formatMoney(85050), '$850.50');
  assert.equal(formatMoney(120000), '$1,200.00');
  assert.equal(formatMoney(0), '$0.00');
  assert.equal(formatMoney(-10000), '-$100.00');
  assert.equal(monthOffset('0050-01-15', -1), '0049-12');
  assert.equal(monthOffset('0099-12-01', 1), '0100-01');

  const state = fixture();
  const [lease] = state.leases;
  state.charges = [
    { id: 'c-may', leaseId: lease.id, month: '2026-05', dueDate: '2026-05-01', amount: 120000, kind: 'Rent', description: '', voidedAt: null, voidedReason: '' },
    { id: 'c-jun', leaseId: lease.id, month: '2026-06', dueDate: '2026-06-15', amount: 125075, kind: 'Rent', description: '', voidedAt: null, voidedReason: '' },
    { id: 'c-fee', leaseId: lease.id, month: '2026-05', dueDate: '2026-05-10', amount: 5075, kind: 'Late fee', description: 'Late fee', voidedAt: null, voidedReason: '' },
  ];
  state.payments = [
    { id: 'p-cross', chargeId: 'c-may', leaseId: lease.id, month: '2026-05', date: '2026-06-02', amount: 50000, method: 'Check', reference: '#104', voidedAt: null, voidedReason: '' },
    { id: 'p-void', chargeId: 'c-may', leaseId: lease.id, month: '2026-05', date: '2026-05-05', amount: 20000, method: 'Cash', reference: 'Bad entry', voidedAt: '2026-05-06T00:00:00Z', voidedReason: 'Wrong lease' },
    { id: 'p-jun', chargeId: 'c-jun', leaseId: lease.id, month: '2026-06', date: '2026-06-03', amount: 40025, method: 'Bank transfer', reference: 'ACH', voidedAt: null, voidedReason: '' },
  ];

  // May obligation roll vs May/June cash receipts.
  const mayRoll = rentRoll(state, '2026-05', '2026-06-05');
  assert.equal(mayRoll.find(r => r.charge.id === 'c-may').paid, 50000);
  assert.equal(mayRoll.find(r => r.charge.id === 'c-may').balance, 70000);
  assert.equal(mayRoll.find(r => r.charge.id === 'c-may').status, 'Overdue');
  assert.equal(cashReceipts(state, '2026-05').length, 0);
  assert.equal(cashReceipts(state, '2026-05', { includeVoided: true }).length, 1);
  const junCash = cashReceipts(state, '2026-06');
  assert.equal(cashReceiptsTotal(junCash), 90025);
  assert.equal(junCash.find(e => e.payment.id === 'p-cross').isCrossPeriod, true);
  assert.equal(junCash.find(e => e.payment.id === 'p-jun').isCrossPeriod, false);

  // Voiding the cross-month receipt updates both views immediately.
  const afterVoid = {
    ...state,
    payments: state.payments.map(p => p.id === 'p-cross'
      ? { ...p, voidedAt: '2026-06-04T00:00:00Z', voidedReason: 'Wrong lease' }
      : p),
  };
  assert.equal(rentRoll(afterVoid, '2026-05', '2026-06-05').find(r => r.charge.id === 'c-may').balance, 120000);
  assert.equal(cashReceiptsTotal(cashReceipts(afterVoid, '2026-06')), 40025);

  // Overview summary guarantees totalOutstanding >= totalOverdue and splits obligation vs cash.
  const summary = portfolioSummary(state, '2026-06-05');
  assert.equal(summary.totalOutstanding, 70000 + 5075 + 85050);
  assert.equal(summary.totalOverdue, 70000 + 5075);
  assert.ok(summary.totalOutstanding >= summary.totalOverdue);
  assert.equal(summary.currentCollected, 40025);
  assert.equal(summary.currentCashReceived, 90025);
  assert.equal(summary.monthlyHistory.at(-1).obligation, 40025);
  assert.equal(summary.monthlyHistory.at(-1).cash, 90025);
  assert.equal(summary.monthlyHistory.at(-2).obligation, 50000);
  assert.equal(summary.monthlyHistory.at(-2).cash, 0);

  // Chronological Lease Ledger reconstructs running balances and optional void trail.
  const ledger = leaseLedger(state, lease.id, '2026-06-05');
  assert.equal(ledger.entries.length, 5);
  assert.equal(ledger.voidedEntries.length, 1);
  assert.equal(ledger.allEntries.length, 6);
  assert.equal(ledger.entries.at(-1).runningBalance, summary.totalOutstanding);
  assert.equal(ledger.summary.balance, summary.totalOutstanding);
  assert.equal(ledger.voidedEntries[0].runningBalance, null);
  assert.equal(ledger.voidedEntries[0].voidedReason, 'Wrong lease');
});

test('maintenance lifecycle and attentionQueue prioritize operational items accurately', () => {
  let state = fixture();
  state.leases[0].end = '2026-06-28'; // 28 days from 2026-05-31
  state.charges = [{
    id: 'c-apr',
    leaseId: 'lease',
    month: '2026-04',
    dueDate: '2026-04-12',
    amount: 100000,
    kind: 'Rent',
    description: '',
    voidedAt: null,
    voidedReason: '',
  }];

  // Resolving auto-sets resolvedAt; reopening clears resolvedAt while keeping resolutionNotes.
  state = saveRecord(state, 'maintenance', {
    ...state.maintenance[0],
    priority: 'High',
    description: 'Leaking kitchen trap',
    cost: 27550,
    vendorContact: 'Acme Plumbing (555-0104)',
    status: 'Resolved',
    resolutionNotes: 'Replaced P-trap',
  }, { today: '2026-05-31' });
  assert.equal(state.maintenance[0].resolvedAt, '2026-05-31');
  assert.equal(state.maintenance[0].cost, 27550);

  state = saveRecord(state, 'maintenance', {
    ...state.maintenance[0],
    status: 'Open',
    date: '2026-05-26',
  }, { today: '2026-05-31' });
  assert.equal(state.maintenance[0].resolvedAt, null);
  assert.equal(state.maintenance[0].resolutionNotes, 'Replaced P-trap');

  const queue = attentionQueue(state, '2026-05-31');
  assert.deepEqual(queue.map(item => item.kind), [
    'overdue-rent',
    'missing-charges',
    'maintenance',
    'expiring-lease',
  ]);
  assert.equal(queue[0].actionType, 'record-payment');
  assert.equal(queue[1].actionType, 'generate-charges');
  assert.equal(queue[2].actionType, 'edit-maintenance');
  assert.equal(queue[2].meta.daysOpen, 5);
  assert.equal(queue[3].actionType, 'open-lease-ledger');
  assert.equal(queue[3].meta.daysRemaining, 28);

  // Caught-up portfolio returns empty queue.
  const caughtUp = {
    ...state,
    leases: [{ ...state.leases[0], end: '2027-12-31' }],
    charges: [{ id: 'c-may', leaseId: 'lease', month: '2026-05', dueDate: '2026-05-12', amount: 100000, kind: 'Rent', description: '', voidedAt: null, voidedReason: '' }],
    payments: [{ id: 'p-may', chargeId: 'c-may', leaseId: 'lease', month: '2026-05', date: '2026-05-10', amount: 100000, method: 'Cash', reference: '', voidedAt: null, voidedReason: '' }],
    maintenance: [{ ...state.maintenance[0], status: 'Resolved', resolvedAt: '2026-05-31' }],
  };
  assert.deepEqual(attentionQueue(caughtUp, '2026-05-31'), []);
});

test('CSV and JSON exports neutralize spreadsheet formulas and reconcile to the exact cent', () => {
  assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), '"\'=SUM(A1:A2)"');
  assert.equal(sanitizeCsvCell('+cmd'), '"\'+cmd"');
  assert.equal(sanitizeCsvCell('-1+1'), '"\'-1+1"');
  assert.equal(sanitizeCsvCell('@risk'), '"\'@risk"');
  assert.equal(sanitizeCsvCell('\t1+1'), '"\'\t1+1"');
  assert.equal(sanitizeCsvCell('Doe, "Jane"'), '"Doe, ""Jane"""');
  assert.equal(sanitizeCsvCell('850.50'), '850.50');

  const state = fixture();
  state.tenants[0].name = '=SUM(A1:A2)';
  state.charges = [
    { id: 'c1', leaseId: 'lease', month: '2026-05', dueDate: '2026-05-01', amount: 125075, kind: 'Rent', description: '+cmd', voidedAt: null, voidedReason: '' },
    { id: 'c2', leaseId: 'lease', month: '2026-05', dueDate: '2026-05-05', amount: 10000, kind: 'Credit', description: '@risk', voidedAt: null, voidedReason: '' },
  ];
  state.payments = [
    { id: 'p1', chargeId: 'c1', leaseId: 'lease', month: '2026-05', date: '2026-06-02', amount: 40025, method: 'Check', reference: '-1+1', voidedAt: null, voidedReason: '' },
    { id: 'p2', chargeId: 'c1', leaseId: 'lease', month: '2026-05', date: '2026-06-01', amount: 5000, method: 'Cash', reference: 'Err', voidedAt: '2026-06-01T12:00:00Z', voidedReason: 'Typo' },
  ];

  const rollCsv = buildRentRollCsv(state, '2026-05', '2026-06-05');
  assert.ok(rollCsv.includes('"\'=SUM(A1:A2)"'));
  assert.ok(rollCsv.includes('"\'+cmd"'));
  assert.ok(rollCsv.includes('"\'@risk"'));
  assert.ok(rollCsv.includes(',1250.75,0.00,400.25,850.50,Overdue\r\n'));
  assert.ok(rollCsv.includes(',0.00,100.00,0.00,0.00,Credit\r\n'));

  const cashCsv = buildCashReceiptsCsv(state, '2026-06');
  assert.ok(cashCsv.includes('"\'-1+1"'));
  assert.ok(cashCsv.includes(',400.25,Recorded,'));
  assert.ok(!cashCsv.includes('Typo'));

  const statementActive = buildLeaseStatementCsv(state, 'lease', { includeVoided: false, today: '2026-06-05' });
  assert.ok(!statementActive.includes('Typo'));
  assert.ok(statementActive.includes(',750.50,Active,'));
  const statementAudit = buildLeaseStatementCsv(state, 'lease', { includeVoided: true, today: '2026-06-05' });
  assert.ok(statementAudit.includes(',Voided,2026-06-01,Typo'));

  const backup = JSON.parse(buildPortfolioBackupJson(state, 'Harbor Rentals', '2026-06-05T12:00:00.000Z'));
  assert.equal(backup.schemaVersion, 2);
  assert.equal(backup.organizationName, 'Harbor Rentals');
  assert.equal(backup.portfolio.charges.length, 2);
});

test('unit names are unique within a property, work orders require a unit, and deleteBlockReason guards history', () => {
  const state = fixture();
  assert.throws(() => saveRecord(state, 'units', { id: 'duplicate', propertyId: 'property', name: '101' }), /already has a unit/);
  assert.throws(() => saveRecord(state, 'maintenance', { id: 'invalid', unitId: 'missing' }), /Choose a unit/);
  const updated = saveRecord(state, 'maintenance', { ...state.maintenance[0], status: 'Resolved' }, { today: '2026-01-10' });
  assert.equal(updated.maintenance[0].status, 'Resolved');
  assert.equal(updated.maintenance[0].resolvedAt, '2026-01-10');
  assert.equal(state.maintenance[0].status, 'Open');
  const other = { ...state, properties: [...state.properties, { id: 'other', name: 'Other', address: '20 St', version: 1 }] };
  assert.throws(() => saveRecord(other, 'units', { ...state.units[0], propertyId: 'other' }), /history/);
  const vacant = { ...other, units: [...other.units, { id: 'vacant', propertyId: 'property', name: '102', version: 1 }] };
  const moved = saveRecord(vacant, 'units', { id: 'vacant', propertyId: 'other', name: '102', version: 1 });
  assert.equal(moved.units.find(unit => unit.id === 'vacant').propertyId, 'other');

  assert.match(deleteBlockReason(state, 'properties', 'property'), /units/);
  assert.equal(deleteBlockReason(other, 'properties', 'other'), null);
  assert.match(deleteBlockReason(state, 'units', 'unit'), /lease or maintenance history/);
  assert.equal(deleteBlockReason(vacant, 'units', 'vacant'), null);
  assert.match(deleteBlockReason(state, 'tenants', 'tenant'), /lease history/);
  assert.equal(deleteBlockReason(state, 'maintenance', 'work-order'), null);
  assert.match(deleteBlockReason(state, 'leases', 'lease'), /cannot be deleted/);
});

test('server validates fields with specific errors and ignores ownership passed by the client', () => {
  const id = 'd338d682-2e3a-493c-847d-282d55e9820a';
  assert.deepEqual(parseRecord('properties', { id, name: ' Example ', address: 'Address', propertyType: 'Villa', ownerId: 'other' }),
    { id, name: 'Example', address: 'Address', propertyType: 'Villa', description: '', yearBuilt: null, amenities: [] });
  assert.throws(() => parseRecord('__proto__', { id }), /valid record type/);
  assert.throws(() => parseRecord('tenants', { id, name: 'Jane', email: 'not-an-email', phone: '' }), /valid email/);
  assert.throws(() => parseRecord('leases', { id, unitId: id, tenantId: id, start: '2026-02-30', end: '2028-01-01', rent: 100, dueDay: 1 }),
    /lease start date/);
  assert.throws(() => parseRecord('leases', { id, unitId: id, tenantId: id, start: '2026-02-01', end: '2028-01-01', rent: 0, dueDay: 1 }),
    /monthly rent/);
  assert.throws(() => parseRecord('charges', { id, leaseId: id, month: '2026-05', dueDate: '2026-05-01', amount: 5000, kind: 'Bogus', description: '' }),
    /charge type/);
  assert.throws(() => parseRecord('maintenance', { id, title: 'Fix', unitId: id, priority: 'High', status: 'Open', date: '2026-05-01', cost: -5 }),
    /repair cost/);

  const parsedMaint = parseRecord('maintenance', {
    id,
    title: 'Replace valve',
    unitId: id,
    priority: 'High',
    status: 'Open',
    date: '2026-05-01',
    cost: 0,
  });
  assert.equal(parsedMaint.category, 'General');
  assert.equal(parsedMaint.cost, 0);
  assert.equal(parsedMaint.resolvedAt, null);

  const parsedPayByCharge = parseRecord('payments', {
    id,
    chargeId: id,
    date: '2026-05-02',
    amount: 5000,
    method: 'Cash',
    reference: 'Paid',
  });
  assert.equal(parsedPayByCharge.chargeId, id);
  assert.equal(parsedPayByCharge.leaseId, null);

  assert.equal(parseVersion(undefined), null);
  assert.equal(parseVersion(3), 3);
  assert.throws(() => parseVersion(0), /record version/);
  assert.deepEqual(parseDeleteId('properties', id.toUpperCase()), { collection: 'properties', id });
  assert.throws(() => parseDeleteId('leases', id), /cannot be deleted/);
  assert.equal(parseVoidReason(' Duplicate entry '), 'Duplicate entry');
  assert.throws(() => parseVoidReason('  '), /void reason/);
});
