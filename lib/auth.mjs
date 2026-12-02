import { betterAuth } from 'better-auth';
import pg from 'pg';

export function database() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
  if (globalThis.propertyosPool) return globalThis.propertyosPool;
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 10,
    connectionTimeoutMillis: 5000,
  });
  pool.on('error', error => console.error('Idle PostgreSQL connection failed', error.code ?? error.name));
  return globalThis.propertyosPool = pool;
}

export function authOptions() {
  const { BETTER_AUTH_SECRET: secret, BETTER_AUTH_URL: baseURL } = process.env;
  if (!baseURL || !secret || secret.length < 32) {
    throw new Error('Set BETTER_AUTH_URL and a BETTER_AUTH_SECRET of at least 32 characters.');
  }
  return {
    appName: 'PropertyOS',
    database: database(),
    baseURL,
    secret,
    emailAndPassword: { enabled: true, minPasswordLength: 12 },
    rateLimit: { enabled: true, storage: 'database' },
  };
}

let auth;
export function getAuth() {
  return auth ??= betterAuth(authOptions());
}
