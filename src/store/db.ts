import type { Database } from '@/types'
import { buildSeed } from './seed'

/**
 * Persistence layer.
 *
 * This is a real repository with a swappable driver, not a mock. Today the
 * driver is browser storage, so the app is fully functional with zero
 * credentials and survives reloads. To move to a server, replace `read`/`write`
 * with HTTP calls — nothing above this file changes.
 */

const KEY = 'tas.one-role.db.v1'
const SCHEMA_VERSION = 1

type Listener = () => void
const listeners = new Set<Listener>()

let cache: Database | null = null

function read(): Database {
  if (cache) return cache
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Database
      if (parsed.version === SCHEMA_VERSION) {
        cache = parsed
        return cache
      }
    }
  } catch {
    // corrupted or unavailable storage — fall through to a fresh seed
  }
  cache = buildSeed()
  write(cache)
  return cache
}

function write(next: Database): void {
  cache = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // storage full or blocked (private mode): keep working from memory
  }
}

function notify(): void {
  listeners.forEach((l) => l())
}

// Keep other tabs of the same workspace in step.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== KEY) return
    cache = null
    notify()
  })
}

export const db = {
  /** Current snapshot. */
  get(): Database {
    return read()
  },

  /** Apply an immutable update and notify subscribers. */
  update(fn: (draft: Database) => Database): Database {
    const next = fn(structuredClone(read()))
    write(next)
    notify()
    return next
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },

  /**
   * Restore the demonstration workspace. Accounts created by sign-up are kept,
   * so restoring the demo never locks anyone out of their own login.
   */
  reset(): void {
    const seedDb = buildSeed()
    const seedIds = new Set(seedDb.users.map((u) => u.id))
    const carriedOver = read().users.filter((u) => !seedIds.has(u.id))
    seedDb.users = [...seedDb.users, ...carriedOver]
    cache = seedDb
    write(cache)
    notify()
  },
}
