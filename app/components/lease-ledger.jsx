'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildLeaseStatementCsv } from '../../lib/export.mjs';
import { formatMoney, leaseLedger, rentRoll } from '../../portfolio.mjs';
import { formatDate, formatShortMonth } from './dialogs.jsx';
import { CloseIcon, DownloadIcon, PrinterIcon } from './icons.jsx';

function rubberband(overshoot, dimension, constant = 0.55) {
  const safeDim = Math.max(dimension, 1);
  return (overshoot * safeDim * constant) / (safeDim + constant * Math.abs(overshoot));
}

// Apple WWDC 2018 exponential momentum projection: current + (v / 1000) * d / (1 - d)
function projectMomentum(velocityPxPerSec, decelerationRate = 0.998) {
  return (velocityPxPerSec / 1000) * decelerationRate / (1 - decelerationRate);
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function LeaseLedgerDrawer({
  leaseId,
  state,
  today,
  organizationName,
  unitName,
  tenantName,
  onClose,
  onAddCharge,
  onRecordPayment,
  onVoidCharge,
  onVoidPayment,
}) {
  const dialogRef = useRef(null);
  const panelRef = useRef(null);
  const closeBtnRef = useRef(null);

  const [includeVoided, setIncludeVoided] = useState(false);

  // Live animation & gesture refs so drag/spring frames never trigger React re-renders.
  const offsetRef = useRef(0);
  const velocityRef = useRef(0);
  const rafRef = useRef(0);
  const closingRef = useRef(false);
  const dragRef = useRef({ active: false, pointerId: null, startClient: 0, startOffset: 0, samples: [] });

  const ledger = useMemo(() => leaseLedger(state, leaseId, today), [state, leaseId, today]);

  const openCharge = useMemo(() => {
    const rows = rentRoll(state, null, today)
      .filter(row => row.charge.leaseId === leaseId && !row.isCredit && row.balance > 0)
      .sort((a, b) => a.charge.dueDate.localeCompare(b.charge.dueDate));
    return rows[0] ?? null;
  }, [state, leaseId, today]);

  const chargeBalanceById = useMemo(() => {
    const map = new Map();
    for (const row of rentRoll(state, null, today)) {
      if (row.charge.leaseId === leaseId && !row.isCredit) {
        map.set(row.charge.id, row.balance);
      }
    }
    return map;
  }, [state, leaseId, today]);

  const isSheetMode = () =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches;

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const getDimension = () => {
    const panel = panelRef.current;
    if (!panel) return isSheetMode() ? 540 : 720;
    return isSheetMode()
      ? Math.max(panel.offsetHeight, 320)
      : Math.max(panel.offsetWidth, 360);
  };

  const applyTransform = useCallback((offset) => {
    offsetRef.current = offset;
    const panel = panelRef.current;
    const dialog = dialogRef.current;
    if (!panel || !dialog) return;
    const dim = getDimension();
    if (prefersReducedMotion()) {
      panel.style.transform = 'none';
      dialog.style.setProperty('--drawer-progress', offset >= dim * 0.5 ? '0' : '1');
      return;
    }
    const sheet = isSheetMode();
    panel.style.transform = sheet
      ? `translate3d(0, ${offset.toFixed(2)}px, 0)`
      : `translate3d(${offset.toFixed(2)}px, 0, 0)`;
    const progress = Math.max(0, Math.min(1, 1 - Math.max(0, offset) / dim));
    dialog.style.setProperty('--drawer-progress', progress.toFixed(3));
  }, []);

  const stopSpring = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
  }, []);

  const animateSpring = useCallback(
    (target, { initialVelocity = velocityRef.current, dampingRatio = 1.0, response = 0.34, onComplete } = {}) => {
      stopSpring();
      if (prefersReducedMotion()) {
        velocityRef.current = 0;
        applyTransform(target);
        onComplete?.();
        return;
      }
      const omega = (2 * Math.PI) / response;
      const stiffness = omega * omega;
      const damping = 2 * dampingRatio * omega;
      let pos = offsetRef.current;
      let vel = initialVelocity;
      let lastTime = performance.now();

      function tick(now) {
        const elapsed = Math.min(0.032, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        const steps = Math.max(1, Math.ceil(elapsed / 0.008));
        const dt = elapsed / steps;
        for (let i = 0; i < steps; i++) {
          const force = -stiffness * (pos - target) - damping * vel;
          vel += force * dt;
          pos += vel * dt;
        }
        velocityRef.current = vel;
        applyTransform(pos);

        if (Math.abs(target - pos) < 0.6 && Math.abs(vel) < 10) {
          velocityRef.current = 0;
          applyTransform(target);
          rafRef.current = 0;
          onComplete?.();
          return;
        }
        rafRef.current = requestAnimationFrame(tick);
      }

      rafRef.current = requestAnimationFrame(tick);
    },
    [applyTransform, stopSpring],
  );

  const dismissDrawer = useCallback(
    (releaseVelocity = 0) => {
      if (closingRef.current) return;
      closingRef.current = true;
      const dim = getDimension();
      animateSpring(dim, {
        initialVelocity: Math.max(releaseVelocity, 0),
        dampingRatio: 1.0,
        response: 0.26,
        onComplete: () => {
          dialogRef.current?.close();
          onClose();
        },
      });
    },
    [animateSpring, onClose],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    closingRef.current = false;
    if (!dialog.open) dialog.showModal();

    if (prefersReducedMotion()) {
      applyTransform(0);
    } else {
      const startOffset = getDimension();
      applyTransform(startOffset);
      animateSpring(0, { initialVelocity: 0, dampingRatio: 1.0, response: 0.34 });
    }

    closeBtnRef.current?.focus({ preventScroll: true });

    return () => {
      stopSpring();
    };
  }, [animateSpring, applyTransform, stopSpring]);

  function handlePointerDown(event) {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    if (event.target.closest('button, a, input, select, label')) return;
    stopSpring();
    closingRef.current = false;
    const sheet = isSheetMode();
    const coord = sheet ? event.clientY : event.clientX;
    dragRef.current = {
      active: true,
      pointerId: event.pointerId,
      startClient: coord,
      startOffset: offsetRef.current,
      samples: [{ pos: offsetRef.current, t: performance.now() }],
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event) {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;
    const sheet = isSheetMode();
    const coord = sheet ? event.clientY : event.clientX;
    const raw = drag.startOffset + (coord - drag.startClient);
    const dim = getDimension();
    const nextPos = raw >= 0 ? raw : -rubberband(-raw, dim, 0.55);
    applyTransform(nextPos);

    const now = performance.now();
    drag.samples.push({ pos: nextPos, t: now });
    while (drag.samples.length > 2 && now - drag.samples[0].t > 100) {
      drag.samples.shift();
    }
  }

  function handlePointerEnd(event) {
    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== event.pointerId) return;
    drag.active = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    let velocity = 0;
    if (drag.samples.length >= 2) {
      const first = drag.samples[0];
      const last = drag.samples[drag.samples.length - 1];
      const dt = (last.t - first.t) / 1000;
      if (dt > 0.004) velocity = (last.pos - first.pos) / dt;
    }

    const pos = offsetRef.current;
    const dim = getDimension();
    const projected = pos + projectMomentum(velocity, 0.998);
    if ((projected > dim * 0.35 && pos > 20) || velocity > 480) {
      dismissDrawer(velocity);
    } else {
      const hadFlick = Math.abs(velocity) > 180;
      animateSpring(0, {
        initialVelocity: velocity,
        dampingRatio: hadFlick ? 0.85 : 1.0,
        response: 0.3,
      });
    }
  }

  function exportCsv() {
    if (!ledger) return;
    const csv = buildLeaseStatementCsv(state, leaseId, { includeVoided, today });
    const slug = (ledger.tenant?.name || 'lease')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    downloadFile(`lease-statement-${slug || 'tenant'}-${today}.csv`, csv, 'text/csv;charset=utf-8');
  }

  if (!ledger) return null;

  const { lease, summary } = ledger;
  const rows = includeVoided ? ledger.allEntries : ledger.entries;
  const tenantLabel = ledger.tenant?.name ?? tenantName(lease.tenantId);
  const unitLabel = unitName(lease.unitId);

  return (
    <dialog
      ref={dialogRef}
      className="ledger-drawer"
      aria-labelledby="ledger-drawer-title"
      onCancel={event => {
        event.preventDefault();
        dismissDrawer(0);
      }}
      onClick={event => {
        if (event.target === dialogRef.current) dismissDrawer(0);
      }}
    >
      <div ref={panelRef} className="drawer-panel">
        <div
          className="drawer-edge-rail no-print"
          aria-hidden="true"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
        >
          <span className="drawer-edge-grip" />
        </div>
        <div
          className="drawer-grab-zone no-print"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
        >
          <span className="sheet-handle" aria-hidden="true" />
          <div className="drawer-header">
            <div className="drawer-title-group">
              <div className="drawer-title-row">
                <h2 id="ledger-drawer-title">{tenantLabel}</h2>
                <span className={'status ' + summary.status.toLowerCase()}>{summary.status}</span>
              </div>
              <p className="drawer-subtitle">
                {unitLabel} · {formatDate(lease.start)} – {formatDate(lease.end)} · {formatMoney(lease.rent)}/mo
              </p>
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              className="close"
              aria-label="Close lease ledger"
              onClick={() => dismissDrawer(0)}
            >
              <CloseIcon />
            </button>
          </div>
        </div>

        <div className="print-statement-header">
          <div className="print-org">{organizationName}</div>
          <h1>Tenant Lease Statement</h1>
          <div className="print-meta">
            <span><strong>Tenant:</strong> {tenantLabel}</span>
            <span><strong>Unit:</strong> {unitLabel}</span>
            <span><strong>Lease term:</strong> {formatDate(lease.start)} – {formatDate(lease.end)}</span>
            <span><strong>Statement date:</strong> {formatDate(today)}</span>
          </div>
          {includeVoided && (
            <p className="print-audit-note">Includes voided audit trail entries (voided amounts do not affect balances).</p>
          )}
        </div>

        <div className="drawer-summary">
          <div className="summary-kpi">
            <span>Net billed</span>
            <strong>{formatMoney(summary.netCharged)}</strong>
            {summary.credits > 0 && <small>{formatMoney(summary.credits)} in credits</small>}
          </div>
          <div className="summary-kpi">
            <span>Total paid</span>
            <strong>{formatMoney(summary.paid)}</strong>
          </div>
          <div className="summary-kpi">
            <span>Balance</span>
            <strong>{formatMoney(summary.balance)}</strong>
          </div>
          <div className="summary-kpi">
            <span>Overdue</span>
            <strong className={summary.overdue > 0 ? 'text-danger' : undefined}>{formatMoney(summary.overdue)}</strong>
          </div>
        </div>

        <div className="drawer-toolbar no-print">
          <div className="actions">
            <button
              type="button"
              className="button primary compact"
              onClick={() => onAddCharge(lease.id)}
            >
              + Add charge
            </button>
            {openCharge && (
              <button
                type="button"
                className="button secondary compact"
                onClick={() => onRecordPayment(openCharge)}
              >
                + Record payment
              </button>
            )}
            <button type="button" className="button secondary compact" onClick={exportCsv}>
              <DownloadIcon /> Export CSV
            </button>
            <button type="button" className="button secondary compact" onClick={() => window.print()}>
              <PrinterIcon /> Print statement
            </button>
          </div>
          <label className="audit-toggle">
            <input
              type="checkbox"
              checked={includeVoided}
              onChange={event => setIncludeVoided(event.target.checked)}
            />
            <span>Include voided audit trail ({ledger.voidedEntries.length})</span>
          </label>
        </div>

        <div className="drawer-scroll">
          {rows.length > 0 ? (
            <div className="table-wrap">
              <table className="responsive-table ledger-table" aria-label={`Lease ledger for ${tenantLabel}`}>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Period</th>
                    <th scope="col">Type &amp; details</th>
                    <th scope="col" className="num">Charge</th>
                    <th scope="col" className="num">Credit / Payment</th>
                    <th scope="col" className="num">Balance</th>
                    <th scope="col" className="no-print">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(entry => {
                    const chargeBalance =
                      entry.entryType === 'charge' && !entry.voided
                        ? (chargeBalanceById.get(entry.record.id) ?? 0)
                        : 0;
                    const creditOrPay = entry.entryType === 'credit' ? entry.creditAmount : entry.paymentAmount;
                    return (
                      <tr key={entry.id} className={entry.voided ? 'row-voided' : undefined}>
                        <td data-label="Date" className="nowrap">{formatDate(entry.date)}</td>
                        <td data-label="Period" className="nowrap">{formatShortMonth(entry.period)}</td>
                        <td data-label="Details">
                          <div className="cell-stack">
                            <span className="entry-title">
                              <strong>{entry.kind}</strong>
                              {entry.voided && <span className="status voided">Voided</span>}
                              {entry.isCrossPeriod && !entry.voided && (
                                <span className="status cross-period">Applied to {formatShortMonth(entry.period)}</span>
                              )}
                            </span>
                            {entry.description && entry.description !== entry.kind && (
                              <small className="cell-sub">{entry.description}</small>
                            )}
                            {entry.voided && (
                              <small className="void-reason">
                                Voided {formatDate(entry.voidedAt)}
                                {entry.voidedReason ? ` · ${entry.voidedReason}` : ''}
                              </small>
                            )}
                          </div>
                        </td>
                        <td data-label="Charge" className="num">
                          {entry.chargeAmount > 0 ? formatMoney(entry.chargeAmount) : '—'}
                        </td>
                        <td data-label="Credit / Payment" className="num">
                          {creditOrPay > 0 ? `−${formatMoney(creditOrPay)}` : '—'}
                        </td>
                        <td data-label="Balance" className="num">
                          {entry.runningBalance === null ? '—' : formatMoney(entry.runningBalance)}
                        </td>
                        <td data-label="Actions" className="no-print actions-cell">
                          {entry.voided ? (
                            '—'
                          ) : entry.entryType === 'payment' ? (
                            <button
                              type="button"
                              className="text-link danger"
                              onClick={() => onVoidPayment(entry.record)}
                            >
                              Void
                            </button>
                          ) : (
                            <span className="actions">
                              {chargeBalance > 0 && (
                                <button
                                  type="button"
                                  className="text-link"
                                  onClick={() =>
                                    onRecordPayment({
                                      charge: entry.record,
                                      lease,
                                      balance: chargeBalance,
                                    })
                                  }
                                >
                                  Pay
                                </button>
                              )}
                              <button
                                type="button"
                                className="text-link danger"
                                onClick={() => onVoidCharge(lease, entry.record)}
                              >
                                Void
                              </button>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty">No charges or payments recorded for this lease yet.</p>
          )}
        </div>
      </div>
    </dialog>
  );
}
