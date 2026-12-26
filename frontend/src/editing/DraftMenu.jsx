import { previewGuide } from './importGuide.js';
import { collectPhotos } from './draftPhotos.js';
import { newUploads } from './uploads.js';
import { useMemo, useRef, useState } from 'react';
import { reviewDraft } from './guideDraft.js';
import './draft.css';

import SubmitChanges from './SubmitChanges.jsx';
import { file, makePatch, repository } from './patch.js';
const json = (guide) => JSON.stringify(guide, null, 2) + '\n';

async function prepare(draft) {
  const response = await fetch(
    'https://api.github.com/repos/' + repository + '/contents/' + file + '?ref=main',
    {
      headers: { Accept: 'application/vnd.github.raw+json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!response.ok)
    throw new Error('Could not check the latest guide on GitHub. Try again online or download your patch.');
  const latest = await response.json();
  if (latest.id !== draft.base.id || !Array.isArray(latest.crags))
    throw new Error('Could not verify the published guide.');
  const result = reviewDraft(draft, latest);
  if (result.conflicts.length)
    throw new Error('Conflicting changes. Please reconcile manually. ' + result.conflicts.join(', '));
  if (!result.changes.length) throw new Error('These edits are already on GitHub.');
  return { latest, merged: result.merged };
}

export default function DraftMenu({ editor, onLoad }) {
  const { draft, editing, setEditing, discard } = editor;
  const dialog = useRef(null);
  const picker = useRef(null);
  const [preview, setPreview] = useState(null);
  const [message, setMessage] = useState('');
  const [checking, setChecking] = useState(false);
  const [ready, setReady] = useState(null);
  const uploads = useMemo(() => (draft ? newUploads(draft.base, draft.guide) : []), [draft]);
  const changes = useMemo(() => (draft ? reviewDraft(draft).changes : []), [draft]);
  function toggle() {
    setEditing(!editing);
    dialog.current.close();
  }
  const [submitting, setSubmitting] = useState(false);
  async function readGuide(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setChecking(true);
    setReady(null);
    setMessage('');
    try {
      const current = draft?.guide ?? editor.published;
      setPreview({ ...previewGuide(await file.text(), current, draft), name: file.name });
    } catch (error) {
      setMessage(error.message);
    } finally {
      setChecking(false);
    }
  }
  function loadGuide() {
    try {
      if (preview.changes.length) editor.save(preview.guide);
      setEditing(true);
      dialog.current.close();
      onLoad();
    } catch (error) {
      setMessage(error.message);
    }
  }
  async function manual() {
    setChecking(true);
    setMessage('');
    try {
      setReady(json((await prepare(draft)).merged));
    } catch (error) {
      setMessage(error.message);
    } finally {
      setChecking(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(ready);
      setMessage('Copied. Paste into the GitHub editor.');
    } catch {
      setMessage('Clipboard unavailable. Download the JSON and copy its contents manually.');
    }
  }
  async function download(patch = false) {
    let data = json(draft?.guide ?? editor.published);
    if (patch) {
      try {
        const edits = await makePatch(draft.base, draft.guide);
        if (uploads.length) edits.images = await collectPhotos(draft.base, draft.guide);
        data = json(edits);
      } catch (error) {
        setMessage(error.message);
        return;
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    a.download = patch ? 'wicklow.patch.json' : 'wicklow.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return (
    <>
      <button
        className="draft-toggle"
        aria-pressed={editing}
        onClick={() => {
          setMessage('');
          setReady(null);
          setSubmitting(false);
          setPreview(null);
          dialog.current.showModal();
        }}
      >
        {editing ? (draft ? 'Review' : 'Editing') : draft ? 'Draft' : 'Edit'}
      </button>
      <dialog
        className="draft-menu"
        ref={dialog}
        aria-labelledby="draft-title"
        onClose={() => setSubmitting(false)}
        onCancel={(event) => {
          if (checking) event.preventDefault();
        }}
      >
        <button
          className="draft-close"
          disabled={checking}
          aria-label="Close editor menu"
          onClick={() => dialog.current.close()}
        >
          ×
        </button>
        {preview ? (
          <>
            <h2 id="draft-title">Review JSON</h2>
            <p>
              <strong>{preview.name}</strong>
              <br />
              {preview.guide.crags.length} crags · {preview.sectors} sectors · {preview.climbs} climbs
            </p>
            {preview.changes.length ? (
              <>
                <p>
                  These changes will be saved in this browser.
                  {draft && ' Your existing draft edits are included.'}
                </p>
                <ul>
                  {preview.changes.map((label, i) => (
                    <li key={i}>{label}</li>
                  ))}
                </ul>
              </>
            ) : (
              <p>This matches your current guide.</p>
            )}
            <p>
              JSON contains photo paths. The images must already be available on this site or in this browser.
            </p>
            <div className="draft-actions">
              <button
                onClick={() => {
                  setPreview(null);
                  setMessage('');
                }}
              >
                Cancel
              </button>
              <button onClick={loadGuide}>{preview.changes.length ? 'Load as draft' : 'Open guide'}</button>
            </div>
          </>
        ) : (
          <>
            <h2 id="draft-title">{draft ? 'Your draft' : 'Edit the guide'}</h2>
            <p>
              Add crags from the home page, sectors inside crags and climbs inside sectors. Saves stay in this
              browser. The public guide only changes after a pull request is merged.
            </p>
            <button disabled={checking} onClick={toggle}>
              {editing ? 'View published guide' : draft ? 'Resume editing' : 'Start editing'}
            </button>
            <input
              hidden
              ref={picker}
              type="file"
              accept=".json,application/json"
              aria-label="Guide JSON"
              onChange={readGuide}
            />
            {!submitting && (
              <div className="guide-files">
                <button disabled={checking} onClick={() => picker.current.click()}>
                  Load JSON
                </button>
                <button disabled={checking} onClick={() => download()}>
                  Download JSON
                </button>
              </div>
            )}
            {editing && editor.undo && (
              <button
                className="undo-edit"
                disabled={checking}
                onClick={() => {
                  try {
                    editor.undo();
                    setSubmitting(false);
                    setReady(null);
                    setMessage('Last save undone.');
                  } catch (error) {
                    setMessage(error.message);
                  }
                }}
              >
                Undo last save
              </button>
            )}
            {draft && (
              <>
                <h3>Saved changes</h3>
                <ul>
                  {changes.map((label, i) => (
                    <li key={i}>{label}</li>
                  ))}
                </ul>
                {uploads.length > 0 && (
                  <p>
                    {uploads.length} new {uploads.length === 1 ? 'photo' : 'photos'} will be public on GitHub
                    when you submit. Only share photos you have permission to publish.
                  </p>
                )}
                {submitting ? (
                  <SubmitChanges
                    draft={draft}
                    prepare={prepare}
                    checking={checking}
                    setChecking={setChecking}
                    setMessage={setMessage}
                  />
                ) : (
                  <button
                    disabled={checking}
                    onClick={() => {
                      setSubmitting(true);
                      setMessage('');
                    }}
                  >
                    Submit changes
                  </button>
                )}
                <details className="submission-options">
                  <summary>Download or submit manually</summary>
                  <button onClick={() => download(true)}>Download patch</button>
                  {uploads.length ? (
                    <p>The patch includes the images. JSON alone contains only their paths.</p>
                  ) : (
                    <button disabled={checking} onClick={manual}>
                      Prepare GitHub editor
                    </button>
                  )}
                  {ready && (
                    <ol>
                      <li>
                        <button onClick={copy}>Copy updated JSON</button>
                      </li>
                      <li>
                        <a
                          target="_blank"
                          rel="noopener noreferrer"
                          href={'https://github.com/' + repository + '/edit/main/' + file}
                        >
                          Open GitHub editor ↗
                        </a>
                        . Sign in and fork if prompted. Replace the entire file with the copied JSON.
                      </li>
                      <li>
                        Review the diff, commit to a new branch and choose{' '}
                        <strong>Create pull request</strong>.
                      </li>
                    </ol>
                  )}
                </details>
                <div className="draft-actions">
                  <button
                    disabled={checking}
                    onClick={() => {
                      if (!confirm('Discard all saved changes in this browser?')) return;
                      try {
                        discard();
                        setEditing(false);
                        dialog.current.close();
                      } catch (error) {
                        setMessage(error.message);
                      }
                    }}
                  >
                    Discard draft
                  </button>
                </div>
              </>
            )}
          </>
        )}
        <div role="status">{message}</div>
      </dialog>
    </>
  );
}
