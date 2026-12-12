import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { database, getAuth } from '../lib/auth.mjs';
import { createOrganization, endLease, generateRentCharges, loadOrganization, loadPortfolio, persistRecord, voidPayment, voidRentCharge } from '../lib/portfolio-db.mjs';
import { emptyPortfolio, rentRoll } from '../portfolio.mjs';

test('accounts isolate data and serialize charge generation and payments', async () => {
  const pool = database();
  const userIds = [];

  async function createUser() {
    const { user } = await getAuth().api.signUpEmail({
      body: { name: 'Test account', email: randomUUID() + '@example.com', password: randomUUID() },
    });
    userIds.push(user.id);
    return user.id;
  }

  async function create(owner, collection, values) {
    const record = { ...values, id: randomUUID() };
    await persistRecord(owner, collection, record);
    return record;
  }

  try {
    const alice = await createUser();
    const bob = await createUser();
    const managedOwner = `neon:${randomUUID()}`;
    userIds.push(managedOwner);
    assert.equal(await loadOrganization(managedOwner), null);
    await assert.rejects(createOrganization(managedOwner, '   '), /organization name/);
    await createOrganization(managedOwner, '  Managed rentals  ');
    assert.equal(await loadOrganization(managedOwner), 'Managed rentals');
    assert.deepEqual(await loadPortfolio(managedOwner), emptyPortfolio());
    const managedProperty = await create(managedOwner, 'properties', { name: 'Managed property', address: 'Test address' });
    assert.deepEqual((await loadPortfolio(managedOwner)).properties, [managedProperty]);
    assert.deepEqual(await loadPortfolio(alice), emptyPortfolio());
    const property = await create(alice, 'properties', { name: 'Property', address: 'Test address' });
    await Promise.all([createOrganization(alice, 'First rentals'), createOrganization(alice, 'Second rentals')]);
    const company = await loadOrganization(alice);
    assert.ok(['First rentals', 'Second rentals'].includes(company));
    await createOrganization(alice, 'Retry name');
    assert.equal(await loadOrganization(alice), company);
    assert.equal(await loadOrganization(bob), null);
    assert.deepEqual((await loadPortfolio(alice)).properties, [property]);
    assert.deepEqual(await loadPortfolio(bob), emptyPortfolio());
    await assert.rejects(create(bob, 'units', { name: '1', propertyId: property.id }), /Choose a property/);
    const unit = await create(alice, 'units', { name: '1', propertyId: property.id });
    const tenant = await create(alice, 'tenants', { name: 'Tenant', email: 'tenant@example.com', phone: '' });
    const lease = await create(alice, 'leases', { unitId: unit.id, tenantId: tenant.id, start: '2026-01-01', end: '2027-12-31', rent: 100000, dueDay: 5 });
    const payment = { leaseId: lease.id, amount: lease.rent, method: 'Cash', month: '2026-01', date: '2026-01-01', reference: 'Received' };
    await assert.rejects(create(alice, 'payments', payment), /existing charge/);
    const generated = await Promise.all([generateRentCharges(alice, payment.month), generateRentCharges(alice, payment.month)]);
    assert.deepEqual(generated.map(result => result.count).sort(), [0, 1]);
    assert.equal((await generateRentCharges(bob, payment.month)).count, 0);
    assert.deepEqual((await loadPortfolio(alice)).charges, [
      { leaseId: lease.id, month: payment.month, dueDate: '2026-01-05', amount: lease.rent, voidedAt: null, voidedReason: '' },
    ]);
    await assert.rejects(create(bob, 'payments', payment), /existing charge/);
    const attempts = [{ ...payment, id: randomUUID() }, { ...payment, id: randomUUID() }];
    const results = await Promise.allSettled(attempts.map(record => persistRecord(alice, 'payments', record)));
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.match(results.find(result => result.status === 'rejected').reason.message, /remaining balance/);
    await persistRecord(alice, 'payments', attempts[results.findIndex(result => result.status === 'fulfilled')]);
    assert.equal((await loadPortfolio(alice)).payments.length, 1);
    assert.equal((await loadPortfolio(alice)).payments[0].reference, payment.reference);
    const recorded = (await loadPortfolio(alice)).payments[0];
    await voidPayment(alice, recorded.id, 'Duplicate entry');
    const afterVoid = await loadPortfolio(alice);
    assert.equal(afterVoid.payments.length, 1);
    assert.ok(afterVoid.payments[0].voidedAt);
    assert.equal(afterVoid.payments[0].voidedReason, 'Duplicate entry');
    assert.equal(rentRoll(afterVoid, payment.month, '2026-01-01')[0].paid, 0);
    await persistRecord(alice, 'payments', { ...payment, id: randomUUID(), reference: 'Replacement' });
    const replaced = await loadPortfolio(alice);
    assert.equal(replaced.payments.length, 2);
    assert.equal(replaced.payments.filter(item => !item.voidedAt).length, 1);
    assert.equal(rentRoll(replaced, payment.month, '2026-01-01')[0].paid, lease.rent);
    await assert.rejects(voidRentCharge(alice, lease.id, payment.month, 'Payment correction'), /payments for this charge/);
    assert.equal((await generateRentCharges(alice, '2026-02')).count, 1);
    await assert.rejects(persistRecord(alice, 'leases', { ...lease, end: '2026-01-31' }), /outside the lease term/);
    await voidRentCharge(alice, lease.id, '2026-02', 'Tenant ended lease');
    const afterChargeVoid = await loadPortfolio(alice);
    assert.ok(afterChargeVoid.charges.find(charge => charge.month === '2026-02').voidedAt);
    assert.equal(afterChargeVoid.charges.find(charge => charge.month === '2026-02').voidedReason, 'Tenant ended lease');
    assert.equal(afterChargeVoid.charges.filter(charge => !charge.voidedAt).length, 1);
    assert.equal((await generateRentCharges(alice, '2026-03')).count, 1);
    const marchPayment = { ...payment, id: randomUUID(), month: '2026-03', date: '2026-03-01', reference: 'March' };
    await persistRecord(alice, 'payments', marchPayment);
    await assert.rejects(endLease(alice, lease.id, '2026-01-31'), /future payments/);
    await assert.rejects(endLease(alice, lease.id, '2028-01-01'), /current lease term/);
    await voidPayment(alice, marchPayment.id, 'Tenant ended lease');
    const ended = await endLease(alice, lease.id, '2026-01-31');
    assert.equal(ended.voided, 1);
    assert.equal(ended.state.leases[0].end, '2026-01-31');
    assert.ok(ended.state.charges.find(charge => charge.month === '2026-03').voidedAt);
    assert.equal(ended.state.charges.find(charge => charge.month === '2026-03').voidedReason, 'Lease ended early');
    assert.equal(ended.state.charges.filter(charge => !charge.voidedAt).length, 1);
    assert.deepEqual(await loadPortfolio(bob), emptyPortfolio());
  } finally {
    try {
      await pool.query('delete from "user" where id = any($1::text[])', [userIds]);
    } finally {
      await pool.end();
    }
  }
});
