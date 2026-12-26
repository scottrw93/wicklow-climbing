import { clear, createStore, get, setMany } from 'idb-keyval';
import { checkWebP, maxEdge, maxPhotoBytes, maxPhotos, newUploads, uploadPath } from './uploads.js';

let database;
function store() {
  database ??= createStore('wicklow-draft-photos', 'webp');
  return database;
}

export async function localPhoto(src) {
  const bytes = await get(src, store());
  return bytes ? new Blob([bytes], { type: 'image/webp' }) : null;
}

function base64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function encode(canvas, quality) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
  if (blob?.type === 'image/webp') {
    // Chromium can attach a colour profile. Keep only the encoded pixel chunk.
    const bytes = new DataView(await blob.arrayBuffer());
    for (let i = 12; i + 8 <= bytes.byteLength;) {
      const size = bytes.getUint32(i + 4, true);
      const end = i + 8 + size + (size % 2);
      if (bytes.getUint32(i) === 0x56503820) {
        // VP8
        bytes.setUint32(4, 4 + end - i, true);
        return new Blob([bytes.buffer.slice(0, 12), blob.slice(i, end)], { type: 'image/webp' });
      }
      i = end;
    }
  }
  const { default: webp } = await import('@jsquash/webp/encode.js');
  const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  return new Blob([await webp(pixels, { quality: Math.round(quality * 100) })], { type: 'image/webp' });
}

export async function compressPhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 30 * 1024 * 1024)
    throw new Error('Choose a JPEG, PNG or WebP up to 30 MiB.');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This photo could not be decoded.');
  });
  try {
    if (bitmap.width * bitmap.height > 64e6) throw new Error('Choose a photo under 64 megapixels.');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    // Rendering pixels to a fresh canvas applies orientation and drops source metadata.
    for (const [edge, quality] of [
      [maxEdge, 0.88],
      [maxEdge, 0.77],
      [1920, 0.74],
      [1440, 0.68],
      [1024, 0.65],
    ]) {
      const ratio = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
      canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await encode(canvas, quality);
      if (blob.size > maxPhotoBytes) continue;
      const data = await base64(blob);
      checkWebP(data);
      const src = await uploadPath(data);
      return { src, blob };
    }
    throw new Error('Could not compress the photo. Try a smaller image.');
  } finally {
    bitmap.close();
  }
}

export async function storePhotos(photos) {
  if (!photos.length) return;
  try {
    const rows = await Promise.all(photos.map(async ({ src, blob }) => [src, await blob.arrayBuffer()]));
    await setMany(rows, store());
  } catch {
    throw new Error(
      'Could not store the photos. Check available browser storage and use HTTPS or localhost.',
    );
  }
}

export async function collectPhotos(base, guide) {
  const paths = newUploads(base, guide);
  if (paths.length > maxPhotos) throw new Error('Submit at most four new photos at once.');
  return Promise.all(
    paths.map(async (src) => {
      const blob = await localPhoto(src);
      if (!blob)
        throw new Error(
          'A draft photo is missing. Remove the missing photo and add the original file again.',
        );
      return { src, data: await base64(blob) };
    }),
  );
}

export async function clearPhotos() {
  await clear(store());
}
