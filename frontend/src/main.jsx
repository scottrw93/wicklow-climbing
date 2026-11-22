import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Terrain from './Terrain.jsx';
import './styles.css';

const filters = ['All climbs', 'Boulder', 'Trad'];
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const textMatches = (text, query) => text.toLowerCase().includes(query);
const linkTo = (...ids) => ids.length ? `#${ids.join('/')}` : '#';

function readSelection() {
  return location.hash.slice(1).split('/');
}

function App() {
  const [guide, setGuide] = useState(null);
  const [status, setStatus] = useState('loading');
  const [selection, setSelection] = useState(readSelection);
  const [search, setSearch] = useState('');
  const [type, setType] = useState(filters[0]);
  const [grade, setGrade] = useState('');
  const [mobileView, setMobileView] = useState('list');

  function loadGuide() {
    setStatus('loading');
    fetch('/api/guide')
      .then(response => {
        if (!response.ok) throw new Error('Guide request failed');
        return response.json();
      })
      .then(data => {
        setGuide(data);
        setStatus('ready');
      })
      .catch(() => setStatus('error'));
  }

  useEffect(loadGuide, []);
  useEffect(() => {
    const updateSelection = () => setSelection(readSelection());
    window.addEventListener('hashchange', updateSelection);
    return () => window.removeEventListener('hashchange', updateSelection);
  }, []);

  const crags = guide?.crags ?? [];
  const crag = crags.find(item => item.id === selection[0]);
  const sector = crag?.sectors.find(item => item.id === selection[1]);
  const climb = sector?.climbs.find(item => item.id === selection[2]);
  const allClimbs = crags.flatMap(item => item.sectors.flatMap(group => group.climbs));
  const grades = [...new Set(allClimbs.filter(item => type === filters[0] || item.type === type)
    .map(item => item.grade))].sort();
  const query = search.trim().toLowerCase();

  function matchingClimbs(area, group) {
    return group.climbs.filter(item =>
      (type === filters[0] || item.type === type)
      && (!grade || item.grade === grade)
      && [area.name, group.name, item.name, item.grade, item.feature].some(value => textMatches(value, query))
    );
  }

  const matches = crags.flatMap(area => area.sectors.map(group => matchingClimbs(area, group)));
  const matchingCrags = crags.filter(area => area.sectors.some(group => matchingClimbs(area, group).length));
  const visibleCount = sector ? matchingClimbs(crag, sector).length
    : crag ? crag.sectors.reduce((sum, group) => sum + matchingClimbs(crag, group).length, 0)
      : matches.flat().length;

  function navigate(...ids) {
    location.hash = linkTo(...ids);
    setMobileView('list');
  }

  function resetFilters() {
    setSearch('');
    setType(filters[0]);
    setGrade('');
  }

  return (
    <>
      <header className="topbar">
        <a className="brand" href="#" onClick={() => setMobileView('list')}>
          <span className="brand-icon" aria-hidden="true"><i /><i /></span>
          Wicklow Climbing
        </a>
        <span className="region"><span aria-hidden="true" /> County Wicklow, Ireland</span>
      </header>
      <main className={`workspace mobile-${mobileView}`}>
        <aside className="sidebar" aria-label="Climbing guide">
          <nav className="breadcrumbs" aria-label="Guide location">
            {crag ? <a href="#">Wicklow</a> : <span>Wicklow</span>}
            {crag && <><b aria-hidden="true">/</b>{sector ? <a href={linkTo(crag.id)}>{crag.name}</a> : <span>{crag.name}</span>}</>}
            {sector && <><b aria-hidden="true">/</b><span>{sector.name}</span></>}
          </nav>
          <h1>{climb?.name ?? sector?.name ?? crag?.name ?? 'Explore Wicklow'}</h1>
          <p className="intro">{climb ? `${climb.type} · ${climb.feature}` : sector ? `Climbs in ${sector.name}.` : crag?.description ?? 'Find crags, sectors and climbing lines in the Wicklow Mountains.'}</p>

          {guide?.isDemo && <div className="demo"><strong>Demo guide</strong><span>Sample sectors, climbs and pins.</span></div>}

          {climb ? (
            <article className="climb-detail">
              <div className="grade-detail"><span className="grade">{climb.grade}</span> {climb.gradeSystem} grade</div>
              <h2>Start</h2><p>{climb.start}</p>
              <h2>Line</h2><p>{climb.line}</p>
              <a className="back-link" href={linkTo(crag.id, sector.id)}>← Back to sector</a>
            </article>
          ) : status === 'ready' ? (
            <>
              <label className="search">
                <span aria-hidden="true" className="search-icon" />
                <input type="search" placeholder="Search crags, sectors or climbs" aria-label="Search crags, sectors or climbs" value={search} onChange={event => setSearch(event.target.value)} />
              </label>
              <div className="filters">
                <div className="types" aria-label="Climb type">
                  {filters.map(label => <button key={label} type="button" aria-pressed={type === label}
                    onClick={() => { setType(label); setGrade(''); }}>{label}</button>)}
                </div>
                <select aria-label="Grade" value={grade} onChange={event => setGrade(event.target.value)}>
                  <option value="">Any grade</option>
                  {grades.map(value => <option key={value}>{value}</option>)}
                </select>
              </div>
              <div className="result-heading">
                <h2>{sector ? 'Climbs' : crag ? 'Sectors' : 'Crags'}</h2>
                <span aria-live="polite">{plural(visibleCount, 'climb')}</span>
              </div>
              {visibleCount === 0 ? (
                <div className="empty"><p>No climbs match these filters.</p><button type="button" onClick={resetFilters}>Clear filters</button></div>
              ) : sector ? (
                <div className="cards">{matchingClimbs(crag, sector).map(item => (
                  <a className="card" key={item.id} href={linkTo(crag.id, sector.id, item.id)}>
                    <span className="grade">{item.grade}</span>
                    <span><strong>{item.name}</strong><small>{item.type} · {item.feature}</small></span>
                    <span className="arrow" aria-hidden="true">›</span>
                  </a>
                ))}</div>
              ) : crag ? (
                <div className="cards">{crag.sectors.map(group => {
                  const count = matchingClimbs(crag, group).length;
                  return count > 0 && <a className="card" key={group.id} href={linkTo(crag.id, group.id)}>
                    <span className="crag-icon" aria-hidden="true">◈</span>
                    <span><strong>{group.name}</strong><small>{plural(count, 'climb')}</small></span>
                    <span className="arrow" aria-hidden="true">›</span>
                  </a>;
                })}</div>
              ) : (
                <div className="cards">{matchingCrags.map(area => {
                  const groups = area.sectors.map(group => matchingClimbs(area, group)).filter(items => items.length);
                  return <a className="card" key={area.id} href={linkTo(area.id)}>
                    <span className="crag-icon" aria-hidden="true">▲</span>
                    <span><strong>{area.name}</strong><small>{plural(groups.length, 'sector')} · {plural(groups.flat().length, 'climb')}</small></span>
                    <span className="arrow" aria-hidden="true">›</span>
                  </a>;
                })}</div>
              )}
            </>
          ) : status === 'error' ? (
            <div className="empty" role="alert"><p>The guide could not load.</p><button type="button" onClick={loadGuide}>Try again</button></div>
          ) : <p role="status">Loading guide…</p>}
        </aside>
        <Terrain key={crag?.id ?? 'region'} crags={matchingCrags} crag={crag && {
          ...crag,
          sectors: crag.sectors.filter(group => matchingClimbs(crag, group).length),
        }} sector={sector} onCrag={area => navigate(area.id)} onSector={group => navigate(crag.id, group.id)} />
        <div className="mobile-toggle">
          <button type="button" onClick={() => setMobileView(mobileView === 'list' ? 'map' : 'list')}>
            {mobileView === 'list' ? 'Show map' : 'Show guide'}
          </button>
        </div>
      </main>
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
