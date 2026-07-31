import pg from 'pg'
import { config } from '@/config/index.js'
import { logger } from '@/lib/logger.js'

const { Pool } = pg

// Numerics come back as strings by default; the domain wants numbers.
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)))
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)))

export const pool = new Pool({
  connectionString: config.DATABASE_URL,
  max: config.DATABASE_POOL_MAX,
  ssl: config.DATABASE_SSL ? { rejectUnauthorized: false } : undefined,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  application_name: 'tas-one-role',
})

pool.on('error', (err) => {
  logger.error({ err }, 'idle postgres client error')
})

export type Sql = pg.PoolClient

export interface QueryOptions {
  /** Scopes the connection to a tenant for row-level security. */
  orgId?: string | null
}

/** Runs a single statement. Prefer `withTransaction` for multi-step work. */
export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
  options: QueryOptions = {},
): Promise<T[]> {
  const client = await pool.connect()
  try {
    await applyTenant(client, options.orgId)
    const result = await client.query<T>(text, params as never[])
    return result.rows
  } finally {
    await resetTenant(client)
    client.release()
  }
}

export async function queryOne<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
  options: QueryOptions = {},
): Promise<T | null> {
  const rows = await query<T>(text, params, options)
  return rows[0] ?? null
}

/**
 * Runs `fn` inside a transaction, scoped to a tenant. Rolls back on any throw,
 * so a partially applied change can never be committed.
 */
export async function withTransaction<T>(
  fn: (client: Sql) => Promise<T>,
  options: QueryOptions = {},
): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await applyTenant(client, options.orgId)
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackErr) {
      logger.error({ err: rollbackErr }, 'rollback failed')
    }
    throw err
  } finally {
    await resetTenant(client)
    client.release()
  }
}

async function applyTenant(client: Sql, orgId?: string | null): Promise<void> {
  // set_config with a parameter is injection-safe; SET is not.
  await client.query('SELECT set_config($1, $2, true)', ['app.current_org', orgId ?? ''])
}

async function resetTenant(client: Sql): Promise<void> {
  try {
    await client.query('SELECT set_config($1, $2, false)', ['app.current_org', ''])
  } catch {
    // The connection is being discarded anyway.
  }
}

export async function healthCheck(): Promise<{ ok: boolean; latencyMs: number }> {
  const started = Date.now()
  await pool.query('SELECT 1')
  return { ok: true, latencyMs: Date.now() - started }
}

export async function closePool(): Promise<void> {
  await pool.end()
}
