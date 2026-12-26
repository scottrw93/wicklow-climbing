import { useMemo, useState } from 'react';
import { EditorDialog } from '../editing/QuickEdit.jsx';
import type { Guide } from '../guide/types.ts';
import { checks, checkGuide, type Check, type Finding } from './checkGuide.ts';
import './quality.css';

interface Props {
  guide: Guide;
  open: (issue: Finding) => void;
}
const categories = Object.keys(checks) as Check[];
declare const __DUPLICATE_PHOTOS__: string[][];

export default function QualityDashboard({ guide, open }: Props) {
  const [visible, setVisible] = useState(false);
  const [area, setArea] = useState('');
  const [filter, setFilter] = useState<Check | ''>('');
  const [query, setQuery] = useState('');
  const issues = useMemo(() => (visible ? checkGuide(guide, __DUPLICATE_PHOTOS__) : []), [guide, visible]);
  const term = query.trim().toLowerCase();
  const matches = issues.filter(
    (issue) =>
      (!area || issue.crag === area) &&
      [issue.title, issue.context, issue.message].join(' ').toLowerCase().includes(term),
  );
  const rows = filter ? matches.filter((issue) => issue.check === filter) : matches;
  function show(issue: Finding) {
    setVisible(false);
    open(issue);
  }
  return (
    <>
      <button className="draft-toggle" type="button" onClick={() => setVisible(true)}>
        Guide checks
      </button>
      {visible && (
        <EditorDialog title="Guide checks" className="quality" close={() => setVisible(false)}>
          <div className="quality-filters">
            <select
              aria-label="Filter by crag"
              value={area}
              onChange={(event) => setArea(event.target.value)}
            >
              <option value="">All crags</option>
              {guide.crags.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="search"
              data-focus
              aria-label="Search findings"
              placeholder="Search findings"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="quality-grid" role="group" aria-label="Filter by check">
            {categories.map((check) => (
              <button
                type="button"
                aria-pressed={filter === check}
                key={check}
                onClick={() => setFilter(filter === check ? '' : check)}
              >
                <strong>{matches.filter((i) => i.check === check).length}</strong>
                {checks[check]}
              </button>
            ))}
          </div>
          <div className="quality-count">
            <span role="status">
              Local draft · {rows.length} {rows.length === 1 ? 'finding' : 'findings'}
            </span>
            {(area || filter || query) && (
              <button
                type="button"
                onClick={() => {
                  setFilter('');
                  setQuery('');
                  setArea('');
                }}
              >
                Clear filters
              </button>
            )}
          </div>
          <div className="quality-results" key={area + ':' + filter + ':' + query}>
            {rows.length === 0 && <p>No findings for this selection.</p>}
            {rows.map((issue, index) => (
              <button type="button" key={index} onClick={() => show(issue)}>
                <span>
                  <small>{issue.context}</small>
                  <strong>{issue.title}</strong>
                </span>
                <span>{issue.message}</span>
                <b>
                  {issue.check === 'coordinates'
                    ? 'Place pin'
                    : issue.check === 'topo'
                      ? 'Draw topo'
                      : 'Open'}{' '}
                  →
                </b>
              </button>
            ))}
          </div>
          <p className="quality-note">
            Checks are suggestions. GPS checks cover crags, sectors and boulders. Shared topos are allowed.
          </p>
        </EditorDialog>
      )}
    </>
  );
}
