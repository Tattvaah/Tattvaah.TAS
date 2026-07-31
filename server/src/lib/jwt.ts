import { createHmac, timingSafeEqual } from 'node:crypto'
import { config } from '@/config/index.js'
import { unauthorized } from './errors.js'

/**
 * Compact HS256 tokens. Access tokens are short-lived and stateless; the
 * long-lived half of the session is an opaque refresh token stored server-side,
 * so revocation is immediate.
 */

export interface AccessClaims {
  sub: string        // user id
  sid: string        // session id
  org: string | null // active organisation
  role: string | null
  iat: number
  exp: number
}

const b64 = (input: Buffer | string) => Buffer.from(input).toString('base64url')

function sign(data: string): string {
  return createHmac('sha256', config.JWT_SECRET).update(data).digest('base64url')
}

export function issueAccessToken(claims: Omit<AccessClaims, 'iat' | 'exp'>): string {
  const now = Math.floor(Date.now() / 1000)
  const payload: AccessClaims = {
    ...claims,
    iat: now,
    exp: now + config.ACCESS_TOKEN_TTL_SECONDS,
  }
  const header = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = b64(JSON.stringify(payload))
  return `${header}.${body}.${sign(`${header}.${body}`)}`
}

export function verifyAccessToken(token: string): AccessClaims {
  const parts = token.split('.')
  if (parts.length !== 3) throw unauthorized('That session token is not valid.')
  const [header, body, signature] = parts

  const expected = Buffer.from(sign(`${header}.${body}`))
  const provided = Buffer.from(signature)
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
    throw unauthorized('That session token is not valid.')
  }

  let claims: AccessClaims
  try {
    claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AccessClaims
  } catch {
    throw unauthorized('That session token is not valid.')
  }

  if (typeof claims.exp !== 'number' || claims.exp * 1000 <= Date.now()) {
    throw unauthorized('Your session has expired. Please sign in again.')
  }
  return claims
}
