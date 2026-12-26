import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyPatch, digest } from '../src/editing/patch.js';
import { validateUploads } from '../src/editing/uploads.js';
import { validateGuide } from '../server/validate.js';

const base = JSON.parse(readFileSync(new URL('../public/wicklow.json', import.meta.url), 'utf8'));
const patch = JSON.parse(readFileSync(process.argv[2], 'utf8'));
if (patch.base !== (await digest(base)))
  throw new Error('This patch needs a different base version of wicklow.json.');
const guide = applyPatch(base, patch);
validateGuide(guide);
await validateUploads(base, guide, patch.images);
if (patch.images?.length) {
  const output = process.argv[3];
  if (!output) throw new Error('Specify an empty output directory after the patch to extract its photos.');
  mkdirSync(join(output, 'photos/uploads'), { recursive: true });
  for (const { src, data } of patch.images)
    writeFileSync(join(output, src), Buffer.from(data, 'base64'), { flag: 'wx' });
}
process.stdout.write(JSON.stringify(guide, null, 2) + '\n');
