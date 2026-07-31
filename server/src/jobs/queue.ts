import { hostname } from 'node:os'
import { query, queryOne, withTransaction } from '@/db/pool.js'
import { logger } from '@/lib/logger.js'

/**
 * A durable queue on Postgres. `SKIP LOCKED` lets several workers claim
 * different rows safely, and anything that exhausts its retries lands in
 * dead_letters rather than disappearing.
 */

export interface Job {
  id: number
  kind: string
  payload: Record<string, unknown>
  org_id: string | null
  attempts: number
  max_attempts: number
  correlation_id: string | null
}

export type Handler = (job: Job) => Promise<void>

const handlers = new Map<string, Handler>()
const WORKER_ID = `${hostname()}:${process.pid}`

export function register(kind: string, handler: Handler): void {
  handlers.set(kind, handler)
}

export async function enqueue(input: {
  kind: string
  payload?: Record<string, unknown>
  orgId?: string | null
  runAt?: Date
  idempotencyKey?: string
  correlationId?: string | null
  queue?: string
}): Promise<number | null> {
  const row = await queryOne<{ id: number }>(
    `INSERT INTO jobs (queue, kind, payload, org_id, run_at, idempotency_key, correlation_id)
     VALUES ($1,$2,$3,$4,COALESCE($5, now()),$6,$7)
     ON CONFLICT (kind, idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
     RETURNING id`,
    [
      input.queue ?? 'default',
      input.kind,
      JSON.stringify(input.payload ?? {}),
      input.orgId ?? null,
      input.runAt ?? null,
      input.idempotencyKey ?? null,
      input.correlationId ?? null,
    ],
  )
  return row?.id ?? null
}

async function claim(queueName: string): Promise<Job | null> {
  return withTransaction(async (client) => {
    const { rows } = await client.query<Job>(
      `UPDATE jobs SET status = 'running', locked_at = now(), locked_by = $2, attempts = attempts + 1
        WHERE id = (
          SELECT id FROM jobs
           WHERE queue = $1 AND status = 'pending' AND run_at <= now()
           ORDER BY run_at
           FOR UPDATE SKIP LOCKED
           LIMIT 1
        )
        RETURNING id, kind, payload, org_id, attempts, max_attempts, correlation_id`,
      [queueName, WORKER_ID] as never[],
    )
    return rows[0] ?? null
  })
}

async function complete(id: number): Promise<void> {
  await query("UPDATE jobs SET status = 'done', completed_at = now() WHERE id = $1", [id])
}

async function fail(job: Job, error: Error): Promise<void> {
  const exhausted = job.attempts >= job.max_attempts
  if (exhausted) {
    await withTransaction(async (client) => {
      await client.query(
        `INSERT INTO dead_letters (job_id, kind, payload, error, attempts)
         VALUES ($1,$2,$3,$4,$5)`,
        [job.id, job.kind, JSON.stringify(job.payload), error.message, job.attempts] as never[],
      )
      await client.query("UPDATE jobs SET status = 'dead', last_error = $2 WHERE id = $1", [
        job.id,
        error.message,
      ] as never[])
    })
    logger.error({ jobId: job.id, kind: job.kind }, 'job moved to dead letters')
    return
  }
  // Exponential backoff, so a struggling dependency is not hammered.
  const delaySeconds = Math.min(3600, 2 ** job.attempts * 5)
  await query(
    `UPDATE jobs SET status = 'pending', last_error = $2, locked_at = NULL, locked_by = NULL,
            run_at = now() + ($3 || ' seconds')::interval
      WHERE id = $1`,
    [job.id, error.message, String(delaySeconds)],
  )
}

export async function processOne(queueName = 'default'): Promise<boolean> {
  const job = await claim(queueName)
  if (!job) return false

  const handler = handlers.get(job.kind)
  if (!handler) {
    await fail(job, new Error(`No handler registered for "${job.kind}"`))
    return true
  }

  try {
    await handler(job)
    await complete(job.id)
  } catch (err) {
    logger.warn({ jobId: job.id, kind: job.kind, err }, 'job failed')
    await fail(job, err as Error)
  }
  return true
}

let running = false

export function startWorker(intervalMs = 2000, queueName = 'default'): () => void {
  running = true
  const tick = async () => {
    if (!running) return
    try {
      // Drain a burst rather than one per tick.
      for (let i = 0; i < 20; i++) {
        if (!(await processOne(queueName))) break
      }
    } catch (err) {
      logger.error({ err }, 'worker loop error')
    } finally {
      if (running) setTimeout(tick, intervalMs)
    }
  }
  void tick()
  logger.info({ worker: WORKER_ID, queue: queueName }, 'worker started')
  return () => {
    running = false
  }
}
