import type { FastifyInstance } from 'fastify'
import { healthCheck } from '@/db/pool.js'
import { aiStatus } from '@/ai/index.js'
import { config } from '@/config/index.js'

let ready = false
export const markReady = () => {
  ready = true
}

/**
 * Liveness answers "is the process up". Readiness answers "can it serve traffic",
 * which includes the database. Orchestrators need both to behave correctly.
 */
export async function healthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/livez', async () => ({ status: 'ok', uptime: Math.round(process.uptime()) }))

  app.get('/readyz', async (_req, reply) => {
    if (!ready) return reply.status(503).send({ status: 'starting' })
    try {
      const db = await healthCheck()
      return reply.send({ status: 'ok', database: db })
    } catch (err) {
      return reply.status(503).send({ status: 'degraded', error: (err as Error).message })
    }
  })

  app.get('/healthz', async (_req, reply) => {
    try {
      const db = await healthCheck()
      return reply.send({
        status: 'ok',
        version: process.env.npm_package_version ?? '1.0.0',
        environment: config.NODE_ENV,
        database: db,
        ai: aiStatus(),
        email: { driver: config.EMAIL_DRIVER },
        storage: { driver: config.STORAGE_DRIVER },
      })
    } catch (err) {
      return reply.status(503).send({ status: 'degraded', error: (err as Error).message })
    }
  })
}
