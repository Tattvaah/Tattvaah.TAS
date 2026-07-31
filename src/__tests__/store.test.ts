import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/store/db'

describe('store', () => {
  beforeEach(() => {
    localStorage.clear()
    db.reset()
  })

  it('seeds the demonstration workspace', () => {
    const d = db.get()
    expect(d.org.name).toBe('Happiest Minds Technologies')
    expect(d.roles.length).toBeGreaterThanOrEqual(3)
    expect(d.roles.find((r) => r.id === 'genai')?.health).toBe('drifting')
  })

  /** Regression: the root object must be reference-stable between mutations,
   *  or useSyncExternalStore drives an infinite render loop. */
  it('returns a stable root reference until something changes', () => {
    expect(db.get()).toBe(db.get())
    const before = db.get()
    db.update((draft) => draft)
    expect(db.get()).not.toBe(before)
  })

  it('persists across a cache drop', () => {
    db.update((draft) => {
      draft.org.name = 'Renamed Ltd'
      return draft
    })
    expect(JSON.parse(localStorage.getItem('tas.one-role.db.v1')!).org.name).toBe('Renamed Ltd')
  })

  it('notifies subscribers exactly once per update', () => {
    let calls = 0
    const off = db.subscribe(() => {
      calls += 1
    })
    db.update((draft) => draft)
    expect(calls).toBe(1)
    off()
    db.update((draft) => draft)
    expect(calls).toBe(1)
  })

  /** Regression: restoring the demo used to orphan accounts created by sign-up,
   *  locking those people out of their own login. */
  it('keeps non-seed users when the demo workspace is restored', () => {
    db.update((draft) => {
      draft.users.push({
        id: 'u_custom',
        email: 'me@example.com',
        name: 'Custom User',
        title: 'Manager',
        initials: 'CU',
        orgId: draft.org.id,
        role: 'manager',
      })
      return draft
    })
    db.reset()
    expect(db.get().users.some((u) => u.id === 'u_custom')).toBe(true)
    expect(db.get().users.some((u) => u.id === 'u_demo')).toBe(true)
  })
})
