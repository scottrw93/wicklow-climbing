import { clearPhotos, collectPhotos } from './draftPhotos.js';
import { maxPhotos, newUploads } from './uploads.js';
import React, { useMemo, useRef, useState } from 'react';
import { draftKey, reviewDraft } from './guideDraft.js';
import './draft.css';

import SubmitChanges from './SubmitChanges.jsx';
import { file, makePatch, repository } from './patch.js';
const json = guide => JSON.stringify(guide, null, 2) + '\n';

async function prepare(draft) {
  const response = await fetch('https://api.github.com/repos/' + repository + '/contents/' + file + '?ref=main',
    { headers: { Accept: 'application/vnd.github.raw+json' }, cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('Could not check the latest guide on GitHub. Try again online or download your patch.');
  const latest = await response.json();
  if (latest.id !== draft.base.id || !Array.isArray(latest.crags)) throw new Error('Could not verify the published guide.');
  const result = reviewDraft(draft, latest);
  if (result.conflicts.length) throw new Error('Conflicting changes. Please reconcile manually. ' + result.conflicts.join(', '));
  if (!result.changes.length) throw new Error('These edits are already on GitHub.');
  return { latest, merged: result.merged };
}

export function useDraft(published) {
  const history = useRef([]);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => {
    try { return JSON.parse(localStorage.getItem(draftKey)); }
    catch { return null; }
  });
  function store(next) {
    try {
      if (localStorage.getItem(draftKey) !== (draft ? JSON.stringify(draft) : null))
        throw new Error('conflict');
      if (next) localStorage.setItem(draftKey, JSON.stringify(next));
      else localStorage.removeItem(draftKey);
    } catch (error) {
      throw new Error(error.message === 'conflict'
        ? 'Draft changed in another tab. Reload before editing.'
        : 'Cannot save this draft. Check browser storage and available space.');
    }
    setDraft(next);
  }
  function save(guide) {
    const base = draft?.base ?? published;
    if (newUploads(base, guide).length > maxPhotos)
      throw new Error('A draft can include four new photos. Remove a photo or submit the current draft first.');
    if (JSON.stringify(guide) === JSON.stringify(draft?.guide ?? published)) return;
    store(JSON.stringify(base) === JSON.stringify(guide) ? null : { base, guide });
    history.current = [...history.current.slice(-9), draft];
  }
  function undo() {
    store(history.current.at(-1));
    history.current.pop();
  }
  function discard() {
    store(null);
    history.current = [];
    clearPhotos().catch(() => {});
  }
  return { editing, setEditing, draft, save, discard, undo: history.current.length ? undo : null,
    guide: editing && draft ? draft.guide : published };
}

export default function DraftMenu({ editor }) {
  const { draft, editing, setEditing, discard } = editor;
  const dialog = useRef(null);
  const [message, setMessage] = useState('');
  const [checking, setChecking] = useState(false);
  const [ready, setReady] = useState(null);
  const uploads = useMemo(() => draft ? newUploads(draft.base, draft.guide) : [], [draft]);
  const changes = useMemo(() => draft ? reviewDraft(draft).changes : [], [draft]);
  function toggle() {
    setEditing(!editing);
    dialog.current.close();
  }
  const [submitting, setSubmitting] = useState(false);
  async function manual() {
    setChecking(true);
    setMessage('');
    try { setReady(json((await prepare(draft)).merged)); }
    catch (error) { setMessage(error.message); }
    finally { setChecking(false); }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(ready);
      setMessage('Copied. Paste into the GitHub editor.');
    } catch { setMessage('Clipboard unavailable. Download the JSON and copy its contents manually.'); }
  }
  async function download(patch = false) {
    let data = ready ?? json(draft.guide);
    if (patch) {
      try {
        const edits = await makePatch(draft.base, draft.guide);
        if (uploads.length) edits.images = await collectPhotos(draft.base, draft.guide);
        data = json(edits);
      } catch (error) { setMessage(error.message); return; }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    a.download = patch ? 'wicklow.patch.json' : 'wicklow.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return <>
    <button className="draft-toggle" aria-pressed={editing} onClick={() => {
      setMessage('');
      setReady(null);
      setSubmitting(false);
      dialog.current.showModal();
    }}>{editing ? draft ? 'Review' : 'Editing' : draft ? 'Draft' : 'Edit'}</button>
    <dialog className="draft-menu" ref={dialog} aria-labelledby="draft-title" onClose={() => setSubmitting(false)} onCancel={event => { if (checking) event.preventDefault(); }}>
      <button className="draft-close" disabled={checking} aria-label="Close editor menu" onClick={() => dialog.current.close()}>×</button>
      <h2 id="draft-title">{draft ? 'Your draft' : 'Edit the guide'}</h2>
      <p>Add crags from the home page, sectors inside crags and climbs inside sectors. Saves stay in this browser. The public guide only changes after a pull request is merged.</p>
      <button disabled={checking} onClick={toggle}>{editing ? 'View published guide' : draft ? 'Resume editing' : 'Start editing'}</button>
      {editing && editor.undo && <button className="undo-edit" disabled={checking} onClick={() => {
        try {
          editor.undo();
          setSubmitting(false);
          setReady(null);
          setMessage('Last save undone.');
        } catch (error) { setMessage(error.message); }
      }}>Undo last save</button>}
      {draft && <>
        <h3>Saved changes</h3>
        <ul>{changes.map((label, i) => <li key={i}>{label}</li>)}</ul>
        {uploads.length > 0 && <p>{uploads.length} new {uploads.length === 1 ? 'photo' : 'photos'} will be public on GitHub when you submit. Only share photos you have permission to publish.</p>}
        {submitting ? <SubmitChanges draft={draft} prepare={prepare} checking={checking} setChecking={setChecking} setMessage={setMessage} />
          : <button disabled={checking} onClick={() => { setSubmitting(true); setMessage(''); }}>Submit changes</button>}
        <div role="status">{message}</div>
        <details className="submission-options">
          <summary>Download or submit manually</summary>
          <button onClick={() => download(true)}>Download patch</button>
          <button onClick={() => download()}>Download JSON</button>
          {uploads.length ? <p>The patch includes the images. JSON alone contains only their paths.</p>
            : <button disabled={checking} onClick={manual}>Prepare GitHub editor</button>}
        {ready && <ol>
          <li><button onClick={copy}>Copy updated JSON</button></li>
          <li><a target="_blank" rel="noopener noreferrer" href={'https://github.com/' + repository + '/edit/main/' + file}>Open GitHub editor ↗</a>. Sign in and fork if prompted. Replace the entire file with the copied JSON.</li>
          <li>Review the diff, commit to a new branch and choose <strong>Create pull request</strong>.</li>
        </ol>}
        </details>
        <div className="draft-actions">
          <button disabled={checking} onClick={() => {
            if (!confirm('Discard all saved changes in this browser?')) return;
            try { discard(); setEditing(false); dialog.current.close(); }
            catch (error) { setMessage(error.message); }
          }}>Discard draft</button>
        </div>
      </>}
      {!draft && <div role="status">{message}</div>}
    </dialog>
  </>;
}
