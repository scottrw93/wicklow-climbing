const bytes = new TextEncoder();
export const maxBytes = 256 * 1024;
export const file = 'frontend/public/wicklow.json';
export const repository = 'scottrw93/wicklow-climbing';

export async function digest(value) {
  const hash = await crypto.subtle.digest('SHA-256', bytes.encode(JSON.stringify(value)));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// Paths are arrays of own property names or numeric indices in a specific base version.
export async function makePatch(base, guide) {
  const edits = [];
  function diff(a, b, path) {
    if (a === b) return;
    if (Array.isArray(a) && Array.isArray(b)) {
      for (let i = a.length - 1; i >= b.length; i--) edits.push({ path: [...path, i], remove: true });
      b.forEach((v, i) => diff(a[i], v, [...path, i]));
    } else if (
      a &&
      b &&
      typeof a === 'object' &&
      typeof b === 'object' &&
      !Array.isArray(a) &&
      !Array.isArray(b)
    ) {
      for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[key], b[key], [...path, key]);
    } else if (b === undefined) edits.push({ path, remove: true });
    else edits.push({ path, value: b });
  }
  diff(base, guide, []);
  return { version: 1, base: await digest(base), edits };
}

export function applyPatch(base, patch) {
  if (patch.version !== 1 || !Array.isArray(patch.edits) || !patch.edits.length || patch.edits.length > 4000)
    throw new Error('Invalid patch size');
  const next = structuredClone(base);
  for (const edit of patch.edits) {
    const { path, remove, value } = edit;
    if (
      !Array.isArray(path) ||
      !path.length ||
      path.length > 20 ||
      Boolean(remove) === Object.hasOwn(edit, 'value')
    )
      throw new Error('Invalid edit');
    let node = next;
    for (const [i, key] of path.entries()) {
      if (!node || typeof node !== 'object') throw new Error('Invalid parent');
      const array = Array.isArray(node);
      if (
        array
          ? !Number.isInteger(key) || key < 0 || key > node.length
          : typeof key !== 'string' || !/^[a-zA-Z]+$/.test(key) || ['constructor', 'prototype'].includes(key)
      )
        throw new Error('Invalid key');
      if (i < path.length - 1) {
        if (!Object.hasOwn(node, key)) throw new Error('Missing parent');
        node = node[key];
      } else if (remove) {
        if (!Object.hasOwn(node, key)) throw new Error('Missing field');
        if (array) node.splice(key, 1);
        else delete node[key];
      } else node[key] = value;
    }
  }
  return next;
}
