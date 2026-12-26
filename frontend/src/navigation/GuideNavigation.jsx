import { boulderFor } from '../climbing/boulders.ts';
import OrderList from '../editing/OrderList.jsx';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { warmPhotos } from '../topos/ClimbPhotos.jsx';

export const linkTo = (...ids) => '#' + ids.join('/');
const mobile = '(max-width: 720px)';

export function useGuidePosition(path, view, title, ready) {
  const positions = useRef(new Map());
  useLayoutEffect(() => {
    const original = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    return () => {
      history.scrollRestoration = original;
    };
  }, []);
  useLayoutEffect(() => {
    if (!ready) return;
    document.title = title ? title + ' · Wicklow Climbing' : 'Wicklow Climbing';
    const map = view === 'map' && matchMedia(mobile).matches;
    const scrollPositions = positions.current;
    const saved = scrollPositions.get(path);
    window.scrollTo(0, map ? 0 : (saved ?? 0));
    if (map) return;
    const remember = () => scrollPositions.set(path, window.scrollY);
    window.addEventListener('scroll', remember, { passive: true });
    return () => {
      window.removeEventListener('scroll', remember);
      // Preserve list positions and a climb's place while temporarily viewing its map.
      if (path.split('/').length >= 3 && location.hash !== '#' + path) scrollPositions.delete(path);
    };
  }, [path, view, title, ready]);
}

export function GuidePicker({ crags, selected, close, choose }) {
  const dialog = useRef(null);
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().trim().split(/\s+/);
  const matches = (text) => words.every((word) => text.toLowerCase().includes(word));
  useLayoutEffect(() => {
    const modal = dialog.current;
    // On touch devices leave room to browse the list without the keyboard.
    if (matchMedia(mobile).matches) modal.querySelector('button').autofocus = true;
    modal.showModal();
    modal.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'center' });
    const onHash = () => modal.close();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const results = [];
  for (const crag of crags) {
    const area = linkTo(crag.id);
    if (matches(crag.name)) results.push({ href: area, name: crag.name, kind: 'Crag' });
    for (const sector of crag.sectors) {
      const group = linkTo(crag.id, sector.id);
      const label = crag.name + ' · ' + sector.name;
      const climbs = sector.climbs.filter((item) =>
        matches([label, boulderFor(sector, item)?.name, item.name, item.grade, item.type].join(' ')),
      );
      if (climbs.length || matches(label)) results.push({ href: group, name: sector.name, kind: crag.name });
      for (const rock of sector.rocks ?? []) {
        if (matches(rock.name))
          results.push({ href: group + '/rock/' + rock.id, name: rock.name, kind: sector.name });
      }
      for (const item of climbs)
        results.push({ name: item.name, grade: item.grade, href: group + '/' + item.id });
    }
  }

  function onKey(event) {
    const rows = [...dialog.current.querySelectorAll('.picker-list a')];
    const index = rows.indexOf(event.target);
    if (event.key === 'Enter' && event.target.tagName === 'INPUT') {
      (rows.find((row) => row.dataset.match === 'true') || rows[0])?.click();
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const next = index + (event.key === 'ArrowDown' ? 1 : -1);
    if (next < 0) dialog.current.querySelector('input').focus();
    else rows[next]?.focus();
  }

  return (
    <dialog
      ref={dialog}
      className="picker"
      aria-label="Find a climb or area"
      onClose={close}
      onKeyDown={onKey}
      onClick={(event) => {
        if (event.target === dialog.current) dialog.current.close();
      }}
    >
      <div className="picker-head">
        <span className="search-icon" aria-hidden="true" />
        <input
          type="search"
          aria-label="Find a climb or area"
          placeholder="Crag, sector, climb or grade"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            dialog.current.querySelector('.picker-list').scrollTop = 0;
          }}
        />
        <button type="button" aria-label="Close search" onClick={() => dialog.current.close()}>
          ×
        </button>
      </div>
      <div className="picker-list">
        {!results.length && <p>No matches. Try a climb name or grade.</p>}
        {results.map(({ name, href, kind, grade }) => (
          <a
            key={href}
            href={href}
            data-match={Boolean(grade) || matches(name)}
            className={kind ? 'picker-place' : 'picker-route'}
            aria-current={href === selected ? 'page' : undefined}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey) return;
              event.preventDefault();
              dialog.current.close();
              choose(href);
            }}
          >
            <span>{name}</span>
            {kind ? <small>{kind} ›</small> : <span className="grade">{grade}</span>}
          </a>
        ))}
      </div>
    </dialog>
  );
}

function navigateHash(href) {
  location.hash = href;
}

export function useArrowNavigation(left, right, navigate) {
  useEffect(() => {
    if (!left && !right) return;
    function keydown(event) {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      const destination = event.key === 'ArrowLeft' ? left : event.key === 'ArrowRight' ? right : null;
      if (!destination || event.target.closest?.('input, select, textarea, [contenteditable], .map-viewport'))
        return;
      if (
        document.querySelector(
          'dialog[open], .guide-entry-editor, .topo-editor, .map-toolbar [aria-expanded="true"]',
        )
      )
        return;
      event.preventDefault();
      navigate(destination);
    }
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, [left, right, navigate]);
}

export function useSwipe(selector, back, right, navigate) {
  useEffect(() => {
    if (!back && !right) return;
    const target = document.querySelector(selector);
    if (!target) return;
    let start;
    function cancel() {
      start = null;
    }
    function begin(event) {
      cancel();
      if (
        !matchMedia(mobile).matches ||
        event.touches.length !== 1 ||
        window.visualViewport?.scale > 1 ||
        event.target.closest(
          'dialog, input, select, textarea, .face-picker, .topo-editor, .topo-hit-area, .guide-entry-editor',
        ) ||
        document.querySelector('.topo-editor, dialog[open]')
      )
        return;
      const touch = event.touches[0];
      if (touch.clientX > 20 && touch.clientX < innerWidth - 20) start = touch;
    }
    function move(event) {
      if (!start) return;
      const touch = event.touches[0];
      const dy = Math.abs(touch.clientY - start.clientY);
      if (dy > 12 && dy > Math.abs(touch.clientX - start.clientX)) cancel();
    }
    function finish(event) {
      if (!start) return;
      const dx = event.changedTouches[0].clientX - start.clientX;
      const dy = event.changedTouches[0].clientY - start.clientY;
      cancel();
      const destination = dx > 0 ? back : right;
      if (!destination || Math.abs(dx) < 38 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
      if (event.cancelable) event.preventDefault();
      navigate(destination);
    }
    target.addEventListener('touchstart', begin, { passive: true });
    target.addEventListener('touchmove', move, { passive: true });
    target.addEventListener('touchcancel', cancel);
    target.addEventListener('touchend', finish, { passive: false });
    return () => {
      target.removeEventListener('touchstart', begin);
      target.removeEventListener('touchmove', move);
      target.removeEventListener('touchcancel', cancel);
      target.removeEventListener('touchend', finish);
    };
  }, [selector, back, right, navigate]);
}

export function ClimbNavigation({ crag, sector, climb, openPicker }) {
  const routes = crag.sectors.flatMap((group) =>
    group.climbs.map((item) => ({
      item,
      group,
      href: linkTo(crag.id, group.id, item.id),
    })),
  );
  const index = routes.findIndex((route) => route.item === climb);
  const previous = routes[index - 1];
  const next = routes[index + 1];
  const left = previous?.href;
  const right = next?.href;
  const back = previous?.group === sector ? left : linkTo(crag.id, sector.id);

  useEffect(() => {
    warmPhotos([previous?.item, climb, next?.item].map((item) => item?.photos?.[0]?.src));
  }, [previous?.item, climb, next?.item]);

  useArrowNavigation(left, right, navigateHash);
  useSwipe('.sidebar', back, right, navigateHash);

  function step(route, direction, arrow, key) {
    if (!route) return <span aria-disabled="true">{arrow}</span>;
    const label = direction + ' climb: ' + route.item.name + ' · ' + route.group.name;
    return (
      <a href={route.href} title={label} aria-label={label} aria-keyshortcuts={key}>
        {arrow}
      </a>
    );
  }

  return (
    <nav className="climb-navigation" aria-label={`Climbs in ${crag.name}`}>
      {step(previous, 'Previous', '←', 'ArrowLeft')}
      <button type="button" aria-haspopup="dialog" aria-label="Jump to climb" onClick={openPicker}>
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          stroke="currentColor"
          strokeWidth="1.5"
          fill="none"
          aria-hidden="true"
        >
          <path d="M1 3h2m2 0h10M1 8h2m2 0h10M1 13h2m2 0h10" />
        </svg>
        {sector.climbs.indexOf(climb) + 1} / {sector.climbs.length}
      </button>
      {step(next, 'Next', '→', 'ArrowRight')}
    </nav>
  );
}

export function SectorRoutes({ crag, sector, climb, onOrder }) {
  const panel = useRef(null);
  const items = climb.rockId ? sector.climbs.filter((item) => item.rockId === climb.rockId) : sector.climbs;
  useLayoutEffect(() => {
    const current = panel.current.querySelector('[aria-current]');
    if (!current) return;
    const list = panel.current.querySelector('.route-list');
    const top = current.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
    if (top < list.scrollTop || top + current.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top - (list.clientHeight - current.offsetHeight) / 2;
    }
  }, [climb]);

  return (
    <nav ref={panel} className="sector-routes" aria-label="Sector climbs">
      <OrderList
        items={items}
        onOrder={
          onOrder &&
          ((ordered) => {
            let i = 0;
            onOrder(sector.climbs.map((item) => (items.includes(item) ? ordered[i++] : item)));
          })
        }
        className="route-list cards"
        label="Climb order"
      >
        {items.map((item) => (
          <a
            key={item.id}
            className="card sector-climb"
            href={linkTo(crag.id, sector.id, item.id)}
            aria-current={item === climb ? 'page' : undefined}
          >
            <span className="route-index">{item.topoNumber ?? '–'}</span>
            <strong>{item.name}</strong>
            <small>{item.lengthMetres && item.lengthMetres + ' m'}</small>
            <span className="grade">{item.grade}</span>
          </a>
        ))}
      </OrderList>
    </nav>
  );
}
