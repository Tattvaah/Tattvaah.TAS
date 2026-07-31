import fp from 'fastify-plugin'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { verifyAccessToken } from '@/lib/jwt.js'
import { forbidden, unauthorized } from '@/lib/errors.js'
import { queryOne } from '@/db/pool.js'

export type MemberRole = 'owner' | 'admin' | 'manager' | 'reviewer' | 'viewer'

export interface Principal {
  userId: string
  sessionId: string
  orgId: string | null
  role: MemberRole | null
  label: string
}

declare module 'fastify' {
  interface FastifyRequest {
    principal: Principal | null
  }
  interface FastifyInstance {
    requireAuth: (req: FastifyRequest, reply: FastifyReply) => Promise<void>
    requireRole: (
      ...allowed: MemberRole[]
    ) => (req: FastifyRequest, reply: FastifyReply) => Promise<void>
  }
}

/** Ranked so a check can express "manager or above" without listing everything. */
const RANK: Record<MemberRole, number> = {
  owner: 5,
  admin: 4,
  manager: 3,
  reviewer: 2,
  viewer: 1,
}

export function atLeast(role: MemberRole | null, minimum: MemberRole): boolean {
  if (!role) return false
  return RANK[role] >= RANK[minimum]
}

export const authPlugin = fp(async (app) => {
  app.decorateRequest('principal', null)

  app.decorate('requireAuth', async (req: FastifyRequest) => {
    const header = req.headers.authorization
    if (!header?.startsWith('Bearer ')) throw unauthorized()
    const claims = verifyAccessToken(header.slice(7).trim())

    // A revoked session must stop working immediately, so the stateless token is
    // still checked against the session record.
    const session = await queryOne<{ id: string; revoked_at: Date | null; expires_at: Date }>(
      'SELECT id, revoked_at, expires_at FROM sessions WHERE id = $1',
      [claims.sid],
    )
    if (!session || session.revoked_at || session.expires_at.getTime() <= Date.now()) {
      throw unauthorized('Your session has ended. Please sign in again.')
    }

    const user = await queryOne<{ id: string; name: string; email: string; deleted_at: Date | null }>(
      'SELECT id, name, email, deleted_at FROM users WHERE id = $1',
      [claims.sub],
    )
    if (!user || user.deleted_at) throw unauthorized('That account is no longer active.')

    let role: MemberRole | null = null
    if (claims.org) {
      const membership = await queryOne<{ role: MemberRole; status: string }>(
        `SELECT role, status FROM memberships
          WHERE org_id = $1 AND user_id = $2 AND deleted_at IS NULL`,
        [claims.org, claims.sub],
      )
      if (!membership || membership.status !== 'active') {
        throw forbidden('You no longer have access to this workspace.')
      }
      role = membership.role
    }

    req.principal = {
      userId: user.id,
      sessionId: claims.sid,
      orgId: claims.org,
      role,
      label: user.email,
    }

    // Touch last-seen without blocking the response.
    void queryOne('UPDATE sessions SET last_seen_at = now() WHERE id = $1', [claims.sid]).catch(
      () => undefined,
    )
  })

  app.decorate(
    'requireRole',
    (...allowed: MemberRole[]) =>
      async (req: FastifyRequest, reply: FastifyReply) => {
        await app.requireAuth(req, reply)
        const p = req.principal
        if (!p?.orgId) throw forbidden('Choose a workspace first.')
        if (!p.role || !allowed.includes(p.role)) {
          throw forbidden('Your access level does not allow that.')
        }
      },
  )
})

/** Throws unless a principal is present and scoped to an organisation. */
export function tenantOf(req: FastifyRequest): { orgId: string; principal: Principal } {
  const p = req.principal
  if (!p) throw unauthorized()
  if (!p.orgId) throw forbidden('Choose a workspace first.')
  return { orgId: p.orgId, principal: p }
}
