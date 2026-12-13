import { useCallback, useEffect, useState } from 'react';
import type { BlurStatus, Protocol } from '../messages';
import { callEngine, getActiveTab, isRestrictedUrl } from '../tab';
import { hostnameKey } from '../domain/rules';

type State =
  | { phase: 'loading' }
  | { phase: 'unsupported' }
  | { phase: 'ready'; tabId: number; hostname: string | null; status: BlurStatus };

/** Connects the popup to the blur engine of the active tab (injecting it on open). */
export function usePageEngine() {
  const [state, setState] = useState<State>({ phase: 'loading' });

  useEffect(() => {
    let alive = true;
    (async () => {
      const tab = await getActiveTab();
      if (!tab?.id || isRestrictedUrl(tab.url)) return alive && setState({ phase: 'unsupported' });
      try {
        const status = await callEngine(tab.id, 'blur:status');
        // Without host permission tab.url may be hidden; the engine runs on the page anyway.
        if (alive) setState({ phase: 'ready', tabId: tab.id, hostname: tab.url ? hostnameKey(tab.url) : null, status });
      } catch {
        if (alive) setState({ phase: 'unsupported' });
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const call = useCallback(
    async <K extends keyof Protocol & string>(type: K, ...payload: Protocol[K]['req'] extends void ? [] : [Protocol[K]['req']]) => {
      if (state.phase !== 'ready') throw new Error('Engine not ready');
      const result = await callEngine(state.tabId, type, ...payload);
      if (result && typeof result === 'object' && 'count' in result) {
        setState((s) => (s.phase === 'ready' ? { ...s, status: result as BlurStatus } : s));
      }
      return result;
    },
    [state],
  );

  return { state, call };
}
