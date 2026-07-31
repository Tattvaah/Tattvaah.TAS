import { createHash } from 'node:crypto'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { query, queryOne } from '@/db/pool.js'
import { conflict } from '@/lib/errors.js'

/**
 * Makes an unsafe request safe to retry. A client sends `Idempotency-Key`; the
 * first response is stored and replayed for any repeat with the same body.
 * Without this, a double-tapped "Approve" decides twice.
 */
const TTL_HOURS = 24

export async function replayOrRecord(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<{ replayed: boolean; key: string | null }> {
  const key = req.headers['idempotency-key']
  if (typeof key !== 'string' || key.length === 0) return { replayed: false, key: null }
  if (key.length > 200) throw conflict('That idempotency key is too long.')

  const hash = createHash('sha256').update(JSON.stringify(req.body ?? {})).digest('hex')
  const existing = await queryOne<{
    request_hash: string
    status_code: number | null
    response_body: unknown
  }>('SELECT request_hash, status_code, response_body FROM idempotency_keys WHERE key = $1', [key])

  if (existing) {
    if (existing.request_hash !== hash) {
      throw conflict('That idempotency key was already used with a different request.')
    }
    if (existing.status_code) {
      reply.header('idempotent-replay', 'true')
      reply.status(existing.status_code).send(existing.response_body)
      return { replayed: true, key }
    }
    // In flight — the client retried before the first attempt finished.
    throw conflict('That request is already being processed.')
  }

  await query(
    `INSERT INTO idempotency_keys (key, org_id, user_id, method, path, request_hash, expires_at)
     VALUES ($1,$2,$3,$4,$5,$6, now() + interval '${TTL_HOURS} hours')
     ON CONFLICT (key) DO NOTHING`,
    [key, req.principal?.orgId ?? null, req.principal?.userId ?? null, req.method, req.url, hash],
  )
  return { replayed: false, key }
}

export async function recordResult(
  key: string | null,
  statusCode: number,
  body: unknown,
): Promise<void> {
  if (!key) return
  await query(
    'UPDATE idempotency_keys SET status_code = $2, response_body = $3 WHERE key = $1',
    [key, statusCode, JSON.stringify(body)],
  )
}
