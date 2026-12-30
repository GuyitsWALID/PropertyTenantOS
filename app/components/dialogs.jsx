'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDays,
  CHARGE_KINDS,
  deleteBlockReason,
  formatMoney,
  missingRentCharges,
  monthOffset,
  MAINTENANCE_CATEGORIES,
  MAINTENANCE_PRIORITIES,
  MAINTENANCE_STATUSES,
  PAYMENT_METHODS,
  rentRoll,
  validRentMonth,
} from '../../portfolio.mjs';
import { CloseIcon } from './icons.jsx';

const MONTH_OPTIONS = [
  ['01', 'January'],
  ['02', 'February'],
  ['03', 'March'],
  ['04', 'April'],
  ['05', 'May'],
  ['06', 'June'],
  ['07', 'July'],
  ['08', 'August'],
  ['09', 'September'],
  ['10', 'October'],
  ['11', 'November'],
  ['12', 'December'],
];

export function formatDate(iso) {
  if (!iso || typeof iso !== 'string') return '—';
  const clean = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return iso;
  return new Date(clean + 'T12:00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatMonth(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '';
  return new Date(ym + '-01T12:00:00Z').toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatShortMonth(ym) {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '';
  return new Date(ym + '-01T12:00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function centsToInput(cents) {
  return cents !== undefined && cents !== null && Number.isFinite(cents)
    ? (cents / 100).toFixed(2)
    : '';
}

function parseUsdInput(value, { allowZero = false } = {}) {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return NaN;
  const cents = Math.round(num * 100);
  if (allowZero ? cents < 0 : cents <= 0) return NaN;
  if (cents > 10_000_000_000) return NaN;
  return cents;
}

function yearChoices(baseYear, state) {
  const years = new Set([baseYear - 1, baseYear, baseYear + 1, baseYear + 2]);
  for (const lease of state.leases) {
    if (lease.start) years.add(Number(lease.start.slice(0, 4)));
    if (lease.end) years.add(Number(lease.end.slice(0, 4)));
  }
  for (const charge of state.charges) {
    if (charge.month) years.add(Number(charge.month.slice(0, 4)));
  }
  return [...years].filter(y => Number.isInteger(y) && y >= 2000 && y <= 2100).sort((a, b) => a - b);
}

function ModalDialog({ title, subtitle, saving, onClose, labelledBy, className = '', children }) {
  const dialogRef = useRef(null);
  const bodyRef = useRef(null);
  const closingRef = useRef(false);
  const rafRef = useRef(0);
  const progressRef = useRef(0);

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function applyProgress(p) {
    progressRef.current = p;
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.style.setProperty('--modal-progress', p.toFixed(3));
    if (prefersReducedMotion()) {
      dialog.style.opacity = String(p);
      dialog.style.transform = 'none';
      dialog.style.filter = 'none';
      return;
    }
    const scale = 0.965 + 0.035 * p;
    const lift = (1 - p) * 8;
    const blur = Math.max(0, (1 - p) * 3.5);
    dialog.style.opacity = p.toFixed(3);
    dialog.style.transform = `translate3d(0, ${lift.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    dialog.style.filter = blur > 0.08 ? `blur(${blur.toFixed(2)}px)` : 'none';
  }

  function animateModal(target, { response = 0.24, onComplete } = {}) {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (prefersReducedMotion()) {
      applyProgress(target);
      onComplete?.();
      return;
    }
    // Critically damped spring (dampingRatio = 1.0) for calm, zero-overshoot modal materialization.
    const omega = (2 * Math.PI) / response;
    const stiffness = omega * omega;
    const damping = 2 * omega;
    let pos = progressRef.current;
    let vel = 0;
    let last = performance.now();

    function tick(now) {
      const elapsed = Math.min(0.032, Math.max(0.001, (now - last) / 1000));
      last = now;
      const steps = Math.max(1, Math.ceil(elapsed / 0.008));
      const dt = elapsed / steps;
      for (let i = 0; i < steps; i++) {
        const force = -stiffness * (pos - target) - damping * vel;
        vel += force * dt;
        pos += vel * dt;
      }
      const clamped = Math.max(0, Math.min(1, pos));
      applyProgress(clamped);
      if (Math.abs(target - pos) < 0.008 && Math.abs(vel) < 0.08) {
        applyProgress(target);
        rafRef.current = 0;
        onComplete?.();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    }

    rafRef.current = requestAnimationFrame(tick);
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    closingRef.current = false;
    if (!dialog.open) dialog.showModal();
    applyProgress(prefersReducedMotion() ? 1 : 0);
    animateModal(1, { response: 0.25 });

    const firstControl = bodyRef.current?.querySelector(
      'input:not([type="hidden"]):not(:disabled), select:not(:disabled), textarea:not(:disabled)',
    );
    if (firstControl) firstControl.focus();
    else dialog.focus();

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  function requestClose(force = false) {
    if ((!force && saving) || closingRef.current) return;
    closingRef.current = true;
    animateModal(0, {
      response: 0.15,
      onComplete: () => {
        dialogRef.current?.close();
      },
    });
  }

  return (
    <dialog
      ref={dialogRef}
      className={className ? `modal-dialog ${className}` : 'modal-dialog'}
      onClose={onClose}
      onCancel={event => {
        event.preventDefault();
        if (!saving) requestClose();
      }}
      onClick={event => {
        if (event.target === dialogRef.current && !saving) requestClose();
      }}
      aria-labelledby={labelledBy}
      tabIndex={-1}
    >
      <div className="dialog-header">
        <div className="dialog-title-group">
          <h2 id={labelledBy}>{title}</h2>
          {subtitle && <small className="dialog-subtitle">{subtitle}</small>}
        </div>
        <button
          type="button"
          className="close"
          aria-label="Close dialog"
          disabled={saving}
          onClick={requestClose}
        >
          <CloseIcon />
        </button>
      </div>
      <div ref={bodyRef} className="dialog-body">
        {children({ requestClose })}
      </div>
    </dialog>
  );
}

const editorTitles = {
  properties: ['property', 'Add property'],
  units: ['unit', 'Add unit'],
  tenants: ['tenant', 'Add tenant'],
  leases: ['lease', 'Add lease'],
  payments: ['payment', 'Record payment'],
  maintenance: ['work order', 'New work order'],
};

export function RecordEditorDialog({
  editor,
  state,
  today,
  unitName,
  tenantName,
  onSave,
  onDeleteRequest,
  onSavingChange,
  onClose,
}) {
  const { collection, record } = editor;
  const frozenMonth = editor.month ?? record?.month ?? today.slice(0, 7);
  const submissionId = useRef(record?.id ?? null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Payment charge choices are frozen against the month bound when the dialog opened (F-01 / AT-01).
  const payableRows = useMemo(() => {
    if (collection !== 'payments') return [];
    const monthRows = rentRoll(state, frozenMonth, today).filter(row => !row.isCredit && row.balance > 0);
    if (record?.chargeId && !monthRows.some(row => row.charge.id === record.chargeId)) {
      const target = rentRoll(state, null, today).find(
        row => row.charge.id === record.chargeId && !row.isCredit && row.balance > 0,
      );
      if (target) return [target, ...monthRows];
    }
    return monthRows;
  }, [collection, state, frozenMonth, today, record?.chargeId]);

  const initialChargeId = useMemo(() => {
    if (collection !== 'payments') return '';
    if (record?.chargeId && payableRows.some(row => row.charge.id === record.chargeId)) return record.chargeId;
    if (record?.leaseId) {
      const match = payableRows.find(row => row.charge.leaseId === record.leaseId);
      if (match) return match.charge.id;
    }
    return payableRows[0]?.charge.id ?? '';
  }, [collection, payableRows, record?.chargeId, record?.leaseId]);

  const initialSelectedRow = payableRows.find(row => row.charge.id === initialChargeId) ?? null;

  const [selectedChargeId, setSelectedChargeId] = useState(initialChargeId);
  const [amountText, setAmountText] = useState(() => {
    if (collection === 'payments') {
      const initialCents = record?.amount ?? initialSelectedRow?.balance;
      return centsToInput(initialCents);
    }
    if (collection === 'leases') return centsToInput(record?.rent);
    if (collection === 'maintenance') return centsToInput(record?.cost);
    return '';
  });
  const [leaseStart, setLeaseStart] = useState(record?.start ?? today);
  const [leaseEnd, setLeaseEnd] = useState(record?.end ?? '');
  const [rentDueDay, setRentDueDay] = useState(String(record?.dueDay ?? 1));
  const previewRent = Math.round(Number(amountText) * 100);
  const previewDueDay = Number(rentDueDay);
  const rentPreview = collection === 'leases' && /^\d{4}-\d{2}-\d{2}$/.test(leaseStart) &&
    validRentMonth(leaseStart.slice(0, 7)) && /^\d{4}-\d{2}-\d{2}$/.test(leaseEnd) && leaseEnd >= leaseStart &&
    Number.isInteger(previewDueDay) && previewDueDay >= 1 && previewDueDay <= 31 &&
    previewRent > 0 && previewRent <= 10_000_000_000
    ? [leaseStart.slice(0, 7), monthOffset(leaseStart, 1)].filter(validRentMonth).flatMap(month =>
        missingRentCharges({
          charges: [],
          leases: [{ id: record?.id, start: leaseStart, end: leaseEnd, rent: previewRent, dueDay: previewDueDay }],
        }, month))
    : [];
  const [amountTouched, setAmountTouched] = useState(false);
  const [maintStatus, setMaintStatus] = useState(record?.status ?? 'Open');

  // Lock detection for editing leases with history (F-08).
  const leaseLocks = useMemo(() => {
    if (collection !== 'leases' || !record?.id) return { hasHistory: false, hasActivePayments: false };
    const hasActivePayments = state.payments.some(p => p.leaseId === record.id && !p.voidedAt);
    const hasHistory =
      hasActivePayments ||
      state.charges.some(c => c.leaseId === record.id) ||
      state.payments.some(p => p.leaseId === record.id);
    return { hasHistory, hasActivePayments };
  }, [collection, record?.id, state.charges, state.payments]);

  const canDelete = Boolean(
    record?.id &&
      onDeleteRequest &&
      ['properties', 'units', 'tenants', 'maintenance'].includes(collection) &&
      deleteBlockReason(state, collection, record.id) === null,
  );

  function handleChargeChange(nextChargeId) {
    setSelectedChargeId(nextChargeId);
    const nextRow = payableRows.find(row => row.charge.id === nextChargeId);
    if (nextRow && !amountTouched) {
      setAmountText(centsToInput(nextRow.balance));
    }
  }

  async function submit(event, requestClose) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const getText = key => String(form.get(key) ?? '').trim();

    let payload;
    if (collection === 'properties') {
      const name = getText('name');
      const address = getText('address');
      if (!name) return setError('Property name is required.');
      if (!address) return setError('Address is required.');
      payload = { name, address };
    } else if (collection === 'units') {
      const propertyId = getText('propertyId');
      const name = getText('name');
      if (!propertyId) return setError('Choose a property.');
      if (!name) return setError('Unit name or number is required.');
      payload = { propertyId, name };
    } else if (collection === 'tenants') {
      const name = getText('name');
      const email = getText('email');
      const phone = getText('phone');
      if (!name) return setError('Full name is required.');
      if (!email) return setError('Email is required.');
      payload = { name, email, phone, alternateName: getText('alternateName'), alternatePhone: getText('alternatePhone'), alternateEmail: getText('alternateEmail') };
    } else if (collection === 'leases') {
      const unitId = leaseLocks.hasHistory ? record.unitId : getText('unitId');
      const tenantId = leaseLocks.hasHistory ? record.tenantId : getText('tenantId');
      const start = leaseLocks.hasActivePayments ? record.start : getText('start');
      const end = getText('end');
      const rent = leaseLocks.hasActivePayments ? record.rent : parseUsdInput(amountText);
      const dueDay = Number(getText('dueDay'));
      if (!unitId) return setError('Choose a unit.');
      if (!tenantId) return setError('Choose a tenant.');
      if (!start) return setError('Start date is required.');
      if (!end) return setError('End date is required.');
      if (!Number.isSafeInteger(rent) || rent <= 0) return setError('Enter a valid monthly rent.');
      if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) return setError('Enter a due day from 1 to 31.');
      payload = { unitId, tenantId, start, end, rent, dueDay, coTenants: getText('coTenants'), occupants: getText('occupants') };
    } else if (collection === 'payments') {
      const row = payableRows.find(item => item.charge.id === selectedChargeId);
      if (!row) return setError('Choose an open charge to pay.');
      const date = getText('date');
      const amount = parseUsdInput(amountText);
      const method = getText('method');
      const reference = getText('reference');
      if (!date) return setError('Payment date is required.');
      if (date > addDays(today, 1)) return setError('Manual payment dates cannot be in the future.');
      if (!Number.isSafeInteger(amount) || amount <= 0) return setError('Enter a valid payment amount.');
      if (amount > row.balance) {
        return setError(`Payment cannot exceed the remaining balance of ${formatMoney(row.balance)}.`);
      }
      payload = {
        chargeId: row.charge.id,
        leaseId: row.charge.leaseId,
        month: row.charge.month,
        date,
        amount,
        method,
        reference,
      };
    } else if (collection === 'maintenance') {
      const title = getText('title');
      const unitId = getText('unitId');
      const category = getText('category');
      const priority = getText('priority');
      const status = getText('status');
      const date = getText('date') || record?.date || today;
      const assignee = getText('assignee');
      const vendorContact = getText('vendorContact');
      const description = getText('description');
      const resolutionNotes = getText('resolutionNotes');
      const resolvedAtRaw = status === 'Resolved' ? (getText('resolvedAt') || record?.resolvedAt || today) : null;
      const cost = amountText.trim() === '' ? null : parseUsdInput(amountText, { allowZero: true });
      if (!title) return setError('Work order title is required.');
      if (!unitId) return setError('Choose a unit.');
      if (Number.isNaN(cost)) return setError('Enter a valid repair cost of $0.00 or more.');
      payload = {
        title,
        unitId,
        category,
        priority,
        status,
        date,
        assignee,
        vendorContact,
        description,
        cost,
        resolvedAt: resolvedAtRaw,
        resolutionNotes,
      };
    }

    submissionId.current ??= crypto.randomUUID();
    const recordToSave = {
      ...payload,
      id: submissionId.current,
      ...(record?.version != null ? { version: record.version } : {}),
    };

    setError('');
    setSaving(true);
    onSavingChange?.(true);
    try {
      await onSave(collection, recordToSave);
      requestClose(true);
    } catch (failure) {
      setError(failure.message || 'Could not save this record.');
    } finally {
      setSaving(false);
      onSavingChange?.(false);
    }
  }

  const activePaymentRow = payableRows.find(row => row.charge.id === selectedChargeId) ?? null;
  const dialogSubtitle =
    collection === 'payments'
      ? `Applying to ${formatMonth(activePaymentRow?.charge.month ?? frozenMonth)}`
      : undefined;

  return (
    <ModalDialog
      title={record?.id ? 'Edit ' + editorTitles[collection][0] : editorTitles[collection][1]}
      subtitle={dialogSubtitle}
      saving={saving}
      onClose={onClose}
      labelledBy="record-editor-title"
      className={collection === 'maintenance' ? 'modal-wide' : ''}
    >
      {({ requestClose }) => (
        <form onSubmit={event => submit(event, requestClose)}>
          <div className="fields">
            {collection === 'properties' && (
              <>
                <div className="field">
                  <label htmlFor="prop-name">Property name</label>
                  <input id="prop-name" name="name" defaultValue={record?.name ?? ''} maxLength={200} required />
                </div>
                <div className="field">
                  <label htmlFor="prop-address">Address</label>
                  <input id="prop-address" name="address" defaultValue={record?.address ?? ''} maxLength={200} required />
                </div>
              </>
            )}

            {collection === 'units' && (
              <>
                <div className="field">
                  <label htmlFor="unit-property">Property</label>
                  <select
                    id="unit-property"
                    name="propertyId"
                    defaultValue={record?.propertyId ?? (state.properties.length === 1 ? state.properties[0].id : '')}
                    required
                  >
                    {!(record?.propertyId || state.properties.length === 1) && (
                      <option value="">Choose property</option>
                    )}
                    {state.properties.map(property => (
                      <option key={property.id} value={property.id}>{property.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="unit-name">Unit name or number</label>
                  <input id="unit-name" name="name" defaultValue={record?.name ?? ''} maxLength={200} required />
                </div>
              </>
            )}

            {collection === 'tenants' && (
              <>
                <div className="field">
                  <label htmlFor="tenant-name">Full name</label>
                  <input id="tenant-name" name="name" defaultValue={record?.name ?? ''} maxLength={200} required />
                </div>
                <div className="field">
                  <label htmlFor="tenant-email">Email</label>
                  <input id="tenant-email" name="email" type="email" defaultValue={record?.email ?? ''} maxLength={200} required />
                </div>
                <div className="field">
                  <label htmlFor="tenant-phone">Phone{record && !record.phone ? " (missing from existing record)" : ""}</label>
                  <input id="tenant-phone" name="phone" type="tel" defaultValue={record?.phone ?? ''} maxLength={200} required={!record || !!record.phone} />
                </div>
                <div className="field">
                  <label htmlFor="alternate-name">Alternate contact name (optional)</label>
                  <p>Someone to reach if the tenant is unavailable. Recording their details gives them no authority to act for the tenant.</p>
                  <input id="alternate-name" name="alternateName" defaultValue={record?.alternateName ?? ''} maxLength={200} />
                </div>
                <div className="field">
                  <label htmlFor="alternate-phone">Alternate contact phone</label>
                  <input id="alternate-phone" name="alternatePhone" type="tel" defaultValue={record?.alternatePhone ?? ''} maxLength={200} />
                </div>
                <div className="field">
                  <label htmlFor="alternate-email">Alternate contact email</label>
                  <input id="alternate-email" name="alternateEmail" type="email" defaultValue={record?.alternateEmail ?? ''} maxLength={200} />
                </div>
              </>
            )}

            {collection === 'leases' && (
              <>
                {leaseLocks.hasHistory && (
                  <p className="callout info">
                    {leaseLocks.hasActivePayments
                      ? 'This lease has active payments. Unit, tenant, start date, and monthly rent are locked to protect ledger integrity.'
                      : 'This lease has charge or payment history. Unit and tenant are locked to preserve the audit trail.'}
                  </p>
                )}
                <div className="field">
                  <label htmlFor="lease-unit">Unit</label>
                  <select
                    id="lease-unit"
                    name="unitId"
                    defaultValue={record?.unitId ?? (state.units.length === 1 ? state.units[0].id : '')}
                    disabled={leaseLocks.hasHistory}
                    required
                  >
                    {!(record?.unitId || state.units.length === 1) && <option value="">Choose unit</option>}
                    {state.units.map(unit => (
                      <option key={unit.id} value={unit.id}>{unitName(unit.id)}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="lease-tenant">Primary tenant for rent</label>
                  <select
                    id="lease-tenant"
                    name="tenantId"
                    defaultValue={record?.tenantId ?? (state.tenants.length === 1 ? state.tenants[0].id : '')}
                    disabled={leaseLocks.hasHistory}
                    required
                  >
                    {!(record?.tenantId || state.tenants.length === 1) && <option value="">Choose tenant</option>}
                    {state.tenants.map(tenant => (
                      <option key={tenant.id} value={tenant.id}>{tenant.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="lease-co-tenants">Other lease signers (optional)</label>
                  <textarea id="lease-co-tenants" name="coTenants" defaultValue={record?.coTenants ?? ''} maxLength={2000} placeholder="One full name per line" />
                </div>
                <div className="field">
                  <label htmlFor="lease-occupants">Other occupants (optional)</label>
                  <textarea id="lease-occupants" name="occupants" defaultValue={record?.occupants ?? ''} maxLength={2000} placeholder="One full name per line" />
                </div>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor="lease-start">Lease start date</label>
                    <input
                      id="lease-start"
                      name="start"
                      type="date"
                      value={leaseStart}
                      onChange={event => setLeaseStart(event.target.value)}
                      disabled={leaseLocks.hasActivePayments}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="lease-end">Lease end date</label>
                    <input id="lease-end" name="end" type="date" value={leaseEnd} onChange={event => setLeaseEnd(event.target.value)} required />
                  </div>
                </div>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor="lease-rent">Monthly rent (USD)</label>
                    <input
                      id="lease-rent"
                      name="rent"
                      type="number"
                      min="0.01"
                      step="0.01"
                      max="100000000"
                      value={amountText}
                      onChange={event => setAmountText(event.target.value)}
                      disabled={leaseLocks.hasActivePayments}
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="lease-due-day">Monthly rent due day</label>
                    <input
                      id="lease-due-day"
                      name="dueDay"
                      type="number"
                      min={1}
                      max={31}
                      step={1}
                      value={rentDueDay}
                      onChange={event => setRentDueDay(event.target.value)}
                      aria-describedby="lease-billing-help"
                      required
                    />
                  </div>
                </div>
                <p id="lease-billing-help" className="callout info">
                  The lease start date is when the tenancy begins. The monthly rent due day is the day of the month rent is normally due.
                  If that day doesn’t exist in a month, rent is due on the last day of the month.
                  Generated charges stay within the lease dates and use the full monthly rent, including partial months.
                </p>
                {rentPreview.length > 0 && (
                  <div className="callout info">
                    <strong>Scheduled rent preview</strong>
                    <ul>{rentPreview.map(charge => (
                      <li key={charge.month}>{formatMoney(charge.amount)} due {charge.dueDate}</li>
                    ))}</ul>
                    {record?.id && <p>Previously issued charges keep their amounts and due dates.</p>}
                  </div>
                )}
              </>
            )}

            {collection === 'payments' && (
              <>
                {payableRows.length === 0 ? (
                  <p className="callout warn">
                    No open charges remain for {formatMonth(frozenMonth)}. Generate charges or add a charge first.
                  </p>
                ) : (
                  <>
                    <div className="field">
                      <label htmlFor="payment-charge">Charge</label>
                      <select
                        id="payment-charge"
                        name="chargeId"
                        value={selectedChargeId}
                        onChange={event => handleChargeChange(event.target.value)}
                        required
                      >
                        {payableRows.map(row => {
                          const kind = row.charge.kind ?? 'Rent';
                          const periodSuffix = row.charge.month !== frozenMonth
                            ? ` (${formatShortMonth(row.charge.month)})`
                            : '';
                          return (
                            <option key={row.charge.id} value={row.charge.id}>
                              {`${tenantName(row.lease?.tenantId)} · ${unitName(row.lease?.unitId)} · ${kind}${periodSuffix} · ${formatMoney(row.balance)} due`}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div className="field-row">
                      <div className="field">
                        <label htmlFor="payment-date">Payment date</label>
                        <input
                          id="payment-date"
                          name="date"
                          type="date"
                          defaultValue={today}
                          max={addDays(today, 1)}
                          required
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="payment-amount">Amount (USD)</label>
                        <input
                          id="payment-amount"
                          name="amount"
                          type="number"
                          min="0.01"
                          step="0.01"
                          max={activePaymentRow ? (activePaymentRow.balance / 100).toFixed(2) : '100000000'}
                          value={amountText}
                          onChange={event => {
                            setAmountTouched(true);
                            setAmountText(event.target.value);
                          }}
                          required
                        />
                      </div>
                    </div>
                    <div className="field-row">
                      <div className="field">
                        <label htmlFor="payment-method">Method</label>
                        <select id="payment-method" name="method" defaultValue={record?.method ?? 'Bank transfer'} required>
                          {PAYMENT_METHODS.map(method => (
                            <option key={method} value={method}>{method}</option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <label htmlFor="payment-reference">Reference (optional)</label>
                        <input
                          id="payment-reference"
                          name="reference"
                          defaultValue={record?.reference ?? ''}
                          placeholder="Check #, ACH trace, note"
                          maxLength={200}
                        />
                      </div>
                    </div>
                  </>
                )}
              </>
            )}

            {collection === 'maintenance' && (
              <>
                <div className="field">
                  <label htmlFor="maint-title">Work order title</label>
                  <input id="maint-title" name="title" defaultValue={record?.title ?? ''} maxLength={200} required />
                </div>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor="maint-unit">Unit</label>
                    <select
                      id="maint-unit"
                      name="unitId"
                      defaultValue={record?.unitId ?? (state.units.length === 1 ? state.units[0].id : '')}
                      required
                    >
                      {!(record?.unitId || state.units.length === 1) && <option value="">Choose unit</option>}
                      {state.units.map(unit => (
                        <option key={unit.id} value={unit.id}>{unitName(unit.id)}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="maint-category">Category</label>
                    <select id="maint-category" name="category" defaultValue={record?.category ?? 'General'} required>
                      {MAINTENANCE_CATEGORIES.map(category => (
                        <option key={category} value={category}>{category}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor="maint-priority">Priority</label>
                    <select id="maint-priority" name="priority" defaultValue={record?.priority ?? 'Normal'} required>
                      {MAINTENANCE_PRIORITIES.map(priority => (
                        <option key={priority} value={priority}>{priority}</option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="maint-status">Status</label>
                    <select
                      id="maint-status"
                      name="status"
                      value={maintStatus}
                      onChange={event => setMaintStatus(event.target.value)}
                      required
                    >
                      {MAINTENANCE_STATUSES.map(status => (
                        <option key={status} value={status}>{status}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor="maint-date">Date reported</label>
                    <input id="maint-date" name="date" type="date" defaultValue={record?.date ?? today} required />
                  </div>
                  <div className="field">
                    <label htmlFor="maint-cost">Repair cost (USD, optional)</label>
                    <input
                      id="maint-cost"
                      name="cost"
                      type="number"
                      min="0"
                      step="0.01"
                      max="100000000"
                      placeholder="0.00"
                      value={amountText}
                      onChange={event => setAmountText(event.target.value)}
                    />
                  </div>
                </div>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor="maint-assignee">Assignee (optional)</label>
                    <input id="maint-assignee" name="assignee" defaultValue={record?.assignee ?? ''} maxLength={200} />
                  </div>
                  <div className="field">
                    <label htmlFor="maint-vendor">Vendor contact (optional)</label>
                    <input
                      id="maint-vendor"
                      name="vendorContact"
                      defaultValue={record?.vendorContact ?? ''}
                      placeholder="Name, phone, or email"
                      maxLength={200}
                    />
                  </div>
                </div>
                <div className="field">
                  <label htmlFor="maint-description">Description (optional)</label>
                  <textarea
                    id="maint-description"
                    name="description"
                    rows={3}
                    defaultValue={record?.description ?? ''}
                    placeholder="Issue details, location, access notes"
                    maxLength={2000}
                  />
                </div>
                {maintStatus === 'Resolved' && (
                  <div className="field">
                    <label htmlFor="maint-resolved-at">Resolved date</label>
                    <input
                      id="maint-resolved-at"
                      name="resolvedAt"
                      type="date"
                      defaultValue={record?.resolvedAt ?? today}
                    />
                  </div>
                )}
                <div className="field">
                  <label htmlFor="maint-resolution-notes">Resolution notes (optional)</label>
                  <textarea
                    id="maint-resolution-notes"
                    name="resolutionNotes"
                    rows={2}
                    defaultValue={record?.resolutionNotes ?? ''}
                    placeholder="Parts replaced, invoice reference, completion summary"
                    maxLength={2000}
                  />
                </div>
              </>
            )}
          </div>

          {error && <p className="error" role="alert">{error}</p>}
          <div className="dialog-footer">
            {canDelete && (
              <button
                type="button"
                className="button danger-outline footer-left"
                disabled={saving}
                onClick={() => onDeleteRequest(collection, record)}
              >
                Delete
              </button>
            )}
            <button type="button" className="button secondary" disabled={saving} onClick={requestClose}>
              Cancel
            </button>
            <button
              className="button primary"
              disabled={saving || (collection === 'payments' && payableRows.length === 0)}
            >
              {saving ? 'Saving…' : collection === 'payments' ? 'Record payment' : 'Save'}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

export function AddChargeDialog({
  state,
  initialMonth,
  initialLeaseId,
  today,
  unitName,
  tenantName,
  onSave,
  onSavingChange,
  onClose,
}) {
  const submissionId = useRef(null);
  const defaultLeaseId = initialLeaseId || (state.leases.length === 1 ? state.leases[0].id : '');
  const [leaseId, setLeaseId] = useState(defaultLeaseId);
  const [kind, setKind] = useState('Late fee');
  const [chargeMonth, setChargeMonth] = useState(initialMonth || today.slice(0, 7));
  const [dueDate, setDueDate] = useState(() => {
    const m = initialMonth || today.slice(0, 7);
    return today.startsWith(m) ? today : `${m}-01`;
  });
  const [amountText, setAmountText] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [selectedYear, selectedMon] = chargeMonth.split('-');
  const years = useMemo(() => yearChoices(Number(today.slice(0, 4)), state), [today, state]);

  function updateChargeMonth(nextMonth) {
    setChargeMonth(nextMonth);
    setDueDate(prev => (prev.startsWith(nextMonth) ? prev : `${nextMonth}-01`));
  }

  async function submit(event, requestClose) {
    event.preventDefault();
    if (!leaseId) return setError('Choose a lease.');
    const amount = parseUsdInput(amountText);
    if (!Number.isSafeInteger(amount) || amount <= 0) return setError('Enter a valid amount greater than $0.00.');
    if (!dueDate) return setError('Due date is required.');

    submissionId.current ??= crypto.randomUUID();
    setError('');
    setSaving(true);
    onSavingChange?.(true);
    try {
      await onSave('charges', {
        id: submissionId.current,
        leaseId,
        month: chargeMonth,
        dueDate,
        amount,
        kind,
        description: description.trim(),
      });
      requestClose(true);
    } catch (failure) {
      setError(failure.message || 'Could not add this charge.');
    } finally {
      setSaving(false);
      onSavingChange?.(false);
    }
  }

  return (
    <ModalDialog
      title={kind === 'Credit' ? 'Add lease credit' : 'Add lease charge'}
      subtitle={`Billing period ${formatMonth(chargeMonth)}`}
      saving={saving}
      onClose={onClose}
      labelledBy="add-charge-title"
    >
      {({ requestClose }) => (
        <form onSubmit={event => submit(event, requestClose)}>
          <div className="fields">
            <div className="field">
              <label htmlFor="charge-lease">Lease</label>
              <select
                id="charge-lease"
                name="leaseId"
                value={leaseId}
                onChange={event => setLeaseId(event.target.value)}
                required
              >
                {!defaultLeaseId && <option value="">Choose lease</option>}
                {state.leases.map(lease => (
                  <option key={lease.id} value={lease.id}>
                    {`${tenantName(lease.tenantId)} · ${unitName(lease.unitId)} (${lease.start.slice(0, 7)} to ${lease.end.slice(0, 7)})`}
                  </option>
                ))}
              </select>
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="charge-kind">Type</label>
                <select id="charge-kind" name="kind" value={kind} onChange={event => setKind(event.target.value)} required>
                  {CHARGE_KINDS.map(item => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="charge-amount">Amount (USD)</label>
                <input
                  id="charge-amount"
                  name="amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  max="100000000"
                  placeholder="0.00"
                  value={amountText}
                  onChange={event => setAmountText(event.target.value)}
                  required
                />
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="charge-month-select">Rent month</label>
                <div className="inline-select-pair">
                  <select
                    id="charge-month-select"
                    aria-label="Charge month"
                    value={selectedMon}
                    onChange={event => updateChargeMonth(`${selectedYear}-${event.target.value}`)}
                  >
                    {MONTH_OPTIONS.map(([val, label]) => (
                      <option key={val} value={val}>{label}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Charge year"
                    value={selectedYear}
                    onChange={event => updateChargeMonth(`${event.target.value}-${selectedMon}`)}
                  >
                    {years.map(year => (
                      <option key={year} value={String(year)}>{year}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label htmlFor="charge-due-date">{kind === 'Credit' ? 'Effective date' : 'Due date'}</label>
                <input
                  id="charge-due-date"
                  name="dueDate"
                  type="date"
                  value={dueDate}
                  onChange={event => setDueDate(event.target.value)}
                  required
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="charge-description">Description (optional)</label>
              <input
                id="charge-description"
                name="description"
                value={description}
                onChange={event => setDescription(event.target.value)}
                placeholder={
                  kind === 'Credit'
                    ? 'e.g. Goodwill concession or utility reimbursement'
                    : kind === 'Late fee'
                      ? 'e.g. 5 days past due'
                      : 'Optional line item note'
                }
                maxLength={200}
              />
            </div>
            {kind === 'Credit' && (
              <p className="callout info">
                Credits reduce this lease&apos;s balance for the selected billing month and appear on tenant statements.
              </p>
            )}
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="dialog-footer">
            <button type="button" className="button secondary" disabled={saving} onClick={requestClose}>Cancel</button>
            <button className="button primary" disabled={saving}>
              {saving ? 'Adding…' : kind === 'Credit' ? 'Add credit' : 'Add charge'}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

const VOID_PAYMENT_PRESETS = ['Duplicate entry', 'Wrong amount', 'Returned check', 'Wrong lease'];

export function VoidPaymentDialog({ payment, lease, unitName, tenantName, onVoidPayment, onSavingChange, onClose }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event, requestClose) {
    event.preventDefault();
    const clean = reason.trim();
    if (clean.length < 3 || clean.length > 200) {
      setError('Enter a void reason of 3 to 200 characters.');
      return;
    }
    setError('');
    setSaving(true);
    onSavingChange?.(true);
    try {
      await onVoidPayment(payment.id, clean);
      requestClose(true);
    } catch (failure) {
      setError(failure.message || 'Could not void this payment.');
    } finally {
      setSaving(false);
      onSavingChange?.(false);
    }
  }

  return (
    <ModalDialog
      title="Void payment"
      subtitle={`${formatMoney(payment.amount)} received ${formatDate(payment.date)}`}
      saving={saving}
      onClose={onClose}
      labelledBy="void-payment-title"
    >
      {({ requestClose }) => (
        <form onSubmit={event => submit(event, requestClose)}>
          <div className="fields">
            <div className="summary-strip">
              <div><span>Tenant</span><strong>{tenantName(lease?.tenantId)}</strong></div>
              <div><span>Unit</span><strong>{unitName(lease?.unitId)}</strong></div>
              <div><span>Applied to</span><strong>{formatMonth(payment.month)}</strong></div>
              <div><span>Method</span><strong>{payment.method}</strong></div>
            </div>
            <p className="callout warn">
              Voiding restores {formatMoney(payment.amount)} to the {formatMonth(payment.month)} balance. The voided entry remains visible in the audit trail.
            </p>
            <div className="field">
              <label htmlFor="void-payment-reason">Void reason</label>
              <input
                id="void-payment-reason"
                name="reason"
                value={reason}
                onChange={event => {
                  setReason(event.target.value);
                  if (error) setError('');
                }}
                placeholder="Explain why this payment is being voided"
                minLength={3}
                maxLength={200}
                required
              />
              <div className="chip-row">
                {VOID_PAYMENT_PRESETS.map(preset => (
                  <button
                    key={preset}
                    type="button"
                    className="chip-btn"
                    onClick={() => {
                      setReason(preset);
                      setError('');
                    }}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="dialog-footer">
            <button type="button" className="button secondary" disabled={saving} onClick={requestClose}>Cancel</button>
            <button className="button danger" disabled={saving}>{saving ? 'Voiding…' : 'Void payment'}</button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

const VOID_CHARGE_PRESETS = ['Mistaken billing', 'Tenant moved out', 'Fee waived'];

export function VoidChargeDialog({
  charge,
  lease,
  state,
  unitName,
  tenantName,
  onVoidCharge,
  onVoidBlockingPayment,
  onSavingChange,
  onClose,
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const blockingPayments = useMemo(
    () =>
      state.payments.filter(
        payment =>
          !payment.voidedAt &&
          (payment.chargeId
            ? payment.chargeId === charge.id
            : payment.leaseId === charge.leaseId && payment.month === charge.month),
      ),
    [state.payments, charge.id, charge.leaseId, charge.month],
  );
  const blockingTotal = blockingPayments.reduce((sum, item) => sum + item.amount, 0);

  async function submit(event, requestClose) {
    event.preventDefault();
    if (blockingPayments.length > 0) {
      setError('Void the active payments listed above before voiding this charge.');
      return;
    }
    const clean = reason.trim();
    if (clean.length < 3 || clean.length > 200) {
      setError('Enter a void reason of 3 to 200 characters.');
      return;
    }
    setError('');
    setSaving(true);
    onSavingChange?.(true);
    try {
      await onVoidCharge(charge.id, clean);
      requestClose(true);
    } catch (failure) {
      setError(failure.message || 'Could not void this charge.');
    } finally {
      setSaving(false);
      onSavingChange?.(false);
    }
  }

  return (
    <ModalDialog
      title={`Void ${(charge.kind ?? 'Rent').toLowerCase()} charge`}
      subtitle={`${formatMonth(charge.month)} · ${formatMoney(charge.amount)}`}
      saving={saving}
      onClose={onClose}
      labelledBy="void-charge-title"
    >
      {({ requestClose }) => (
        <form onSubmit={event => submit(event, requestClose)}>
          <div className="fields">
            <div className="summary-strip">
              <div><span>Tenant</span><strong>{tenantName(lease?.tenantId)}</strong></div>
              <div><span>Unit</span><strong>{unitName(lease?.unitId)}</strong></div>
              <div><span>Type</span><strong>{charge.kind ?? 'Rent'}</strong></div>
              <div><span>Due date</span><strong>{formatDate(charge.dueDate)}</strong></div>
            </div>

            {blockingPayments.length > 0 ? (
              <div className="callout danger-box" role="alert">
                <p>
                  <strong>Void active payments first.</strong> This charge has {blockingPayments.length}{' '}
                  active {blockingPayments.length === 1 ? 'payment' : 'payments'} totaling{' '}
                  {formatMoney(blockingTotal)}. Void {blockingPayments.length === 1 ? 'it' : 'them'} to unlock voiding this charge.
                </p>
                <ul className="blocking-list">
                  {blockingPayments.map(payment => (
                    <li key={payment.id}>
                      <span>
                        <strong>{formatMoney(payment.amount)}</strong> · {formatDate(payment.date)} · {payment.method}
                        {payment.reference ? ` (${payment.reference})` : ''}
                      </span>
                      <button
                        type="button"
                        className="button secondary compact"
                        onClick={() => onVoidBlockingPayment(payment, charge)}
                      >
                        Void payment first
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <>
                <p className="callout info">
                  Voiding removes this charge from balances while keeping an immutable audit row.
                  {(charge.kind ?? 'Rent') === 'Rent' && ' You can regenerate this month’s base rent charge later if needed.'}
                </p>
                <div className="field">
                  <label htmlFor="void-charge-reason">Void reason</label>
                  <input
                    id="void-charge-reason"
                    name="reason"
                    value={reason}
                    onChange={event => {
                      setReason(event.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Explain why this charge is being voided"
                    minLength={3}
                    maxLength={200}
                    required
                  />
                  <div className="chip-row">
                    {VOID_CHARGE_PRESETS.map(preset => (
                      <button
                        key={preset}
                        type="button"
                        className="chip-btn"
                        onClick={() => {
                          setReason(preset);
                          setError('');
                        }}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="dialog-footer">
            <button type="button" className="button secondary" disabled={saving} onClick={requestClose}>Cancel</button>
            <button className="button danger" disabled={saving || blockingPayments.length > 0}>
              {saving ? 'Voiding…' : 'Void charge'}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

export function EndLeaseDialog({
  lease,
  state,
  today,
  unitName,
  tenantName,
  onEndLease,
  onVoidBlockingPayment,
  onSavingChange,
  onClose,
}) {
  const defaultEnd = today < lease.start ? lease.start : today > lease.end ? lease.end : today;
  const [endDate, setEndDate] = useState(defaultEnd);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const preview = useMemo(() => {
    if (!endDate || endDate < lease.start || endDate > lease.end) {
      return { valid: false, futureCharges: [], blockingPayments: [], clampedCharges: [], moveOutCharges: [] };
    }
    const endMonth = endDate.slice(0, 7);
    const futureCharges = state.charges.filter(
      charge => charge.leaseId === lease.id && !charge.voidedAt && charge.month > endMonth,
    );
    const futureIds = new Set(futureCharges.map(c => c.id));
    const blockingPayments = state.payments.filter(p => !p.voidedAt && futureIds.has(p.chargeId));
    const moveOutCharges = state.charges.filter(
      charge => charge.leaseId === lease.id && !charge.voidedAt && charge.month === endMonth,
    );
    const clampedCharges = moveOutCharges.filter(
      charge =>
        charge.dueDate > endDate &&
        !state.payments.some(payment => !payment.voidedAt && payment.chargeId === charge.id),
    );
    return { valid: true, futureCharges, blockingPayments, clampedCharges, moveOutCharges };
  }, [endDate, lease, state.charges, state.payments]);

  async function submit(event, requestClose) {
    event.preventDefault();
    if (!preview.valid) {
      setError(`Choose a date between ${formatDate(lease.start)} and ${formatDate(lease.end)}.`);
      return;
    }
    if (preview.blockingPayments.length > 0) {
      setError('Void the future payments listed above before ending this lease.');
      return;
    }
    setError('');
    setSaving(true);
    onSavingChange?.(true);
    try {
      await onEndLease(lease.id, endDate);
      requestClose(true);
    } catch (failure) {
      setError(failure.message || 'Could not end this lease.');
    } finally {
      setSaving(false);
      onSavingChange?.(false);
    }
  }

  return (
    <ModalDialog
      title="End lease early"
      subtitle={`${tenantName(lease.tenantId)} · ${unitName(lease.unitId)}`}
      saving={saving}
      onClose={onClose}
      labelledBy="end-lease-title"
    >
      {({ requestClose }) => (
        <form onSubmit={event => submit(event, requestClose)}>
          <div className="fields">
            <div className="summary-strip">
              <div><span>Current term</span><strong>{formatDate(lease.start)} – {formatDate(lease.end)}</strong></div>
              <div><span>Monthly rent</span><strong>{formatMoney(lease.rent)}</strong></div>
            </div>
            <div className="field">
              <label htmlFor="end-lease-date">New lease end date</label>
              <input
                id="end-lease-date"
                name="end"
                type="date"
                min={lease.start}
                max={lease.end}
                value={endDate}
                onChange={event => {
                  setEndDate(event.target.value);
                  if (error) setError('');
                }}
                required
              />
            </div>

            {preview.valid && preview.blockingPayments.length > 0 && (
              <div className="callout danger-box" role="alert">
                <p>
                  <strong>Future payments block ending on {formatDate(endDate)}.</strong> Void these payments first:
                </p>
                <ul className="blocking-list">
                  {preview.blockingPayments.map(payment => (
                    <li key={payment.id}>
                      <span>
                        <strong>{formatMoney(payment.amount)}</strong> for {formatShortMonth(payment.month)} · paid {formatDate(payment.date)}
                      </span>
                      <button
                        type="button"
                        className="button secondary compact"
                        onClick={() => onVoidBlockingPayment(payment, null)}
                      >
                        Void payment first
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {preview.valid && preview.blockingPayments.length === 0 && (
              <div className="callout info">
                <p>
                  {preview.futureCharges.length > 0 ? (
                    <>
                      <strong>
                        {preview.futureCharges.length} future unpaid {preview.futureCharges.length === 1 ? 'charge' : 'charges'} will be voided:
                      </strong>{' '}
                      {preview.futureCharges
                        .map(c => `${formatShortMonth(c.month)} (${c.kind ?? 'Rent'} ${formatMoney(c.amount)})`)
                        .join(', ')}.
                    </>
                  ) : (
                    'No future charges after this month need to be voided.'
                  )}
                </p>
                {preview.clampedCharges.length > 0 && (
                  <p className="callout-sub">
                    {preview.clampedCharges.length} unpaid move-out month{' '}
                    {preview.clampedCharges.length === 1 ? 'charge has' : 'charges have'} a due date after{' '}
                    {formatDate(endDate)}; due date will be clamped to {formatDate(endDate)}.
                  </p>
                )}
                {preview.moveOutCharges.length > 0 && (
                  <p className="callout-sub">
                    Charges in {formatMonth(endDate.slice(0, 7))} remain active and can be voided or credited from the Rent ledger if prorated.
                  </p>
                )}
              </div>
            )}
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="dialog-footer">
            <button type="button" className="button secondary" disabled={saving} onClick={requestClose}>Cancel</button>
            <button className="button danger" disabled={saving || !preview.valid || preview.blockingPayments.length > 0}>
              {saving ? 'Ending lease…' : 'End lease'}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

export function DeleteDialog({ collection, record, label, onDelete, onSavingChange, onClose }) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const singular = {
    properties: 'property',
    units: 'unit',
    tenants: 'tenant',
    maintenance: 'work order',
  }[collection] ?? 'record';

  async function confirmDelete(requestClose) {
    setError('');
    setSaving(true);
    onSavingChange?.(true);
    try {
      await onDelete(collection, record.id, record.version);
      requestClose(true);
    } catch (failure) {
      setError(failure.message || 'Could not delete this record.');
    } finally {
      setSaving(false);
      onSavingChange?.(false);
    }
  }

  return (
    <ModalDialog
      title={`Delete ${singular}`}
      subtitle={label}
      saving={saving}
      onClose={onClose}
      labelledBy="delete-record-title"
    >
      {({ requestClose }) => (
        <>
          <div className="fields">
            <p className="callout warn">
              Are you sure you want to permanently delete <strong>{label}</strong>? This action cannot be undone.
            </p>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="dialog-footer">
            <button type="button" className="button secondary" disabled={saving} onClick={requestClose}>Cancel</button>
            <button
              type="button"
              className="button danger"
              disabled={saving}
              onClick={() => confirmDelete(requestClose)}
            >
              {saving ? 'Deleting…' : `Delete ${singular}`}
            </button>
          </div>
        </>
      )}
    </ModalDialog>
  );
}
