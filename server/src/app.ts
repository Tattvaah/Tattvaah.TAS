import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import sensible from '@fastify/sensible'
import { config, isProd } from '@/config/index.js'
import { logger } from '@/lib/logger.js'
import { contextPlugin } from '@/middleware/context.js'
import { errorHandlerPlugin } from '@/middleware/errorHandler.js'
import { authPlugin } from '@/middleware/auth.js'
import { authRoutes } from '@/modules/auth.routes.js'
import { roleRoutes } from '@/modules/roles.routes.js'
import { workspaceRoutes } from '@/modules/workspace.routes.js'
import { healthRoutes } from '@/modules/health.routes.js'
import { AppError } from '@/lib/errors.js'

export async function buildApp() {
  const app = Fastify({
    loggerInstance: logger,
    trustProxy: true,
    bodyLimit: 1_048_576, // 1 MB — uploads go through the multipart route
    disableRequestLogging: false,
    requestIdHeader: 'x-request-id',
    ajv: { customOptions: { removeAdditional: 'all', coerceTypes: true } },
  })

  await app.register(sensible)
  await app.register(contextPlugin)

  await app.register(helmet, {
    contentSecurityPolicy: false, // the API serves JSON; the SPA sets its own CSP
    crossOriginResourcePolicy: { policy: 'same-site' },
    hsts: isProd ? { maxAge: 31_536_000, includeSubDomains: true, preload: true } : false,
  })

  await app.register(cors, {
    origin(origin, cb) {
      // Same-origin and server-to-server requests have no Origin header.
      if (!origin) return cb(null, true)
      if (config.CORS_ORIGINS.includes(origin)) return cb(null, true)
      cb(new AppError(403, 'cors_denied', 'That origin is not allowed.'), false)
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['content-type', 'authorization', 'idempotency-key', 'x-correlation-id'],
    exposedHeaders: ['x-correlation-id', 'idempotent-replay'],
    maxAge: 86_400,
  })

  await app.register(cookie, { secret: config.JWT_SECRET })

  await app.register(rateLimit, {
    global: true,
    max: config.RATE_LIMIT_MAX,
    timeWindow: config.RATE_LIMIT_WINDOW,
    // Authenticated callers are limited per user; anonymous ones per address.
    keyGenerator: (req) => req.principal?.userId ?? req.ip,
    allowList: (req) => req.url === '/livez' || req.url === '/readyz',
  })

  await app.register(errorHandlerPlugin)
  await app.register(authPlugin)

  await app.register(healthRoutes)
  await app.register(authRoutes, { prefix: '/v1/auth' })
  await app.register(roleRoutes, { prefix: '/v1/roles' })
  await app.register(workspaceRoutes, { prefix: '/v1' })

  app.get('/v1', async () => ({
    name: 'TAS One Role API',
    version: '1',
    documentation: '/docs/api.md',
  }))

  return app
}
