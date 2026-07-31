import { describe, expect, it, vi } from 'vitest'

vi.stubEnv('DATABASE_URL', 'postgres://localhost/test')
vi.stubEnv('JWT_SECRET', 'test-secret-value-that-is-long-enough')

const { issueAccessToken, verifyAccessToken } = await import('../src/lib/jwt.js')
const { hashToken, safeEquals, passwordMeetsPolicy } = await import('../src/lib/password.js')
const { encodeCursor, decodeCursor } = await import('../src/lib/pagination.js')
const { atLeast } = await import('../src/middleware/auth.js')

describe('access tokens', () => {
  const claims = { sub: 'u1', sid: 's1', org: 'o1', role: 'manager' }

  it('round-trips its claims', () => {
    const decoded = verifyAccessToken(issueAccessToken(claims))
    expect(decoded.sub).toBe('u1')
    expect(decoded.org).toBe('o1')
  })

  it('rejects a tampered payload', () => {
    const token = issueAccessToken(claims)
    const [h, , s] = token.split('.')
    const forged = Buffer.from(JSON.stringify({ ...claims, role: 'owner', exp: 9e9 })).toString('base64url')
    expect(() => verifyAccessToken(`${h}.${forged}.${s}`)).toThrow()
  })

  it('rejects a malformed token', () => {
    expect(() => verifyAccessToken('not-a-token')).toThrow()
    expect(() => verifyAccessToken('a.b')).toThrow()
  })

  it('rejects an expired token', () => {
    vi.useFakeTimers()
    const token = issueAccessToken(claims)
    vi.advanceTimersByTime(1000 * 60 * 60 * 24)
    expect(() => verifyAccessToken(token)).toThrow(/expired/i)
    vi.useRealTimers()
  })
})

describe('token hashing', () => {
  it('is stable and one-way', () => {
    expect(hashToken('abc')).toBe(hashToken('abc'))
    expect(hashToken('abc')).not.toBe('abc')
    expect(hashToken('abc')).not.toBe(hashToken('abd'))
  })

  it('compares without leaking length differences as a match', () => {
    expect(safeEquals('abc', 'abc')).toBe(true)
    expect(safeEquals('abc', 'abcd')).toBe(false)
  })
})

describe('password policy', () => {
  it('requires length, a letter and a number', () => {
    expect(passwordMeetsPolicy('short1')).toBe(false)
    expect(passwordMeetsPolicy('alllettersnodigits')).toBe(false)
    expect(passwordMeetsPolicy('1234567890')).toBe(false)
    expect(passwordMeetsPolicy('Demonstration2026')).toBe(true)
  })
})

describe('role ranking', () => {
  it('treats higher roles as satisfying lower requirements', () => {
    expect(atLeast('owner', 'manager')).toBe(true)
    expect(atLeast('manager', 'manager')).toBe(true)
    expect(atLeast('viewer', 'manager')).toBe(false)
    expect(atLeast(null, 'viewer')).toBe(false)
  })
})

describe('pagination cursors', () => {
  it('round-trips', () => {
    const c = encodeCursor({ at: '2026-01-01T00:00:00.000Z', id: 'abc' })
    expect(decodeCursor(c)).toEqual({ at: '2026-01-01T00:00:00.000Z', id: 'abc' })
  })

  it('rejects rubbish rather than throwing', () => {
    expect(decodeCursor('!!!')).toBeNull()
    expect(decodeCursor(Buffer.from('nonsense').toString('base64url'))).toBeNull()
  })
})
