import { collectPhotos } from './draftPhotos.js';
import { useEffect, useRef, useState } from 'react';
import { makePatch, maxBytes } from './patch.js';

let script;
function loadWidget() {
  if (window.turnstile) return Promise.resolve();
  if (!script)
    script = new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      tag.onload = resolve;
      tag.onerror = () => {
        script = null;
        reject(new Error('Verification could not load.'));
      };
      document.head.appendChild(tag);
    });
  return script;
}

export default function SubmitChanges({ draft, prepare, checking, setChecking, setMessage }) {
  const box = useRef(null);
  const widget = useRef(null);
  const [challenge, setChallenge] = useState('');
  const [url, setUrl] = useState('');
  useEffect(() => {
    let active = true;
    async function init() {
      const response = await fetch('/api/submit');
      const config = await response.json();
      if (!response.ok) throw new Error(config.message);
      await loadWidget();
      if (!active) return;
      widget.current = window.turnstile.render(box.current, {
        sitekey: config.siteKey,
        action: 'guide_submit',
        size: 'flexible',
        callback: setChallenge,
        'expired-callback': () => setChallenge(''),
        'error-callback': () => {
          setChallenge('');
          setMessage('Verification failed. Reopen the form to retry.');
        },
      });
    }
    init().catch(() => {
      if (active)
        setMessage('Direct submission is unavailable here. Download a patch or use the GitHub editor.');
    });
    return () => {
      active = false;
      if (widget.current != null) window.turnstile.remove(widget.current);
    };
  }, [setMessage]);
  async function submit(event) {
    event.preventDefault();
    if (!challenge || checking) return;
    const fields = new FormData(event.currentTarget);
    setChecking(true);
    setMessage('');
    try {
      const { latest, merged } = await prepare(draft);
      const patch = await makePatch(latest, merged);
      const payload = {
        patch,
        challenge,
        name: fields.get('name').trim(),
        email: fields.get('email').trim(),
        summary: fields.get('summary').trim(),
      };
      if (new Blob([JSON.stringify(payload)]).size > maxBytes)
        throw new Error('Please split edits into smaller submissions under 256 KiB.');
      const images = await collectPhotos(latest, merged);
      const body = JSON.stringify({ ...payload, images });
      const response = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: AbortSignal.timeout(45000),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setUrl(result.url);
    } catch (error) {
      setMessage(error.message || 'Check your connection and try again.');
      setChallenge('');
      if (widget.current != null) window.turnstile.reset(widget.current);
    } finally {
      setChecking(false);
    }
  }
  if (url)
    return (
      <p role="status">
        Submitted for review.{' '}
        <a href={url} target="_blank" rel="noreferrer">
          View pull request ↗
        </a>
      </p>
    );
  return (
    <form className="submit-guide" onSubmit={submit}>
      <strong>Submit for review</strong>
      <small>
        Your name, summary and any email you include will be public on GitHub. You can use a nickname.
      </small>
      <label>
        Display name
        <input name="name" required maxLength={80} />
      </label>
      <label>
        Public email (optional)
        <input name="email" type="email" maxLength={150} />
      </label>
      <label>
        What changed?
        <textarea name="summary" rows={3} maxLength={1000} required />
      </label>
      <div ref={box} />
      <button disabled={!challenge || checking}>{checking ? 'Submitting…' : 'Create pull request'}</button>
    </form>
  );
}
