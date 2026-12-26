import { useEffect } from 'react';
import type { GuidePage } from './useGuidePage.ts';
import type { useDraft } from '../editing/useDraft.ts';
import DraftMenu from '../editing/DraftMenu.jsx';
import OfflineGuide from '../OfflineGuide.jsx';
import { GuidePicker, linkTo } from './GuideNavigation.jsx';
interface Props {
  page: GuidePage;
  editor: ReturnType<typeof useDraft> | null;
  picker: boolean;
  setPicker: (open: boolean) => void;
  goHome: () => void;
  onLoad: () => void;
  choose: (href: string) => void;
}
export default function TopBar({ page, editor, picker, setPicker, goHome, onLoad, choose }: Props) {
  const { crags } = page;
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'k' &&
        !document.querySelector('dialog[open], .guide-entry-editor, .topo-editor')
      ) {
        event.preventDefault();
        setPicker(true);
      }
    }
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, [setPicker]);
  return (
    <>
      <header className="topbar">
        <a className="brand" href="#" onClick={goHome}>
          <span className="brand-icon" aria-hidden="true">
            <i />
            <i />
          </span>
          Wicklow Climbing
        </a>
        <button
          className="find-guide"
          type="button"
          aria-label="Search guide"
          aria-keyshortcuts="Meta+k Control+k"
          onClick={() => setPicker(true)}
        >
          <span className="search-icon" aria-hidden="true" />
          <span>Find a climb</span>
        </button>
        {editor && <DraftMenu editor={editor} onLoad={onLoad} />}
        {import.meta.env.MODE === 'pages' && window.isSecureContext && <OfflineGuide />}
      </header>
      {picker && (
        <GuidePicker
          crags={crags}
          selected={linkTo(...page.selection)}
          close={() => setPicker(false)}
          choose={choose}
        />
      )}
    </>
  );
}
