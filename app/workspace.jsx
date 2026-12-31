'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  buildCashReceiptsCsv,
  buildPortfolioBackupJson,
  buildRentRollCsv,
} from '../lib/export.mjs';
import {
  attentionQueue,
  cashReceipts,
  cashReceiptsTotal,
  deleteBlockReason,
  formatMoney,
  leaseStatus,
  localDate,
  MAINTENANCE_CATEGORIES,
  MAINTENANCE_PRIORITIES,
  MAINTENANCE_STATUSES,
  missingRentCharges,
  monthOffset,
  portfolioSummary,
  rentRoll,
  rentRollTotals,
  validRentMonth,
} from '../portfolio.mjs';
import {
  deletePortfolioRecord,
  endPortfolioLease,
  generateMonthlyRent,
  savePortfolioRecord,
  voidPortfolioCharge,
  voidPortfolioPayment,
} from './actions.js';
import { getAuthClient } from './auth-client.js';
import {
  AddChargeDialog,
  DeleteDialog,
  EndLeaseDialog,
  formatDate,
  formatMonth,
  formatShortMonth,
  RecordEditorDialog,
  VoidChargeDialog,
  VoidPaymentDialog,
} from './components/dialogs.jsx';
import {
  AlertIcon,
  CheckCircleIcon,
  ChevronIcon,
  CloseIcon,
  DownloadIcon,
  LedgerIcon,
  NavIcon,
  SearchIcon,
} from './components/icons.jsx';
import { PropertyEditor } from './components/property-editor.jsx';
import { PropertyGallery, backupPhotos } from './components/property-photos.jsx';
import { describeUnit } from '../lib/property-details.mjs';
import { LeaseLedgerDrawer } from './components/lease-ledger.jsx';

const SECTIONS = {
  overview: { label: 'Overview', heading: 'Portfolio overview' },
  properties: { label: 'Properties', heading: 'Properties' },
  tenants: { label: 'Tenants', heading: 'Tenants' },
  leases: { label: 'Leases', heading: 'Leases' },
  rent: { label: 'Rent', heading: 'Rent' },
  maintenance: { label: 'Maintenance', heading: 'Maintenance' },
};

const RENT_STATUS_FILTERS = ['All charges', 'Open', 'Partial', 'Overdue', 'Paid', 'Credit'];
const PAYMENT_BASES = ['obligation', 'cash'];
const MONTHS = [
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

function parseLocationHash(rawHash) {
  const clean = (rawHash || '').replace(/^#/, '');
  const [secRaw, queryRaw = ''] = clean.split('?');
  const section = Object.hasOwn(SECTIONS, secRaw) ? secRaw : 'overview';
  const params = new URLSearchParams(queryRaw);
  const monthParam = params.get('month');
  const statusParam = params.get('status');
  const basisParam = params.get('basis');
  return {
    section,
    month: validRentMonth(monthParam) ? monthParam : null,
    status: RENT_STATUS_FILTERS.includes(statusParam) ? statusParam : null,
    basis: PAYMENT_BASES.includes(basisParam) ? basisParam : null,
  };
}

function buildRentHash(month, status, basis) {
  const params = new URLSearchParams();
  params.set('month', month);
  if (status && status !== 'All charges') params.set('status', status);
  if (basis && basis !== 'obligation') params.set('basis', basis);
  return `#rent?${params.toString()}`;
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

function Button({ children, onClick, secondary = false, disabled = false, title }) {
  return (
    <button
      type="button"
      className={'button ' + (secondary ? 'secondary' : 'primary')}
      onClick={onClick}
      disabled={disabled}
      title={title}
    >
      {children}
    </button>
  );
}

function Status({ children, tone }) {
  const cls = tone || String(children).toLowerCase().replaceAll(' ', '-');
  return <span className={'status ' + cls}>{children}</span>;
}

// Interruptible Apple-design spring segmented control with a gliding elevated pill thumb.
function SegmentedControl({ options, value, onChange, ariaLabel, role = 'group', compact = false }) {
  const trackRef = useRef(null);
  const thumbRef = useRef(null);
  const btnRefs = useRef(new Map());
  const springRef = useRef({ x: 0, y: 0, w: 0, h: 0, vx: 0, vy: 0, vw: 0, vh: 0, initialized: false, raf: 0 });

  useLayoutEffect(() => {
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!track || !thumb) return;

    const prefersReduced =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function measureTarget() {
      const btn = btnRefs.current.get(value);
      if (!btn) return null;
      return { x: btn.offsetLeft, y: btn.offsetTop, w: btn.offsetWidth, h: btn.offsetHeight };
    }

    function apply(state) {
      thumb.style.transform = `translate3d(${state.x.toFixed(2)}px, ${state.y.toFixed(2)}px, 0)`;
      thumb.style.width = `${Math.max(0, state.w).toFixed(2)}px`;
      thumb.style.height = `${Math.max(0, state.h).toFixed(2)}px`;
      thumb.style.opacity = state.w > 0 ? '1' : '0';
    }

    function animateToTarget(instant = false) {
      const target = measureTarget();
      if (!target) return;
      const st = springRef.current;
      if (st.raf) {
        cancelAnimationFrame(st.raf);
        st.raf = 0;
      }
      if (instant || !st.initialized || prefersReduced) {
        st.x = target.x;
        st.y = target.y;
        st.w = target.w;
        st.h = target.h;
        st.vx = 0;
        st.vy = 0;
        st.vw = 0;
        st.vh = 0;
        st.initialized = true;
        apply(st);
        return;
      }

      const omega = (2 * Math.PI) / 0.28;
      const stiffness = omega * omega;
      const damping = 2 * omega;
      let last = performance.now();

      function tick(now) {
        const elapsed = Math.min(0.032, Math.max(0.001, (now - last) / 1000));
        last = now;
        const steps = Math.max(1, Math.ceil(elapsed / 0.008));
        const dt = elapsed / steps;
        for (let i = 0; i < steps; i++) {
          st.vx += (-stiffness * (st.x - target.x) - damping * st.vx) * dt;
          st.x += st.vx * dt;
          st.vy += (-stiffness * (st.y - target.y) - damping * st.vy) * dt;
          st.y += st.vy * dt;
          st.vw += (-stiffness * (st.w - target.w) - damping * st.vw) * dt;
          st.w += st.vw * dt;
          st.vh += (-stiffness * (st.h - target.h) - damping * st.vh) * dt;
          st.h += st.vh * dt;
        }
        apply(st);
        const settled =
          Math.abs(target.x - st.x) < 0.4 &&
          Math.abs(target.y - st.y) < 0.4 &&
          Math.abs(target.w - st.w) < 0.4 &&
          Math.abs(target.h - st.h) < 0.4 &&
          Math.abs(st.vx) < 4 &&
          Math.abs(st.vw) < 4;
        if (settled) {
          st.x = target.x;
          st.y = target.y;
          st.w = target.w;
          st.h = target.h;
          st.vx = st.vy = st.vw = st.vh = 0;
          st.raf = 0;
          apply(st);
          return;
        }
        st.raf = requestAnimationFrame(tick);
      }

      st.raf = requestAnimationFrame(tick);
    }

    animateToTarget(false);

    const observer = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => animateToTarget(true))
      : null;
    observer?.observe(track);

    return () => {
      observer?.disconnect();
      if (springRef.current.raf) {
        cancelAnimationFrame(springRef.current.raf);
        springRef.current.raf = 0;
      }
    };
  }, [value, options]);

  const isTablist = role === 'tablist';

  return (
    <div
      ref={trackRef}
      className={compact ? 'segmented compact-segmented' : 'segmented'}
      role={role}
      aria-label={ariaLabel}
    >
      <span ref={thumbRef} className="segmented-thumb" aria-hidden="true" />
      {options.map(option => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            ref={el => {
              if (el) btnRefs.current.set(option.value, el);
              else btnRefs.current.delete(option.value);
            }}
            type="button"
            role={isTablist ? 'tab' : undefined}
            aria-selected={isTablist ? selected : undefined}
            aria-pressed={!isTablist ? selected : undefined}
            className={selected ? 'active' : undefined}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function ResponsiveTable({ title, columns, rows, empty, emptyAction }) {
  if (!rows.length) {
    return (
      <div className="empty-state">
        <p className="empty">{empty}</p>
        {emptyAction && <div className="empty-action">{emptyAction}</div>}
      </div>
    );
  }
  return (
    <div className="table-wrap">
      <table className="responsive-table" aria-label={title}>
        <thead>
          <tr>
            {columns.map(col => (
              <th scope="col" key={col.label} className={col.numeric ? 'num' : col.className}>
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.id} className={row.className}>
              {row.cells.map((cell, index) => {
                const col = columns[index];
                const cellClass = [
                  col.numeric ? 'num' : '',
                  col.nowrap ? 'nowrap' : '',
                  col.isActions ? 'actions-cell' : '',
                  col.className || '',
                ]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <td key={col.label} data-label={col.label} className={cellClass || undefined}>
                    {cell}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Overview({
  state,
  today,
  unitsByPropertyId,
  activeLeaseByUnitId,
  generating,
  onOpenRentMonth,
  onRecordPayment,
  onGenerateCharges,
  onOpenLeaseLedger,
  onEditMaintenance,
  onAddProperty,
}) {
  const [chartBasis, setChartBasis] = useState('obligation');
  const [attentionFilter, setAttentionFilter] = useState('all');

  const summary = useMemo(() => portfolioSummary(state, today), [state, today]);
  const queue = useMemo(() => attentionQueue(state, today), [state, today]);

  const queueCounts = useMemo(() => {
    const counts = { all: queue.length, rent: 0, leases: 0, maintenance: 0 };
    for (const item of queue) {
      if (Object.hasOwn(counts, item.category)) counts[item.category] += 1;
    }
    return counts;
  }, [queue]);

  const visibleQueue = useMemo(
    () => (attentionFilter === 'all' ? queue : queue.filter(item => item.category === attentionFilter)),
    [queue, attentionFilter],
  );

  const chartSeries = summary.monthlyHistory.map(entry => ({
    period: entry.period,
    total: chartBasis === 'cash' ? entry.cash : entry.obligation,
  }));
  const chartMax = Math.max(1, ...chartSeries.map(item => item.total));

  const currentMonthDetail = [
    `${formatMoney(summary.currentNetCharged)} net billed`,
    `${formatMoney(summary.currentCashReceived)} cash received`,
    summary.missingChargesCount > 0
      ? `${summary.missingChargesCount} ${summary.missingChargesCount === 1 ? 'charge' : 'charges'} not generated`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const outstandingDetail =
    `${formatMoney(summary.totalOverdue)} overdue across all months` +
    (summary.currentOutstanding > 0 ? ` · ${formatMoney(summary.currentOutstanding)} due this month` : '');

  const stats = [
    {
      label: 'Rent collected',
      value: formatMoney(summary.currentCollected),
      detail: currentMonthDetail,
      route: 'rent',
    },
    {
      label: 'Total outstanding',
      value: formatMoney(summary.totalOutstanding),
      detail: outstandingDetail,
      route: 'rent',
      emphasis: summary.totalOverdue > 0 ? 'warn' : undefined,
    },
    {
      label: 'Occupancy',
      value: `${summary.occupancyRate}%`,
      detail: `${summary.occupiedUnits} of ${summary.totalUnits} units occupied`,
      route: 'properties',
    },
    {
      label: 'Open work orders',
      value: String(summary.openWorkOrdersCount),
      detail: `${summary.highPriorityWorkOrdersCount} high priority · ${formatMoney(summary.ytdRepairSpend)} YTD`,
      route: 'maintenance',
    },
  ];

  const categoryLabels = {
    'overdue-rent': 'Overdue rent',
    'missing-charges': 'Missing charges',
    'expiring-lease': 'Expiring lease',
    maintenance: 'Maintenance',
  };

  function triggerAttentionItem(item) {
    if (item.actionType === 'record-payment') {
      onRecordPayment({
        chargeId: item.meta.chargeId,
        leaseId: item.meta.leaseId,
        month: item.meta.month,
        amount: item.meta.balance,
      });
    } else if (item.actionType === 'generate-charges') {
      onGenerateCharges(item.meta.month);
    } else if (item.actionType === 'open-lease-ledger') {
      onOpenLeaseLedger(item.meta.leaseId);
    } else if (item.actionType === 'edit-maintenance') {
      const ticket = state.maintenance.find(entry => entry.id === item.meta.ticketId);
      if (ticket) onEditMaintenance(ticket);
    }
  }

  return (
    <>
      <div className="metrics">
        {stats.map(stat => (
          <a className="metric" href={'#' + stat.route} key={stat.label}>
            <span>{stat.label}</span>
            <strong className={stat.emphasis === 'warn' ? 'text-danger' : undefined}>{stat.value}</strong>
            <small>{stat.detail}</small>
          </a>
        ))}
      </div>

      <div className="overview-grid">
        <section className="panel collections">
          <div className="panel-heading wrap-heading">
            <div>
              <h2>Rent collections</h2>
              <p>
                {chartBasis === 'cash'
                  ? 'Cash received during each calendar month'
                  : 'Payments applied to each rent obligation month'}
              </p>
            </div>
            <SegmentedControl
              ariaLabel="Collections basis"
              value={chartBasis}
              onChange={setChartBasis}
              options={[
                { value: 'obligation', label: 'By rent month' },
                { value: 'cash', label: 'By cash received date' },
              ]}
            />
          </div>
          <div className="chart" role="list" aria-label="Monthly rent collections">
            {chartSeries.map(({ period, total }) => (
              <div className="chart-column" role="listitem" key={period}>
                <div className="chart-track">
                  <div
                    className={'bar ' + (period === summary.currentMonth ? 'current' : '')}
                    style={{ height: `${total > 0 ? Math.max(4, (total / chartMax) * 100) : 0}%` }}
                  >
                    <span className="bar-value">{formatMoney(total)}</span>
                  </div>
                </div>
                <span>{formatShortMonth(period).slice(0, 3)}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="panel attention-panel">
          <div className="panel-heading wrap-heading">
            <div>
              <h2>Needs attention</h2>
              <p>
                {queue.length === 0
                  ? 'Zero open operational items'
                  : `${queue.length} ${queue.length === 1 ? 'item' : 'items'} prioritized across rent, leases, and repairs`}
              </p>
            </div>
            <SegmentedControl
              role="tablist"
              compact
              ariaLabel="Filter attention queue"
              value={attentionFilter}
              onChange={setAttentionFilter}
              options={[
                { value: 'all', label: `All (${queueCounts.all})` },
                { value: 'rent', label: `Rent (${queueCounts.rent})` },
                { value: 'leases', label: `Leases (${queueCounts.leases})` },
                { value: 'maintenance', label: `Maintenance (${queueCounts.maintenance})` },
              ]}
            />
          </div>

          {visibleQueue.length > 0 ? (
            <ul className="attention-list">
              {visibleQueue.slice(0, 8).map(item => (
                <li key={item.id} className="attention-item">
                  <div className="attention-copy">
                    <div className="attention-top">
                      <Status tone={item.severity === 'high' ? 'overdue' : item.severity === 'medium' ? 'partial' : 'open'}>
                        {categoryLabels[item.kind] ?? item.category}
                      </Status>
                      <strong>{item.title}</strong>
                    </div>
                    <small>{item.detail}</small>
                  </div>
                  <div className="attention-actions">
                    <button
                      type="button"
                      className="button secondary compact"
                      disabled={item.actionType === 'generate-charges' && generating}
                      onClick={() => triggerAttentionItem(item)}
                    >
                      {item.actionType === 'generate-charges' && generating ? 'Generating…' : item.actionLabel}
                    </button>
                    {item.kind === 'overdue-rent' && (
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => onOpenRentMonth(item.meta.month, 'Overdue')}
                      >
                        View {formatShortMonth(item.meta.month)}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="caught-up-state">
              <span className="caught-up-icon"><CheckCircleIcon /></span>
              <div>
                <strong>{queue.length === 0 ? 'All caught up' : 'No items in this category'}</strong>
                <p>
                  {queue.length === 0
                    ? 'No overdue rent, missing charges, expiring leases, or open work orders need attention right now.'
                    : 'Switch to All to review remaining operational items.'}
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      <section className="panel property-summary">
        <div className="panel-heading">
          <div>
            <h2>Properties</h2>
            <p>Occupancy across the portfolio</p>
          </div>
          <a className="text-link" href="#properties">View properties</a>
        </div>
        {state.properties.length > 0 ? (
          <div className="property-grid">
            {state.properties.map(property => {
              const units = unitsByPropertyId.get(property.id) ?? [];
              const occupied = units.filter(unit => activeLeaseByUnitId.has(unit.id)).length;
              const pct = units.length ? Math.round((occupied / units.length) * 100) : 0;
              return (
                <article key={property.id}>
                  <h3>{property.name}</h3>
                  <p>{property.address}</p>
                  <div className="occupancy" aria-label={`${pct}% occupied`}>
                    <span style={{ width: `${pct}%` }} />
                  </div>
                  <small>{occupied} of {units.length} units occupied</small>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty-state">
            <p className="empty">Add a property to start tracking units and occupancy.</p>
            <div className="empty-action">
              <Button onClick={onAddProperty}>+ Add property</Button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}

export default function Workspace({
  initialState,
  today: initialToday,
  userName,
  organizationName,
  managedAuth,
}) {
  const [state, setState] = useState(initialState);
  const [today, setToday] = useState(initialToday);
  const [section, setSection] = useState('overview');
  const [month, setMonth] = useState(initialToday.slice(0, 7));
  const [rentFilter, setRentFilter] = useState('All charges');
  const [paymentBasis, setPaymentBasis] = useState('obligation');
  const [generating, setGenerating] = useState(false);

  // Active modal dialog & Lease Ledger drawer
  const [dialog, setDialog] = useState(null);
  const [ledgerLeaseId, setLedgerLeaseId] = useState(null);
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const scrollSentinelRef = useRef(null);
  const dialogSavingRef = useRef(false);
  const monthPinnedRef = useRef(false);

  // Structured toast notice: { id, tone: 'info' | 'error', text, staleVersion?: boolean }
  const [notice, setNotice] = useState(null);
  const [backingUp, setBackingUp] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Screen search & filter states
  const [propertyQuery, setPropertyQuery] = useState('');
  const [tenantQuery, setTenantQuery] = useState('');
  const [leaseQuery, setLeaseQuery] = useState('');
  const [leaseStatusFilter, setLeaseStatusFilter] = useState('All');
  const [maintQuery, setMaintQuery] = useState('');
  const [maintProperty, setMaintProperty] = useState('All');
  const [maintStatus, setMaintStatus] = useState('All');
  const [maintPriority, setMaintPriority] = useState('All');
  const [maintCategory, setMaintCategory] = useState('All');

  const displayName = (userName || '').trim() || 'Account';

  function showNotice(text, tone = 'info') {
    const staleVersion = tone === 'error' && /another session/i.test(text);
    setNotice({ id: Date.now() + Math.random(), tone, text, staleVersion });
  }

  // Scroll-aware floating translucent header chrome (Apple Design §12).
  useEffect(() => {
    const sentinel = scrollSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setHeaderScrolled(!entry.isIntersecting),
      { threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  // Auto-dismiss info notices after 5 seconds; error notices remain until dismissed.
  useEffect(() => {
    if (!notice || notice.tone !== 'info') return;
    const timer = setTimeout(() => setNotice(current => (current?.id === notice.id ? null : current)), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  // Browser-local `today` resolution with midnight & visibility refresh (AT-05 / F-06).
  useEffect(() => {
    let midnightTimer;

    function syncClientToday() {
      const clientToday = localDate();
      setToday(prev => {
        if (prev !== clientToday) {
          if (!monthPinnedRef.current) setMonth(clientToday.slice(0, 7));
          return clientToday;
        }
        return prev;
      });
    }

    function scheduleMidnightRefresh() {
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      const delay = Math.max(1000, nextMidnight.getTime() - now.getTime());
      midnightTimer = setTimeout(() => {
        syncClientToday();
        scheduleMidnightRefresh();
      }, delay);
    }

    const parsedInitial = parseLocationHash(window.location.hash);
    if (parsedInitial.month) monthPinnedRef.current = true;
    syncClientToday();
    scheduleMidnightRefresh();

    function onVisibility() {
      if (document.visibilityState === 'visible') syncClientToday();
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearTimeout(midnightTimer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Bidirectional URL hash sync + navigation-safe dialog closure (F-01 / AT-01 / F-19).
  useEffect(() => {
    function syncFromHash(closeDialogs) {
      const parsed = parseLocationHash(window.location.hash);
      // Plain #section link clicks bypass the Next.js router, so its canonical URL stays "/" and the
      // next server action would strip the hash (a refresh then lands on Overview). Next patches
      // history.replaceState to adopt the URL, so mirror the current hash into router state.
      if (window.location.hash) window.history.replaceState(null, '', window.location.href);
      setSection(parsed.section);
      if (parsed.month) {
        monthPinnedRef.current = true;
        setMonth(parsed.month);
      }
      if (parsed.status) setRentFilter(parsed.status);
      if (parsed.basis) setPaymentBasis(parsed.basis);
      if (closeDialogs && !dialogSavingRef.current) {
        setDialog(null);
        setLedgerLeaseId(null);
      }
    }

    syncFromHash(false);
    const onHashChange = () => syncFromHash(true);
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // O(1) Map lookups replacing O(N*M) client scans (F-16).
  const lookups = useMemo(() => {
    const propertiesById = new Map(state.properties.map(item => [item.id, item]));
    const unitsById = new Map(state.units.map(item => [item.id, item]));
    const tenantsById = new Map(state.tenants.map(item => [item.id, item]));
    const leasesById = new Map(state.leases.map(item => [item.id, item]));
    const chargesById = new Map(state.charges.map(item => [item.id, item]));

    const unitsByPropertyId = new Map();
    for (const unit of state.units) {
      let list = unitsByPropertyId.get(unit.propertyId);
      if (!list) {
        list = [];
        unitsByPropertyId.set(unit.propertyId, list);
      }
      list.push(unit);
    }

    const activeLeaseByUnitId = new Map();
    const leasesByTenantId = new Map();
    for (const lease of state.leases) {
      if (leaseStatus(lease, today) === 'Active') {
        activeLeaseByUnitId.set(lease.unitId, lease);
      }
      let tList = leasesByTenantId.get(lease.tenantId);
      if (!tList) {
        tList = [];
        leasesByTenantId.set(lease.tenantId, tList);
      }
      tList.push(lease);
    }

    const tenantName = id => tenantsById.get(id)?.name ?? 'Unknown tenant';
    const unitName = id => {
      const unit = unitsById.get(id);
      if (!unit) return 'Unknown unit';
      const prop = propertiesById.get(unit.propertyId);
      return prop ? `${prop.name} / ${unit.name}` : unit.name;
    };

    return {
      propertiesById,
      unitsById,
      tenantsById,
      leasesById,
      chargesById,
      unitsByPropertyId,
      activeLeaseByUnitId,
      leasesByTenantId,
      tenantName,
      unitName,
    };
  }, [state, today]);

  const {
    propertiesById,
    unitsById,
    leasesById,
    chargesById,
    unitsByPropertyId,
    activeLeaseByUnitId,
    leasesByTenantId,
    tenantName,
    unitName,
  } = lookups;

  // Dynamic year choices for Rent cross-browser selector.
  const rentYears = useMemo(() => {
    const baseYear = Number(today.slice(0, 4));
    const years = new Set([baseYear - 1, baseYear, baseYear + 1, Number(month.slice(0, 4))]);
    for (const lease of state.leases) {
      if (lease.start) years.add(Number(lease.start.slice(0, 4)));
      if (lease.end) years.add(Number(lease.end.slice(0, 4)));
    }
    for (const charge of state.charges) {
      if (charge.month) years.add(Number(charge.month.slice(0, 4)));
    }
    for (const payment of state.payments) {
      if (payment.date) years.add(Number(payment.date.slice(0, 4)));
    }
    return [...years].filter(y => Number.isInteger(y) && y >= 2000 && y <= 2100).sort((a, b) => a - b);
  }, [today, month, state.leases, state.charges, state.payments]);

  function updateRentParams(nextMonth, nextFilter = rentFilter, nextBasis = paymentBasis) {
    monthPinnedRef.current = true;
    setMonth(nextMonth);
    setRentFilter(nextFilter);
    setPaymentBasis(nextBasis);
    if (section === 'rent') {
      window.history.replaceState(null, '', buildRentHash(nextMonth, nextFilter, nextBasis));
    }
  }

  function openRentMonth(period, filter = 'All charges', basis = paymentBasis) {
    monthPinnedRef.current = true;
    setMonth(period);
    setRentFilter(filter);
    setPaymentBasis(basis);
    window.location.hash = buildRentHash(period, filter, basis);
  }

  function openRecordEditor(collection, record = null, explicitMonth = null) {
    setNotice(null);
    const frozenMonth = explicitMonth ?? record?.month ?? (section === 'rent' ? month : today.slice(0, 7));
    setDialog({ type: 'record', collection, record, month: frozenMonth });
  }

  function openAddCharge(initialLeaseId = '') {
    setNotice(null);
    setDialog({
      type: 'add-charge',
      month: section === 'rent' ? month : today.slice(0, 7),
      leaseId: initialLeaseId,
    });
  }

  function openVoidCharge(lease, charge) {
    setNotice(null);
    setDialog({ type: 'void-charge', lease, charge });
  }

  function openVoidPayment(payment, returnTo = null) {
    setNotice(null);
    setDialog({ type: 'void-payment', payment, returnTo });
  }

  function openEndLease(lease) {
    setNotice(null);
    setDialog({ type: 'end-lease', lease });
  }

  function openDeleteRecord(collection, record, label) {
    setNotice(null);
    setDialog({ type: 'delete', collection, record, label });
  }

  async function signOut() {
    setSigningOut(true);
    try {
      const { error } = await getAuthClient(managedAuth).signOut();
      if (error) throw Error(error.message);
      window.location.assign('/sign-in');
    } catch {
      showNotice('Could not sign out. Please try again.', 'error');
      setSigningOut(false);
    }
  }

  async function handleSave(collection, record) {
    const result = await savePortfolioRecord(collection, record, today);
    if (result.error) throw Error(result.error);
    setState(result.state);
    showNotice(
      collection === 'payments'
        ? 'Payment recorded.'
        : collection === 'charges'
          ? record.kind === 'Credit'
            ? 'Lease credit added.'
            : 'Lease charge added.'
          : 'Changes saved.',
      'info',
    );
  }

  async function handleDelete(collection, id, version) {
    const result = await deletePortfolioRecord(collection, id, version);
    if (result.error) throw Error(result.error);
    setState(result.state);
    showNotice('Record deleted.', 'info');
  }

  async function handleGenerateCharges(targetMonth = month) {
    setGenerating(true);
    setNotice(null);
    try {
      const result = await generateMonthlyRent(targetMonth);
      if (result.error) throw Error(result.error);
      setState(result.state);
      if (section === 'rent') updateRentParams(targetMonth, 'All charges', paymentBasis);
      showNotice(
        result.count
          ? `Generated ${result.count} ${result.count === 1 ? 'charge' : 'charges'} for ${formatMonth(targetMonth)}.`
          : `All base rent charges already exist for ${formatMonth(targetMonth)}.`,
        'info',
      );
    } catch (error) {
      showNotice(error.message || 'Could not generate rent charges.', 'error');
    } finally {
      setGenerating(false);
    }
  }

  async function handleVoidPayment(paymentId, reason, returnTo) {
    const result = await voidPortfolioPayment(paymentId, reason);
    if (result.error) throw Error(result.error);
    setState(result.state);
    showNotice('Payment voided.', 'info');
    if (returnTo?.type === 'void-charge') {
      const freshCharge = result.state.charges.find(item => item.id === returnTo.charge.id);
      const freshLease = result.state.leases.find(item => item.id === returnTo.charge.leaseId);
      if (freshCharge && !freshCharge.voidedAt) {
        setTimeout(() => setDialog({ type: 'void-charge', lease: freshLease, charge: freshCharge }), 0);
      }
    } else if (returnTo?.type === 'end-lease') {
      const freshLease = result.state.leases.find(item => item.id === returnTo.lease.id);
      if (freshLease) {
        setTimeout(() => setDialog({ type: 'end-lease', lease: freshLease }), 0);
      }
    }
  }

  async function handleVoidCharge(chargeId, reason) {
    const result = await voidPortfolioCharge(chargeId, reason);
    if (result.error) throw Error(result.error);
    setState(result.state);
    showNotice('Charge voided.', 'info');
  }

  async function handleEndLease(leaseId, endDate) {
    const result = await endPortfolioLease(leaseId, endDate);
    if (result.error) throw Error(result.error);
    setState(result.state);
    const parts = ['Lease ended.'];
    if (result.voided) {
      parts.push(`${result.voided} future ${result.voided === 1 ? 'charge' : 'charges'} voided.`);
    }
    if (result.clampedDueDate) {
      parts.push(`${result.clampedDueDate} move-out due ${result.clampedDueDate === 1 ? 'date' : 'dates'} adjusted.`);
    }
    showNotice(parts.join(' '), 'info');
  }

  function exportRentRollCsv() {
    const csv = buildRentRollCsv(state, month, today);
    downloadFile(`rent-roll-${month}.csv`, csv, 'text/csv;charset=utf-8');
    showNotice(`Exported Rent Roll CSV for ${formatMonth(month)}.`, 'info');
  }

  function exportCashReceiptsCsv() {
    const csv = buildCashReceiptsCsv(state, month, { includeVoided: false });
    downloadFile(`cash-receipts-${month}.csv`, csv, 'text/csv;charset=utf-8');
    showNotice(`Exported Cash Receipts CSV for ${formatMonth(month)}.`, 'info');
  }

  async function exportPortfolioJson() {
    setBackingUp(true);
    try {
      const photos = await backupPhotos(state.properties);
      const json = buildPortfolioBackupJson({ ...state, photos }, organizationName);
      downloadFile(`propertyos-backup-${today}.json`, json, 'application/json;charset=utf-8');
      showNotice('Downloaded full portfolio JSON backup.', 'info');
    } catch {
      showNotice('Could not include all photos. Refresh and retry the backup.', 'error');
    } finally {
      setBackingUp(false);
    }
  }

  const editButton = (collection, item, label) => (
    <button
      type="button"
      className="text-link"
      aria-label={`Edit ${label}`}
      onClick={() => openRecordEditor(collection, item)}
    >
      Edit
    </button>
  );

  // Build section content & header actions
  let content;
  let action;

  if (section === 'overview') {
    if (state.leases.length) {
      action = <Button onClick={() => openRentMonth(today.slice(0, 7))}>Open rent ledger</Button>;
    } else if (state.units.length && state.tenants.length) {
      action = <Button onClick={() => openRecordEditor('leases')}>+ Add lease</Button>;
    } else if (state.units.length) {
      action = <Button onClick={() => openRecordEditor('tenants')}>+ Add tenant</Button>;
    } else if (state.properties.length) {
      action = <Button onClick={() => openRecordEditor('units')}>+ Add unit</Button>;
    }

    content = state.properties.length > 0 ? (
      <Overview
        state={state}
        today={today}
        unitsByPropertyId={unitsByPropertyId}
        activeLeaseByUnitId={activeLeaseByUnitId}
        generating={generating}
        onOpenRentMonth={openRentMonth}
        onRecordPayment={record => openRecordEditor('payments', record, record.month)}
        onGenerateCharges={handleGenerateCharges}
        onOpenLeaseLedger={setLedgerLeaseId}
        onEditMaintenance={ticket => openRecordEditor('maintenance', ticket)}
        onAddProperty={() => openRecordEditor('properties')}
      />
    ) : (
      <section className="workspace-start" aria-labelledby="start-title">
        <div>
          <h2 id="start-title">Add your first property</h2>
          <p>Set up a home or building, add its units and photos, then connect tenants and leases.</p>
          <Button onClick={() => openRecordEditor('properties')}>Add property</Button>
        </div>
        <ol>
          <li>Property</li>
          <li>Units</li>
          <li>Tenants and leases</li>
        </ol>
      </section>
    );
  } else if (section === 'properties') {
    const q = propertyQuery.trim().toLowerCase();
    const matchesProperty = property => [property.name, property.address, property.propertyType,
      property.description, ...property.amenities].some(text => text?.toLowerCase().includes(q));
    const matchesUnit = unit => [unit.name, describeUnit(unit)].some(text => text.toLowerCase().includes(q));
    const filteredProperties = state.properties.filter(property =>
      matchesProperty(property) || unitsByPropertyId.get(property.id)?.some(matchesUnit));

    action = (
      <>
        <Button
          secondary
          disabled={state.properties.length === 0}
          title={state.properties.length === 0 ? 'Add a property before adding units.' : undefined}
          onClick={() => openRecordEditor('units')}
        >
          + Add unit
        </Button>
        <Button onClick={() => openRecordEditor('properties')}>+ Add property</Button>
      </>
    );

    content = state.properties.length > 0 ? (
      <>
        <div className="filter-bar">
          <div className="search-field">
            <SearchIcon />
            <input
              type="search"
              aria-label="Search properties or units"
              placeholder="Search properties, amenities or units…"
              value={propertyQuery}
              onChange={event => setPropertyQuery(event.target.value)}
            />
          </div>
          {propertyQuery && (
            <button type="button" className="text-link" onClick={() => setPropertyQuery('')}>
              Clear search
            </button>
          )}
        </div>

        {filteredProperties.length > 0 ? (
          filteredProperties.map(property => {
            const allUnits = unitsByPropertyId.get(property.id) ?? [];
            const units = matchesProperty(property) ? allUnits : allUnits.filter(matchesUnit);
            const propCanDelete = deleteBlockReason(state, 'properties', property.id) === null;
            return (
              <section className="panel" key={property.id}>
                <div className="panel-heading wrap-heading">
                  <div className="property-identity">
                    <PropertyGallery property={property} />
                    <div>
                      <h2>{property.name}</h2>
                      <p>{property.address}</p>
                      <p className="property-meta">{[property.propertyType, property.yearBuilt && `Built ${property.yearBuilt}`,
                        `${allUnits.length} ${allUnits.length === 1 ? 'unit' : 'units'}`].filter(Boolean).join(' · ')}</p>
                    </div>
                  </div>
                  <div className="actions">
                    <button
                      type="button"
                      className="text-link"
                      onClick={() => openRecordEditor('units', { propertyId: property.id })}
                    >
                      + Add unit
                    </button>
                    {editButton('properties', property, property.name)}
                    {propCanDelete && (
                      <button
                        type="button"
                        className="text-link danger"
                        aria-label={`Delete ${property.name}`}
                        onClick={() => openDeleteRecord('properties', property, property.name)}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
                {(property.description || property.amenities.length > 0) && (
                  <div className="property-notes">
                    {property.description && <p>{property.description}</p>}
                    {property.amenities.length > 0 && <p>{property.amenities.join(' · ')}</p>}
                  </div>
                )}
                <ResponsiveTable
                  title={`Units at ${property.name}`}
                  columns={[
                    { label: 'Unit' },
                    { label: 'Occupancy' },
                    { label: 'Tenant' },
                    { label: 'Actions', isActions: true },
                  ]}
                  empty="No units added to this property yet."
                  emptyAction={
                    <Button secondary onClick={() => openRecordEditor('units', { propertyId: property.id })}>
                      + Add unit to {property.name}
                    </Button>
                  }
                  rows={units.map(unit => {
                    const lease = activeLeaseByUnitId.get(unit.id);
                    const unitCanDelete = deleteBlockReason(state, 'units', unit.id) === null;
                    return {
                      id: unit.id,
                      cells: [
                        <div className="unit-caption">{unit.name}<small>{describeUnit(unit)}</small></div>,
                        <Status key="occ">{lease ? 'Occupied' : 'Vacant'}</Status>,
                        lease ? tenantName(lease.tenantId) : '—',
                        <span className="actions" key="act">
                          {lease && (
                            <button
                              type="button"
                              className="text-link"
                              onClick={() => setLedgerLeaseId(lease.id)}
                            >
                              Ledger
                            </button>
                          )}
                          {editButton('units', unit, `${property.name} unit ${unit.name}`)}
                          {unitCanDelete && (
                            <button
                              type="button"
                              className="text-link danger"
                              aria-label={`Delete ${property.name} unit ${unit.name}`}
                              onClick={() => openDeleteRecord('units', unit, `${property.name} / ${unit.name}`)}
                            >
                              Delete
                            </button>
                          )}
                        </span>,
                      ],
                    };
                  })}
                />
              </section>
            );
          })
        ) : (
          <section className="panel">
            <div className="empty-state">
              <p className="empty">No properties or units match &ldquo;{propertyQuery}&rdquo;.</p>
              <div className="empty-action">
                <Button secondary onClick={() => setPropertyQuery('')}>Clear search</Button>
              </div>
            </div>
          </section>
        )}
      </>
    ) : (
      <section className="panel">
        <div className="empty-state">
          <p className="empty">Add your first property to start tracking units and occupancy.</p>
          <div className="empty-action">
            <Button onClick={() => openRecordEditor('properties')}>+ Add property</Button>
          </div>
        </div>
      </section>
    );
  } else if (section === 'tenants') {
    const q = tenantQuery.trim().toLowerCase();
    const filteredTenants = q
      ? state.tenants.filter(
          tenant =>
            tenant.name.toLowerCase().includes(q) ||
            tenant.email.toLowerCase().includes(q) ||
            (tenant.phone || '').toLowerCase().includes(q),
        )
      : state.tenants;

    action = <Button onClick={() => openRecordEditor('tenants')}>+ Add tenant</Button>;
    content = (
      <section className="panel">
        {state.tenants.length > 0 && (
          <div className="panel-toolbar">
            <div className="search-field">
              <SearchIcon />
              <input
                type="search"
                aria-label="Search tenants"
                placeholder="Search tenants by name, email, or phone…"
                value={tenantQuery}
                onChange={event => setTenantQuery(event.target.value)}
              />
            </div>
          </div>
        )}
        <ResponsiveTable
          title="Tenants"
          columns={[
            { label: 'Tenant' },
            { label: 'Email' },
            { label: 'Phone', nowrap: true },
            { label: 'Lease' },
            { label: 'Actions', isActions: true },
          ]}
          empty={state.tenants.length ? 'No tenants match your search.' : 'Add a tenant to link them to a lease.'}
          emptyAction={
            state.tenants.length ? (
              <Button secondary onClick={() => setTenantQuery('')}>Clear search</Button>
            ) : (
              <Button onClick={() => openRecordEditor('tenants')}>+ Add tenant</Button>
            )
          }
          rows={filteredTenants.map(tenant => {
            const tenantLeases = leasesByTenantId.get(tenant.id) ?? [];
            const activeLease =
              tenantLeases.find(item => leaseStatus(item, today) === 'Active') ?? tenantLeases.at(-1) ?? null;
            const canDelete = deleteBlockReason(state, 'tenants', tenant.id) === null;
            return {
              id: tenant.id,
              cells: [
                tenant.name,
                tenant.email,
                tenant.phone || '—',
                activeLease ? (
                  <span className="cell-stack">
                    <span>{unitName(activeLease.unitId)}</span>
                    <small className="cell-sub">{leaseStatus(activeLease, today)}</small>
                  </span>
                ) : (
                  '—'
                ),
                <span className="actions" key="act">
                  {activeLease && (
                    <button
                      type="button"
                      className="text-link"
                      aria-label={`Open lease ledger for ${tenant.name}`}
                      onClick={() => setLedgerLeaseId(activeLease.id)}
                    >
                      Ledger
                    </button>
                  )}
                  {editButton('tenants', tenant, tenant.name)}
                  {canDelete && (
                    <button
                      type="button"
                      className="text-link danger"
                      aria-label={`Delete ${tenant.name}`}
                      onClick={() => openDeleteRecord('tenants', tenant, tenant.name)}
                    >
                      Delete
                    </button>
                  )}
                </span>,
              ],
            };
          })}
        />
      </section>
    );
  } else if (section === 'leases') {
    const missingUnit = state.units.length === 0;
    const missingTenant = state.tenants.length === 0;
    const canAddLease = !missingUnit && !missingTenant;

    const q = leaseQuery.trim().toLowerCase();
    const filteredLeases = state.leases.filter(lease => {
      const st = leaseStatus(lease, today);
      if (leaseStatusFilter !== 'All' && st !== leaseStatusFilter) return false;
      if (!q) return true;
      return (
        tenantName(lease.tenantId).toLowerCase().includes(q) ||
        unitName(lease.unitId).toLowerCase().includes(q)
      );
    });

    action = (
      <Button
        disabled={!canAddLease}
        title={!canAddLease ? 'Add at least one unit and one tenant first.' : undefined}
        onClick={() => openRecordEditor('leases')}
      >
        + Add lease
      </Button>
    );

    content = (
      <>
        {!canAddLease && (
          <div className="prereq-banner" role="status">
            <div>
              <strong>Complete setup before adding a lease.</strong>
              <p>
                {missingUnit && missingTenant
                  ? 'Add a property, unit, and tenant before creating your first lease.'
                  : missingUnit
                    ? 'Add at least one unit to a property before creating a lease.'
                    : 'Add at least one tenant before creating a lease.'}
              </p>
            </div>
            <div className="actions">
              {state.properties.length === 0 && (
                <Button onClick={() => openRecordEditor('properties')}>+ Add property</Button>
              )}
              {state.properties.length > 0 && missingUnit && (
                <Button onClick={() => openRecordEditor('units')}>+ Add unit</Button>
              )}
              {missingTenant && (
                <Button secondary={!missingUnit ? false : true} onClick={() => openRecordEditor('tenants')}>
                  + Add tenant
                </Button>
              )}
            </div>
          </div>
        )}

        <section className="panel">
          {state.leases.length > 0 && (
            <div className="panel-toolbar">
              <div className="search-field">
                <SearchIcon />
                <input
                  type="search"
                  aria-label="Search leases"
                  placeholder="Search by tenant or unit…"
                  value={leaseQuery}
                  onChange={event => setLeaseQuery(event.target.value)}
                />
              </div>
              <label className="inline-filter">
                <span>Status</span>
                <select
                  aria-label="Filter leases by status"
                  value={leaseStatusFilter}
                  onChange={event => setLeaseStatusFilter(event.target.value)}
                >
                  {['All', 'Active', 'Upcoming', 'Ended'].map(status => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <ResponsiveTable
            title="Leases"
            columns={[
              { label: 'Tenant' },
              { label: 'Unit' },
              { label: 'Start', nowrap: true },
              { label: 'End', nowrap: true },
              { label: 'Monthly rent', numeric: true },
              { label: 'Due day', numeric: true },
              { label: 'Status' },
              { label: 'Actions', isActions: true },
            ]}
            empty={
              state.leases.length
                ? 'No leases match your filters.'
                : canAddLease
                  ? 'Add a lease to begin generating rent charges and statements.'
                  : 'Once you have a unit and tenant, add your first lease here.'
            }
            emptyAction={
              state.leases.length ? (
                <Button secondary onClick={() => { setLeaseQuery(''); setLeaseStatusFilter('All'); }}>
                  Clear filters
                </Button>
              ) : canAddLease ? (
                <Button onClick={() => openRecordEditor('leases')}>+ Add lease</Button>
              ) : null
            }
            rows={filteredLeases.map(lease => {
              const status = leaseStatus(lease, today);
              const tName = tenantName(lease.tenantId);
              return {
                id: lease.id,
                cells: [
                  tName,
                  unitName(lease.unitId),
                  formatDate(lease.start),
                  formatDate(lease.end),
                  formatMoney(lease.rent),
                  String(lease.dueDay),
                  <Status key="st">{status}</Status>,
                  <span className="actions" key="act">
                    <button
                      type="button"
                      className="text-link"
                      aria-label={`Open lease ledger for ${tName}`}
                      onClick={() => setLedgerLeaseId(lease.id)}
                    >
                      <LedgerIcon /> Ledger
                    </button>
                    {editButton('leases', lease, `lease for ${tName}`)}
                    {status !== 'Ended' && (
                      <button
                        type="button"
                        className="text-link danger"
                        aria-label={`End lease for ${tName}`}
                        onClick={() => openEndLease(lease)}
                      >
                        End lease
                      </button>
                    )}
                  </span>,
                ],
              };
            })}
          />
        </section>
      </>
    );
  } else if (section === 'rent') {
    const roll = rentRoll(state, month, today);
    const missing = missingRentCharges(state, month).length;
    const totals = rentRollTotals(roll);
    const visibleRoll = rentFilter === 'All charges' ? roll : roll.filter(row => row.status === rentFilter);
    const hasOpenBalance = roll.some(row => !row.isCredit && row.balance > 0);

    const cashEntries = cashReceipts(state, month, { includeVoided: true });
    const cashActiveTotal = cashReceiptsTotal(cashEntries);

    const obligationPayments = state.payments
      .filter(item => item.month === month)
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
      .map(payment => ({
        payment,
        charge: payment.chargeId ? chargesById.get(payment.chargeId) ?? null : null,
        lease: leasesById.get(payment.leaseId) ?? null,
        isCrossPeriod: Boolean(payment.date) && payment.month !== payment.date.slice(0, 7),
      }));
    const obligationActiveTotal = obligationPayments.reduce(
      (sum, entry) => sum + (entry.payment.voidedAt ? 0 : entry.payment.amount),
      0,
    );

    const displayedPayments = paymentBasis === 'cash' ? cashEntries : obligationPayments;
    const displayedPaymentTotal = paymentBasis === 'cash' ? cashActiveTotal : obligationActiveTotal;

    const voidedCharges = state.charges.filter(charge => charge.month === month && charge.voidedAt);
    const [selectedYear, selectedMon] = month.split('-');
    const currentMonthStr = today.slice(0, 7);

    // Dynamic Primary CTA Hierarchy (F-20): Promote Record payment when missing === 0.
    action = (
      <>
        <Button
          secondary={missing > 0}
          disabled={generating || !hasOpenBalance}
          title={!hasOpenBalance ? 'No open charges for this month.' : undefined}
          onClick={() => openRecordEditor('payments', null, month)}
        >
          + Record payment
        </Button>
        <Button
          secondary
          disabled={generating || state.leases.length === 0}
          title={state.leases.length === 0 ? 'Add a lease before adding charges.' : undefined}
          onClick={() => openAddCharge('')}
        >
          + Add charge
        </Button>
        <Button
          secondary={missing === 0}
          disabled={generating || missing === 0}
          onClick={() => handleGenerateCharges(month)}
        >
          {generating ? 'Generating…' : missing > 0 ? `Generate charges (${missing})` : 'Charges generated'}
        </Button>
      </>
    );

    content = (
      <>
        <section className="panel">
          <div className="panel-heading ledger-heading">
            <div>
              <h2>Rent ledger</h2>
              <p>
                {formatMonth(month)}
                {missing > 0 && ` · ${missing} base rent ${missing === 1 ? 'charge' : 'charges'} ready to generate`}
              </p>
            </div>
            <div className="ledger-controls">
              <div className="period-picker" role="group" aria-label="Rent period">
                <button
                  type="button"
                  className="period-nav-btn"
                  aria-label="Previous month"
                  disabled={generating}
                  onClick={() => updateRentParams(monthOffset(`${month}-01`, -1))}
                >
                  <ChevronIcon direction="left" />
                </button>
                <select
                  aria-label="Month"
                  disabled={generating}
                  value={selectedMon}
                  onChange={event => updateRentParams(`${selectedYear}-${event.target.value}`)}
                >
                  {MONTHS.map(([val, label]) => (
                    <option key={val} value={val}>{label}</option>
                  ))}
                </select>
                <select
                  aria-label="Year"
                  disabled={generating}
                  value={selectedYear}
                  onChange={event => updateRentParams(`${event.target.value}-${selectedMon}`)}
                >
                  {rentYears.map(year => (
                    <option key={year} value={String(year)}>{year}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className="period-nav-btn"
                  aria-label="Next month"
                  disabled={generating}
                  onClick={() => updateRentParams(monthOffset(`${month}-01`, 1))}
                >
                  <ChevronIcon direction="right" />
                </button>
                {month !== currentMonthStr && (
                  <button
                    type="button"
                    className="button secondary compact"
                    disabled={generating}
                    onClick={() => updateRentParams(currentMonthStr)}
                  >
                    Today
                  </button>
                )}
              </div>

              <label className="inline-filter">
                <span>Status</span>
                <select
                  aria-label="Filter rent ledger by status"
                  value={rentFilter}
                  onChange={event => updateRentParams(month, event.target.value, paymentBasis)}
                >
                  {RENT_STATUS_FILTERS.map(status => (
                    <option key={status} value={status}>{status}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="ledger-totals">
            <div className="metric">
              <span>Net billed</span>
              <strong>{formatMoney(totals.netCharged)}</strong>
              {totals.credits > 0 && (
                <small>{formatMoney(totals.charged)} billed − {formatMoney(totals.credits)} credits</small>
              )}
            </div>
            <div className="metric">
              <span>Collected</span>
              <strong>{formatMoney(totals.collected)}</strong>
              <small>Applied to {formatShortMonth(month)}</small>
            </div>
            <div className="metric">
              <span>Outstanding</span>
              <strong className={totals.overdue > 0 ? 'text-danger' : undefined}>{formatMoney(totals.outstanding)}</strong>
              <small>{totals.overdue > 0 ? `${formatMoney(totals.overdue)} overdue` : 'Zero overdue'}</small>
            </div>
            <div className="metric">
              <span>Cash received</span>
              <strong>{formatMoney(cashActiveTotal)}</strong>
              <small>Dated in {formatShortMonth(month)}</small>
            </div>
          </div>

          <div className="export-bar">
            <span className="export-label">Exports</span>
            <div className="actions">
              <button type="button" className="button secondary compact" onClick={exportRentRollCsv}>
                <DownloadIcon /> Rent Roll CSV
              </button>
              <button type="button" className="button secondary compact" onClick={exportCashReceiptsCsv}>
                <DownloadIcon /> Cash Receipts CSV
              </button>
              <button type="button" className="button secondary compact" onClick={exportPortfolioJson} disabled={backingUp}>
                <DownloadIcon /> {backingUp ? 'Preparing backup…' : 'Portfolio JSON Backup'}
              </button>
            </div>
          </div>

          <ResponsiveTable
            title="Rent ledger"
            columns={[
              { label: 'Tenant' },
              { label: 'Unit' },
              { label: 'Type' },
              { label: 'Due date', nowrap: true },
              { label: 'Charged', numeric: true },
              { label: 'Collected', numeric: true },
              { label: 'Balance', numeric: true },
              { label: 'Status' },
              { label: 'Actions', isActions: true },
            ]}
            empty={
              roll.length
                ? 'No charges match this status filter.'
                : missing
                  ? `Generate ${missing} base rent ${missing === 1 ? 'charge' : 'charges'} to track ${formatMonth(month)}.`
                  : `No charges recorded for ${formatMonth(month)}.`
            }
            emptyAction={
              roll.length ? (
                <Button secondary onClick={() => updateRentParams(month, 'All charges', paymentBasis)}>
                  Show all charges
                </Button>
              ) : missing > 0 ? (
                <Button onClick={() => handleGenerateCharges(month)}>
                  Generate charges ({missing})
                </Button>
              ) : state.leases.length > 0 ? (
                <Button secondary onClick={() => openAddCharge('')}>+ Add charge</Button>
              ) : null
            }
            rows={visibleRoll.map(({ lease, charge, paid, balance, isCredit, creditAmount, status }) => {
              const tName = tenantName(lease?.tenantId);
              const kind = charge.kind ?? 'Rent';
              return {
                id: charge.id,
                cells: [
                  tName,
                  unitName(lease?.unitId),
                  <span className="cell-stack" key="kind">
                    <span>{kind}</span>
                    {charge.description && <small className="cell-sub">{charge.description}</small>}
                  </span>,
                  formatDate(charge.dueDate),
                  isCredit ? `−${formatMoney(creditAmount)}` : formatMoney(charge.amount),
                  isCredit ? '—' : formatMoney(paid),
                  isCredit ? '—' : formatMoney(balance),
                  <Status key="st">{status}</Status>,
                  <span className="actions" key="act">
                    {!isCredit && balance > 0 && (
                      <button
                        type="button"
                        className="text-link"
                        aria-label={`Record payment for ${tName} ${kind}`}
                        onClick={() =>
                          openRecordEditor(
                            'payments',
                            { chargeId: charge.id, leaseId: charge.leaseId, month: charge.month, amount: balance },
                            charge.month,
                          )
                        }
                      >
                        Record payment
                      </button>
                    )}
                    {lease && (
                      <button
                        type="button"
                        className="text-link"
                        aria-label={`Open lease ledger for ${tName}`}
                        onClick={() => setLedgerLeaseId(lease.id)}
                      >
                        Ledger
                      </button>
                    )}
                    <button
                      type="button"
                      className="text-link danger"
                      aria-label={`Void ${formatMonth(charge.month)} ${kind.toLowerCase()} charge for ${tName}`}
                      onClick={() => openVoidCharge(lease, charge)}
                    >
                      Void
                    </button>
                  </span>,
                ],
              };
            })}
          />
        </section>

        <section className="panel">
          <div className="panel-heading wrap-heading">
            <div>
              <h2>Payment history</h2>
              <p>
                {paymentBasis === 'cash'
                  ? `Cash received during ${formatMonth(month)} · ${formatMoney(displayedPaymentTotal)} active`
                  : `Payments applied to ${formatMonth(month)} rent · ${formatMoney(displayedPaymentTotal)} active`}
              </p>
            </div>
            <SegmentedControl
              ariaLabel="Payment history basis"
              value={paymentBasis}
              onChange={nextBasis => updateRentParams(month, rentFilter, nextBasis)}
              options={[
                { value: 'obligation', label: 'For selected rent month' },
                { value: 'cash', label: 'Cash received in selected month' },
              ]}
            />
          </div>

          <ResponsiveTable
            title="Payment history"
            columns={[
              { label: 'Date received', nowrap: true },
              { label: 'Tenant' },
              { label: 'Unit' },
              { label: 'Charge' },
              { label: 'Method' },
              { label: 'Reference' },
              { label: 'Amount', numeric: true },
              { label: 'Status' },
              { label: 'Actions', isActions: true },
            ]}
            empty={
              paymentBasis === 'cash'
                ? `No cash receipts dated in ${formatMonth(month)}.`
                : `No payments applied to ${formatMonth(month)}.`
            }
            rows={displayedPayments.map(({ payment, charge, lease, isCrossPeriod }) => {
              const tName = tenantName(lease?.tenantId);
              return {
                id: payment.id,
                className: payment.voidedAt ? 'row-voided' : undefined,
                cells: [
                  formatDate(payment.date),
                  tName,
                  unitName(lease?.unitId),
                  <span className="cell-stack" key="ch">
                    <span>{charge?.kind ?? 'Rent'}</span>
                    {isCrossPeriod && (
                      <span className="status cross-period">
                        {paymentBasis === 'cash'
                          ? `Applied to ${formatShortMonth(payment.month)}`
                          : `Received ${formatShortMonth(payment.date.slice(0, 7))}`}
                      </span>
                    )}
                  </span>,
                  payment.method,
                  payment.reference || '—',
                  formatMoney(payment.amount),
                  payment.voidedAt ? (
                    <span className="cell-stack" key="st">
                      <Status>Voided</Status>
                      {payment.voidedReason && <small className="void-reason">{payment.voidedReason}</small>}
                    </span>
                  ) : (
                    <Status key="st" tone="active">Recorded</Status>
                  ),
                  <span className="actions" key="act">
                    {lease && (
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => setLedgerLeaseId(lease.id)}
                      >
                        Ledger
                      </button>
                    )}
                    {!payment.voidedAt && (
                      <button
                        type="button"
                        className="text-link danger"
                        aria-label={`Void payment from ${tName}`}
                        onClick={() => openVoidPayment(payment)}
                      >
                        Void
                      </button>
                    )}
                  </span>,
                ],
              };
            })}
          />
        </section>

        {voidedCharges.length > 0 && (
          <section className="panel">
            <div className="panel-heading">
              <div>
                <h2>Voided charges</h2>
                <p>Immutable audit history for {formatMonth(month)}</p>
              </div>
            </div>
            <ResponsiveTable
              title="Voided rent charges"
              columns={[
                { label: 'Tenant' },
                { label: 'Unit' },
                { label: 'Type' },
                { label: 'Amount', numeric: true },
                { label: 'Voided on', nowrap: true },
                { label: 'Reason' },
              ]}
              empty="No voided charges this month."
              rows={voidedCharges.map(charge => {
                const lease = leasesById.get(charge.leaseId);
                return {
                  id: charge.id,
                  className: 'row-voided',
                  cells: [
                    tenantName(lease?.tenantId),
                    unitName(lease?.unitId),
                    charge.kind ?? 'Rent',
                    formatMoney(charge.amount),
                    formatDate(charge.voidedAt),
                    charge.voidedReason || '—',
                  ],
                };
              })}
            />
          </section>
        )}
      </>
    );
  } else {
    // Maintenance screen (Task 7.3, AC-4)
    const canAddWorkOrder = state.units.length > 0;
    const q = maintQuery.trim().toLowerCase();

    const filteredTickets = state.maintenance.filter(ticket => {
      if (maintStatus !== 'All' && ticket.status !== maintStatus) return false;
      if (maintPriority !== 'All' && ticket.priority !== maintPriority) return false;
      if (maintCategory !== 'All' && (ticket.category ?? 'General') !== maintCategory) return false;
      if (maintProperty !== 'All') {
        const unit = unitsById.get(ticket.unitId);
        if (!unit || unit.propertyId !== maintProperty) return false;
      }
      if (!q) return true;
      return (
        ticket.title.toLowerCase().includes(q) ||
        (ticket.description || '').toLowerCase().includes(q) ||
        unitName(ticket.unitId).toLowerCase().includes(q) ||
        (ticket.assignee || '').toLowerCase().includes(q) ||
        (ticket.vendorContact || '').toLowerCase().includes(q)
      );
    });

    const hasActiveFilters =
      Boolean(q) ||
      maintProperty !== 'All' ||
      maintStatus !== 'All' ||
      maintPriority !== 'All' ||
      maintCategory !== 'All';

    const openCount = filteredTickets.filter(t => t.status === 'Open').length;
    const inProgressCount = filteredTickets.filter(t => t.status === 'In progress').length;
    const highCount = filteredTickets.filter(t => t.status !== 'Resolved' && t.priority === 'High').length;
    const filteredSpend = filteredTickets.reduce((sum, t) => sum + (t.cost ?? 0), 0);

    action = (
      <Button
        disabled={!canAddWorkOrder}
        title={!canAddWorkOrder ? 'Add a property and unit before creating work orders.' : undefined}
        onClick={() => openRecordEditor('maintenance')}
      >
        + New work order
      </Button>
    );

    content = (
      <>
        {!canAddWorkOrder && (
          <div className="prereq-banner" role="status">
            <div>
              <strong>Add a unit before tracking maintenance.</strong>
              <p>Work orders attach to a specific unit so repair spend stays linked to your property history.</p>
            </div>
            <div className="actions">
              {state.properties.length === 0 ? (
                <Button onClick={() => openRecordEditor('properties')}>+ Add property</Button>
              ) : (
                <Button onClick={() => openRecordEditor('units')}>+ Add unit</Button>
              )}
            </div>
          </div>
        )}

        <section className="panel">
          <div className="ledger-totals maint-totals">
            <div className="metric">
              <span>Open</span>
              <strong>{openCount}</strong>
            </div>
            <div className="metric">
              <span>In progress</span>
              <strong>{inProgressCount}</strong>
            </div>
            <div className="metric">
              <span>High priority</span>
              <strong className={highCount > 0 ? 'text-danger' : undefined}>{highCount}</strong>
            </div>
            <div className="metric">
              <span>Repair spend</span>
              <strong>{formatMoney(filteredSpend)}</strong>
              <small>{hasActiveFilters ? 'Matching filters' : 'All work orders'}</small>
            </div>
          </div>

          <div className="panel-toolbar maint-filters">
            <div className="search-field">
              <SearchIcon />
              <input
                type="search"
                aria-label="Search work orders"
                placeholder="Search title, description, unit, assignee, vendor…"
                value={maintQuery}
                onChange={event => setMaintQuery(event.target.value)}
              />
            </div>
            <select
              aria-label="Filter by property"
              value={maintProperty}
              onChange={event => setMaintProperty(event.target.value)}
            >
              <option value="All">All properties</option>
              {state.properties.map(prop => (
                <option key={prop.id} value={prop.id}>{prop.name}</option>
              ))}
            </select>
            <select
              aria-label="Filter by status"
              value={maintStatus}
              onChange={event => setMaintStatus(event.target.value)}
            >
              <option value="All">All statuses</option>
              {MAINTENANCE_STATUSES.map(status => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
            <select
              aria-label="Filter by priority"
              value={maintPriority}
              onChange={event => setMaintPriority(event.target.value)}
            >
              <option value="All">All priorities</option>
              {MAINTENANCE_PRIORITIES.map(priority => (
                <option key={priority} value={priority}>{priority}</option>
              ))}
            </select>
            <select
              aria-label="Filter by category"
              value={maintCategory}
              onChange={event => setMaintCategory(event.target.value)}
            >
              <option value="All">All categories</option>
              {MAINTENANCE_CATEGORIES.map(category => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
            {hasActiveFilters && (
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  setMaintQuery('');
                  setMaintProperty('All');
                  setMaintStatus('All');
                  setMaintPriority('All');
                  setMaintCategory('All');
                }}
              >
                Clear filters
              </button>
            )}
          </div>

          <ResponsiveTable
            title="Work orders"
            columns={[
              { label: 'Work order' },
              { label: 'Unit' },
              { label: 'Priority' },
              { label: 'Status' },
              { label: 'Cost', numeric: true },
              { label: 'Assignee / Vendor' },
              { label: 'Dates', nowrap: true },
              { label: 'Actions', isActions: true },
            ]}
            empty={
              state.maintenance.length
                ? 'No work orders match the selected filters.'
                : 'Create a work order to track repairs, vendors, and costs.'
            }
            emptyAction={
              hasActiveFilters ? (
                <Button
                  secondary
                  onClick={() => {
                    setMaintQuery('');
                    setMaintProperty('All');
                    setMaintStatus('All');
                    setMaintPriority('All');
                    setMaintCategory('All');
                  }}
                >
                  Clear filters
                </Button>
              ) : canAddWorkOrder ? (
                <Button onClick={() => openRecordEditor('maintenance')}>+ New work order</Button>
              ) : null
            }
            rows={filteredTickets.map(ticket => ({
              id: ticket.id,
              cells: [
                <span className="cell-stack" key="wo">
                  <span className="entry-title">
                    <strong>{ticket.title}</strong>
                    <span className="category-tag">{ticket.category ?? 'General'}</span>
                  </span>
                  {ticket.description && <small className="cell-sub">{ticket.description}</small>}
                  {ticket.resolutionNotes && (
                    <small className="cell-sub">Resolution: {ticket.resolutionNotes}</small>
                  )}
                </span>,
                unitName(ticket.unitId),
                <Status key="pr">{ticket.priority}</Status>,
                <Status key="st">{ticket.status}</Status>,
                ticket.cost != null ? formatMoney(ticket.cost) : '—',
                <span className="cell-stack" key="asg">
                  <span>{ticket.assignee || 'Unassigned'}</span>
                  {ticket.vendorContact && <small className="cell-sub">{ticket.vendorContact}</small>}
                </span>,
                <span className="cell-stack" key="dt">
                  <span>{formatDate(ticket.date)}</span>
                  {ticket.resolvedAt && <small className="cell-sub">Resolved {formatDate(ticket.resolvedAt)}</small>}
                </span>,
                <span className="actions" key="act">
                  {editButton('maintenance', ticket, ticket.title)}
                  <button
                    type="button"
                    className="text-link danger"
                    aria-label={`Delete ${ticket.title}`}
                    onClick={() => openDeleteRecord('maintenance', ticket, ticket.title)}
                  >
                    Delete
                  </button>
                </span>,
              ],
            }))}
          />
        </section>
      </>
    );
  }

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <div className="shell">
        <aside className="sidebar">
          <div className="sidebar-top">
            <a className="brand" href="#overview">
              <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
              <span>PropertyOS</span>
            </a>
            <div className="sidebar-footer mobile-account">
              <span className="avatar" aria-hidden="true">{displayName.slice(0, 1).toUpperCase()}</span>
              <div className="account-meta">
                <strong title={displayName}>{displayName}</strong>
                <button
                  type="button"
                  className="workspace-switch"
                  disabled={signingOut}
                  onClick={signOut}
                >
                  {signingOut ? 'Signing out…' : 'Sign out'}
                </button>
              </div>
            </div>
          </div>

          <div className="organization-name" title={organizationName}>{organizationName}</div>

          <nav aria-label="Workspace">
            {Object.entries(SECTIONS).map(([key, item]) => (
              <a
                key={key}
                href={key === 'rent' ? buildRentHash(month, rentFilter, paymentBasis) : '#' + key}
                aria-current={key === section ? 'page' : undefined}
              >
                <span className="nav-icon" aria-hidden="true"><NavIcon name={key} /></span>
                <span>{item.label}</span>
              </a>
            ))}
          </nav>

          <div className="sidebar-footer desktop-account">
            <span className="avatar" aria-hidden="true">{displayName.slice(0, 1).toUpperCase()}</span>
            <div className="account-meta">
              <strong title={displayName}>{displayName}</strong>
              <button
                type="button"
                className="workspace-switch"
                disabled={signingOut}
                onClick={signOut}
              >
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </div>
          </div>
        </aside>

        <main id="main" tabIndex={-1}>
          <div ref={scrollSentinelRef} className="scroll-sentinel" aria-hidden="true" />
          <div className={headerScrolled ? 'page-header-bar is-scrolled' : 'page-header-bar'}>
            <div className="page-header">
              <div>
                <h1>{SECTIONS[section].heading}</h1>
                {section === 'overview' && state.properties.length > 0 && today && (
                  <p>{formatMonth(today.slice(0, 7))} portfolio activity</p>
                )}
              </div>
              {action && <div className="actions">{action}</div>}
            </div>
          </div>
          <div className="workspace-content">{content}</div>
        </main>
      </div>

      {ledgerLeaseId && (
        <LeaseLedgerDrawer
          leaseId={ledgerLeaseId}
          state={state}
          today={today}
          organizationName={organizationName}
          unitName={unitName}
          tenantName={tenantName}
          onClose={() => setLedgerLeaseId(null)}
          onAddCharge={id => openAddCharge(id)}
          onRecordPayment={row =>
            openRecordEditor(
              'payments',
              { chargeId: row.charge.id, leaseId: row.charge.leaseId, month: row.charge.month, amount: row.balance },
              row.charge.month,
            )
          }
          onVoidCharge={openVoidCharge}
          onVoidPayment={payment => openVoidPayment(payment)}
        />
      )}

      {dialog?.type === 'record' && dialog.collection === 'properties' && (
        <PropertyEditor
          record={dialog.record}
          units={unitsByPropertyId.get(dialog.record?.id) ?? []}
          onSave={handleSave}
          onSavingChange={value => { dialogSavingRef.current = value; }}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.type === 'record' && dialog.collection !== 'properties' && (
        <RecordEditorDialog
          key={`${dialog.collection}:${dialog.record?.id ?? 'new'}:${dialog.month ?? ''}:${dialog.record?.chargeId ?? ''}`}
          editor={dialog}
          state={state}
          today={today}
          unitName={unitName}
          tenantName={tenantName}
          onSave={handleSave}
          onDeleteRequest={(col, rec) =>
            openDeleteRecord(
              col,
              rec,
              col === 'units'
                ? unitName(rec.id)
                : rec.name || rec.title || 'this record',
            )
          }
          onSavingChange={value => { dialogSavingRef.current = value; }}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.type === 'add-charge' && (
        <AddChargeDialog
          key={`add-charge:${dialog.leaseId}:${dialog.month}`}
          state={state}
          initialMonth={dialog.month}
          initialLeaseId={dialog.leaseId}
          today={today}
          unitName={unitName}
          tenantName={tenantName}
          onSave={handleSave}
          onSavingChange={value => { dialogSavingRef.current = value; }}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.type === 'void-payment' && (
        <VoidPaymentDialog
          key={`void-payment:${dialog.payment.id}`}
          payment={dialog.payment}
          lease={leasesById.get(dialog.payment.leaseId)}
          unitName={unitName}
          tenantName={tenantName}
          onVoidPayment={(paymentId, reason) => handleVoidPayment(paymentId, reason, dialog.returnTo)}
          onSavingChange={value => { dialogSavingRef.current = value; }}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.type === 'void-charge' && (
        <VoidChargeDialog
          key={`void-charge:${dialog.charge.id}`}
          charge={dialog.charge}
          lease={dialog.lease}
          state={state}
          unitName={unitName}
          tenantName={tenantName}
          onVoidCharge={handleVoidCharge}
          onVoidBlockingPayment={(payment, charge) =>
            openVoidPayment(payment, { type: 'void-charge', charge })
          }
          onSavingChange={value => { dialogSavingRef.current = value; }}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.type === 'end-lease' && (
        <EndLeaseDialog
          key={`end-lease:${dialog.lease.id}`}
          lease={dialog.lease}
          state={state}
          today={today}
          unitName={unitName}
          tenantName={tenantName}
          onEndLease={handleEndLease}
          onVoidBlockingPayment={payment =>
            openVoidPayment(payment, { type: 'end-lease', lease: dialog.lease })
          }
          onSavingChange={value => { dialogSavingRef.current = value; }}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.type === 'delete' && (
        <DeleteDialog
          key={`delete:${dialog.collection}:${dialog.record.id}`}
          collection={dialog.collection}
          record={dialog.record}
          label={dialog.label}
          onDelete={handleDelete}
          onSavingChange={value => { dialogSavingRef.current = value; }}
          onClose={() => setDialog(null)}
        />
      )}

      {notice && (
        <div
          key={notice.id}
          className={'notice ' + notice.tone}
          role={notice.tone === 'error' ? 'alert' : 'status'}
          aria-live={notice.tone === 'error' ? 'assertive' : 'polite'}
        >
          {notice.tone === 'error' && <span className="notice-icon"><AlertIcon /></span>}
          <span className="notice-text">{notice.text}</span>
          {notice.staleVersion && (
            <button
              type="button"
              className="notice-action"
              onClick={() => window.location.reload()}
            >
              Reload
            </button>
          )}
          <button
            type="button"
            className="notice-close"
            aria-label="Dismiss notification"
            onClick={() => setNotice(null)}
          >
            <CloseIcon />
          </button>
        </div>
      )}
    </>
  );
}
