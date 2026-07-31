import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { config } from '@/config/index.js'
import { query, queryOne, withTransaction } from '@/db/pool.js'
import { badRequest, conflict, unauthorized } from '@/lib/errors.js'
import { issueAccessToken } from '@/lib/jwt.js'
import {
  burnTiming,
  hashPassword,
  hashToken,
  passwordMeetsPolicy,
  PASSWORD_POLICY,
  verifyPassword,
} from '@/lib/password.js'
import { token as randomToken } from '@/lib/ids.js'
import { audit } from '@/lib/audit.js'
import { send, templates } from '@/email/index.js'
import { logger } from '@/lib/logger.js'

const REFRESH_COOKIE = 'tas_refresh'
const LOCK_THRESHOLD = 8
const LOCK_MINUTES = 15

const credentials = z.object({
  email: z.string().email('Enter a valid email address.').max(254),
  password: z.string().min(1, 'Enter your password.').max(200),
  rememberMe: z.boolean().optional().default(false),
})

const registration = z.object({
  name: z.string().trim().min(2, 'Enter your full name.').max(120),
  email: z.string().email('Enter a valid email address.').max(254),
  password: z.string().max(200),
  organizationName: z.string().trim().min(2).max(160).optional(),
})

function refreshCookieOptions(rememberMe: boolean) {
  return {
    httpOnly: true,
    secure: config.COOKIE_SECURE,
    sameSite: 'lax' as const,
    path: '/v1/auth',
    domain: config.COOKIE_DOMAIN || undefined,
    maxAge: rememberMe ? config.REFRESH_TOKEN_TTL_DAYS * 86_400 : undefined,
  }
}

interface SessionRow {
  id: string
  user_id: string
  org_id: string | null
}

async function issueSession(
  req: FastifyRequest,
  reply: FastifyReply,
  userId: string,
  orgId: string | null,
  rememberMe: boolean,
) {
  const refreshRaw = randomToken(32)
  const expiresDays = rememberMe ? config.REFRESH_TOKEN_TTL_DAYS : 1

  const session = await withTransaction(async (client) => {
    const { rows } = await client.query<SessionRow>(
      `INSERT INTO sessions (user_id, org_id, user_agent, ip, remember_me, expires_at)
       VALUES ($1,$2,$3,$4,$5, now() + ($6 || ' days')::interval)
       RETURNING id, user_id, org_id`,
      [
        userId,
        orgId,
        (req.headers['user-agent'] ?? '').slice(0, 400),
        req.ip,
        rememberMe,
        String(expiresDays),
      ] as never[],
    )
    const created = rows[0]!
    await client.query(
      `INSERT INTO refresh_tokens (session_id, token_hash, expires_at)
       VALUES ($1,$2, now() + ($3 || ' days')::interval)`,
      [created.id, hashToken(refreshRaw), String(expiresDays)] as never[],
    )
    await client.query('UPDATE users SET last_login_at = now(), failed_attempts = 0 WHERE id = $1', [
      userId,
    ] as never[])
    return created
  })

  let role: string | null = null
  if (orgId) {
    const membership = await queryOne<{ role: string }>(
      'SELECT role FROM memberships WHERE org_id = $1 AND user_id = $2 AND deleted_at IS NULL',
      [orgId, userId],
    )
    role = membership?.role ?? null
  }

  reply.setCookie(REFRESH_COOKIE, refreshRaw, refreshCookieOptions(rememberMe))

  return {
    accessToken: issueAccessToken({ sub: userId, sid: session.id, org: orgId, role }),
    expiresIn: config.ACCESS_TOKEN_TTL_SECONDS,
  }
}

async function loadMe(userId: string, orgId: string | null) {
  const user = await queryOne<{
    id: string
    email: string
    name: string
    title: string | null
    email_verified_at: Date | null
  }>('SELECT id, email, name, title, email_verified_at FROM users WHERE id = $1', [userId])
  if (!user) throw unauthorized()

  const memberships = await query<{
    org_id: string
    org_name: string
    role: string
  }>(
    `SELECT m.org_id, o.name AS org_name, m.role
       FROM memberships m
       JOIN organizations o ON o.id = m.org_id
      WHERE m.user_id = $1 AND m.deleted_at IS NULL AND m.status = 'active'
      ORDER BY o.name`,
    [userId],
  )

  const active = memberships.find((m) => m.org_id === orgId) ?? memberships[0] ?? null
  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      title: user.title,
      emailVerified: Boolean(user.email_verified_at),
      initials: user.name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]!.toUpperCase())
        .join(''),
    },
    organization: active ? { id: active.org_id, name: active.org_name, role: active.role } : null,
    memberships: memberships.map((m) => ({ id: m.org_id, name: m.org_name, role: m.role })),
  }
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  const strictLimit = {
    config: {
      rateLimit: { max: config.AUTH_RATE_LIMIT_MAX, timeWindow: '1 minute' },
    },
  }

  // --- register -------------------------------------------------------------
  app.post('/register', strictLimit, async (req, reply) => {
    const body = registration.parse(req.body)
    if (!passwordMeetsPolicy(body.password)) throw badRequest(PASSWORD_POLICY.message)

    const email = body.email.toLowerCase()
    const existing = await queryOne<{ id: string }>('SELECT id FROM users WHERE email = $1', [email])
    if (existing) throw conflict('An account with that email already exists.')

    const passwordHash = await hashPassword(body.password)

    const { userId, orgId } = await withTransaction(async (client) => {
      const { rows: userRows } = await client.query<{ id: string }>(
        'INSERT INTO users (email, password_hash, name) VALUES ($1,$2,$3) RETURNING id',
        [email, passwordHash, body.name] as never[],
      )
      const newUserId = userRows[0]!.id

      const { rows: orgRows } = await client.query<{ id: string }>(
        'INSERT INTO organizations (name) VALUES ($1) RETURNING id',
        [body.organizationName?.trim() || `${body.name}'s workspace`] as never[],
      )
      const newOrgId = orgRows[0]!.id

      await client.query(
        "INSERT INTO memberships (org_id, user_id, role) VALUES ($1,$2,'owner')",
        [newOrgId, newUserId] as never[],
      )
      await client.query('INSERT INTO settings (org_id) VALUES ($1)', [newOrgId] as never[])
      return { userId: newUserId, orgId: newOrgId }
    })

    const verifyRaw = randomToken(24)
    await query(
      `INSERT INTO email_verifications (user_id, token_hash, expires_at)
       VALUES ($1,$2, now() + interval '3 days')`,
      [userId, hashToken(verifyRaw)],
    )
    const message = templates.verifyEmail(body.name, `${req.headers.origin ?? ''}/verify?token=${verifyRaw}`)
    void send({ ...message, to: email })

    await audit({
      orgId,
      actorUserId: userId,
      actorLabel: email,
      action: 'auth.register',
      entityType: 'user',
      entityId: userId,
      correlationId: req.correlationId,
      ip: req.ip,
    })

    const tokens = await issueSession(req, reply, userId, orgId, false)
    return reply.status(201).send({ ...tokens, ...(await loadMe(userId, orgId)) })
  })

  // --- login ----------------------------------------------------------------
  app.post('/login', strictLimit, async (req, reply) => {
    const body = credentials.parse(req.body)
    const email = body.email.toLowerCase()

    const user = await queryOne<{
      id: string
      password_hash: string | null
      locked_until: Date | null
      failed_attempts: number
      deleted_at: Date | null
    }>(
      'SELECT id, password_hash, locked_until, failed_attempts, deleted_at FROM users WHERE email = $1',
      [email],
    )

    // Same message and comparable timing whether or not the account exists.
    if (!user || user.deleted_at) {
      await burnTiming(body.password)
      throw unauthorized('That email or password is not correct.')
    }
    if (user.locked_until && user.locked_until.getTime() > Date.now()) {
      throw unauthorized('Too many attempts. Try again in a few minutes.')
    }

    const ok = await verifyPassword(user.password_hash, body.password)
    if (!ok) {
      const attempts = user.failed_attempts + 1
      await query(
        `UPDATE users SET failed_attempts = $2,
           locked_until = CASE WHEN $2 >= $3 THEN now() + ($4 || ' minutes')::interval ELSE locked_until END
         WHERE id = $1`,
        [user.id, attempts, LOCK_THRESHOLD, String(LOCK_MINUTES)],
      )
      throw unauthorized('That email or password is not correct.')
    }

    const membership = await queryOne<{ org_id: string }>(
      `SELECT org_id FROM memberships
        WHERE user_id = $1 AND deleted_at IS NULL AND status = 'active'
        ORDER BY created_at LIMIT 1`,
      [user.id],
    )
    const orgId = membership?.org_id ?? null

    await audit({
      orgId,
      actorUserId: user.id,
      actorLabel: email,
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
      correlationId: req.correlationId,
      ip: req.ip,
      userAgent: req.headers['user-agent'] ?? null,
    })

    const tokens = await issueSession(req, reply, user.id, orgId, body.rememberMe)
    return reply.send({ ...tokens, ...(await loadMe(user.id, orgId)) })
  })

  // --- refresh (with rotation and reuse detection) --------------------------
  app.post('/refresh', async (req, reply) => {
    const raw = req.cookies[REFRESH_COOKIE]
    if (!raw) throw unauthorized('Please sign in again.')
    const hash = hashToken(raw)

    const record = await queryOne<{
      id: string
      session_id: string
      used_at: Date | null
      expires_at: Date
      user_id: string
      org_id: string | null
      revoked_at: Date | null
      remember_me: boolean
    }>(
      `SELECT rt.id, rt.session_id, rt.used_at, rt.expires_at,
              s.user_id, s.org_id, s.revoked_at, s.remember_me
         FROM refresh_tokens rt
         JOIN sessions s ON s.id = rt.session_id
        WHERE rt.token_hash = $1`,
      [hash],
    )

    if (!record) throw unauthorized('Please sign in again.')

    // A token presented twice means it was stolen; end the whole family.
    if (record.used_at) {
      await query(
        `UPDATE sessions SET revoked_at = now(), revoked_reason = 'refresh_token_reuse' WHERE id = $1`,
        [record.session_id],
      )
      logger.warn({ sessionId: record.session_id }, 'refresh token reuse detected')
      reply.clearCookie(REFRESH_COOKIE, refreshCookieOptions(false))
      throw unauthorized('Your session was ended for security. Please sign in again.')
    }

    if (record.revoked_at || record.expires_at.getTime() <= Date.now()) {
      reply.clearCookie(REFRESH_COOKIE, refreshCookieOptions(false))
      throw unauthorized('Your session has expired. Please sign in again.')
    }

    const nextRaw = randomToken(32)
    await withTransaction(async (client) => {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO refresh_tokens (session_id, token_hash, expires_at)
         VALUES ($1,$2, now() + ($3 || ' days')::interval) RETURNING id`,
        [
          record.session_id,
          hashToken(nextRaw),
          String(record.remember_me ? config.REFRESH_TOKEN_TTL_DAYS : 1),
        ] as never[],
      )
      await client.query('UPDATE refresh_tokens SET used_at = now(), replaced_by = $2 WHERE id = $1', [
        record.id,
        rows[0]!.id,
      ] as never[])
      await client.query('UPDATE sessions SET last_seen_at = now() WHERE id = $1', [
        record.session_id,
      ] as never[])
    })

    let role: string | null = null
    if (record.org_id) {
      const membership = await queryOne<{ role: string }>(
        'SELECT role FROM memberships WHERE org_id = $1 AND user_id = $2 AND deleted_at IS NULL',
        [record.org_id, record.user_id],
      )
      role = membership?.role ?? null
    }

    reply.setCookie(REFRESH_COOKIE, nextRaw, refreshCookieOptions(record.remember_me))
    return reply.send({
      accessToken: issueAccessToken({
        sub: record.user_id,
        sid: record.session_id,
        org: record.org_id,
        role,
      }),
      expiresIn: config.ACCESS_TOKEN_TTL_SECONDS,
    })
  })

  // --- logout ---------------------------------------------------------------
  app.post('/logout', { preHandler: app.requireAuth }, async (req, reply) => {
    const p = req.principal!
    await query(
      `UPDATE sessions SET revoked_at = now(), revoked_reason = 'signed_out' WHERE id = $1`,
      [p.sessionId],
    )
    await audit({
      orgId: p.orgId,
      actorUserId: p.userId,
      actorLabel: p.label,
      action: 'auth.logout',
      entityType: 'session',
      entityId: p.sessionId,
      correlationId: req.correlationId,
    })
    reply.clearCookie(REFRESH_COOKIE, refreshCookieOptions(false))
    return reply.status(204).send()
  })

  // --- me -------------------------------------------------------------------
  app.get('/me', { preHandler: app.requireAuth }, async (req) => {
    const p = req.principal!
    return loadMe(p.userId, p.orgId)
  })

  // --- switch workspace -----------------------------------------------------
  app.post('/switch-org', { preHandler: app.requireAuth }, async (req, reply) => {
    const { organizationId } = z.object({ organizationId: z.string().uuid() }).parse(req.body)
    const p = req.principal!
    const membership = await queryOne<{ role: string }>(
      `SELECT role FROM memberships
        WHERE org_id = $1 AND user_id = $2 AND deleted_at IS NULL AND status = 'active'`,
      [organizationId, p.userId],
    )
    if (!membership) throw unauthorized('You do not have access to that workspace.')

    await query('UPDATE sessions SET org_id = $2 WHERE id = $1', [p.sessionId, organizationId])
    return reply.send({
      accessToken: issueAccessToken({
        sub: p.userId,
        sid: p.sessionId,
        org: organizationId,
        role: membership.role,
      }),
      expiresIn: config.ACCESS_TOKEN_TTL_SECONDS,
      ...(await loadMe(p.userId, organizationId)),
    })
  })

  // --- sessions -------------------------------------------------------------
  app.get('/sessions', { preHandler: app.requireAuth }, async (req) => {
    const p = req.principal!
    const rows = await query<{
      id: string
      user_agent: string | null
      ip: string | null
      created_at: Date
      last_seen_at: Date
    }>(
      `SELECT id, user_agent, ip, created_at, last_seen_at
         FROM sessions
        WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()
        ORDER BY last_seen_at DESC`,
      [p.userId],
    )
    return {
      sessions: rows.map((s) => ({
        id: s.id,
        userAgent: s.user_agent,
        ip: s.ip,
        createdAt: s.created_at,
        lastSeenAt: s.last_seen_at,
        current: s.id === p.sessionId,
      })),
    }
  })

  app.delete('/sessions/:id', { preHandler: app.requireAuth }, async (req, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(req.params)
    const p = req.principal!
    const updated = await queryOne<{ id: string }>(
      `UPDATE sessions SET revoked_at = now(), revoked_reason = 'revoked_by_user'
        WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL RETURNING id`,
      [id, p.userId],
    )
    if (!updated) throw badRequest('That session is not active.')
    await audit({
      orgId: p.orgId,
      actorUserId: p.userId,
      actorLabel: p.label,
      action: 'auth.session_revoked',
      entityType: 'session',
      entityId: id,
      correlationId: req.correlationId,
    })
    return reply.status(204).send()
  })

  // --- password reset -------------------------------------------------------
  app.post('/password-reset/request', strictLimit, async (req, reply) => {
    const { email } = z.object({ email: z.string().email().max(254) }).parse(req.body)
    const user = await queryOne<{ id: string; name: string }>(
      'SELECT id, name FROM users WHERE email = $1 AND deleted_at IS NULL',
      [email.toLowerCase()],
    )

    // Always the same answer, so this cannot be used to discover accounts.
    if (user) {
      const raw = randomToken(24)
      await query(
        `INSERT INTO password_resets (user_id, token_hash, expires_at)
         VALUES ($1,$2, now() + interval '30 minutes')`,
        [user.id, hashToken(raw)],
      )
      const origin = req.headers.origin ?? ''
      const message = templates.passwordReset(user.name, `${origin}/reset-password?token=${raw}`)
      void send({ ...message, to: email.toLowerCase() })
    }
    return reply.send({
      message: 'If that email has an account, a reset link is on its way.',
    })
  })

  app.post('/password-reset/confirm', strictLimit, async (req, reply) => {
    const body = z
      .object({ token: z.string().min(10).max(200), password: z.string().max(200) })
      .parse(req.body)
    if (!passwordMeetsPolicy(body.password)) throw badRequest(PASSWORD_POLICY.message)

    const record = await queryOne<{ id: string; user_id: string; used_at: Date | null; expires_at: Date }>(
      'SELECT id, user_id, used_at, expires_at FROM password_resets WHERE token_hash = $1',
      [hashToken(body.token)],
    )
    if (!record || record.used_at || record.expires_at.getTime() <= Date.now()) {
      throw badRequest('That reset link is invalid or has expired.')
    }

    const passwordHash = await hashPassword(body.password)
    await withTransaction(async (client) => {
      await client.query(
        'UPDATE users SET password_hash = $2, failed_attempts = 0, locked_until = NULL WHERE id = $1',
        [record.user_id, passwordHash] as never[],
      )
      await client.query('UPDATE password_resets SET used_at = now() WHERE id = $1', [
        record.id,
      ] as never[])
      // Changing a password ends every existing session.
      await client.query(
        `UPDATE sessions SET revoked_at = now(), revoked_reason = 'password_changed'
          WHERE user_id = $1 AND revoked_at IS NULL`,
        [record.user_id] as never[],
      )
    })

    await audit({
      actorUserId: record.user_id,
      actorLabel: 'self',
      action: 'auth.password_reset',
      entityType: 'user',
      entityId: record.user_id,
      correlationId: req.correlationId,
      ip: req.ip,
    })
    return reply.send({ message: 'Your password has been changed. Please sign in.' })
  })

  // --- email verification ---------------------------------------------------
  app.post('/verify-email', async (req, reply) => {
    const { token: raw } = z.object({ token: z.string().min(10).max(200) }).parse(req.body)
    const record = await queryOne<{ id: string; user_id: string; used_at: Date | null; expires_at: Date }>(
      'SELECT id, user_id, used_at, expires_at FROM email_verifications WHERE token_hash = $1',
      [hashToken(raw)],
    )
    if (!record || record.used_at || record.expires_at.getTime() <= Date.now()) {
      throw badRequest('That confirmation link is invalid or has expired.')
    }
    await withTransaction(async (client) => {
      await client.query('UPDATE users SET email_verified_at = now() WHERE id = $1', [
        record.user_id,
      ] as never[])
      await client.query('UPDATE email_verifications SET used_at = now() WHERE id = $1', [
        record.id,
      ] as never[])
    })
    return reply.send({ message: 'Email confirmed.' })
  })
}
