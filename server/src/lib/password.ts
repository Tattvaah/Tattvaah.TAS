import argon2 from 'argon2'
import { createHash, timingSafeEqual } from 'node:crypto'

/**
 * Argon2id with deliberately conservative parameters. Verification is constant
 * time, and a failed lookup still performs work so response timing does not
 * reveal whether an account exists.
 */
const OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 19_456, // 19 MiB — OWASP minimum
  timeCost: 2,
  parallelism: 1,
}

const DUMMY_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$3pXQZ0jWmVXEbGqPQeHLPQxCkNTgVQBQvVXWEHTHRnE'

export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, OPTIONS)
}

export async function verifyPassword(hash: string | null, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash ?? DUMMY_HASH, plain)
  } catch {
    return false
  }
}

/** Equalises timing when no account exists for the supplied email. */
export async function burnTiming(plain: string): Promise<void> {
  await verifyPassword(DUMMY_HASH, plain)
}

/** Opaque tokens are stored hashed, so a database leak is not a session leak. */
export function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex')
}

export function safeEquals(a: string, b: string): boolean {
  const ab = Buffer.from(a)
  const bb = Buffer.from(b)
  if (ab.length !== bb.length) return false
  return timingSafeEqual(ab, bb)
}

export const PASSWORD_POLICY = {
  minLength: 10,
  message: 'Use at least 10 characters, including a letter and a number.',
}

export function passwordMeetsPolicy(plain: string): boolean {
  return (
    plain.length >= PASSWORD_POLICY.minLength && /[A-Za-z]/.test(plain) && /[0-9]/.test(plain)
  )
}
