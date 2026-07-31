import { describe, expect, it } from 'vitest'
import { byNewest, timeAgo } from '@/lib/format'

const at = (iso: string) => ({ whenISO: iso })

describe('timeAgo', () => {
  const now = new Date('2026-07-31T12:00:00.000Z')

  it('reports sub-minute gaps as just now', () => {
    expect(timeAgo('2026-07-31T11:59:40.000Z', now)).toBe('just now')
  })

  it('reports minutes, hours and yesterday', () => {
    expect(timeAgo('2026-07-31T11:30:00.000Z', now)).toBe('30m ago')
    expect(timeAgo('2026-07-31T09:00:00.000Z', now)).toBe('3h ago')
    expect(timeAgo('2026-07-30T11:00:00.000Z', now)).toBe('yesterday')
  })

  it('does not produce negative ages for future timestamps', () => {
    expect(timeAgo('2026-08-01T12:00:00.000Z', now)).toBe('just now')
  })
})

describe('byNewest', () => {
  it('orders newest first regardless of insertion order', () => {
    const rows = [at('2026-01-01'), at('2026-07-01'), at('2026-03-01')]
    expect(rows.slice().sort(byNewest('whenISO')).map((r) => r.whenISO)).toEqual([
      '2026-07-01',
      '2026-03-01',
      '2026-01-01',
    ])
  })
})
