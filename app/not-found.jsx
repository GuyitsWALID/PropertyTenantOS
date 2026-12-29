import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="auth-page">
      <section className="panel error-panel" aria-labelledby="not-found-title">
        <div className="auth-brand">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          PropertyOS
        </div>
        <span className="status partial">404</span>
        <h1 id="not-found-title">Page not found</h1>
        <p className="error-copy">
          This route does not exist in PropertyOS. Return to your portfolio workspace to manage properties, rent, and maintenance.
        </p>
        <div className="actions error-actions">
          <Link className="button primary" href="/">Return to PropertyOS</Link>
          <Link className="button secondary" href="/sign-in">Sign in</Link>
        </div>
      </section>
    </main>
  );
}
