import { readdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pool } from './pool.js'
import { logger } from '@/lib/logger.js'

/**
 * Forward-only migrations. Each file runs once inside a transaction, and an
 * advisory lock means several booting instances cannot race each other.
 */

const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), 'migrations')
const LOCK_ID = 8_274_413

async function ensureTable(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version     text PRIMARY KEY,
      applied_at  timestamptz NOT NULL DEFAULT now(),
      checksum    text NOT NULL
    )
  `)
}

function checksum(text: string): string {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(16)
}

async function files(): Promise<string[]> {
  const entries = await readdir(MIGRATIONS_DIR)
  return entries.filter((f) => f.endsWith('.sql')).sort()
}

export async function migrateUp(): Promise<number> {
  await ensureTable()
  const client = await pool.connect()
  let applied = 0
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID])
    const { rows } = await client.query<{ version: string; checksum: string }>(
      'SELECT version, checksum FROM schema_migrations',
    )
    const seen = new Map(rows.map((r) => [r.version, r.checksum]))

    for (const file of await files()) {
      const version = file.replace(/\.sql$/, '')
      const sql = await readFile(join(MIGRATIONS_DIR, file), 'utf8')
      const sum = checksum(sql)
      const previous = seen.get(version)

      if (previous) {
        if (previous !== sum) {
          throw new Error(
            `Migration ${version} changed after it was applied. Migrations are immutable — add a new one instead.`,
          )
        }
        continue
      }

      logger.info({ version }, 'applying migration')
      try {
        await client.query('BEGIN')
        await client.query(sql)
        await client.query(
          'INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)',
          [version, sum],
        )
        await client.query('COMMIT')
        applied += 1
      } catch (err) {
        await client.query('ROLLBACK')
        throw new Error(`Migration ${version} failed: ${(err as Error).message}`)
      }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]).catch(() => undefined)
    client.release()
  }
  return applied
}

export async function migrationStatus(): Promise<{ version: string; applied: boolean }[]> {
  await ensureTable()
  const { rows } = await pool.query<{ version: string }>('SELECT version FROM schema_migrations')
  const seen = new Set(rows.map((r) => r.version))
  return (await files()).map((f) => {
    const version = f.replace(/\.sql$/, '')
    return { version, applied: seen.has(version) }
  })
}

// CLI entry: `npm run migrate` / `npm run migrate:status`
const invokedDirectly = process.argv[1]?.includes('migrate')
if (invokedDirectly) {
  const command = process.argv[2] ?? 'up'
  try {
    if (command === 'status') {
      for (const m of await migrationStatus()) {
        console.log(`${m.applied ? '✓' : ' '} ${m.version}`)
      }
    } else {
      const n = await migrateUp()
      console.log(n === 0 ? 'Already up to date.' : `Applied ${n} migration(s).`)
    }
    await pool.end()
  } catch (err) {
    console.error((err as Error).message)
    await pool.end()
    process.exit(1)
  }
}
