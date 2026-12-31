import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import sharp from 'sharp';
import { loadPhoto } from '../lib/property-photos.mjs';
import { database, getAuth } from '../lib/auth.mjs';
import {
  createOrganization,
  deleteRecord,
  endLease,
  generateRentCharges,
  loadOrganization,
  loadPortfolio,
  persistRecord,
  voidPayment,
  voidRentCharge,
} from '../lib/portfolio-db.mjs';
import { emptyPortfolio, rentRoll, rentRollTotals } from '../portfolio.mjs';

test('accounts isolate data, enforce DAL org/version/ledger integrity, and support typed charges & deletion', async () => {
  const pool = database();
  const userIds = [];

  async function createUser() {
    const { user } = await getAuth().api.signUpEmail({
      body: { name: 'Test account', email: randomUUID() + '@example.com', password: randomUUID() },
    });
    userIds.push(user.id);
    return user.id;
  }

  async function create(owner, collection, values, options) {
    const record = { ...values, id: randomUUID() };
    const state = await persistRecord(owner, collection, record, options);
    return state[collection].find(item => item.id === record.id);
  }

  try {
    // AT-10: Blank/whitespace-only signup name is rejected server-side.
    await assert.rejects(
      getAuth().api.signUpEmail({
        body: { name: '   ', email: randomUUID() + '@example.com', password: randomUUID() },
      }),
      /Enter your name/i,
    );

    const alice = await createUser();
    const bob = await createUser();
    const managedOwner = `neon:${randomUUID()}`;
    userIds.push(managedOwner);

    // AT-10: DAL enforces organization membership before portfolio writes.
    assert.equal(await loadOrganization(alice), null);
    await assert.rejects(
      create(alice, 'properties', { propertyType: 'Apartment complex', name: 'Blocked', address: 'No org yet' }),
      /Create your organization/,
    );
    await assert.rejects(generateRentCharges(alice, '2026-01'), /Create your organization/);

    // Managed Neon owner onboarding & isolation.
    assert.equal(await loadOrganization(managedOwner), null);
    await assert.rejects(createOrganization(managedOwner, '   '), /organization name/);
    await createOrganization(managedOwner, '  Managed rentals  ');
    assert.equal(await loadOrganization(managedOwner), 'Managed rentals');
    assert.deepEqual(await loadPortfolio(managedOwner), emptyPortfolio());
    const managedProperty = await create(managedOwner, 'properties', { propertyType: 'Apartment complex', name: 'Managed property', address: 'Test address' });
    assert.equal(managedProperty.version, 1);
    assert.deepEqual((await loadPortfolio(managedOwner)).properties, [managedProperty]);
    assert.deepEqual(await loadPortfolio(alice), emptyPortfolio());

    // Concurrent organization creation for Alice & Bob.
    await Promise.all([createOrganization(alice, 'First rentals'), createOrganization(alice, 'Second rentals')]);
    const company = await loadOrganization(alice);
    assert.ok(['First rentals', 'Second rentals'].includes(company));
    await createOrganization(alice, 'Retry name');
    assert.equal(await loadOrganization(alice), company);
    assert.equal(await loadOrganization(bob), null);
    await createOrganization(bob, 'Bob rentals');

    const image = await sharp({ create: { width: 12, height: 8, channels: 3, background: 'blue' } }).jpeg().toBuffer();
    const complex = await create(managedOwner, 'properties', {
      name: 'Two floors', propertyType: 'Apartment complex', address: '123 Lake Rd',
      description: 'Near the waterfront', amenities: ['Parking', 'Gym'], yearBuilt: 2019,
      unitGroups: [
        { name: 'A01', count: 2, unitType: 'Studio', area: 41.75, areaUnit: 'm²', floor: '1' },
        { name: 'PH', count: 1, unitType: 'Penthouse', bedrooms: 3, bathrooms: 2.5 },
      ],
      photos: [new Blob([image]), new Blob([image])],
    });
    assert.deepEqual(complex.amenities, ['Parking', 'Gym']);
    const saved = await loadPortfolio(managedOwner);
    assert.deepEqual(saved.units.map(u => u.name).sort(), ['A01', 'A02', 'PH']);
    assert.equal(saved.units.find(u => u.name === 'A01').area, 41.75);
    assert.equal(saved.units.find(u => u.name === 'PH').bathrooms, 2.5);
    const [cover, second] = complex.photoIds;
    assert.equal((await sharp(await loadPhoto(managedOwner, cover)).metadata()).format, 'webp');
    assert.equal(await loadPhoto(bob, cover), null);
    await assert.rejects(persistRecord(managedOwner, 'properties', {
      ...complex, name: 'Rollback', unitGroups: [{ unitType: 'Office', name: 'a02', count: 2 }],
    }), /already in use/);
    await assert.rejects(persistRecord(managedOwner, 'properties', {
      ...managedProperty, photos: [cover], unitGroups: [{ unitType: 'Office', name: 'B1', count: 2 }],
    }), /photos have changed/);
    assert.deepEqual(await loadPortfolio(managedOwner), saved);
    const reordered = await persistRecord(managedOwner, 'properties', { ...complex, photos: [second, cover] });
    const edited = reordered.properties.find(p => p.id === complex.id);
    assert.deepEqual(edited.photoIds, [second, cover]);
    await assert.rejects(persistRecord(managedOwner, 'properties', { ...complex, photos: [] }), /another session/);
    await persistRecord(managedOwner, 'properties', { ...edited, photos: [second] });
    assert.equal(await loadPhoto(managedOwner, cover), null);
    assert.ok(await loadPhoto(managedOwner, second));

    const property = await create(alice, 'properties', { propertyType: 'Apartment complex', name: 'Property', address: 'Test address' });
    assert.deepEqual((await loadPortfolio(alice)).properties, [property]);
    assert.deepEqual(await loadPortfolio(bob), emptyPortfolio());
    await assert.rejects(create(bob, 'units', { unitType: 'Apartment', name: '1', propertyId: property.id }), /Choose a property/);

    const unit = await create(alice, 'units', { unitType: 'Apartment', name: '1', propertyId: property.id });
    const unit2 = await create(alice, 'units', { unitType: 'Apartment', name: '2', propertyId: property.id });
    await assert.rejects(create(alice, 'tenants', { name: 'Missing phone', email: 'missing@example.com' }), /phone number/);
    const tenant = await create(alice, 'tenants', { name: 'Tenant', email: 'tenant@example.com', phone: '+1 202 555 0100', alternateName: 'Alternate', alternateEmail: 'alternate@example.com' });
    assert.equal((await loadPortfolio(alice)).tenants.find(item => item.id === tenant.id).alternateEmail, 'alternate@example.com');
    const tenant2 = await create(alice, 'tenants', { name: 'Tenant Two', email: 'tenant2@example.com', phone: '+1 202 555 0100' });
    const lease = await create(alice, 'leases', {
      unitId: unit.id,
      tenantId: tenant.id,
      start: '2026-01-01',
      end: '2027-12-31',
      rent: 100000,
      dueDay: 5,
    });

    // AT-06: Optimistic version locking & expanded maintenance lifecycle.
    const ticket = await create(alice, 'maintenance', {
      title: 'Leaking sink',
      unitId: unit.id,
      priority: 'High',
      status: 'Open',
      assignee: 'Sam',
      date: '2026-01-02',
      description: 'Trap dripping under kitchen sink',
      category: 'Plumbing',
      cost: 27550,
      vendorContact: 'Acme Plumbing 555-0104',
    }, { today: '2026-01-05' });
    assert.equal(ticket.version, 1);
    assert.equal(ticket.cost, 27550);
    assert.equal(ticket.resolvedAt, null);

    const resolvedState = await persistRecord(alice, 'maintenance', {
      ...ticket,
      status: 'Resolved',
      resolutionNotes: 'Replaced P-trap',
    }, { today: '2026-01-06' });
    const resolvedTicket = resolvedState.maintenance.find(item => item.id === ticket.id);
    assert.equal(resolvedTicket.version, 2);
    assert.equal(resolvedTicket.resolvedAt, '2026-01-06');

    // Stale version 1 write must be rejected.
    await assert.rejects(
      persistRecord(alice, 'maintenance', { ...ticket, assignee: 'Stale overwrite' }, { today: '2026-01-06' }),
      /another session/,
    );
    assert.equal((await loadPortfolio(alice)).maintenance.find(item => item.id === ticket.id).status, 'Resolved');

    // Reopening with version 2 clears resolvedAt and keeps resolutionNotes.
    const reopenedState = await persistRecord(alice, 'maintenance', {
      ...resolvedTicket,
      status: 'Open',
    }, { today: '2026-01-07' });
    const reopenedTicket = reopenedState.maintenance.find(item => item.id === ticket.id);
    assert.equal(reopenedTicket.version, 3);
    assert.equal(reopenedTicket.resolvedAt, null);
    assert.equal(reopenedTicket.resolutionNotes, 'Replaced P-trap');

    // Concurrent rent generation and payment serialization.
    const payment = { leaseId: lease.id, amount: lease.rent, method: 'Cash', month: '2026-01', date: '2026-01-05', reference: 'Received' };
    await assert.rejects(create(alice, 'payments', payment, { today: '2026-01-05' }), /existing charge/);
    const generated = await Promise.all([generateRentCharges(alice, payment.month), generateRentCharges(alice, payment.month)]);
    assert.deepEqual(generated.map(result => result.count).sort(), [0, 1]);
    assert.equal((await generateRentCharges(bob, payment.month)).count, 0);

    const janCharge = (await loadPortfolio(alice)).charges[0];
    assert.ok(janCharge.id);
    assert.equal(janCharge.kind, 'Rent');
    assert.equal(janCharge.dueDate, '2026-01-05');
    assert.equal(janCharge.amount, lease.rent);

    // AT-06: Future-dated manual payment rejected.
    await assert.rejects(
      create(alice, 'payments', { ...payment, chargeId: janCharge.id, date: '2026-02-05' }, { today: '2026-01-05' }),
      /cannot be in the future/,
    );

    await assert.rejects(create(bob, 'payments', payment, { today: '2026-01-05' }), /existing charge/);
    const attempts = [{ ...payment, id: randomUUID() }, { ...payment, id: randomUUID() }];
    const results = await Promise.allSettled(
      attempts.map(record => persistRecord(alice, 'payments', record, { today: '2026-01-05' })),
    );
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.match(results.find(result => result.status === 'rejected').reason.message, /remaining balance/);
    // Idempotent retry of the winning payment succeeds.
    await persistRecord(alice, 'payments', attempts[results.findIndex(result => result.status === 'fulfilled')], { today: '2026-01-05' });
    const recorded = (await loadPortfolio(alice)).payments[0];
    assert.equal(recorded.chargeId, janCharge.id);
    assert.equal(recorded.reference, payment.reference);

    // Multi-line typed charges & credits on the same lease-month (AC-1).
    const lateFee = await create(alice, 'charges', {
      leaseId: lease.id,
      month: '2026-01',
      dueDate: '2026-01-10',
      amount: 5000,
      kind: 'Late fee',
      description: '5 days past due',
    });
    const credit = await create(alice, 'charges', {
      leaseId: lease.id,
      month: '2026-01',
      dueDate: '2026-01-11',
      amount: 2500,
      kind: 'Credit',
      description: 'Goodwill credit',
    });
    await assert.rejects(
      create(alice, 'payments', { chargeId: credit.id, date: '2026-01-11', amount: 2500, method: 'Cash', reference: '' }, { today: '2026-01-11' }),
      /credit entry/,
    );
    const feePayment = await create(alice, 'payments', {
      chargeId: lateFee.id,
      date: '2026-01-11',
      amount: 5000,
      method: 'Check',
      reference: 'Late fee paid',
    }, { today: '2026-01-11' });
    assert.equal(feePayment.chargeId, lateFee.id);
    assert.equal(feePayment.leaseId, lease.id);
    assert.equal(feePayment.month, '2026-01');
    const janTotals = rentRollTotals(rentRoll(await loadPortfolio(alice), '2026-01', '2026-01-11'));
    assert.equal(janTotals.charged, 105000);
    assert.equal(janTotals.credits, 2500);
    assert.equal(janTotals.collected, 105000);

    // Void payment -> void charge by chargeId.
    await assert.rejects(voidRentCharge(alice, lateFee.id, 'Cannot void paid'), /payments for this charge/);
    await voidPayment(alice, feePayment.id, 'Duplicate late fee');
    await voidRentCharge(alice, lateFee.id, 'Waived late fee');

    // Void original rent payment and re-pay.
    await voidPayment(alice, recorded.id, 'Duplicate entry');
    const afterVoid = await loadPortfolio(alice);
    assert.ok(afterVoid.payments.find(p => p.id === recorded.id).voidedAt);
    assert.equal(afterVoid.payments.find(p => p.id === recorded.id).voidedReason, 'Duplicate entry');
    assert.equal(rentRoll(afterVoid, payment.month, '2026-01-05').find(r => r.charge.id === janCharge.id).paid, 0);
    await persistRecord(alice, 'payments', { ...payment, id: randomUUID(), chargeId: janCharge.id, reference: 'Replacement' }, { today: '2026-01-05' });
    await assert.rejects(voidRentCharge(alice, lease.id, payment.month, 'Legacy blocked'), /payments for this charge/);

    // AT-03: Recoverable void regeneration + re-extended lease billing.
    assert.equal((await generateRentCharges(alice, '2026-02')).count, 1);
    const febCharge1 = (await loadPortfolio(alice)).charges.find(c => c.month === '2026-02' && !c.voidedAt);
    await assert.rejects(
      persistRecord(alice, 'leases', { ...lease, end: '2026-01-31' }),
      /outside the lease term/,
    );
    await voidRentCharge(alice, febCharge1.id, 'Mistaken void');
    // Regenerating 2026-02 creates a new active charge while preserving the voided row.
    const regenFeb = await generateRentCharges(alice, '2026-02');
    assert.equal(regenFeb.count, 1);
    const febCharges = regenFeb.state.charges.filter(c => c.leaseId === lease.id && c.month === '2026-02');
    assert.equal(febCharges.length, 2);
    assert.equal(febCharges.filter(c => !c.voidedAt).length, 1);
    assert.equal(febCharges.filter(c => c.voidedAt).length, 1);
    assert.notEqual(febCharges[0].id, febCharges[1].id);
    // Clean up Feb active charge via legacy 4-arg voidRentCharge to verify compatibility.
    await voidRentCharge(alice, lease.id, '2026-02', 'Tenant ended lease');

    // Early endLease + future payment protection + re-extending lease restores billability.
    assert.equal((await generateRentCharges(alice, '2026-03')).count, 1);
    const marchCharge = (await loadPortfolio(alice)).charges.find(c => c.leaseId === lease.id && c.month === '2026-03' && !c.voidedAt);
    const marchPayment = await create(alice, 'payments', {
      chargeId: marchCharge.id,
      date: '2026-03-01',
      amount: lease.rent,
      method: 'Cash',
      reference: 'March',
    }, { today: '2026-03-01' });
    await assert.rejects(endLease(alice, lease.id, '2026-01-31'), /future payments/);
    await assert.rejects(endLease(alice, lease.id, '2028-01-01'), /current lease term/);
    await voidPayment(alice, marchPayment.id, 'Tenant ended lease');
    const ended = await endLease(alice, lease.id, '2026-01-31');
    assert.equal(ended.voided, 1);
    assert.equal(ended.state.leases[0].end, '2026-01-31');
    assert.equal(ended.state.leases[0].version, 2);
    assert.equal(ended.state.charges.find(c => c.id === marchCharge.id).voidedReason, 'Lease ended early');

    // Extend lease back to 2027-12-31 and verify March is billable again (AT-03).
    const extendedState = await persistRecord(alice, 'leases', { ...ended.state.leases[0], end: '2027-12-31' });
    assert.equal(extendedState.leases[0].version, 3);
    const regenMarch = await generateRentCharges(alice, '2026-03');
    assert.equal(regenMarch.count, 1);
    assert.equal(regenMarch.state.charges.filter(c => c.leaseId === lease.id && c.month === '2026-03').length, 2);
    assert.ok(regenMarch.state.charges.some(c => c.id === marchCharge.id && c.voidedReason === 'Lease ended early'));

    // AT-06: Mid-month endLease clamps unpaid move-out charge dueDate & voided-history locks lease unit/tenant.
    const lease2 = await create(alice, 'leases', {
      unitId: unit2.id,
      tenantId: tenant2.id,
      start: '2026-10-01',
      end: '2026-12-31',
      rent: 120000,
      dueDay: 25,
    });
    assert.equal((await generateRentCharges(alice, '2026-11')).count, 2);
    assert.equal((await generateRentCharges(alice, '2026-12')).count, 2);
    const endedMid = await endLease(alice, lease2.id, '2026-11-10');
    assert.equal(endedMid.voided, 1);
    assert.equal(endedMid.clampedDueDate, 1);
    const novLease2Charge = endedMid.state.charges.find(c => c.leaseId === lease2.id && c.month === '2026-11' && !c.voidedAt);
    assert.equal(novLease2Charge.dueDate, '2026-11-10');

    // Void remaining charge on lease2 so lease2 has ONLY voided history -> unitId/tenantId still locked.
    await voidRentCharge(alice, novLease2Charge.id, 'Closing out');
    const latestLease2 = (await loadPortfolio(alice)).leases.find(l => l.id === lease2.id);
    await assert.rejects(
      persistRecord(alice, 'leases', { ...latestLease2, tenantId: tenant.id }),
      /unit and tenant are locked/,
    );

    // Safe deletion of unreferenced vs referenced records.
    await assert.rejects(deleteRecord(alice, 'properties', property.id, property.version), /units/);
    await assert.rejects(deleteRecord(alice, 'units', unit.id, unit.version), /history/);
    await assert.rejects(deleteRecord(alice, 'tenants', tenant.id, tenant.version), /lease history/);
    await assert.rejects(deleteRecord(alice, 'maintenance', reopenedTicket.id, 1), /another session/);
    await deleteRecord(alice, 'maintenance', reopenedTicket.id, reopenedTicket.version);
    assert.equal((await loadPortfolio(alice)).maintenance.length, 0);

    const spareProp = await create(alice, 'properties', { propertyType: 'Apartment complex', name: 'Spare', address: '99 Empty Ln' });
    const spareUnit = await create(alice, 'units', { unitType: 'Apartment', name: 'A', propertyId: spareProp.id });
    const spareTenant = await create(alice, 'tenants', { name: 'Spare Tenant', email: 'spare@example.com', phone: '+1 202 555 0100' });
    await assert.rejects(deleteRecord(alice, 'properties', spareProp.id, spareProp.version), /units/);
    await deleteRecord(alice, 'units', spareUnit.id, spareUnit.version);
    await deleteRecord(alice, 'properties', spareProp.id, spareProp.version);
    await deleteRecord(alice, 'tenants', spareTenant.id, spareTenant.version);
    assert.equal((await loadPortfolio(alice)).properties.some(p => p.id === spareProp.id), false);

    assert.deepEqual(await loadPortfolio(bob), emptyPortfolio());
  } finally {
    await pool.query('delete from "user" where id = any($1::text[])', [userIds]);
  }
});

test('composite indexes exist and support ordered owner-scoped scans (AT-09)', async () => {
  const pool = database();
  const { rows } = await pool.query(`
    select indexname
    from pg_indexes
    where schemaname = 'public' and indexname like 'propertyos_%'
  `);
  const names = new Set(rows.map(row => row.indexname));
  const expected = [
    'propertyos_charges_active_rent',
    'propertyos_properties_owner_created',
    'propertyos_units_owner_created',
    'propertyos_tenants_owner_created',
    'propertyos_leases_owner_created',
    'propertyos_charges_owner_created',
    'propertyos_payments_owner_created',
    'propertyos_maintenance_owner_created',
    'propertyos_charges_owner_month',
    'propertyos_charges_owner_lease_month',
    'propertyos_payments_owner_charge',
    'propertyos_payments_owner_lease_month',
    'propertyos_payments_owner_date',
    'propertyos_maintenance_owner_status_priority',
  ];
  for (const indexName of expected) {
    assert.ok(names.has(indexName), `Missing expected index: ${indexName}`);
  }

  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('set local enable_seqscan = off');
    await client.query('set local enable_bitmapscan = off');
    await client.query('set local enable_sort = off');
    const plan = await client.query(`
      explain (format json)
      select id, "leaseId", month, "dueDate", amount, kind, description, "voidedAt", "voidedReason", created_at
      from propertyos_charges
      where owner_id = $1
      order by created_at, id
    `, ['plan-check-owner']);
    const planText = JSON.stringify(plan.rows[0]['QUERY PLAN']);
    assert.ok(planText.includes('propertyos_charges_owner_created'), `Expected index scan in plan: ${planText}`);
    assert.ok(!planText.includes('"Node Type":"Sort"'), `Expected sort-free index scan in plan: ${planText}`);
    await client.query('rollback');
  } finally {
    client.release();
  }
});

test('scripts/migrate.mjs runs cleanly in Neon Managed Auth mode without BETTER_AUTH_* env vars (AT-02)', async () => {
  const baseUrl = new URL(process.env.DATABASE_URL);
  const tempDb = `propertyos_neon_test_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
  const adminPool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  let created = false;
  try {
    await adminPool.query(`create database "${tempDb}"`);
    created = true;
    const neonDbUrl = new URL(baseUrl);
    neonDbUrl.pathname = `/${tempDb}`;

    const env = { ...process.env };
    delete env.BETTER_AUTH_URL;
    delete env.BETTER_AUTH_SECRET;
    env.DATABASE_URL = neonDbUrl.toString();
    env.PROPERTYOS_AUTH_PROVIDER = 'neon';
    env.NEON_AUTH_BASE_URL = 'https://auth.example.invalid';
    env.NEON_AUTH_COOKIE_SECRET = '01234567890123456789012345678901';

    execFileSync(process.execPath, [fileURLToPath(new URL('./migrate.mjs', import.meta.url))], {
      env,
      stdio: 'pipe',
    });

    const checkPool = new pg.Pool({ connectionString: neonDbUrl.toString() });
    try {
      const migrations = await checkPool.query('select name from propertyos_migrations order by name');
      assert.equal(migrations.rows.length, 9);
      assert.equal(migrations.rows.at(-1).name, '009-property-profiles.sql');
      const userTable = await checkPool.query(`select to_regclass('public."user"') as reg`);
      assert.ok(userTable.rows[0].reg);
    } finally {
      await checkPool.end();
    }
  } finally {
    if (created) {
      await adminPool.query(
        'select pg_terminate_backend(pid) from pg_stat_activity where datname = $1 and pid <> pg_backend_pid()',
        [tempDb],
      ).catch(() => {});
      await adminPool.query(`drop database if exists "${tempDb}"`);
    }
    await adminPool.end();
    await database().end();
  }
});
