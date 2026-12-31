'use client';

import { useEffect, useRef, useState } from 'react';
import { maxPhotos, maxPhotoBytes, photoUrl } from '../../lib/property-details.mjs';
import { CloseIcon } from './icons.jsx';

async function compressPhoto(file) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 15 * 1024 * 1024) {
    throw new Error('Choose a JPEG, PNG or WebP image up to 15 MB.');
  }
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error('Could not open this image. Try a different photo.');
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    for (const size of [1600, 1200, 900, 640]) {
      const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.84));
      if (blob && blob.size <= maxPhotoBytes) return blob;
    }
    throw new Error('Could not resize this photo. Choose a smaller image.');
  } finally {
    bitmap.close();
  }
}

function Preview({ photo }) {
  const ref = useRef(null);
  useEffect(() => {
    if (typeof photo === 'string') return;
    const url = URL.createObjectURL(photo);
    ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  return <img ref={ref} src={typeof photo === 'string' ? photoUrl(photo) : undefined} alt="" />;
}

export function PhotoPicker({ photos, setPhotos, busy, setBusy, setError }) {
  const input = useRef(null);
  async function add(files) {
    if (busy || !files.length) return;
    if (photos.length + files.length > maxPhotos) return setError(`Choose up to ${maxPhotos} photos in total.`);
    setError('');
    setBusy(true);
    try {
      const next = [...photos];
      for (const file of files) next.push(await compressPhoto(file));
      setPhotos(next);
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="photo-picker">
      <h3>Property photos <small>({photos.length} of {maxPhotos})</small></h3>
      <p className="field-hint">Optional. Choose exterior or shared spaces for a building, or include interiors for a single home.</p>
      {photos.length > 0 && (
        <ul className="photo-strip">
          {photos.map((photo, index) => (
            <li key={index}>
              <Preview photo={photo} />
              <button type="button" className="photo-remove" disabled={busy} aria-label={`Remove photo ${index + 1}`}
                onClick={() => { setPhotos(photos.filter((_, i) => i !== index)); setError(''); }}>
                <CloseIcon />
              </button>
              {index === 0 ? <strong>Cover</strong> : (
                <button type="button" className="text-link" disabled={busy} aria-label={`Make photo ${index + 1} the cover`}
                  onClick={() => setPhotos([photo, ...photos.filter((_, i) => i !== index)])}>Make cover</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {photos.length < maxPhotos && (
        <>
          <input ref={input} hidden type="file" multiple accept="image/jpeg,image/png,image/webp" aria-label="Property photos"
            onChange={event => { add([...event.target.files]); event.target.value = ''; }} />
          <button type="button" className="photo-drop" disabled={busy} onClick={() => input.current.click()}
            onDragOver={event => event.preventDefault()}
            onDrop={event => { event.preventDefault(); add([...event.dataTransfer.files]); }}>
            <svg width="27" height="27" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" fill="none" aria-hidden="true">
              <rect x="2" y="4" width="17" height="16" rx="3" /><circle cx="7" cy="9" r="1.5" />
              <path d="m3 17 5-4 3 2 4-5 4 4M19 1v6m-3-3h6" />
            </svg>
            <strong>{busy ? 'Preparing photos…' : 'Choose photos or drop them here'}</strong>
            <small>JPEG, PNG or WebP · Up to 15 MB each</small>
          </button>
        </>
      )}
    </div>
  );
}

export function PropertyGallery({ property }) {
  const dialog = useRef(null);
  const [index, setIndex] = useState(0);
  const ids = property.photoIds;
  if (!ids.length) return null;
  const move = delta => setIndex(i => (i + delta + ids.length) % ids.length);
  return (
    <>
      <button className="property-cover" type="button" aria-label={`View photos of ${property.name}`}
        onClick={() => { setIndex(0); dialog.current.showModal(); }}>
        <img src={photoUrl(ids[0])} loading="lazy" alt="" />
        {ids.length > 1 && <span>{ids.length} photos</span>}
      </button>
      <dialog className="modal-dialog photo-viewer" ref={dialog} aria-label={`Photos of ${property.name}`}
        onKeyDown={event => {
          if (event.key === 'ArrowLeft') move(-1);
          if (event.key === 'ArrowRight') move(1);
        }}>
        <div className="dialog-header">
          <h2>{property.name}</h2>
          <button className="close" aria-label="Close photos" type="button" onClick={() => dialog.current.close()}><CloseIcon /></button>
        </div>
        <img loading="lazy" src={photoUrl(ids[index] ?? ids[0])} alt={`${property.name}, photo ${index + 1}`} />
        {ids.length > 1 && <div className="dialog-footer">
          <button type="button" className="text-link" onClick={() => move(-1)}>Previous</button>
          <span aria-live="polite">{index + 1} of {ids.length}</span>
          <button type="button" className="text-link" onClick={() => move(1)}>Next</button>
        </div>}
      </dialog>
    </>
  );
}

export async function backupPhotos(properties) {
  const photos = {};
  for (const id of properties.flatMap(property => property.photoIds)) {
    const response = await fetch(photoUrl(id));
    if (!response.ok) throw new Error('Photo unavailable');
    const blob = await response.blob();
    photos[id] = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }
  return photos;
}
