import { betterAuth } from 'better-auth';
import { APIError, createAuthMiddleware } from 'better-auth/api';
import pg from 'pg';

export function database() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  if (globalThis.propertyosPool) return globalThis.propertyosPool;
  const configuredMax = Number(process.env.PG_POOL_MAX);
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: Number.isInteger(configuredMax) && configuredMax > 0 ? configuredMax : 5,
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
  });
  pool.on('error', error => console.error('Idle PostgreSQL connection failed', error.code ?? error.name));
  return globalThis.propertyosPool = pool;
}

export function authOptions() {
  const { BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: baseURL, BETTER_AUTH_TRUSTED_ORIGINS: origins } = process.env;
  if (!baseURL || !secret || secret.length < 32) {
    throw new Error('Set BETTER_AUTH_URL and a BETTER_AUTH_SECRET of at least 32 characters.');
  }
  const trustedOrigins = (origins ?? '').split(',').map(origin => origin.trim()).filter(Boolean);
  return {
    appName: 'PropertyOS',
    database: database(),
    baseURL,
    secret,
    ...(trustedOrigins.length ? { trustedOrigins } : {}),
    emailAndPassword: { enabled: true, minPasswordLength: 12 },
    rateLimit: { enabled: true, storage: 'database' },
    hooks: {
      before: createAuthMiddleware(async ctx => {
        if (ctx.path !== '/sign-up/email') return;
        const name = typeof ctx.body?.name === 'string' ? ctx.body.name.trim() : '';
        if (!name) {
          throw new APIError('BAD_REQUEST', { message: 'Enter your name.' });
        }
        ctx.body.name = name;
      }),
    },
  };
}

let auth;
export function getAuth() {
  return auth ??= betterAuth(authOptions());
}
