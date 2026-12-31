import { getAppSession } from '../../../../lib/app-auth.js';
import { loadPhoto } from '../../../../lib/property-photos.mjs';

export async function GET(request, { params }) {
  const session = await getAppSession();
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!session) return new Response(null, { status: 401, headers });
  const { id } = await params;
  const image = await loadPhoto(session.user.id, id);
  if (!image) return new Response(null, { status: 404, headers });
  return new Response(image, { headers: { ...headers, 'Content-Type': 'image/webp' } });
}
