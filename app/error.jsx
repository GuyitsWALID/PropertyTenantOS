'use client';

import { useEffect } from 'react';

export default function ErrorPage({ error, retry, reset }) {
  useEffect(() => {
    console.error('PropertyOS boundary error', error);
  }, [error]);

  const message = error instanceof Error ? error.message : '';
  const isDeploySkew = /Failed to find Server Action/i.test(message);
  const isDbUnavailable = /ECONNREFUSED|ENOTFOUND|database connection|database schema/i.test(message);

  function handleRetry() {
    if (isDeploySkew) {
      window.location.reload();
      return;
    }
    if (typeof retry === 'function') retry();
    else if (typeof reset === 'function') reset();
    else window.location.reload();
  }

  return (
    <main className="auth-page">
      <section className="panel error-panel" role="alert" aria-labelledby="error-title">
        <div className="auth-brand">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          PropertyOS
        </div>
        <span className="status overdue">
          {isDbUnavailable ? 'Database offline' : 'Workspace interrupted'}
        </span>
        <h1 id="error-title">
          {isDeploySkew
            ? 'PropertyOS was updated'
            : isDbUnavailable
              ? 'Database unavailable'
              : 'Something went wrong'}
        </h1>
        <p className="error-copy">
          {isDeploySkew
            ? 'A newer version of PropertyOS is available. Reload the page to continue working safely.'
            : isDbUnavailable
              ? 'PropertyOS could not connect to PostgreSQL. Start your database (or run npm run db:start) and try again.'
              : 'We could not finish loading this view. Your saved ledger data is intact—try loading again or return to the overview.'}
        </p>
        <div className="actions error-actions">
          <button type="button" className="button primary" onClick={handleRetry}>
            {isDeploySkew ? 'Reload PropertyOS' : 'Try again'}
          </button>
          <a className="button secondary" href="/">Return to overview</a>
        </div>
      </section>
    </main>
  );
}
