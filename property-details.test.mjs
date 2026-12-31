import test from 'node:test';
import assert from 'node:assert/strict';
import { expandUnitGroups, parseRecord } from './lib/records.mjs';
import { preparePhotos } from './lib/property-photos.mjs';
import { maxNewUnits, maxPhotos, unitNames } from './lib/property-details.mjs';

const id = crypto.randomUUID();

test('property profiles reject unknown types, fabricated amenities and invalid years', () => {
  const property = { id, name: 'Park', address: '12 Park Lane', propertyType: 'Residential estate' };
  assert.throws(() => parseRecord('properties', { ...property, propertyType: 'Unknown' }), /property type/);
  assert.throws(() => parseRecord('properties', { ...property, amenities: ['Fake'] }), /amenities/);
  assert.throws(() => parseRecord('properties', { ...property, yearBuilt: 9999 }), /year/);
});

test('unit batches keep prefixes, leading zeroes, studios and fractional measurements', () => {
  assert.deepEqual(unitNames('B-009', 3), ['B-009', 'B-010', 'B-011']);
  assert.deepEqual(unitNames('Penthouse', 1), ['Penthouse']);
  assert.throws(() => unitNames('B', 2), /number/);
  const group = { count: 2, name: 'A1', unitType: 'Studio', bathrooms: 1.5, area: 50.25 };
  const units = expandUnitGroups(id, [group]);
  assert.equal(units[0].bedrooms, 0);
  assert.equal(units[1].area, 50.25);
  assert.notEqual(units[0].id, units[1].id);
  assert.throws(() => expandUnitGroups(id, [group, { ...group, name: 'a2' }]), /Duplicate/);
  for (const invalid of [{ count: 1.5 }, { count: maxNewUnits + 1 }, { bedrooms: 1 },
    { area: -1 }, { area: 1.234 }, { bathrooms: 0.4 }, { areaUnit: 'acres' }]) {
    assert.throws(() => expandUnitGroups(id, [{ ...group, ...invalid }]));
  }
});

test('property uploads reject invalid files or excessive photo counts', async () => {
  await assert.rejects(preparePhotos([new Blob(['invalid'], { type: 'image/jpeg' })]), /read a property photo/);
  await assert.rejects(preparePhotos(Array(maxPhotos + 1).fill(id)), /up to/);
});
