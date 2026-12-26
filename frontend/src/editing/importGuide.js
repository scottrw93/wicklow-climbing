import { validateGuide } from '../../server/validate.js';
import { reviewDraft } from './guideDraft.js';

export function previewGuide(text, current, draft) {
  let guide;
  try {
    guide = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('Cannot read this JSON. Select a complete wicklow.json file.');
  }
  if (guide?.edits) throw new Error('This is a patch. Choose the full guide from Download JSON.');
  try {
    validateGuide(guide);
  } catch {
    throw new Error('Invalid Wicklow guide. Check the entries, grades and photo paths.');
  }
  if (draft) {
    const { merged, conflicts } = reviewDraft(draft, guide);
    if (conflicts.length)
      throw new Error('This file conflicts with your draft. Nothing changed. ' + conflicts.join(', '));
    guide = merged;
    validateGuide(guide);
  }
  const { changes } = reviewDraft({ base: current, guide });
  const sectors = guide.crags.flatMap((crag) => crag.sectors);
  return {
    guide,
    changes,
    sectors: sectors.length,
    climbs: sectors.reduce((n, sector) => n + sector.climbs.length, 0),
  };
}
