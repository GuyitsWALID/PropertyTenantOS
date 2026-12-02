import { getAuth } from '../../../../lib/auth.mjs';
import { getManagedAuth, managedAuth } from '../../../../lib/app-auth.js';

export const runtime = 'nodejs';

export function GET(request, context) {
  return managedAuth ? getManagedAuth().handler().GET(request, context) : getAuth().handler(request);
}

export function POST(request, context) {
  return managedAuth ? getManagedAuth().handler().POST(request, context) : getAuth().handler(request);
}
