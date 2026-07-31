/**
 * API client.
 *
 * Holds the access token in memory only — never in storage, so an injected
 * script cannot read it. The long-lived half of the session is an HTTP-only
 * cookie the browser sends automatically. A 401 triggers exactly one refresh
 * attempt, and concurrent calls share it rather than stampeding.
 */

const BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

let accessToken: string | null = null
let refreshing: Promise<boolean> | null = null
const listeners = new Set<() => void>()

export const setAccessToken = (t: string | null) => {
  accessToken = t
}
export const hasAccessToken = () => accessToken !== null

/** Notified when the session ends, so the app can route to sign-in. */
export function onSessionLost(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

async function refresh(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${BASE}/v1/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      })
      if (!res.ok) return false
      const data = (await res.json()) as { accessToken: string }
      accessToken = data.accessToken
      return true
    } catch {
      return false
    } finally {
      refreshing = null
    }
  })()
  return refreshing
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  /** Makes an unsafe call safe to retry. */
  idempotencyKey?: string
  signal?: AbortSignal
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const send = async (): Promise<Response> => {
    const headers: Record<string, string> = { accept: 'application/json' }
    if (options.body !== undefined) headers['content-type'] = 'application/json'
    if (accessToken) headers.authorization = `Bearer ${accessToken}`
    if (options.idempotencyKey) headers['idempotency-key'] = options.idempotencyKey

    return fetch(`${BASE}${path}`, {
      method: options.method ?? 'GET',
      headers,
      credentials: 'include',
      signal: options.signal,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    })
  }

  let res = await send()

  if (res.status === 401 && accessToken !== null) {
    if (await refresh()) {
      res = await send()
    } else {
      accessToken = null
      listeners.forEach((fn) => fn())
    }
  }

  if (res.status === 204) return undefined as T

  const text = await res.text()
  const data = text ? (JSON.parse(text) as unknown) : null

  if (!res.ok) {
    const payload = data as { error?: { code?: string; message?: string; details?: unknown } } | null
    throw new ApiError(
      res.status,
      payload?.error?.code ?? 'error',
      payload?.error?.message ?? 'Something went wrong.',
      payload?.error?.details,
    )
  }
  return data as T
}

/** True when a backend is configured; false means the local demo build. */
export const apiConfigured = BASE.length > 0
