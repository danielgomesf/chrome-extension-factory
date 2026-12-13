import { useCallback, useEffect, useState } from 'react';
import type { StorageBucket } from './bucket';

/**
 * React binding for a bucket: `[value, setValue, { loading }]`.
 * Stays in sync with writes made from other extension contexts (background, other tabs).
 */
export function useStorageBucket<T>(bucket: StorageBucket<T>, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    bucket.get().then((v) => {
      if (!alive) return;
      setValue(v);
      setLoading(false);
    });
    const unsubscribe = bucket.subscribe((v) => alive && setValue(v));
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [bucket]);

  const update = useCallback(
    (next: T | ((current: T) => T)) =>
      typeof next === 'function' ? bucket.update(next as (c: T) => T) : bucket.set(next),
    [bucket],
  );

  return [value, update, { loading }] as const;
}
