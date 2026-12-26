import type { Guide } from './types.ts';
import { useEffect, useState } from 'react';

type State = { published: null; status: 'loading' | 'error' } | { published: Guide; status: 'ready' };
const loading: State = { published: null, status: 'loading' };

export function usePublishedGuide() {
  const [state, setState] = useState<State>(loading);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const response = await fetch('/wicklow.json', { signal });
        if (!response.ok) throw new Error('Guide request failed');
        const published = await response.json();
        if (!signal.aborted) setState({ published, status: 'ready' });
      } catch {
        if (!signal.aborted) setState({ published: null, status: 'error' });
      }
    }
    load();
    return () => controller.abort();
  }, [attempt]);

  function retry() {
    setState(loading);
    setAttempt((n) => n + 1);
  }
  return { ...state, retry };
}
