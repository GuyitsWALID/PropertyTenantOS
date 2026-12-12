'use client';

import { useEffect, useRef, useState } from 'react';
import { missingRentCharges, monthOffset, rentRoll, validRentMonth } from '../portfolio.mjs';
import { endPortfolioLease, generateMonthlyRent, savePortfolioRecord, voidPortfolioCharge, voidPortfolioPayment } from './actions.js';
import { getAuthClient } from './auth-client.js';

const sections = {
  overview: ['Portfolio overview', '◫'],
  properties: ['Properties', '▥'],
  tenants: ['Tenants', '♙'],
  leases: ['Leases', '▤'],
  rent: ['Rent', '$'],
  maintenance: ['Maintenance', '◇'],
};
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2, minimumFractionDigits: 0 });
const money = cents => dollars.format(cents / 100);
const monthName = month => new Date(month + '-01T12:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
const leaseStatus = (lease, today) => today < lease.start ? 'Upcoming' : today > lease.end ? 'Ended' : 'Active';

function Button({ children, onClick, secondary = false, disabled = false }) {
  return <button type="button" className={'button ' + (secondary ? 'secondary' : 'primary')} onClick={onClick} disabled={disabled}>{children}</button>;
}

function Status({ children }) {
  return <span className={'status ' + String(children).toLowerCase().replaceAll(' ', '-')}>{children}</span>;
}

function Table({ title, columns, rows, empty }) {
  return <div className="table-wrap">
    {rows.length ? <table aria-label={title}>
      <thead><tr>{columns.map(column => <th scope="col" key={column}>{column}</th>)}</tr></thead>
      <tbody>{rows.map(({ id, cells }) => <tr key={id}>{cells.map((cell, index) => <td key={columns[index]}>{cell}</td>)}</tr>)}</tbody>
    </table> : <p className="empty">{empty}</p>}
  </div>;
}

function Overview({ state, today, edit, unitName, tenantName, openRentMonth }) {
  const month = today.slice(0, 7);
  const ledger = rentRoll(state, null, today);
  const current = ledger.filter(({ charge }) => charge.month === month);
  const overdue = ledger.filter(row => row.status === 'Overdue').sort((a, b) => a.charge.dueDate.localeCompare(b.charge.dueDate));
  const collected = current.reduce((total, row) => total + row.paid, 0);
  const expected = current.reduce((total, row) => total + row.charge.amount, 0);
  const missing = missingRentCharges(state, month).length;
  const active = state.leases.filter(lease => leaseStatus(lease, today) === 'Active').length;
  const open = state.maintenance.filter(ticket => ticket.status !== 'Resolved');
  const history = Array.from({ length: 6 }, (_, i) => {
    const period = monthOffset(today, i - 5);
    return { period, total: state.payments.filter(payment => payment.month === period && !payment.voidedAt).reduce((sum, item) => sum + item.amount, 0) };
  });
  const chartMax = Math.max(1, ...history.map(item => item.total));
  const stats = [
    ['Rent collected', money(collected), money(expected) + ' charged this month' + (missing ? ' · ' + missing + (missing === 1 ? ' charge' : ' charges') + ' not generated' : ''), 'rent'],
    ['Outstanding rent', money(expected - collected), money(overdue.reduce((total, row) => total + row.balance, 0)) + ' overdue across all months', 'rent'],
    ['Occupancy', state.units.length ? Math.round(active / state.units.length * 100) + '%' : '0%', active + ' of ' + state.units.length + ' units occupied', 'properties'],
    ['Open work orders', open.length, open.filter(ticket => ticket.priority === 'High').length + ' high priority', 'maintenance'],
  ];
  return <>
    <div className="metrics">{stats.map(([label, value, detail, route]) => <a className="metric" href={'#' + route} key={label}>
      <span>{label}</span><strong>{value}</strong><small>{detail}</small>
    </a>)}</div>
    <div className="overview-grid">
      <section className="panel collections">
        <header className="panel-heading"><div><h2>Rent collections</h2><p>Payments recorded by rent month</p></div><span className="chart-period">Last 6 months</span></header>
        <div className="chart" role="list" aria-label="Monthly rent collections">
          {history.map(({ period, total }) => <div className="chart-column" role="listitem" key={period}>
            <div className="chart-track"><div className={'bar ' + (period === month ? 'current' : '')} style={{ height: (total / chartMax * 100) + '%' }}>
              <span className="bar-value">{money(total)}</span>
            </div></div>
            <span>{monthName(period).slice(0, 3)}</span>
          </div>)}
        </div>
      </section>
      <section className="panel work">
        <header className="panel-heading"><div><h2>Work orders</h2><p>Open and in progress</p></div><a className="text-link" href="#maintenance">View all</a></header>
        {open.length ? <ul className="work-list">{open.slice(0, 4).map(ticket => <li key={ticket.id}>
          <button onClick={() => edit('maintenance', ticket)}><span><strong>{ticket.title}</strong><small>{unitName(ticket.unitId)}</small></span><Status>{ticket.priority}</Status></button>
        </li>)}</ul> : <p className="empty">No open work orders.</p>}
      </section>
    </div>
    <section className="panel">
      <header className="panel-heading"><div><h2>Overdue rent</h2><p>{overdue.length} {overdue.length === 1 ? 'charge' : 'charges'} past due</p></div></header>
      <Table title="Overdue rent" columns={['Tenant', 'Unit', 'Due date', 'Balance', 'Actions']} empty="No rent charges are overdue."
        rows={overdue.slice(0, 5).map(({ lease, charge, balance }) => ({
          id: charge.leaseId + '/' + charge.month,
          cells: [tenantName(lease.tenantId), unitName(lease.unitId), charge.dueDate, money(balance),
            <button className="text-link" onClick={() => openRentMonth(charge.month, 'Overdue')}>View {monthName(charge.month)}</button>],
        }))} />
    </section>
    <section className="panel property-summary">
      <header className="panel-heading"><div><h2>Properties</h2><p>Occupancy across the portfolio</p></div><a className="text-link" href="#properties">View properties</a></header>
      {state.properties.length ? <div className="property-grid">{state.properties.map(property => {
        const units = state.units.filter(unit => unit.propertyId === property.id);
        const occupied = units.filter(unit => state.leases.some(lease => lease.unitId === unit.id && leaseStatus(lease, today) === 'Active')).length;
        return <article key={property.id}><h3>{property.name}</h3><p>{property.address}</p>
          <div className="occupancy"><span style={{ width: (units.length ? occupied / units.length * 100 : 0) + '%' }} /></div>
          <small>{occupied} of {units.length} units occupied</small>
        </article>;
      })}</div> : <p className="empty">Add a property to track occupancy.</p>}
    </section>
  </>;
}

const editors = {
  properties: ['property', 'Add property'],
  units: ['unit', 'Add unit'],
  tenants: ['tenant', 'Add tenant'],
  leases: ['lease', 'Add lease'],
  payments: ['payment', 'Record payment'],
  maintenance: ['work order', 'New work order'],
};

function RecordEditor({ editor, state, today, month, unitName, tenantName, onSave, onClose }) {
  const dialog = useRef(null);
  const submissionId = useRef(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const { collection, record } = editor;
  useEffect(() => { dialog.current.showModal(); }, []);
  const options = (list, label) => list.map(item => [item.id, label(item)]);
  const choices = list => list.map(value => [value, value]);
  const fields = {
    properties: [['name', 'Property name'], ['address', 'Address']],
    units: [['propertyId', 'Property', options(state.properties, item => item.name)], ['name', 'Unit name or number']],
    tenants: [['name', 'Full name'], ['email', 'Email', 'email'], ['phone', 'Phone', 'tel', '']],
    leases: [['unitId', 'Unit', options(state.units, item => unitName(item.id))],
      ['tenantId', 'Tenant', options(state.tenants, item => item.name)], ['start', 'Start date', 'date', today],
      ['end', 'End date', 'date'], ['rent', 'Monthly rent (USD)', 'number'], ['dueDay', 'Rent due day', 'day', 1]],
    payments: [['leaseId', 'Charge', options(rentRoll(state, month, today).filter(row => row.balance > 0).map(row => row.lease),
      lease => tenantName(lease.tenantId) + ' · ' + unitName(lease.unitId))], ['date', 'Payment date', 'date', today],
      ['amount', 'Amount (USD)', 'number'], ['method', 'Method', choices(['Bank transfer', 'Check', 'Cash', 'Card', 'Other']), 'Bank transfer'],
      ['reference', 'Payment reference (optional)']],
    maintenance: [['title', 'Work order title'], ['unitId', 'Unit', options(state.units, item => unitName(item.id))],
      ['priority', 'Priority', choices(['Low', 'Normal', 'High']), 'Normal'],
      ['status', 'Status', choices(['Open', 'In progress', 'Resolved']), 'Open'], ['assignee', 'Assignee', 'text', '']],
  }[collection];

  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    for (const [key, label, type] of fields) {
      values[key] = values[key].trim();
      if (!values[key] && !['phone', 'assignee', 'reference'].includes(key)) {
        setError(label + ' is required.');
        return;
      }
      if (type === 'number') values[key] = Math.round(Number(values[key]) * 100);
      if (type === 'day') values[key] = Number(values[key]);
    }
    if (collection === 'payments') values.month = month;
    submissionId.current ??= record?.id ?? crypto.randomUUID();
    setError('');
    setSaving(true);
    try {
      await onSave(collection, { ...record, ...values, id: submissionId.current, ...(collection === 'maintenance' && { date: record?.date ?? today }) });
      dialog.current?.close();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return <dialog ref={dialog} onClose={onClose} onCancel={event => { if (saving) event.preventDefault(); }} aria-labelledby="editor-title">
    <form onSubmit={submit}>
      <header className="dialog-header"><div><h2 id="editor-title">{record?.id ? 'Edit ' + editors[collection][0] : editors[collection][1]}</h2>
        {collection === 'payments' && <small>{monthName(month)}</small>}</div>
        <button type="button" className="close" aria-label="Close form" disabled={saving} onClick={() => dialog.current.close()}>×</button></header>
      <div className="fields">{fields.map(([key, label, type = 'text', initial = '']) => {
        const value = record?.[key] ?? initial;
        const required = !['phone', 'assignee', 'reference'].includes(key);
        return <label key={key}>{label}{Array.isArray(type)
          ? <select name={key} defaultValue={value} required={required}><option value="">Choose {label.toLowerCase()}</option>
            {type.map(([id, name]) => <option value={id} key={id}>{name}</option>)}</select>
          : <input name={key} type={type === 'day' ? 'number' : type} required={required} defaultValue={type === 'number' && value !== '' ? value / 100 : value}
              {...(type === 'number' ? { min: '0.01', step: '0.01', max: '100000000' }
                : type === 'day' ? { min: 1, max: 31, step: 1 } : { maxLength: 200 })} />}</label>;
      })}</div>
      {error && <p className="error" role="alert">{error}</p>}
      <footer className="dialog-footer"><button type="button" className="button secondary" disabled={saving} onClick={() => dialog.current.close()}>Cancel</button>
        <button className="button primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button></footer>
    </form>
  </dialog>;
}

export default function Workspace({ initialState, today, userName, organizationName, managedAuth }) {
  const [state, setState] = useState(initialState);
  const [section, setSection] = useState('overview');
  const [month, setMonth] = useState(today.slice(0, 7));
  const [rentFilter, setRentFilter] = useState('All charges');
  const [generating, setGenerating] = useState(false);
  const [editor, setEditor] = useState(null);
  const [notice, setNotice] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    function syncSection() {
      const next = location.hash.slice(1);
      if (!next || Object.hasOwn(sections, next)) setSection(next || 'overview');
    }
    syncSection();
    addEventListener('hashchange', syncSection);
    return () => removeEventListener('hashchange', syncSection);
  }, []);

  const edit = (collection, record) => {
    setNotice('');
    setEditor({ collection, record });
  };
  async function signOut() {
    setSigningOut(true);
    try {
      const { error } = await getAuthClient(managedAuth).signOut();
      if (error) throw Error(error.message);
      window.location.assign('/sign-in');
    } catch {
      setNotice('Could not sign out. Please try again.');
      setSigningOut(false);
    }
  }
  async function save(collection, record) {
    const result = await savePortfolioRecord(collection, record);
    if (result.error) throw Error(result.error);
    setState(result.state);
    setNotice(collection === 'payments' ? 'Payment recorded.' : 'Changes saved.');
  }
  async function generateCharges() {
    setGenerating(true);
    setNotice('');
    try {
      const result = await generateMonthlyRent(month);
      if (result.error) throw Error(result.error);
      setState(result.state);
      setRentFilter('All charges');
      setNotice(result.count ? 'Generated ' + result.count + (result.count === 1 ? ' charge.' : ' charges.') : 'All charges already exist for this month.');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setGenerating(false);
    }
  }

  async function endLeaseRecord(lease) {
    const next = prompt('End this lease on which date? Use YYYY-MM-DD. Future unpaid charges will be voided.',
      today < lease.start ? lease.start : today);
    if (next === null) return;
    setNotice('');
    try {
      const result = await endPortfolioLease(lease.id, next.trim());
      if (result.error) throw Error(result.error);
      setState(result.state);
      setNotice(result.voided ? 'Lease ended. ' + result.voided +
        (result.voided === 1 ? ' future charge voided.' : ' future charges voided.') : 'Lease ended.');
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function voidChargeRecord(lease, charge) {
    const reason = prompt('Why are you voiding the ' + monthName(charge.month) + ' rent charge for ' + tenantName(lease.tenantId) + '?');
    if (reason === null) return;
    setNotice('');
    try {
      const result = await voidPortfolioCharge(lease.id, charge.month, reason);
      if (result.error) throw Error(result.error);
      setState(result.state);
      setNotice('Rent charge voided.');
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function voidPaymentRecord(payment) {
    const reason = prompt('Why are you voiding this payment?');
    if (reason === null) return;
    setNotice('');
    try {
      const result = await voidPortfolioPayment(payment.id, reason);
      if (result.error) throw Error(result.error);
      setState(result.state);
      setNotice('Payment voided.');
    } catch (error) {
      setNotice(error.message);
    }
  }

  function openRentMonth(period, filter = 'All charges') {
    setMonth(period);
    setRentFilter(filter);
    location.hash = 'rent';
  }
  const find = (list, id) => state[list].find(item => item.id === id);
  const tenantName = id => find('tenants', id)?.name ?? 'Unknown tenant';
  const unitName = id => {
    const unit = find('units', id);
    return unit ? find('properties', unit.propertyId)?.name + ' / ' + unit.name : 'Unknown unit';
  };
  const editButton = (collection, item, label) => <button className="text-link" aria-label={'Edit ' + label} onClick={() => edit(collection, item)}>Edit</button>;

  let content;
  let action;
  if (section === 'overview') {
    if (state.leases.length) action = <Button onClick={() => openRentMonth(today.slice(0, 7))}>Open rent ledger</Button>;
    else if (state.units.length && state.tenants.length) action = <Button onClick={() => edit('leases')}>Add a lease</Button>;
    else if (state.units.length) action = <Button onClick={() => edit('tenants')}>Add a tenant</Button>;
    else if (state.properties.length) action = <Button onClick={() => edit('units')}>Add a unit</Button>;
    content = state.properties.length ? <Overview {...{ state, today, edit, unitName, tenantName, openRentMonth }} />
      : <section className="workspace-start" aria-labelledby="start-title">
        <div><h2 id="start-title">Add your first property</h2><p>Start with a property and its address. You can add units, tenants, and leases from there.</p>
          <Button onClick={() => edit('properties')}>Add property</Button></div>
        <ol><li>Property</li><li>Units</li><li>Tenants and leases</li></ol>
      </section>;
  } else if (section === 'properties') {
    action = <><Button secondary onClick={() => edit('units')}>+ Add unit</Button><Button onClick={() => edit('properties')}>+ Add property</Button></>;
    content = state.properties.length ? state.properties.map(property => <section className="panel" key={property.id}>
      <header className="panel-heading"><div><h2>{property.name}</h2><p>{property.address}</p></div>{editButton('properties', property, property.name)}</header>
      <Table title={'Units at ' + property.name} columns={['Unit', 'Occupancy', 'Tenant', 'Actions']} empty="Add a unit to this property."
        rows={state.units.filter(unit => unit.propertyId === property.id).map(unit => {
          const lease = state.leases.find(item => item.unitId === unit.id && leaseStatus(item, today) === 'Active');
          return { id: unit.id, cells: [unit.name, <Status>{lease ? 'Occupied' : 'Vacant'}</Status>, lease ? tenantName(lease.tenantId) : '—', editButton('units', unit, property.name + ' unit ' + unit.name)] };
        })} />
    </section>) : <section className="panel"><p className="empty">Add a property to start tracking units.</p></section>;
  } else if (section === 'tenants') {
    action = <Button onClick={() => edit('tenants')}>+ Add tenant</Button>;
    content = <section className="panel"><Table title="Tenants" columns={['Tenant', 'Email', 'Phone', 'Actions']} empty="Add a tenant to get started."
      rows={state.tenants.map(tenant => ({ id: tenant.id, cells: [tenant.name, tenant.email, tenant.phone || '—', editButton('tenants', tenant, tenant.name)] }))} /></section>;
  } else if (section === 'leases') {
    action = <Button onClick={() => edit('leases')}>+ Add lease</Button>;
    content = <section className="panel"><Table title="Leases" columns={['Tenant', 'Unit', 'Start', 'End', 'Monthly rent', 'Due day', 'Status', 'Actions']} empty="Add a lease to get started."
      rows={state.leases.map(lease => {
        const status = leaseStatus(lease, today);
        return { id: lease.id, cells: [tenantName(lease.tenantId), unitName(lease.unitId), lease.start, lease.end, money(lease.rent),
          lease.dueDay, <Status>{status}</Status>, <span className="actions">{editButton('leases', lease, 'lease for ' + tenantName(lease.tenantId))}
            {status !== 'Ended' && <button className="text-link" aria-label={'End lease for ' + tenantName(lease.tenantId)}
              onClick={() => endLeaseRecord(lease)}>End lease</button>}</span>] };
      })} /></section>;
  } else if (section === 'rent') {
    const roll = rentRoll(state, month, today);
    const missing = missingRentCharges(state, month).length;
    const visible = rentFilter === 'All charges' ? roll : roll.filter(row => row.status === rentFilter);
    const totals = [
      ['Charged', roll.reduce((sum, row) => sum + row.charge.amount, 0)],
      ['Collected', roll.reduce((sum, row) => sum + row.paid, 0)],
      ['Outstanding', roll.reduce((sum, row) => sum + row.balance, 0)],
      ['Overdue', roll.reduce((sum, row) => sum + (row.status === 'Overdue' ? row.balance : 0), 0)],
    ];
    const payments = state.payments.filter(item => item.month === month).sort((a, b) => b.date.localeCompare(a.date));
    const voidedCharges = state.charges.filter(charge => charge.month === month && charge.voidedAt);
    action = <><Button secondary disabled={generating || !roll.some(row => row.balance > 0)} onClick={() => edit('payments')}>+ Record payment</Button>
      <Button disabled={generating || missing === 0} onClick={generateCharges}>{generating ? 'Generating…' : 'Generate charges'}</Button></>;
    content = <>
      <section className="panel">
        <header className="panel-heading ledger-heading"><div><h2>Rent ledger</h2><p>{monthName(month)}{missing > 0 && (' · ' + missing + (missing === 1 ? ' charge to generate' : ' charges to generate'))}</p></div>
          <div className="actions">
            <label className="month-control">Rent month <input type="month" disabled={generating} value={month} onChange={event => { if (validRentMonth(event.target.value)) setMonth(event.target.value); }} /></label>
            <label className="month-control">Status <select value={rentFilter} onChange={event => setRentFilter(event.target.value)}>
              {['All charges', 'Open', 'Partial', 'Overdue', 'Paid'].map(status => <option key={status}>{status}</option>)}
            </select></label>
          </div></header>
        <div className="ledger-totals">{totals.map(([label, value]) => <div className="metric" key={label}><span>{label}</span><strong>{money(value)}</strong></div>)}</div>
        <Table title="Rent ledger" columns={['Tenant', 'Unit', 'Due date', 'Charged', 'Collected', 'Balance', 'Status', 'Actions']}
          empty={roll.length ? 'No charges match this status.' : missing ? 'Generate charges to track rent for this month.' : 'No rent charges for this month.'}
          rows={visible.map(({ lease, charge, paid, balance, status }) => ({ id: lease.id, cells: [tenantName(lease.tenantId), unitName(lease.unitId), charge.dueDate,
            money(charge.amount), money(paid), money(balance), <Status>{status}</Status>,
            balance || !paid ? <span className="actions">
              {balance ? <button className="text-link" aria-label={'Record payment for ' + tenantName(lease.tenantId)} onClick={() => edit('payments', { leaseId: lease.id, amount: balance })}>Record payment</button> : null}
              {!paid ? <button className="text-link" aria-label={'Void ' + monthName(charge.month) + ' rent charge for ' + tenantName(lease.tenantId)} onClick={() => voidChargeRecord(lease, charge)}>Void</button> : null}
            </span> : '—'] }))} />
      </section>
      <section className="panel">
        <header className="panel-heading"><div><h2>Payment history</h2><p>Payments recorded for {monthName(month)}</p></div></header>
        <Table title="Payment history" columns={['Date received', 'Tenant', 'Method', 'Reference', 'Amount', 'Status', 'Actions']} empty="No payments recorded for this rent month."
          rows={payments.map(item => ({ id: item.id, cells: [item.date, tenantName(find('leases', item.leaseId)?.tenantId), item.method,
            item.reference || '—', money(item.amount),
            item.voidedAt ? <><Status>Voided</Status>{item.voidedReason && <small className="void-reason">{item.voidedReason}</small>}</> : '—',
            item.voidedAt ? '—' : <button className="text-link" aria-label={'Void payment from ' + tenantName(find('leases', item.leaseId)?.tenantId)}
              onClick={() => voidPaymentRecord(item)}>Void</button>] }))} />
      </section>
      {voidedCharges.length > 0 && <section className="panel">
        <header className="panel-heading"><div><h2>Voided charges</h2><p>Retained for audit for {monthName(month)}</p></div></header>
        <Table title="Voided rent charges" columns={['Tenant', 'Unit', 'Charged', 'Voided on', 'Reason']} empty="No voided rent charges this month."
          rows={voidedCharges.map(charge => {
            const lease = find('leases', charge.leaseId);
            return { id: charge.leaseId + '/' + charge.month, cells: [tenantName(lease?.tenantId), unitName(lease?.unitId),
              money(charge.amount), charge.voidedAt.slice(0, 10), charge.voidedReason || '—'] };
          })} />
      </section>}
    </>;
  } else {
    action = <Button onClick={() => edit('maintenance')}>+ New work order</Button>;
    content = <section className="panel"><Table title="Work orders" columns={['Work order', 'Unit', 'Priority', 'Status', 'Assignee', 'Actions']} empty="Create a work order to track maintenance."
      rows={state.maintenance.map(ticket => ({ id: ticket.id, cells: [ticket.title, unitName(ticket.unitId), <Status>{ticket.priority}</Status>,
        <Status>{ticket.status}</Status>, ticket.assignee || 'Unassigned', editButton('maintenance', ticket, ticket.title)] }))} /></section>;
  }
  return <>
    <a className="skip" href="#main">Skip to content</a>
    <div className="shell">
      <aside className="sidebar">
        <a className="brand" href="#overview"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>PropertyOS</a>
        <div className="organization-name" title={organizationName}>{organizationName}</div>
        <nav aria-label="Workspace">{Object.entries(sections).map(([key, [label, icon]]) => <a key={key} href={'#' + key}
          aria-current={key === section ? 'page' : undefined}><span className="nav-icon" aria-hidden="true">{icon}</span>{key === 'overview' ? 'Overview' : label}</a>)}</nav>
        <div className="sidebar-footer"><span className="avatar" aria-hidden="true">{userName.slice(0, 1).toUpperCase()}</span><div>
          <strong>{userName}</strong>
          <button className="workspace-switch" disabled={signingOut} onClick={signOut}>{signingOut ? 'Signing out…' : 'Sign out'}</button>
        </div></div>
      </aside>
      <main id="main" tabIndex={-1}>
        <div className="page-header"><div><h1>{sections[section][0]}</h1>
          {section === 'overview' && state.properties.length > 0 && today && <p>{monthName(today.slice(0, 7))} portfolio activity</p>}</div>
          <div className="actions">{action}</div></div>
        {content}
      </main>
    </div>
    {editor && <RecordEditor {...{ editor, state, today, unitName, tenantName }} month={section === 'overview' ? today.slice(0, 7) : month}
      onSave={save} onClose={() => setEditor(null)} />}
    <div className={notice ? 'notice' : undefined} role="status">{notice}</div>
  </>;
}
