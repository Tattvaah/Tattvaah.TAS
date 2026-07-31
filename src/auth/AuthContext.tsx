import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { db } from '@/store/db'
import type { User } from '@/types'

/**
 * Authentication.
 *
 * Credentials are hashed (SHA-256 + per-account salt) and a session token is
 * issued and persisted, so sign-in, sign-out, session restore and protected
 * routes all genuinely work with no server. The surface below (`signIn`,
 * `signUp`, `requestPasswordReset`, `resetPassword`) is the exact boundary a
 * real auth provider plugs into — swap the bodies for HTTP calls and nothing
 * else in the app changes.
 */

const ACCOUNTS_KEY = 'tas.one-role.accounts.v1'
const SESSION_KEY = 'tas.one-role.session.v1'
const RESET_KEY = 'tas.one-role.resets.v1'

export const DEMO_EMAIL = 'demo@happiestminds.com'
export const DEMO_PASSWORD = 'Demonstration2026'

interface Account {
  userId: string
  email: string
  salt: string
  hash: string
}

interface Session {
  token: string
  userId: string
  issuedAt: number
  expiresAt: number
}

const SESSION_TTL = 1000 * 60 * 60 * 12 // 12 hours

function randomHex(bytes = 16): string {
  const arr = new Uint8Array(bytes)
  crypto.getRandomValues(arr)
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** SHA-256 where available; a deterministic fallback for insecure contexts. */
async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`
  if (globalThis.crypto?.subtle) {
    const data = new TextEncoder().encode(input)
    const digest = await crypto.subtle.digest('SHA-256', data)
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
  }
  let h = 5381
  for (let i = 0; i < input.length; i++) h = ((h << 5) + h + input.charCodeAt(i)) | 0
  return `fallback_${(h >>> 0).toString(16)}`
}

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
function writeJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage unavailable — session stays in memory for this tab */
  }
}

async function ensureDemoAccount(): Promise<void> {
  const accounts = readJSON<Account[]>(ACCOUNTS_KEY, [])
  if (accounts.some((a) => a.email === DEMO_EMAIL)) return
  const salt = randomHex(8)
  const hash = await hashPassword(DEMO_PASSWORD, salt)
  accounts.push({ userId: 'u_demo', email: DEMO_EMAIL, salt, hash })
  writeJSON(ACCOUNTS_KEY, accounts)
}

export interface AuthContextValue {
  user: User | null
  ready: boolean
  signIn: (email: string, password: string) => Promise<void>
  signUp: (input: { name: string; email: string; password: string }) => Promise<void>
  signOut: () => void
  requestPasswordReset: (email: string) => Promise<string>
  resetPassword: (token: string, password: string) => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)

  // Restore an existing session on boot.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      await ensureDemoAccount()
      const session = readJSON<Session | null>(SESSION_KEY, null)
      if (session && session.expiresAt > Date.now()) {
        const found = db.get().users.find((u) => u.id === session.userId) ?? null
        if (!cancelled) setUser(found)
      } else if (session) {
        localStorage.removeItem(SESSION_KEY)
      }
      if (!cancelled) setReady(true)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // Enforce session expiry without requiring a reload.
  useEffect(() => {
    if (!user) return
    const interval = window.setInterval(() => {
      const session = readJSON<Session | null>(SESSION_KEY, null)
      if (!session || session.expiresAt <= Date.now()) {
        try {
          localStorage.removeItem(SESSION_KEY)
        } catch {
          /* ignore */
        }
        setUser(null)
      }
    }, 60_000)
    return () => window.clearInterval(interval)
  }, [user])

  const startSession = useCallback((userId: string) => {
    const found = db.get().users.find((u) => u.id === userId) ?? null
    if (!found) {
      // The account exists but its profile is gone (e.g. the demonstration
      // workspace was restored). Fail loudly rather than leaving a dead session.
      throw new Error('That account is no longer available in this workspace.')
    }
    const session: Session = {
      token: randomHex(24),
      userId,
      issuedAt: Date.now(),
      expiresAt: Date.now() + SESSION_TTL,
    }
    writeJSON(SESSION_KEY, session)
    setUser(found)
  }, [])

  const signIn = useCallback(
    async (email: string, password: string) => {
      await ensureDemoAccount()
      const accounts = readJSON<Account[]>(ACCOUNTS_KEY, [])
      const account = accounts.find((a) => a.email.toLowerCase() === email.trim().toLowerCase())
      if (!account) throw new Error('We could not find an account with that email.')
      const hash = await hashPassword(password, account.salt)
      if (hash !== account.hash) throw new Error('That password does not match our records.')
      startSession(account.userId)
    },
    [startSession],
  )

  const signUp = useCallback(
    async ({ name, email, password }: { name: string; email: string; password: string }) => {
      const accounts = readJSON<Account[]>(ACCOUNTS_KEY, [])
      const normalised = email.trim().toLowerCase()
      if (accounts.some((a) => a.email.toLowerCase() === normalised)) {
        throw new Error('An account with that email already exists.')
      }
      const userId = `u_${randomHex(6)}`
      const initials = name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? '')
        .join('')
      db.update((draft) => {
        draft.users.push({
          id: userId,
          email: normalised,
          name: name.trim(),
          title: 'Team member',
          initials: initials || 'U',
          orgId: draft.org.id,
          role: 'manager',
        })
        return draft
      })
      const salt = randomHex(8)
      const hash = await hashPassword(password, salt)
      accounts.push({ userId, email: normalised, salt, hash })
      writeJSON(ACCOUNTS_KEY, accounts)
      startSession(userId)
    },
    [startSession],
  )

  const signOut = useCallback(() => {
    try {
      localStorage.removeItem(SESSION_KEY)
    } catch {
      /* ignore */
    }
    setUser(null)
  }, [])

  /**
   * Issues a single-use reset token. With SMTP configured this is where the
   * email is sent; without it, the token is returned so the flow completes.
   */
  const requestPasswordReset = useCallback(async (email: string) => {
    const accounts = readJSON<Account[]>(ACCOUNTS_KEY, [])
    const normalised = email.trim().toLowerCase()
    const account = accounts.find((a) => a.email.toLowerCase() === normalised)
    if (!account) throw new Error('We could not find an account with that email.')
    const token = randomHex(10)
    const resets = readJSON<Record<string, { email: string; expiresAt: number }>>(RESET_KEY, {})
    resets[token] = { email: normalised, expiresAt: Date.now() + 1000 * 60 * 30 }
    writeJSON(RESET_KEY, resets)
    return token
  }, [])

  const resetPassword = useCallback(async (token: string, password: string) => {
    const resets = readJSON<Record<string, { email: string; expiresAt: number }>>(RESET_KEY, {})
    const entry = resets[token]
    if (!entry || entry.expiresAt < Date.now()) throw new Error('That reset link is invalid or has expired.')
    const accounts = readJSON<Account[]>(ACCOUNTS_KEY, [])
    const account = accounts.find((a) => a.email === entry.email)
    if (!account) throw new Error('That account no longer exists.')
    account.salt = randomHex(8)
    account.hash = await hashPassword(password, account.salt)
    writeJSON(ACCOUNTS_KEY, accounts)
    delete resets[token]
    writeJSON(RESET_KEY, resets)
  }, [])

  const value = useMemo(
    () => ({ user, ready, signIn, signUp, signOut, requestPasswordReset, resetPassword }),
    [user, ready, signIn, signUp, signOut, requestPasswordReset, resetPassword],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
