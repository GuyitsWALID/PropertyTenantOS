import { database } from './auth.mjs';
import { preparePhotos, syncPhotos } from './property-photos.mjs';
import {
  expandUnitGroups,
  isDate,
  isUuid,
  parseDeleteId,
  parseRecord,
  parseVersion,
  parseVoidReason,
  recordFields,
  versionedCollections,
} from './records.mjs';
import {
  deleteBlockReason,
  localDate,
  missingRentCharges,
  PortfolioError,
  saveRecord,
  validRentMonth,
} from '../portfolio.mjs';

const tables = Object.fromEntries(Object.entries(recordFields).map(([collection, fields]) => [
  collection, ['"id"', ...Object.keys(fields).map(field => '"' + field + '"')],
]));

const portfolioTables = Object.fromEntries(Object.entries(tables).map(([collection, columns]) => [
  collection,
  versionedCollections.has(collection)
    ? [...columns, '"version"']
    : [...columns, '"voidedAt"', '"voidedReason"'],
]));
portfolioTables.properties.push(`ARRAY(
  SELECT photo.id FROM propertyos_photos photo
  WHERE photo.owner_id = $1 AND photo."propertyId" = propertyos_properties.id
  ORDER BY photo.position
) AS "photoIds"`);

const loadQuery = 'select jsonb_build_object(' + Object.entries(portfolioTables).map(([collection, columns]) =>
  "'" + collection + "', (select coalesce(jsonb_agg(to_jsonb(r) - 'created_at' order by created_at, id), '[]'::jsonb) " +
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
  ), { requireOrganization: false });
}

async function withPortfolioOwner(ownerId, update, { requireOrganization = true } = {}) {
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
    if (requireOrganization) {
      const org = await connection.query('select 1 from propertyos_organizations where owner_id = $1', [ownerId]);
      if (!org.rowCount) throw new PortfolioError('Create your organization before managing the portfolio.');
    }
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

export async function persistRecord(ownerId, collection, input, { today = localDate() } = {}) {
  const record = parseRecord(collection, input);
  const expectedVersion = versionedCollections.has(collection) ? parseVersion(input?.version) : null;
  const newUnits = collection === 'properties' ? expandUnitGroups(record.id, input.unitGroups) : [];
  const photos = collection === 'properties' ? await preparePhotos(input.photos) : null;
  return withPortfolioOwner(ownerId, async connection => {
    const state = await loadPortfolio(ownerId, connection);
    const original = state[collection].find(item => item.id === record.id);
    if (collection === 'tenants' && !record.phone && (!original || original.phone)) {
      throw new PortfolioError('Enter the tenant’s phone number.');
    }

    if (collection === 'payments') {
      if (original) {
        const expected = {
          ...record,
          chargeId: record.chargeId ?? original.chargeId,
          leaseId: record.leaseId ?? original.leaseId,
          month: record.month ?? original.month,
        };
        if (Object.keys(expected).some(key => expected[key] !== original[key])) {
          throw new PortfolioError('This payment has already been recorded.');
        }
        return state;
      }
      if (record.chargeId) {
        const charge = state.charges.find(item => item.id === record.chargeId && !item.voidedAt);
        if (!charge) {
          throw new PortfolioError('Choose an existing charge and enter a positive payment up to its remaining balance.');
        }
        if ((charge.kind ?? 'Rent') === 'Credit') {
          throw new PortfolioError('Payments cannot be recorded against a credit entry.');
        }
        if ((record.leaseId && record.leaseId !== charge.leaseId) || (record.month && record.month !== charge.month)) {
          throw new PortfolioError('Payment lease and month must match the selected charge.');
        }
        record.leaseId = charge.leaseId;
        record.month = charge.month;
      } else {
        const candidates = state.charges.filter(item =>
          !item.voidedAt && (item.kind ?? 'Rent') !== 'Credit' &&
          item.leaseId === record.leaseId && item.month === record.month);
        const charge = candidates.find(item => (item.kind ?? 'Rent') === 'Rent')
          ?? (candidates.length === 1 ? candidates[0] : null);
        if (!charge) {
          throw new PortfolioError('Choose an existing charge and enter a positive payment up to its remaining balance.');
        }
        record.chargeId = charge.id;
      }
    }

    if (collection === 'charges' && original) {
      if (Object.keys(record).some(key => record[key] !== original[key])) {
        throw new PortfolioError('This charge already exists.');
      }
      return state;
    }

    if (versionedCollections.has(collection)) {
      if (expectedVersion !== (original?.version ?? null)) {
        throw new PortfolioError('This record was updated in another session. Reload and try again.');
      }
    }

    const next = saveRecord(state, collection, record, { today });
    const stored = next[collection].find(item => item.id === record.id);
    const columns = tables[collection];

    if (!original) {
      const values = [ownerId, ...columns.map(column => stored[column.slice(1, -1)])];
      await connection.query(
        'insert into propertyos_' + collection + ' (owner_id, ' + columns.join(', ') + ') values (' +
        values.map((_, index) => '$' + (index + 1)).join(', ') + ')',
        values,
      );
    } else {
      const updateColumns = columns.slice(1);
      const values = [ownerId, stored.id, ...updateColumns.map(column => stored[column.slice(1, -1)]), expectedVersion];
      const versionParam = '$' + values.length;
      const { rowCount } = await connection.query(
        'update propertyos_' + collection + ' set ' +
        updateColumns.map((column, index) => column + ' = $' + (index + 3)).join(', ') +
        ', version = version + 1 where owner_id = $1 and id = $2 and version = ' + versionParam,
        values,
      );
      if (rowCount !== 1) {
        throw new PortfolioError('This record was updated in another session. Reload and try again.');
      }
    }

    if (newUnits.length) {
      try {
        await connection.query(`
          INSERT INTO propertyos_units (owner_id, id, "propertyId", name, "unitType", bedrooms, bathrooms, area, "areaUnit", floor)
          SELECT $1, id, $2, name, "unitType", bedrooms, bathrooms, area, "areaUnit", floor
          FROM jsonb_to_recordset($3::jsonb) AS u(id uuid, name text, "unitType" text, bedrooms int,
            bathrooms numeric, area numeric, "areaUnit" text, floor text)
        `, [ownerId, record.id, JSON.stringify(newUnits)]);
      } catch (error) {
        if (error.constraint === 'propertyos_units_name') {
          throw new PortfolioError('One of those unit names is already in use. Check the starting numbers.');
        }
        throw error;
      }
    }
    if (photos) await syncPhotos(connection, ownerId, record.id, original?.photoIds ?? [], photos);
    return loadPortfolio(ownerId, connection);
  });
}

export async function deleteRecord(ownerId, collection, id, expectedVersion) {
  const target = parseDeleteId(collection, id);
  const version = parseVersion(expectedVersion);
  return withPortfolioOwner(ownerId, async connection => {
    const state = await loadPortfolio(ownerId, connection);
    const original = state[target.collection].find(item => item.id === target.id);
    if (!original) throw new PortfolioError('This record does not exist.');
    if (version !== null && version !== original.version) {
      throw new PortfolioError('This record was updated in another session. Reload and try again.');
    }
    const reason = deleteBlockReason(state, target.collection, target.id);
    if (reason) throw new PortfolioError(reason);

    const query = version !== null
      ? 'delete from propertyos_' + target.collection + ' where owner_id = $1 and id = $2 and version = $3'
      : 'delete from propertyos_' + target.collection + ' where owner_id = $1 and id = $2';
    const params = version !== null ? [ownerId, target.id, version] : [ownerId, target.id];
    const { rowCount } = await connection.query(query, params);
    if (rowCount !== 1) {
      throw new PortfolioError('This record was updated in another session. Reload and try again.');
    }
    return loadPortfolio(ownerId, connection);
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

export async function voidRentCharge(ownerId, chargeIdOrLeaseId, monthOrReason, maybeReason) {
  const legacy = maybeReason !== undefined;
  let lookup;
  let reason;
  if (legacy) {
    if (!isUuid(chargeIdOrLeaseId) || !validRentMonth(monthOrReason)) {
      throw new PortfolioError('Choose a valid rent charge.');
    }
    lookup = { leaseId: chargeIdOrLeaseId.toLowerCase(), month: monthOrReason };
    reason = parseVoidReason(maybeReason);
  } else {
    if (!isUuid(chargeIdOrLeaseId)) throw new PortfolioError('Choose a valid rent charge.');
    lookup = { chargeId: chargeIdOrLeaseId.toLowerCase() };
    reason = parseVoidReason(monthOrReason);
  }

  return withPortfolioOwner(ownerId, async connection => {
    const state = await loadPortfolio(ownerId, connection);
    const charge = legacy
      ? (state.charges.find(item =>
          item.leaseId === lookup.leaseId && item.month === lookup.month && !item.voidedAt && (item.kind ?? 'Rent') === 'Rent')
        ?? state.charges.find(item => item.leaseId === lookup.leaseId && item.month === lookup.month))
      : state.charges.find(item => item.id === lookup.chargeId);
    if (!charge) throw new PortfolioError('This rent charge does not exist.');
    if (charge.voidedAt) return state;
    if (state.payments.some(payment => payment.chargeId === charge.id && !payment.voidedAt)) {
      throw new PortfolioError('Void the payments for this charge first.');
    }
    await connection.query(
      'update propertyos_charges set "voidedAt" = now(), "voidedReason" = $3 where owner_id = $1 and id = $2 and "voidedAt" is null',
      [ownerId, charge.id, reason],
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
    if (end < lease.start || end > lease.end) {
      throw new PortfolioError('Choose an end date within the current lease term.');
    }
    const month = end.slice(0, 7);
    const future = state.charges.filter(charge => charge.leaseId === id && !charge.voidedAt && charge.month > month);
    const futureIds = new Set(future.map(charge => charge.id));
    if (state.payments.some(payment => !payment.voidedAt && futureIds.has(payment.chargeId))) {
      throw new PortfolioError('Void the future payments before ending this lease.');
    }
    const unpaidMoveOutCharges = state.charges.filter(charge =>
      charge.leaseId === id && !charge.voidedAt && charge.month === month && charge.dueDate > end &&
      !state.payments.some(payment => !payment.voidedAt && payment.chargeId === charge.id));

    if (end === lease.end && !unpaidMoveOutCharges.length) {
      return { state, voided: 0, clampedDueDate: 0 };
    }

    saveRecord({
      ...state,
      charges: state.charges.map(charge => futureIds.has(charge.id)
        ? { ...charge, voidedAt: 'pending' }
        : charge),
    }, 'leases', { ...lease, end });

    const { rowCount: voided } = await connection.query(
      'update propertyos_charges set "voidedAt" = now(), "voidedReason" = \'Lease ended early\' where owner_id = $1 and "leaseId" = $2 and "voidedAt" is null and month > $3',
      [ownerId, id, month],
    );
    const { rowCount: clampedDueDate } = await connection.query(
      `update propertyos_charges c
       set "dueDate" = $4
       where c.owner_id = $1
         and c."leaseId" = $2
         and c."voidedAt" is null
         and c.month = $3
         and c."dueDate" > $4
         and not exists (
           select 1 from propertyos_payments p
           where p.owner_id = c.owner_id and p."chargeId" = c.id and p."voidedAt" is null
         )`,
      [ownerId, id, month, end],
    );
    await connection.query(
      'update propertyos_leases set "end" = $3, version = version + 1 where owner_id = $1 and id = $2',
      [ownerId, id, end],
    );
    return { state: await loadPortfolio(ownerId, connection), voided, clampedDueDate };
  });
}

export async function generateRentCharges(ownerId, month) {
  return withPortfolioOwner(ownerId, async connection => {
    const state = await loadPortfolio(ownerId, connection);
    const missing = missingRentCharges(state, month);
    if (!missing.length) return { state, count: 0 };
    const { rowCount } = await connection.query(
      `insert into propertyos_charges (owner_id, "leaseId", month, "dueDate", amount, kind, description)
       select $1, "leaseId", month, "dueDate", amount, 'Rent', ''
       from jsonb_to_recordset($2::jsonb) as charge("leaseId" uuid, month text, "dueDate" date, amount bigint)
       on conflict (owner_id, "leaseId", month) where "voidedAt" is null and kind = 'Rent' do nothing`,
      [ownerId, JSON.stringify(missing)],
    );
    return { state: await loadPortfolio(ownerId, connection), count: rowCount };
  });
}
