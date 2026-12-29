'use client';

import { useEffect } from 'react';

export default function GlobalError({ error, retry, reset }) {
  useEffect(() => {
    console.error('PropertyOS global error', error);
  }, [error]);

  function handleRetry() {
    if (typeof retry === 'function') retry();
    else if (typeof reset === 'function') reset();
    else window.location.reload();
  }

  return (
    <html lang="en">
      <body style={{
        margin: 0,
        minHeight: '100dvh',
        display: 'grid',
        placeItems: 'center',
        padding: '24px',
        background: '#eef3f6',
        color: '#152937',
        fontFamily: '-apple-system, BlinkMacSystemFont, system-ui, sans-serif',
        lineHeight: 1.5,
      }}>
        <main style={{
          width: 'min(100%, 440px)',
          background: '#ffffff',
          border: '1px solid #c8d6df',
          borderRadius: '14px',
          padding: '28px',
        }} role="alert" aria-labelledby="global-error-title">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 700, fontSize: '18px', marginBottom: '18px' }}>
            <span aria-hidden="true" style={{
              display: 'inline-flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              gap: '3px',
              width: '32px',
              height: '32px',
              padding: '7px 6px',
              borderRadius: '7px',
              background: '#f4c87e',
            }}>
              <i style={{ width: '5px', height: '9px', borderRadius: '1px', background: '#132a3a' }} />
              <i style={{ width: '5px', height: '16px', borderRadius: '1px', background: '#132a3a' }} />
              <i style={{ width: '5px', height: '12px', borderRadius: '1px', background: '#132a3a' }} />
            </span>
            PropertyOS
          </div>
          <h1 id="global-error-title" style={{ margin: '0 0 10px', fontSize: '26px', lineHeight: 1.12, letterSpacing: '-0.025em' }}>
            PropertyOS hit an unexpected error
          </h1>
          <p style={{ margin: '0 0 20px', color: '#465d6b', fontSize: '15px' }}>
            Your portfolio records remain safely stored. Retry or reload the page to restore your workspace.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button type="button" onClick={handleRetry} style={{
              minHeight: '44px',
              padding: '10px 16px',
              borderRadius: '8px',
              border: '1px solid transparent',
              background: '#1c5574',
              color: '#ffffff',
              fontWeight: 600,
              fontSize: '14px',
              cursor: 'pointer',
            }}>
              Try again
            </button>
            <button type="button" onClick={() => window.location.reload()} style={{
              minHeight: '44px',
              padding: '10px 16px',
              borderRadius: '8px',
              border: '1px solid #6f8390',
              background: '#ffffff',
              color: '#152937',
              fontWeight: 600,
              fontSize: '14px',
              cursor: 'pointer',
            }}>
              Reload page
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
