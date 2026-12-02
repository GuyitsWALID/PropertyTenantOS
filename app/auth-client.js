import { createAuthClient } from 'better-auth/react';
import { createAuthClient as createNeonAuthClient } from '@neon/auth/next';

const localAuth = createAuthClient();
const neonAuth = createNeonAuthClient();

export function getAuthClient(managedAuth) {
  return managedAuth ? neonAuth : localAuth;
}
