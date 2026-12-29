import 'server-only';
import { createNeonAuth } from '@neon/auth/next/server';
import { headers } from 'next/headers';
import { getAuth } from './auth.mjs';

export const managedAuth = process.env.PROPERTYOS_AUTH_PROVIDER === 'neon';

let auth;
export function getManagedAuth() {
  return auth ??= createNeonAuth({
    baseUrl: process.env.NEON_AUTH_BASE_URL,
    cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET },
  });
}

let managedHandler;
export function getManagedAuthHandler() {
  return managedHandler ??= getManagedAuth().handler();
}

export async function getAppSession() {
  if (!managedAuth) return getAuth().api.getSession({ headers: await headers() });
  const { data } = await getManagedAuth().getSession();
  return data?.user ? { ...data, user: { ...data.user, id: `neon:${data.user.id}` } } : null;
}
