import { useRef, useState } from 'react';
import { clearPhotos } from './draftPhotos.js';
import { maxPhotos, newUploads } from './uploads.js';
import { draftKey } from './guideDraft.js';
import type { Guide } from '../guide/types.ts';
type Draft = { base: Guide; guide: Guide } | null;
const editingKey = 'wicklow.editing';

export function useDraft(published: Guide | null) {
  const history = useRef<Draft[]>([]);
  const [editing, setEditingState] = useState(() => {
    try {
      return sessionStorage.getItem(editingKey) === 'true';
    } catch {
      return false;
    }
  });
  function setEditing(active: boolean) {
    setEditingState(active);
    try {
      if (active) sessionStorage.setItem(editingKey, 'true');
      else sessionStorage.removeItem(editingKey);
    } catch {
      // Editing still works in memory when session storage is disabled.
    }
  }
  const [draft, setDraft] = useState<Draft>(() => {
    try {
      return JSON.parse(localStorage.getItem(draftKey) ?? 'null');
    } catch {
      return null;
    }
  });
  function store(next: Draft) {
    try {
      if (localStorage.getItem(draftKey) !== (draft ? JSON.stringify(draft) : null))
        throw new Error('conflict');
      if (next) localStorage.setItem(draftKey, JSON.stringify(next));
      else localStorage.removeItem(draftKey);
    } catch (error) {
      throw new Error(
        error instanceof Error && error.message === 'conflict'
          ? 'Draft changed in another tab. Reload before editing.'
          : 'Cannot save this draft. Check browser storage and available space.',
        { cause: error },
      );
    }
    setDraft(next);
  }
  function save(guide: Guide) {
    const base = draft?.base ?? published;
    if (!base) throw new Error('Wait for the guide to load.');
    if (newUploads(base, guide).length > maxPhotos)
      throw new Error(
        'A draft can include four new photos. Remove a photo or submit the current draft first.',
      );
    if (JSON.stringify(guide) === JSON.stringify(draft?.guide ?? published)) return;
    store(JSON.stringify(base) === JSON.stringify(guide) ? null : { base, guide });
    history.current = [...history.current.slice(-9), draft];
  }
  function undo() {
    if (!history.current.length) return;
    store(history.current.at(-1) ?? null);
    history.current.pop();
  }
  function discard() {
    store(null);
    history.current = [];
    clearPhotos().catch(() => {});
  }
  return {
    editing,
    setEditing,
    published,
    draft,
    save,
    discard,
    undo: history.current.length ? undo : null,
    guide: editing && draft ? draft.guide : published,
  };
}
