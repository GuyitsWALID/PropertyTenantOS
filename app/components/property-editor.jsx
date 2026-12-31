'use client';

import { useEffect, useRef, useState } from 'react';
import { amenityOptions, maxNewUnits, propertyTypes, unitNames } from '../../lib/property-details.mjs';
import { ModalDialog } from './dialogs.jsx';
import { PhotoPicker } from './property-photos.jsx';
import { UnitFields, unitDetails } from './unit-fields.jsx';

const steps = ['Property', 'Units', 'Photos & review'];
const singleTypes = {
  'Single-family house': 'House', Villa: 'Villa', Townhouse: 'Townhouse',
  Apartment: 'Apartment', Condominium: 'Condominium', Penthouse: 'Penthouse',
};

function initialGroup(propertyType) {
  const home = singleTypes[propertyType];
  return {
    name: home ? 'Entire home' : '1',
    count: { Duplex: 2, Triplex: 3, Fourplex: 4 }[propertyType] ?? 1,
    unitType: home ?? (propertyType === 'Commercial property' ? 'Office' : 'Apartment'),
  };
}

function range(group) {
  const names = unitNames(group.name, Number(group.count));
  return names.length === 1 ? names[0] : `${names[0]} – ${names.at(-1)}`;
}

function UnitGroup({ group, index, update, remove }) {
  let preview;
  try {
    preview = range(group);
  } catch (error) {
    preview = error.message;
  }
  return (
    <fieldset className="unit-group">
      <legend>Layout {index + 1}</legend>
      <div className="layout-heading">
        <strong>{preview}</strong>
        <button type="button" className="text-link danger" aria-label={`Remove layout ${index + 1}`} onClick={remove}>Remove</button>
      </div>
      <div className="field-row">
        <label>Number of units
          <input type="number" min="1" max={maxNewUnits} value={group.count} required
            onChange={event => update({ count: event.target.value })} />
        </label>
        <label>{Number(group.count) > 1 ? 'First unit name or number' : 'Unit name or number'}
          <input value={group.name} maxLength={200} required onChange={event => update({ name: event.target.value })} />
        </label>
      </div>
      <UnitFields value={group} update={update} />
    </fieldset>
  );
}

export function PropertyEditor({ record, units, onSave, onSavingChange, onClose }) {
  const [step, setStep] = useState(0);
  const [details, setDetails] = useState({
    name: record?.name ?? '', address: record?.address ?? '', propertyType: record?.propertyType ?? '',
    description: record?.description ?? '', amenities: record?.amenities ?? [], yearBuilt: record?.yearBuilt ?? '',
  });
  const [groups, setGroups] = useState(record ? [] : null);
  const layouts = groups ?? [initialGroup(details.propertyType)];
  const [photos, setPhotos] = useState(record?.photoIds ?? []);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const form = useRef(null);
  const id = useRef(record?.id);
  const count = layouts.reduce((total, group) => total + Number(group.count), units.length);
  const unitCount = `${count} ${count === 1 ? 'unit' : 'units'}`;

  useEffect(() => {
    form.current.closest('.dialog-body').scrollTop = 0;
    if (step === 0) form.current.elements.namedItem('name').focus();
    else form.current.querySelector('h3').focus({ preventScroll: true });
  }, [step]);

  function input(field) {
    return {
      name: field, value: details[field],
      onChange: event => setDetails({ ...details, [field]: event.target.value }),
    };
  }

  function checkLayouts() {
    const seen = new Set(units.map(unit => unit.name.toLowerCase()));
    if (count - units.length > maxNewUnits) throw new Error(`Add up to ${maxNewUnits} units at a time.`);
    for (const group of layouts) {
      for (const name of unitNames(group.name, Number(group.count))) {
        if (seen.has(name.toLowerCase())) throw new Error(`Unit “${name}” already exists. Choose a different starting number.`);
        seen.add(name.toLowerCase());
      }
    }
  }

  async function submit(event, requestClose) {
    event.preventDefault();
    if (busy || saving) return;
    setError('');
    try {
      if (step === 0) {
        if (!details.name.trim() || !details.address.trim()) throw new Error('Enter a property name and address.');
        setStep(1);
        return;
      }
      if (step === 1) {
        checkLayouts();
        setStep(2);
        return;
      }
      setSaving(true);
      onSavingChange(true);
      id.current ??= crypto.randomUUID();
      await onSave('properties', {
        ...details,
        id: id.current, version: record?.version, photos,
        yearBuilt: details.yearBuilt ? Number(details.yearBuilt) : null,
        unitGroups: layouts.map(group => ({ name: group.name, count: Number(group.count), ...unitDetails(group) })),
      });
      requestClose(true);
    } catch (failure) {
      setError(failure.message || 'Could not save this property. Try again.');
    } finally {
      setSaving(false);
      onSavingChange(false);
    }
  }

  function addGroup() {
    const last = layouts.at(-1);
    let name = String(count + 1);
    if (last) {
      try {
        name = unitNames(last.name, Number(last.count) + 1).at(-1);
      } catch { /* A single home can have a non-numeric name. */ }
    }
    setGroups([...layouts, { count: 1, name, unitType: 'Apartment' }]);
    requestAnimationFrame(() => form.current?.querySelector('.unit-group:last-of-type input')?.focus());
  }

  return (
    <ModalDialog title={record ? 'Edit property' : 'Add property'} saving={saving || busy}
      onClose={onClose} labelledBy="property-title" className="property-editor">
      {({ requestClose }) => (
        <form ref={form} onSubmit={event => submit(event, requestClose)}>
          <ol className="property-steps" aria-label="Property setup">
            {steps.map((title, i) => <li key={title} aria-current={step === i ? 'step' : undefined}
              className={i <= step ? 'reached' : ''}>{title}</li>)}
          </ol>
          <fieldset className="fields profile-fields" disabled={saving}>
            {step === 0 && (
              <>
                <label>Property name
                  <input {...input('name')} required maxLength={200} placeholder="e.g. Cedar Heights" />
                </label>
                <label>Address
                  <input {...input('address')} required maxLength={200} placeholder="Street, city, region and postal code" />
                </label>
                <div className="profile-type">
                  <label>Property type
                    <select {...input('propertyType')} required>
                      <option value="">Choose a property type</option>
                      {propertyTypes.map(type => <option key={type}>{type}</option>)}
                    </select>
                  </label>
                  <label>Year built (optional)
                    <input type="number" {...input('yearBuilt')} min="1" max={new Date().getFullYear()} placeholder="YYYY" />
                  </label>
                </div>
                <label>Description (optional)
                  <textarea {...input('description')} rows={3} maxLength={2000} placeholder="Building features, layout and surroundings" />
                </label>
                <fieldset className="profile-amenities">
                  <legend>Shared amenities (optional)</legend>
                  {amenityOptions.map(option => (
                    <label key={option}>
                      <input type="checkbox" checked={details.amenities.includes(option)}
                        onChange={event => setDetails({ ...details, amenities: event.target.checked
                          ? [...details.amenities, option] : details.amenities.filter(item => item !== option) })} />
                      {option}
                    </label>
                  ))}
                </fieldset>
              </>
            )}
            {step === 1 && (
              <>
                <div>
                  <h3 tabIndex={-1}>Rentable units</h3>
                  <p className="profile-hint">
                    {units.length > 0 && `${units.length} existing units saved. Edit individual units from Properties. `}
                    Group units with the same layout. For example, three starting at A101 create A101, A102 and A103.
                  </p>
                  <p className="profile-hint">Floor, room counts and area are optional.</p>
                </div>
                {layouts.map((group, index) => (
                  <UnitGroup key={index} group={group} index={index}
                    update={patch => setGroups(layouts.map((item, i) => i === index ? { ...item, ...patch } : item))}
                    remove={() => setGroups(layouts.filter((_, i) => i !== index))} />
                ))}
                <div className="layout-heading">
                  <button type="button" className="text-link" onClick={addGroup}>
                    {layouts.length ? '+ Add another layout' : '+ Add units'}
                  </button>
                  {layouts.length > 0 && !units.length && (
                    <button type="button" className="text-link" onClick={() => setGroups([])}>Add units later</button>
                  )}
                </div>
                {count === 0 && <p className="profile-hint">You can add units from Properties before creating a lease.</p>}
              </>
            )}
            {step === 2 && (
              <>
                <div className="property-review">
                  <h3 tabIndex={-1}>{details.name}</h3>
                  <p>{details.address}</p>
                  <strong>{details.propertyType} · {unitCount}</strong>
                  {layouts.map((group, i) => <div key={i}>{range(group)} · {group.count} × {group.unitType}</div>)}
                </div>
                <PhotoPicker {...{ photos, setPhotos, busy, setBusy, setError }} />
              </>
            )}
          </fieldset>
          <div className="property-bottom">
            {error && <p className="error" role="alert">{error}</p>}
            <div className="dialog-footer">
              <button type="button" className="button secondary" disabled={busy || saving}
                onClick={() => { setError(''); if (step === 0) requestClose(); else setStep(step - 1); }}>
                {step === 0 ? 'Cancel' : 'Back'}
              </button>
              {step === 1 && <span aria-live="polite">{unitCount}</span>}
              <button className="button primary" disabled={busy || saving}>
                {saving ? 'Saving…' : step === 0 ? 'Continue to units' : step === 1 ? 'Review' : record ? 'Save changes' : 'Save property'}
              </button>
            </div>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
