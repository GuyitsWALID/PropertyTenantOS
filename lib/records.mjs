import {
  CHARGE_KINDS,
  MAINTENANCE_CATEGORIES,
  MAINTENANCE_PRIORITIES,
  MAINTENANCE_STATUSES,
  PAYMENT_METHODS,
  PortfolioError,
  validRentMonth,
} from '../portfolio.mjs';
import { amenityOptions, maxNewUnits, propertyTypes, unitNames, unitTypes } from './property-details.mjs';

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
export const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  value.slice(0, 4) !== '0000' && new Date(value + 'T00:00:00Z').toJSON()?.slice(0, 10) === value;

const among = values => value => values.includes(value);

export const versionedCollections = new Set(['properties', 'units', 'tenants', 'leases', 'maintenance']);
export const deletableCollections = new Set(['properties', 'units', 'tenants', 'maintenance']);

export const recordFields = {
  properties: {
    name: 'text', address: 'text', propertyType: among(propertyTypes), description: 'optionalLong',
    yearBuilt: 'year', amenities: 'amenities',
  },
  units: {
    propertyId: 'uuid', name: 'text', unitType: among(unitTypes), bedrooms: 'bedrooms',
    bathrooms: 'bathrooms', area: 'area', areaUnit: among(['ft²', 'm²']), floor: 'optional',
  },
  tenants: { name: 'text', email: 'email', phone: 'optional', alternateName: 'optional', alternatePhone: 'optional', alternateEmail: 'optional' },
  leases: { unitId: 'uuid', tenantId: 'uuid', start: 'date', end: 'date', rent: 'cents', dueDay: 'day', coTenants: 'optionalLong', occupants: 'optionalLong' },
  charges: { leaseId: 'uuid', month: 'month', dueDate: 'date', amount: 'cents', kind: among(CHARGE_KINDS), description: 'optional' },
  payments: { chargeId: 'optionalUuid', leaseId: 'optionalUuid', month: 'optionalMonth', date: 'date', amount: 'cents',
    method: among(PAYMENT_METHODS), reference: 'optional' },
  maintenance: {
    title: 'text',
    unitId: 'uuid',
    priority: among(MAINTENANCE_PRIORITIES),
    status: among(MAINTENANCE_STATUSES),
    assignee: 'optional',
    date: 'date',
    description: 'optionalLong',
    category: 'maintenanceCategory',
    cost: 'optionalCents',
    vendorContact: 'optional',
    resolvedAt: 'optionalDate',
    resolutionNotes: 'optionalLong',
  },
};

const fieldErrors = {
  id: 'Choose a valid record ID.',
  'properties.name': 'Enter a property name (1 to 200 characters).',
  'properties.address': 'Enter a property address (1 to 200 characters).',
  'properties.propertyType': 'Choose a property type.',
  'properties.description': 'Enter a description of up to 2,000 characters.',
  'properties.yearBuilt': 'Enter a valid year up to the current year.',
  'properties.amenities': 'Choose valid property amenities.',
  'units.propertyId': 'Choose a valid property.',
  'units.name': 'Enter a unit name or number (1 to 200 characters).',
  'units.unitType': 'Choose a unit type.',
  'units.bedrooms': 'Enter a whole number of bedrooms from 0 to 100.',
  'units.bathrooms': 'Enter 0 to 100 bathrooms in half-bath increments.',
  'units.area': 'Enter a positive floor area below 100,000,000 with up to two decimal places.',
  'units.areaUnit': 'Choose square feet or square metres.',
  'units.floor': 'Enter a floor of up to 200 characters.',
  'tenants.name': 'Enter a tenant name (1 to 200 characters).',
  'tenants.email': 'Enter a valid email address.',
  'tenants.phone': 'Enter a valid phone number (up to 200 characters).',
  'leases.unitId': 'Choose a valid unit.',
  'leases.tenantId': 'Choose a valid tenant.',
  'leases.start': 'Enter a valid lease start date (YYYY-MM-DD).',
  'leases.end': 'Enter a valid lease end date (YYYY-MM-DD).',
  'leases.rent': 'Enter a monthly rent between $0.01 and $100,000,000.',
  'leases.dueDay': 'Enter a rent due day between 1 and 31.',
  'charges.leaseId': 'Choose a valid lease.',
  'charges.month': 'Choose a valid charge month (YYYY-MM).',
  'charges.dueDate': 'Enter a valid charge due date (YYYY-MM-DD).',
  'charges.amount': 'Enter a charge amount between $0.01 and $100,000,000.',
  'charges.kind': 'Choose a valid charge type.',
  'charges.description': 'Enter a charge description of up to 200 characters.',
  'payments.chargeId': 'Choose a valid charge.',
  'payments.leaseId': 'Choose a valid lease.',
  'payments.month': 'Choose a valid rent month (YYYY-MM).',
  'payments.date': 'Enter a valid payment date (YYYY-MM-DD).',
  'payments.amount': 'Enter a payment amount between $0.01 and $100,000,000.',
  'payments.method': 'Choose a valid payment method.',
  'payments.reference': 'Enter a payment reference of up to 200 characters.',
  'maintenance.title': 'Enter a work order title (1 to 200 characters).',
  'maintenance.unitId': 'Choose a valid unit.',
  'maintenance.priority': 'Choose a valid priority.',
  'maintenance.status': 'Choose a valid work order status.',
  'maintenance.assignee': 'Enter an assignee of up to 200 characters.',
  'maintenance.date': 'Enter a valid work order date (YYYY-MM-DD).',
  'maintenance.description': 'Enter a work order description of up to 2,000 characters.',
  'maintenance.category': 'Choose a valid maintenance category.',
  'maintenance.cost': 'Enter a repair cost between $0.00 and $100,000,000.',
  'maintenance.vendorContact': 'Enter vendor contact details of up to 200 characters.',
  'maintenance.resolvedAt': 'Enter a valid resolution date (YYYY-MM-DD).',
  'maintenance.resolutionNotes': 'Enter resolution notes of up to 2,000 characters.',
};

function fieldError(collection, field) {
  return fieldErrors[`${collection}.${field}`] ?? fieldErrors[field] ?? `Invalid value for ${field}.`;
}

function parseField(collection, field, rule, raw) {
  const err = () => new PortfolioError(fieldError(collection, field));

  if (rule === 'amenities') {
    if (raw === undefined) return [];
    if (!Array.isArray(raw) || raw.length > amenityOptions.length ||
        raw.some(value => !amenityOptions.includes(value))) throw err();
    return [...new Set(raw)];
  }
  if (['year', 'bedrooms', 'bathrooms', 'area'].includes(rule)) {
    if (raw == null || raw === '') return null;
    if (!Number.isFinite(raw)) throw err();
    if (rule === 'year' && (!Number.isInteger(raw) || raw < 1 || raw > new Date().getFullYear())) throw err();
    if (rule === 'bedrooms' && (!Number.isInteger(raw) || raw < 0 || raw > 100)) throw err();
    if (rule === 'bathrooms' && (!Number.isInteger(raw * 2) || raw < 0 || raw > 100)) throw err();
    if (rule === 'area' && (raw <= 0 || raw >= 100_000_000 || Number(raw.toFixed(2)) !== raw)) throw err();
    return raw;
  }
  if (rule === 'day') {
    if (!Number.isInteger(raw) || raw < 1 || raw > 31) throw err();
    return raw;
  }
  if (rule === 'cents') {
    if (!Number.isSafeInteger(raw) || raw <= 0 || raw > 10_000_000_000) throw err();
    return raw;
  }
  if (rule === 'optionalCents') {
    if (raw === undefined || raw === null || raw === '') return null;
    if (!Number.isSafeInteger(raw) || raw < 0 || raw > 10_000_000_000) throw err();
    return raw;
  }
  if (rule === 'optionalDate') {
    if (raw === undefined || raw === null || raw === '') return null;
    const clean = typeof raw === 'string' ? raw.trim() : raw;
    if (!isDate(clean)) throw err();
    return clean;
  }
  if (rule === 'optionalUuid') {
    if (raw === undefined || raw === null || raw === '') return null;
    const clean = typeof raw === 'string' ? raw.trim() : raw;
    if (!isUuid(clean)) throw err();
    return clean.toLowerCase();
  }
  if (rule === 'optionalMonth') {
    if (raw === undefined || raw === null || raw === '') return null;
    const clean = typeof raw === 'string' ? raw.trim() : raw;
    if (!validRentMonth(clean)) throw err();
    return clean;
  }
  if (rule === 'maintenanceCategory') {
    const clean = raw === undefined || raw === null || raw === '' ? 'General'
      : (typeof raw === 'string' ? raw.trim() : raw);
    if (typeof clean !== 'string' || !MAINTENANCE_CATEGORIES.includes(clean)) throw err();
    return clean;
  }
  if (rule === 'optional' || rule === 'optionalLong') {
    const maxLen = rule === 'optionalLong' ? 2000 : 200;
    const clean = raw === undefined || raw === null ? '' : (typeof raw === 'string' ? raw.trim() : null);
    if (typeof clean !== 'string' || clean.length > maxLen || clean.includes('\0')) throw err();
    return clean;
  }

  const clean = typeof raw === 'string' ? raw.trim() : raw;
  if (typeof clean !== 'string' || clean === '' || clean.length > 200 || clean.includes('\0')) throw err();
  if (rule === 'text') return clean;
  if (rule === 'uuid') {
    if (!isUuid(clean)) throw err();
    return clean.toLowerCase();
  }
  if (rule === 'email') {
    if (!email.test(clean)) throw err();
    return clean;
  }
  if (rule === 'date') {
    if (!isDate(clean)) throw err();
    return clean;
  }
  if (rule === 'month') {
    if (!validRentMonth(clean)) throw err();
    return clean;
  }
  if (typeof rule === 'function') {
    if (!rule(clean)) throw err();
    return clean;
  }
  throw err();
}

export function parseRecord(collection, value) {
  if (typeof collection !== 'string' || !Object.hasOwn(recordFields, collection) || !value || typeof value !== 'object') {
    throw new PortfolioError('Choose a valid record type.');
  }
  const parsed = {};
  for (const [field, rule] of Object.entries({ id: 'uuid', ...recordFields[collection] })) {
    const raw = field === 'areaUnit' ? value[field] ?? 'ft²' : value[field];
    parsed[field] = parseField(collection, field, rule, raw);
  }
  if (collection === 'units' && parsed.unitType === 'Studio') {
    if (parsed.bedrooms) throw new PortfolioError('A studio has no separate bedrooms.');
    parsed.bedrooms = 0;
  }
  if (collection === 'tenants') {
    const { alternateName, alternatePhone, alternateEmail } = parsed;
    if (alternateEmail && !email.test(alternateEmail)) {
      throw new PortfolioError('Enter a valid alternate contact email.');
    }
    if ((alternateName || alternatePhone || alternateEmail) && (!alternateName || !(alternatePhone || alternateEmail))) {
      throw new PortfolioError('Enter the alternate contact’s name and at least one way to reach them.');
    }
  }
  if (collection === 'payments' && !parsed.chargeId) {
    if (!parsed.leaseId) throw new PortfolioError(fieldError('payments', 'leaseId'));
    if (!parsed.month) throw new PortfolioError(fieldError('payments', 'month'));
  }
  return parsed;
}

export function expandUnitGroups(propertyId, groups = []) {
  if (!Array.isArray(groups) || groups.length > maxNewUnits) throw new PortfolioError('Check the unit groups.');
  const units = [];
  const names = new Set();
  for (const group of groups) {
    const labels = unitNames(group?.name, group?.count);
    if (units.length + labels.length > maxNewUnits) {
      throw new PortfolioError(`Add up to ${maxNewUnits} units at a time.`);
    }
    for (const name of labels) {
      if (names.has(name.toLowerCase())) throw new PortfolioError(`Duplicate unit name: ${name}.`);
      names.add(name.toLowerCase());
      units.push(parseRecord('units', { ...group, propertyId, name, id: crypto.randomUUID() }));
    }
  }
  return units;
}

export function parseVersion(value) {
  if (value === undefined || value === null) return null;
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new PortfolioError('Invalid record version. Reload and try again.');
  }
  return value;
}

export function parseDeleteId(collection, id) {
  if (typeof collection !== 'string' || !deletableCollections.has(collection)) {
    throw new PortfolioError('This record type cannot be deleted.');
  }
  const cleanId = typeof id === 'string' ? id.trim() : '';
  if (!isUuid(cleanId)) throw new PortfolioError('Choose a valid record to delete.');
  return { collection, id: cleanId.toLowerCase() };
}
