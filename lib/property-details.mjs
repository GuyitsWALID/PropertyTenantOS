import { PortfolioError } from '../portfolio.mjs';

export const propertyTypes = [
  'Apartment complex', 'Apartment', 'Penthouse', 'Condominium', 'Single-family house',
  'Townhouse', 'Villa', 'Duplex', 'Triplex', 'Fourplex', 'Residential estate',
  'Mixed-use building', 'Commercial property', 'Other',
];
export const unitTypes = [
  'Apartment', 'Studio', 'Penthouse', 'Loft', 'Condominium', 'House', 'Townhouse',
  'Villa', 'Room', 'Office', 'Retail', 'Storage', 'Parking', 'Other',
];
export const amenityOptions = [
  'Parking', 'Elevator', 'Accessible entrance', 'Security', 'Laundry', 'Gym',
  'Pool', 'Garden', 'Rooftop', 'Bike storage', 'EV charging', 'Concierge',
];
export const maxPhotos = 6;
export const maxPhotoBytes = 400 * 1024;
export const maxNewUnits = 500;

export function unitNames(firstName, count) {
  const name = typeof firstName === 'string' ? firstName.trim() : '';
  if (!name || name.length > 200 || name.includes('\0')) throw new PortfolioError('Enter the first unit name or number.');
  if (!Number.isInteger(count) || count < 1 || count > maxNewUnits) {
    throw new PortfolioError(`Enter a quantity from 1 to ${maxNewUnits}.`);
  }
  if (count === 1) return [name];
  const digits = name.match(/\d+$/)?.[0];
  if (!digits || digits.length > 10) {
    throw new PortfolioError('For a group, end the first unit name with a number, such as A101.');
  }
  const prefix = name.slice(0, -digits.length);
  return Array.from({ length: count }, (_, index) =>
    prefix + String(Number(digits) + index).padStart(digits.length, '0'));
}

export function describeUnit(unit) {
  return [
    unit.unitType,
    unit.bedrooms != null && unit.unitType !== 'Studio' ? `${unit.bedrooms} bed` : '',
    unit.bathrooms != null ? `${unit.bathrooms} bath` : '',
    unit.area != null ? `${unit.area} ${unit.areaUnit}` : '',
    unit.floor && `Floor ${unit.floor}`,
  ].filter(Boolean).join(' · ');
}

export function photoUrl(id) {
  return '/api/property-photos/' + id;
}
