// ============================================================
// useRefreshableMemo
// ------------------------------------------------------------
// A `useMemo` whose cache can be invalidated by a refresh key.
//
// Data reads in this app go through module-level helpers that read
// from localStorage/SQLite (e.g. `getMobiles()`). Those helpers take
// no arguments, so a plain `useMemo(() => getMobiles(), [])` would
// never re-read after a write. Passing `refreshKey` as the only
// dependency is the cache-busting mechanism, but React's
// exhaustive-deps rule reports it as "unnecessary".
//
// This hook keeps the same behaviour while giving the pattern a name,
// so pages no longer need per-line eslint suppressions.
// ============================================================
import { useMemo, useRef } from 'react';

export function useRefreshableMemo<T>(factory: () => T, refreshKey: unknown): T {
  const factoryRef = useRef(factory);
  factoryRef.current = factory;

  // eslint-disable-next-line react-hooks/exhaustive-deps -- refreshKey is the deliberate cache-buster for module-level storage reads
  return useMemo(() => factoryRef.current(), [refreshKey]);
}
