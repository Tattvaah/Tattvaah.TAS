import fp from 'fastify-plugin'
import { ZodError } from 'zod'
import { AppError } from '@/lib/errors.js'
import { isProd } from '@/config/index.js'

interface PgError extends Error {
  code?: string
  constraint?: string
  detail?: string
}

/**
 * Single exit point for failures. Known errors return a stable shape; anything
 * unexpected is logged in full and returned as an opaque 500.
 */
export const errorHandlerPlugin = fp(async (app) => {
  app.setNotFoundHandler((req, reply) => {
    reply.status(404).send({
      error: { code: 'not_found', message: `No route for ${req.method} ${req.url}.` },
      correlationId: req.correlationId,
    })
  })

  app.setErrorHandler((err, req, reply) => {
    const correlation = req.correlationId

    if (err instanceof AppError) {
      req.log.info({ code: err.code, statusCode: err.statusCode }, 'handled error')
      return reply.status(err.statusCode).send({
        error: { code: err.code, message: err.message, details: err.details },
        correlationId: correlation,
      })
    }

    if (err instanceof ZodError) {
      return reply.status(400).send({
        error: {
          code: 'validation_failed',
          message: 'Some of that information is not valid.',
          details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        },
        correlationId: correlation,
      })
    }

    // Fastify's own schema validation
    if ((err as { validation?: unknown }).validation) {
      return reply.status(400).send({
        error: { code: 'validation_failed', message: 'Some of that information is not valid.' },
        correlationId: correlation,
      })
    }

    const pg = err as PgError
    if (pg.code === '23505') {
      return reply.status(409).send({
        error: { code: 'conflict', message: 'That already exists.' },
        correlationId: correlation,
      })
    }
    if (pg.code === '23503') {
      return reply.status(400).send({
        error: { code: 'bad_reference', message: 'That refers to something which does not exist.' },
        correlationId: correlation,
      })
    }
    if (pg.code === '23514') {
      return reply.status(400).send({
        error: { code: 'constraint_violation', message: 'That value is not allowed.' },
        correlationId: correlation,
      })
    }
    if (pg.code === '40001' || pg.code === '40P01') {
      return reply.status(409).send({
        error: {
          code: 'concurrent_update',
          message: 'Someone changed this at the same time. Please try again.',
        },
        correlationId: correlation,
      })
    }

    if ((err as { statusCode?: number }).statusCode === 429) {
      return reply.status(429).send({
        error: { code: 'rate_limited', message: 'Too many requests. Please slow down.' },
        correlationId: correlation,
      })
    }

    req.log.error({ err }, 'unhandled error')
    return reply.status(500).send({
      error: {
        code: 'internal_error',
        message: 'Something went wrong on our side.',
        ...(isProd ? {} : { debug: err.message }),
      },
      correlationId: correlation,
    })
  })
})
