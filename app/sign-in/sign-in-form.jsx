'use client';

import { useActionState, useState } from 'react';
import { createWorkspace } from '../actions.js';
import { getAuthClient } from '../auth-client.js';

export function OrganizationForm({ managedAuth }) {
  const [result, submit, pending] = useActionState(createWorkspace, null);
  const [organizationName, setOrganizationName] = useState('');
  const [signOutState, setSignOutState] = useState('');

  async function signOut() {
    setSignOutState('pending');
    try {
      const { error } = await getAuthClient(managedAuth).signOut();
      if (!error) { window.location.assign('/sign-in'); return; }
    } catch {
      // Keep the form available if the session could not be ended.
    }
    setSignOutState('error');
  }

  return <main className="auth-page">
    <section className="organization-setup" aria-labelledby="setup-title">
      <div className="setup-intro">
        <div className="auth-brand"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>PropertyOS</div>
        <p>Manage properties, rent, and maintenance from your company workspace.</p>
      </div>
      <div className="setup-content">
        <h1 id="setup-title">Create your organization</h1>
        <p>Enter the business name you want to see in PropertyOS.</p>
        <form action={submit}>
          <div className="fields"><label>Organization name<input name="organization" autoComplete="organization"
            placeholder="e.g. Harbor Property Management" maxLength={100} required value={organizationName}
            onChange={event => setOrganizationName(event.target.value)}
            aria-invalid={result?.error ? true : undefined} aria-describedby={result?.error ? 'organization-error' : undefined} /></label></div>
          {result?.error && <p className="error" id="organization-error" role="alert">{result.error}</p>}
          <button className="button primary" disabled={pending || signOutState === 'pending'}>{pending ? 'Creating…' : 'Create organization'}</button>
        </form>
        <button className="text-link" disabled={pending || signOutState === 'pending'} onClick={signOut}>
          {signOutState === 'pending' ? 'Signing out…' : 'Sign out'}
        </button>
        {signOutState === 'error' && <p className="error" role="alert">Could not sign out. Try again.</p>}
      </div>
    </section>
  </main>;
}

function PasswordIcon({ visible }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {visible ? <>
      <path d="m3 3 18 18" />
      <path d="M10.584 10.587a2 2 0 0 0 2.828 2.83" />
      <path d="M9.363 5.365A9.466 9.466 0 0 1 12 5c6.5 0 10 7 10 7a18.4 18.4 0 0 1-3.17 4.14" />
      <path d="M6.11 6.11C3.7 7.86 2 12 2 12s3.5 7 10 7a9.5 9.5 0 0 0 4.13-.95" />
    </> : <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>}
  </svg>;
}

export default function SignInForm({ managedAuth }) {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const credentials = { email: fields.get('email').trim(), password: fields.get('password') };
    setBusy(true);
    setError('');
    try {
      const authClient = getAuthClient(managedAuth);
      const result = register
        ? await authClient.signUp.email({ ...credentials, name: fields.get('name').trim() })
        : await authClient.signIn.email(credentials);
      if (result.error) {
        setError(result.error.message || 'Could not continue. Check your details and try again.');
      } else {
        window.location.assign('/');
        return;
      }
    } catch {
      setError('Could not reach PropertyOS. Please try again.');
    }
    setBusy(false);
  }

  return <main className="auth-page">
    <section className="panel auth-panel">
      <div className="auth-brand"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>PropertyOS</div>
      <h1>{register ? 'Create your account' : 'Sign in'}</h1>
      <form onSubmit={submit}>
        <div className="fields">
          {register && <label>Name<input name="name" autoComplete="name" maxLength={100} required /></label>}
          <label>Email<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
          <label>Password<span className="password-input">
            <input key={String(register)} name="password" type={showPassword ? 'text' : 'password'}
              minLength={register ? 12 : undefined} maxLength={128}
              autoComplete={register ? 'new-password' : 'current-password'} required />
            <button type="button" className="password-toggle" onClick={() => setShowPassword(value => !value)}
              aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}>
              <PasswordIcon visible={showPassword} />
            </button>
          </span>
            {register && <small>Use at least 12 characters.</small>}</label>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="button primary" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
      </form>
      <button className="text-link" disabled={busy} onClick={() => { setError(''); setRegister(!register); setShowPassword(false); }}>
        {register ? 'Back to sign in' : 'Create an account'}
      </button>
    </section>
  </main>;
}
