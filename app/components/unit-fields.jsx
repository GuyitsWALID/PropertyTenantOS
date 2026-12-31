'use client';

import { unitTypes } from '../../lib/property-details.mjs';

export function unitDetails(values) {
  const number = value => value == null || value === '' ? null : Number(value);
  return {
    unitType: values.unitType,
    bedrooms: values.unitType === 'Studio' ? 0 : number(values.bedrooms),
    bathrooms: number(values.bathrooms),
    area: number(values.area),
    areaUnit: values.areaUnit ?? 'ft²',
    floor: values.floor ?? '',
  };
}

export function UnitFields({ value, update }) {
  function input(field) {
    return { value: value[field] ?? '', onChange: event => update({ [field]: event.target.value }) };
  }
  const studio = value.unitType === 'Studio';
  return (
    <div className="unit-fields">
      <label>Unit type
        <select {...input('unitType')} required>
          <option value="">Choose type</option>
          {unitTypes.map(type => <option key={type}>{type}</option>)}
        </select>
      </label>
      <label>Floor
        <input {...input('floor')} maxLength={200} placeholder="e.g. Ground" />
      </label>
      <label>Bedrooms
        <input {...input('bedrooms')} type="number" min="0" max="100" disabled={studio}
          value={studio ? 0 : value.bedrooms ?? ''} />
      </label>
      <label>Bathrooms
        <input {...input('bathrooms')} type="number" min="0" max="100" step="0.5" />
      </label>
      <label>Floor area
        <input {...input('area')} type="number" min="0.01" max="99999999.99" step="0.01" />
      </label>
      <label>Area unit
        <select {...input('areaUnit')} value={value.areaUnit ?? 'ft²'}>
          <option>ft²</option>
          <option>m²</option>
        </select>
      </label>
    </div>
  );
}
