import { getAuth } from '../../../../lib/auth.mjs';
import { getManagedAuthHandler, managedAuth } from '../../../../lib/app-auth.js';

export const runtime = 'nodejs';

function dispatch(method) {
  return (request, context) => managedAuth
    ? getManagedAuthHandler()[method](request, context)
    : getAuth().handler(request);
}

export const GET = dispatch('GET');
export const POST = dispatch('POST');
export const PUT = dispatch('PUT');
export const PATCH = dispatch('PATCH');
export const DELETE = dispatch('DELETE');
