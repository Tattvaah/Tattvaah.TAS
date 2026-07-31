import fp from 'fastify-plugin'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { correlationId } from '@/lib/ids.js'

declare module 'fastify' {
  interface FastifyRequest {
    correlationId: string
  }
}

/**
 * Attaches a correlation id to every request and echoes it back, so a customer
 * report can be traced through logs, jobs and AI calls.
 */
export const contextPlugin = fp(async (app) => {
  app.decorateRequest('correlationId', '')

  app.addHook('onRequest', async (req: FastifyRequest, reply: FastifyReply) => {
    const inbound = req.headers['x-correlation-id']
    req.correlationId = typeof inbound === 'string' && inbound.length <= 64 ? inbound : correlationId()
    reply.header('x-correlation-id', req.correlationId)
  })
})
