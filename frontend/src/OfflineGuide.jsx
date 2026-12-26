import { useEffect, useRef, useState } from 'react';

async function startOffline() {
  const workers = navigator.serviceWorker;
  if (!workers || !window.caches) throw new Error('Offline storage unavailable');
  let active = workers.controller;
  workers.addEventListener('controllerchange', () => {
    if (active && workers.controller !== active) location.reload();
    active = workers.controller;
  });
  const registration = await workers.register('/sw.js', { updateViaCache: 'none' });
  const refresh = () => {
    if (!document.hidden && navigator.onLine) registration.update().catch(() => {});
  };
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('online', refresh);
  let timer;
  try {
    await Promise.race([
      workers.ready,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Offline setup timed out')), 45000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
  const response = await fetch('/downloads.json');
  if (!response.ok) throw new Error('Downloads unavailable');
  const packs = await response.json();
  const keys = await caches.keys();
  for (const pack of packs) {
    if (keys.includes(pack.key)) {
      const cache = await caches.open(pack.key);
      pack.saved = (await cache.keys()).length === pack.photos.length;
    }
  }
  return packs;
}

export default function OfflineGuide() {
  const dialog = useRef(null);
  const [packs, setPacks] = useState(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [install, setInstall] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;

  useEffect(() => {
    const offer = (event) => {
      event.preventDefault();
      setInstall(event);
    };
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('beforeinstallprompt', offer);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    startOffline()
      .then(setPacks)
      .catch(() =>
        setError('Offline storage unavailable. Try reopening the guide online in Safari or Chrome.'),
      );
    return () => {
      window.removeEventListener('beforeinstallprompt', offer);
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  async function toggle(pack) {
    setBusy(pack.key);
    setError('');
    try {
      if (pack.saved) {
        await caches.delete(pack.key);
      } else {
        const cache = await caches.open(pack.key);
        await cache.addAll(pack.photos.map((src) => new Request(src, { cache: 'reload' })));
      }
      setPacks((previous) =>
        previous.map((item) => (item === pack ? { ...item, saved: !item.saved } : item)),
      );
    } catch {
      if (!pack.saved) await caches.delete(pack.key).catch(() => {});
      setError('Couldn’t update the download. Check your connection and free storage, then try again.');
    } finally {
      setBusy('');
    }
  }

  return (
    <>
      <button className="downloads-open" type="button" onClick={() => dialog.current.showModal()}>
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5" />
        </svg>
        {online ? 'Downloads' : 'Offline'}
      </button>
      <dialog ref={dialog} className="downloads" aria-labelledby="download-title">
        <div className="downloads-heading">
          <h2 id="download-title">Offline guide</h2>
          <button type="button" aria-label="Close downloads" onClick={() => dialog.current.close()}>
            ×
          </button>
        </div>
        {packs ? (
          <>
            <p>
              Climb details and a local OpenStreetMap covering the three crags are saved on this device.
              Download photos and topos before you head out. Terrain needs an internet connection.
            </p>
            {packs.map((pack) => (
              <div key={pack.key} className="download-row">
                <div>
                  <strong>{pack.name}</strong>
                  <small aria-live="polite">
                    {pack.saved ? '✓ Saved offline · ' : ''}
                    {(pack.bytes / 1e6).toFixed(1)} MB
                  </small>
                </div>
                <button
                  type="button"
                  aria-label={`${pack.saved ? 'Remove' : 'Download'} ${pack.name}`}
                  disabled={Boolean(busy) || (!online && !pack.saved)}
                  onClick={() => toggle(pack)}
                >
                  {busy === pack.key ? 'Working…' : pack.saved ? 'Remove' : 'Download'}
                </button>
              </div>
            ))}
          </>
        ) : (
          !error && <p role="status">Preparing offline guide…</p>
        )}
        {error && <p role="alert">{error}</p>}
        {!standalone && (
          <div className="install-guide">
            {install ? (
              <button
                type="button"
                onClick={() => {
                  install.prompt();
                  setInstall(null);
                }}
              >
                Install Wicklow Climbing
              </button>
            ) : (
              <>
                <strong>Add to Home Screen</strong>
                <p>
                  On iPhone, open in Safari and tap Share → Add to Home Screen. On Android, choose Install app
                  in Chrome’s menu.
                </p>
              </>
            )}
            <small>Open the installed app once online and save your crags there.</small>
          </div>
        )}
      </dialog>
    </>
  );
}
