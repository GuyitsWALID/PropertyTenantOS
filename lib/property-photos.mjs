import sharp from 'sharp';
import { PortfolioError } from '../portfolio.mjs';
import { isUuid } from './records.mjs';
import { maxPhotos, maxPhotoBytes } from './property-details.mjs';
import { database } from './auth.mjs';

export async function preparePhotos(photos) {
  if (photos === undefined) return null;
  if (!Array.isArray(photos) || photos.length > maxPhotos) {
    throw new PortfolioError(`Choose up to ${maxPhotos} property photos.`);
  }
  const result = [];
  for (const photo of photos) {
    if (isUuid(photo)) {
      result.push(photo.toLowerCase());
      continue;
    }
    if (!(photo instanceof Blob) || !photo.size || photo.size > maxPhotoBytes) {
      throw new PortfolioError('Choose a smaller property photo and try again.');
    }
    try {
      const image = sharp(Buffer.from(await photo.arrayBuffer()), { limitInputPixels: 4_000_000 });
      const metadata = await image.metadata();
      if (metadata.format !== 'jpeg') throw new Error('Unexpected image format');
      // Re-encode trusted pixels only. Uploaded metadata, including GPS, is discarded.
      result.push(await image.rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 }).toBuffer());
    } catch {
      throw new PortfolioError('Could not read a property photo. Choose another image.');
    }
  }
  return result;
}

export async function syncPhotos(connection, ownerId, propertyId, existingIds, photos) {
  const keep = photos.filter(photo => typeof photo === 'string');
  if (new Set(keep).size !== keep.length || keep.some(id => !existingIds.includes(id))) {
    throw new PortfolioError('These photos have changed. Reload the property and try again.');
  }
  await connection.query(
    'delete from propertyos_photos where owner_id = $1 and "propertyId" = $2 and not (id = any($3::uuid[]))',
    [ownerId, propertyId, keep],
  );
  for (const [position, photo] of photos.entries()) {
    if (typeof photo === 'string') {
      await connection.query(
        'update propertyos_photos set position = $3 where owner_id = $1 and "propertyId" = $2 and id = $4',
        [ownerId, propertyId, position, photo],
      );
    } else {
      await connection.query(
        'insert into propertyos_photos (owner_id, "propertyId", position, image) values ($1, $2, $3, $4)',
        [ownerId, propertyId, position, photo],
      );
    }
  }
}

export async function loadPhoto(ownerId, id) {
  if (!isUuid(id)) return null;
  const { rows } = await database().query(
    'select image from propertyos_photos where owner_id = $1 and id = $2', [ownerId, id],
  );
  return rows[0]?.image ?? null;
}
