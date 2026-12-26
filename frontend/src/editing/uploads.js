// Shared by the browser and the Pages Function. Submissions can only create
// content-addressed WebPs referenced by the proposed guide.
export const uploadRoot = '/photos/uploads/';
export const maxPhotos = 4;
export const maxPhotoBytes = 768 * 1024;
export const maxEdge = 2400;

export function photoPaths(guide) {
  const sources = new Set();
  function visit(entry) {
    for (const { src } of entry.photos ?? []) sources.add(src);
    for (const key of ['crags', 'sectors', 'rocks', 'climbs']) {
      for (const child of entry[key] ?? []) visit(child);
    }
  }
  visit(guide);
  return sources;
}

export function newUploads(base, guide) {
  const existing = photoPaths(base);
  return [...photoPaths(guide)].filter((src) => src.startsWith(uploadRoot) && !existing.has(src));
}

// Hash the canonical base64 payload so the Worker can pass it to the GitHub
// blob API without re-encoding a large byte array.
export async function uploadPath(data) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
  return (
    uploadRoot + [...new Uint8Array(hash)].map((x) => x.toString(16).padStart(2, '0')).join('') + '.webp'
  );
}

export function checkWebP(data) {
  if (typeof data !== 'string' || data.length > (maxPhotoBytes * 4) / 3 || data.length < 44)
    throw new Error('Invalid photo size.');
  const raw = atob(data);
  const number = (i) => raw.charCodeAt(i) + raw.charCodeAt(i + 1) * 256;
  const length = (i) => number(i) + number(i + 2) * 65536;
  const size = length(16);
  // Only accept one lossy VP8 keyframe. No EXIF, XMP, animation or extra chunks.
  if (
    raw.slice(0, 4) !== 'RIFF' ||
    length(4) !== raw.length - 8 ||
    raw.slice(8, 16) !== 'WEBPVP8 ' ||
    size + 20 + (size % 2) !== raw.length ||
    raw.charCodeAt(20) & 1 ||
    raw.slice(23, 26) !== '\x9d\x01\x2a' ||
    !number(26) ||
    !number(28) ||
    number(26) > maxEdge ||
    number(28) > maxEdge ||
    btoa(raw) !== data
  )
    throw new Error('Expected a single, metadata-free WebP photo.');
}

export async function validateUploads(base, guide, images = []) {
  const paths = new Set(newUploads(base, guide));
  if (!Array.isArray(images) || images.length > maxPhotos || images.length !== paths.size)
    throw new Error('Missing or extra image files.');
  for (const image of images) {
    checkWebP(image.data);
    if (!paths.delete(image.src) || image.src !== (await uploadPath(image.data)))
      throw new Error('Image does not match the guide.');
  }
}
