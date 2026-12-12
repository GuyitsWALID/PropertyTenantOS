import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyPortfolio, missingRentCharges, monthOffset, rentRoll, saveRecord } from './portfolio.mjs';
import { parseRecord, parseVoidReason } from './lib/records.mjs';

function fixture() {
  return {
    ...emptyPortfolio(),
    properties: [{ id: 'property' }],
    units: [{ id: 'unit', propertyId: 'property', name: '1' }],
    tenants: [{ id: 'tenant' }],
    leases: [{ id: 'lease', unitId: 'unit', tenantId: 'tenant', start: '2025-01-01', end: '2027-12-31', rent: 100000, dueDay: 12 }],
    maintenance: [{ id: 'work-order', unitId: 'unit', status: 'Open' }],
  };
}

test('rent rolls track partial payments against one lease and rent month', () => {
  const state = fixture();
  assert.equal(monthOffset('2026-01-15', -1), '2025-12');
  const month = '2026-01';
  const [lease] = state.leases;
  const payment = { id: 'payment', leaseId: lease.id, month, amount: 25000 };
  assert.throws(() => saveRecord(state, 'payments', payment), /existing charge/);
  state.charges = missingRentCharges(state, month);
  assert.equal(rentRoll(state, month, '2026-01-12')[0].status, 'Open');
  const updated = saveRecord(state, 'payments', payment);
  const [row] = rentRoll(updated, month, '2026-01-12');
  assert.equal(row.paid, 25000);
  assert.equal(row.status, 'Partial');
  assert.equal(rentRoll(updated, month, '2026-01-13')[0].status, 'Overdue');
  assert.equal(row.balance, lease.rent - 25000);
  assert.throws(() => saveRecord(updated, 'payments', { ...payment, id: 'extra', amount: row.balance + 1 }), /remaining balance/);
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

test('voided charges stop billing and allow shortening a lease', () => {
  const state = fixture();
  const lease = state.leases[0];
  state.charges = [
    { leaseId: lease.id, month: '2026-01', dueDate: '2026-01-12', amount: lease.rent },
    { leaseId: lease.id, month: '2026-02', dueDate: '2026-02-12', amount: lease.rent, voidedAt: '2026-01-20T00:00:00Z' },
  ];
  assert.equal(rentRoll(state, null, '2026-01-12').length, 1);
  assert.deepEqual(missingRentCharges(state, '2026-02'), []);
  assert.throws(() => saveRecord({ ...state, charges: state.charges.map(charge => ({ ...charge, voidedAt: undefined })) },
    'leases', { ...lease, end: '2026-01-31' }), /outside the lease term/);
  assert.equal(saveRecord(state, 'leases', { ...lease, end: '2026-01-31' }).leases[0].end, '2026-01-31');
  const paid = { ...state, payments: [{ leaseId: lease.id, month: '2026-01', amount: 1000 }] };
  assert.equal(saveRecord(paid, 'leases', { ...lease, end: '2026-01-31' }).leases[0].end, '2026-01-31');
  assert.throws(() => saveRecord(paid, 'leases', { ...lease, start: '2026-01-02' }), /active payments/);
  assert.throws(() => saveRecord(paid, 'leases', { ...lease, rent: lease.rent - 1 }), /active payments/);
});

test('unit names are unique within a property and work orders require a unit', () => {
  const state = fixture();
  assert.throws(() => saveRecord(state, 'units', { id: 'duplicate', propertyId: 'property', name: '1' }), /already has a unit/);
  assert.throws(() => saveRecord(state, 'maintenance', { id: 'invalid', unitId: 'missing' }), /Choose a unit/);
  const updated = saveRecord(state, 'maintenance', { ...state.maintenance[0], status: 'Resolved' });
  assert.equal(updated.maintenance[0].status, 'Resolved');
  assert.equal(state.maintenance[0].status, 'Open');
  const other = { ...state, properties: [...state.properties, { id: 'other' }] };
  assert.throws(() => saveRecord(other, 'units', { ...state.units[0], propertyId: 'other' }), /history/);
  const vacant = { ...other, units: [...other.units, { id: 'vacant', propertyId: 'property', name: '2' }] };
  const moved = saveRecord(vacant, 'units', { id: 'vacant', propertyId: 'other', name: '2' });
  assert.equal(moved.units.find(unit => unit.id === 'vacant').propertyId, 'other');
});

test('server validates fields and ignores ownership passed by the client', () => {
  const id = 'd338d682-2e3a-493c-847d-282d55e9820a';
  assert.deepEqual(parseRecord('properties', { id, name: ' Example ', address: 'Address', ownerId: 'other' }),
    { id, name: 'Example', address: 'Address' });
  assert.throws(() => parseRecord('__proto__', { id }), /valid record type/);
  assert.throws(() => parseRecord('leases', { id, unitId: id, tenantId: id, start: '2026-02-30', end: '2028-01-01', rent: 100 }),
    /record fields/);
  assert.equal(parseVoidReason(' Duplicate entry '), 'Duplicate entry');
  assert.throws(() => parseVoidReason('  '), /void reason/);
});
