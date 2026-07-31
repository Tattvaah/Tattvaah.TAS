import { buildApp } from './app.js'
import { config } from '@/config/index.js'
import { logger } from '@/lib/logger.js'
import { closePool } from '@/db/pool.js'
import { migrateUp } from '@/db/migrate.js'
import { startWorker } from '@/jobs/queue.js'
import { startScheduler } from '@/jobs/scheduler.js'
import { markReady } from '@/modules/health.routes.js'
import { seedIfEmpty } from '@/db/seed.js'
import '@/jobs/handlers.js'

/**
 * Boot order matters: migrate before serving, and only report ready once the
 * database is actually usable, so a rolling deploy never sends traffic to an
 * instance that cannot answer.
 */
async function main() {
  const app = await buildApp()

  try {
    const applied = await migrateUp()
    if (applied > 0) logger.info({ applied }, 'migrations applied')
  } catch (err) {
    logger.fatal({ err }, 'migration failed — refusing to start')
    process.exit(1)
  }

  if (config.SEED_DEMO) {
    try {
      const seeded = await seedIfEmpty()
      if (seeded) logger.info('demonstration workspace seeded')
    } catch (err) {
      logger.error({ err }, 'seeding failed (continuing)')
    }
  }

  const stopWorker = startWorker()
  const stopScheduler = startScheduler()

  await app.listen({ port: config.PORT, host: '0.0.0.0' })
  markReady()
  logger.info({ port: config.PORT, env: config.NODE_ENV }, 'api listening')

  let shuttingDown = false
  const shutdown = async (signal: string) => {
    if (shuttingDown) return
    shuttingDown = true
    logger.info({ signal }, 'shutting down')
    // Stop taking work, drain in-flight requests, then close connections.
    stopScheduler()
    stopWorker()
    const timer = setTimeout(() => {
      logger.error('graceful shutdown timed out')
      process.exit(1)
    }, 15_000)
    try {
      await app.close()
      await closePool()
      clearTimeout(timer)
      process.exit(0)
    } catch (err) {
      logger.error({ err }, 'error during shutdown')
      process.exit(1)
    }
  }

  process.on('SIGTERM', () => void shutdown('SIGTERM'))
  process.on('SIGINT', () => void shutdown('SIGINT'))
  process.on('unhandledRejection', (reason) => {
    logger.error({ reason }, 'unhandled rejection')
  })
  process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'uncaught exception')
    void shutdown('uncaughtException')
  })
}

void main()
