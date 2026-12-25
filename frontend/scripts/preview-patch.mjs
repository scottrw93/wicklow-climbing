import { readFileSync } from 'node:fs';
import { applyPatch, digest } from '../src/patch.js';
import { validateGuide } from '../server/validate.js';

const base = JSON.parse(readFileSync(new URL('../public/wicklow.json', import.meta.url), 'utf8'));
const patch = JSON.parse(readFileSync(process.argv[2], 'utf8'));
if (patch.base !== await digest(base)) throw new Error('This patch needs a different base version of wicklow.json.');
const guide = applyPatch(base, patch);
validateGuide(guide);
process.stdout.write(JSON.stringify(guide, null, 2) + '\n');
