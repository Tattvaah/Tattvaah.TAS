import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { db } from './db'
import type { Database } from '@/types'

/**
 * Subscribe to the store.
 *
 * `useSyncExternalStore` requires `getSnapshot` to return a referentially stable
 * value between calls, so the root database object — which is replaced wholesale
 * on every mutation — is what we subscribe to. Derivation happens afterwards in
 * `useMemo`, where returning a fresh array is harmless. Selecting directly (e.g.
 * `d.items.filter(...)`) would return a new reference on every call and drive
 * React into an infinite render loop.
 */
export function useStore<T>(selector: (d: Database) => T): T {
  const subscribe = useCallback((onChange: () => void) => db.subscribe(onChange), [])
  const getSnapshot = useCallback(() => db.get(), [])
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  // `selector` is typically an inline arrow, so this recomputes each render.
  // That is cheap and safe: the value never feeds back into the subscription.
  return useMemo(() => selector(snapshot), [snapshot, selector])
}

export { db }
