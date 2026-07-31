import type { Sql } from '@/db/pool.js'
import { query, queryOne, withTransaction } from '@/db/pool.js'
import { conflict, notFound } from '@/lib/errors.js'
import { auditIn } from '@/lib/audit.js'
import {
  assessHealth,
  gradeCheck,
  recommend,
  type CheckAccuracy,
  type SignalPoint,
} from './engine.js'

/**
 * Role reads and the recomputation that keeps derived state honest. Health,
 * hiring accuracy and recommendations are never typed in — they are computed
 * from signals and outcomes every time something changes.
 */

export interface RoleSummary {
  id: string
  name: string
  health: string
  summary: string | null
  reason: string | null
  owner: string | null
  openings: number
  seats: number
  lastCheckedAt: Date
  lockVersion: number
  trend: number[]
  trendLabels: string[]
}

export async function listRoles(
  orgId: string,
  opts: { search?: string; health?: string; limit: number; offset: number },
): Promise<{ items: RoleSummary[]; total: number }> {
  const params: unknown[] = [orgId]
  let where = 'r.org_id = $1 AND r.deleted_at IS NULL'

  if (opts.search) {
    params.push(`%${opts.search}%`)
    where += ` AND r.name ILIKE $${params.length}`
  }
  if (opts.health) {
    params.push(opts.health)
    where += ` AND r.health = $${params.length}`
  }

  const totalRow = await queryOne<{ count: number }>(
    `SELECT count(*)::int AS count FROM roles r WHERE ${where}`,
    params,
    { orgId },
  )

  params.push(opts.limit, opts.offset)
  const rows = await query<{
    id: string
    name: string
    health: string
    summary: string | null
    reason: string | null
    owner_name: string | null
    openings: number
    seats: number
    last_checked_at: Date
    lock_version: number
  }>(
    `SELECT r.id, r.name, r.health, r.summary, r.reason, r.owner_name,
            r.openings, r.seats, r.last_checked_at, r.lock_version
       FROM roles r
      WHERE ${where}
      ORDER BY CASE r.health WHEN 'drifting' THEN 0 WHEN 'watch' THEN 1 ELSE 2 END,
               r.name
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
    { orgId },
  )

  const items = await Promise.all(
    rows.map(async (r) => ({
      id: r.id,
      name: r.name,
      health: r.health,
      summary: r.summary,
      reason: r.reason,
      owner: r.owner_name,
      openings: r.openings,
      seats: r.seats,
      lastCheckedAt: r.last_checked_at,
      lockVersion: r.lock_version,
      ...(await trendFor(orgId, r.id)),
    })),
  )
  return { items, total: totalRow?.count ?? 0 }
}

async function trendFor(orgId: string, roleId: string) {
  const signals = await query<{ measured_on: Date; observed: number }>(
    `SELECT measured_on, observed FROM role_signals
      WHERE role_id = $1 ORDER BY measured_on`,
    [roleId],
    { orgId },
  )
  return {
    trend: signals.map((s) => Number(s.observed)),
    trendLabels: signals.map((s) =>
      new Date(s.measured_on).toLocaleDateString('en', { month: 'short' }),
    ),
  }
}

export async function getRole(orgId: string, roleId: string) {
  const role = await queryOne<{
    id: string
    name: string
    health: string
    summary: string | null
    reason: string | null
    likely_cause: string | null
    owner_name: string | null
    openings: number
    seats: number
    last_checked_at: Date
    lock_version: number
    business_unit_id: string | null
  }>(
    `SELECT id, name, health, summary, reason, likely_cause, owner_name, openings,
            seats, last_checked_at, lock_version, business_unit_id
       FROM roles WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL`,
    [roleId, orgId],
    { orgId },
  )
  if (!role) throw notFound('That role')

  const [demands, constraints, checks, signals] = await Promise.all([
    query(
      `SELECT id, text, note, confidence, weight, created_at
         FROM demands WHERE role_id = $1 AND deleted_at IS NULL ORDER BY weight DESC, position`,
      [roleId],
      { orgId },
    ),
    query(
      `SELECT id, text, note, status, owner_name
         FROM constraints WHERE role_id = $1 AND deleted_at IS NULL ORDER BY
         CASE status WHEN 'fix' THEN 0 WHEN 'watching' THEN 1 ELSE 2 END`,
      [roleId],
      { orgId },
    ),
    hiringChecks(orgId, roleId),
    trendFor(orgId, roleId),
  ])

  const accuracy = overallAccuracy(checks)

  return {
    id: role.id,
    name: role.name,
    health: role.health,
    summary: role.summary,
    reason: role.reason,
    likelyCause: role.likely_cause,
    owner: role.owner_name,
    openings: role.openings,
    seats: role.seats,
    lastCheckedAt: role.last_checked_at,
    lockVersion: role.lock_version,
    businessUnitId: role.business_unit_id,
    demands: demands.map((d) => ({
      id: d.id as string,
      text: d.text as string,
      note: d.note as string | null,
      confidence: d.confidence as string,
      weight: Number(d.weight),
      addedAt: d.created_at as Date,
    })),
    constraints: constraints.map((c) => ({
      id: c.id as string,
      text: c.text as string,
      note: c.note as string | null,
      status: c.status as string,
      owner: c.owner_name as string | null,
    })),
    checks,
    hiringAccuracy: accuracy,
    ...signals,
  }
}

export interface CheckView extends CheckAccuracy {
  note: string | null
}

export async function hiringChecks(orgId: string, roleId: string): Promise<CheckView[]> {
  const checks = await query<{ id: string; question: string; note: string | null }>(
    `SELECT id, question, note FROM hiring_checks
      WHERE role_id = $1 AND retired_at IS NULL ORDER BY created_at`,
    [roleId],
    { orgId },
  )
  const decisions = await query<{
    check_id: string | null
    predicted_strong: boolean
    performed_strong: boolean | null
  }>(
    `SELECT check_id, predicted_strong, performed_strong
       FROM hiring_decisions WHERE role_id = $1`,
    [roleId],
    { orgId },
  )

  return checks.map((c) => {
    const relevant = decisions
      .filter((d) => d.check_id === c.id)
      .map((d) => ({ predictedStrong: d.predicted_strong, performedStrong: d.performed_strong }))
    return { ...gradeCheck(c.id, c.question, relevant), note: c.note }
  })
}

export function overallAccuracy(checks: CheckAccuracy[]): number | null {
  const graded = checks.filter((c) => c.graded > 0)
  if (graded.length === 0) return null
  const totalGraded = graded.reduce((sum, c) => sum + c.graded, 0)
  const totalCorrect = graded.reduce((sum, c) => sum + c.correct, 0)
  return totalGraded === 0 ? null : Math.round((totalCorrect / totalGraded) * 100)
}

/**
 * Recomputes health and refreshes engine-produced recommendations. Called after
 * anything that could change the picture, so what a customer sees is never stale.
 */
export async function recomputeRole(
  client: Sql,
  orgId: string,
  roleId: string,
): Promise<void> {
  const { rows: signalRows } = await client.query<{
    measured_on: Date
    observed: number
    expected: number
  }>('SELECT measured_on, observed, expected FROM role_signals WHERE role_id = $1', [
    roleId,
  ] as never[])

  const signals: SignalPoint[] = signalRows.map((s) => ({
    measuredOn: new Date(s.measured_on).toISOString().slice(0, 10),
    observed: Number(s.observed),
    expected: Number(s.expected),
  }))

  const { rows: checkRows } = await client.query<{ id: string; question: string }>(
    'SELECT id, question FROM hiring_checks WHERE role_id = $1 AND retired_at IS NULL',
    [roleId] as never[],
  )
  const { rows: decisionRows } = await client.query<{
    check_id: string | null
    predicted_strong: boolean
    performed_strong: boolean | null
  }>('SELECT check_id, predicted_strong, performed_strong FROM hiring_decisions WHERE role_id = $1', [
    roleId,
  ] as never[])

  const checks = checkRows.map((c) =>
    gradeCheck(
      c.id,
      c.question,
      decisionRows
        .filter((d) => d.check_id === c.id)
        .map((d) => ({ predictedStrong: d.predicted_strong, performedStrong: d.performed_strong })),
    ),
  )

  const { rows: fixRows } = await client.query<{ id: string; text: string }>(
    "SELECT id, text FROM constraints WHERE role_id = $1 AND status = 'fix' AND deleted_at IS NULL",
    [roleId] as never[],
  )
  const { rows: exitRows } = await client.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM timeline_events
      WHERE role_id = $1 AND kind = 'exit' AND occurred_at > now() - interval '120 days'`,
    [roleId] as never[],
  )
  const { rows: demandRows } = await client.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM demands
      WHERE role_id = $1 AND deleted_at IS NULL AND created_at > now() - interval '120 days'`,
    [roleId] as never[],
  )

  const assessment = assessHealth({
    signals,
    checks,
    openFixConstraints: fixRows.length,
    recentExits: exitRows[0]?.count ?? 0,
    demandsChangedRecently: (demandRows[0]?.count ?? 0) > 0,
  })

  await client.query(
    `UPDATE roles
        SET health = $2, likely_cause = $3, summary = $4, reason = $5,
            last_checked_at = now(), lock_version = lock_version + 1
      WHERE id = $1`,
    [roleId, assessment.health, assessment.likelyCause, assessment.summary, assessment.reason] as never[],
  )

  // Engine recommendations are regenerated; anything a person already decided on
  // is left alone.
  const produced = recommend({
    assessment,
    checks,
    fixConstraints: fixRows,
    recentExits: exitRows[0]?.count ?? 0,
  })

  await client.query(
    `DELETE FROM recommendations
      WHERE role_id = $1 AND origin = 'engine' AND status = 'open'`,
    [roleId] as never[],
  )
  for (const rec of produced) {
    await client.query(
      `INSERT INTO recommendations (org_id, role_id, title, rationale, impact, origin, basis)
       VALUES ($1,$2,$3,$4,$5,'engine',$6)`,
      [orgId, roleId, rec.title, rec.rationale, rec.impact, JSON.stringify({ key: rec.key, ...rec.basis })] as never[],
    )
  }
}

/** Optimistic locking: refuse a write based on a version the caller has not read. */
export async function assertVersion(
  client: Sql,
  roleId: string,
  expected: number | undefined,
): Promise<void> {
  if (expected === undefined) return
  const { rows } = await client.query<{ lock_version: number }>(
    'SELECT lock_version FROM roles WHERE id = $1 FOR UPDATE',
    [roleId] as never[],
  )
  const current = rows[0]?.lock_version
  if (current === undefined) throw notFound('That role')
  if (current !== expected) {
    throw conflict('Someone changed this role while you were working. Reload and try again.', {
      expected,
      current,
    })
  }
}

export async function snapshotVersion(
  client: Sql,
  orgId: string,
  roleId: string,
  reason: string,
  userId: string | null,
): Promise<void> {
  const { rows } = await client.query<{ max: number | null }>(
    'SELECT max(version) AS max FROM role_versions WHERE role_id = $1',
    [roleId] as never[],
  )
  const next = (rows[0]?.max ?? 0) + 1
  const { rows: roleRows } = await client.query('SELECT * FROM roles WHERE id = $1', [
    roleId,
  ] as never[])
  const { rows: demandRows } = await client.query(
    'SELECT * FROM demands WHERE role_id = $1 AND deleted_at IS NULL',
    [roleId] as never[],
  )
  const { rows: constraintRows } = await client.query(
    'SELECT * FROM constraints WHERE role_id = $1 AND deleted_at IS NULL',
    [roleId] as never[],
  )
  const { rows: checkRows } = await client.query(
    'SELECT * FROM hiring_checks WHERE role_id = $1 AND retired_at IS NULL',
    [roleId] as never[],
  )

  await client.query(
    `INSERT INTO role_versions (org_id, role_id, version, snapshot, reason, created_by)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [
      orgId,
      roleId,
      next,
      JSON.stringify({
        role: roleRows[0],
        demands: demandRows,
        constraints: constraintRows,
        checks: checkRows,
      }),
      reason,
      userId,
    ] as never[],
  )
}

export async function notify(
  client: Sql,
  orgId: string,
  input: { title: string; body: string; severity: 'info' | 'warn' | 'bad'; link?: string },
): Promise<void> {
  const { rows } = await client.query<{ user_id: string }>(
    `SELECT user_id FROM memberships
      WHERE org_id = $1 AND deleted_at IS NULL AND status = 'active'
        AND role IN ('owner','admin','manager')`,
    [orgId] as never[],
  )
  for (const r of rows) {
    await client.query(
      `INSERT INTO notifications (org_id, user_id, title, body, severity, link)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [orgId, r.user_id, input.title, input.body, input.severity, input.link ?? null] as never[],
    )
  }
}

export async function addTimeline(
  client: Sql,
  orgId: string,
  roleId: string,
  event: { kind: string; title: string; detail?: string; userId?: string | null },
): Promise<void> {
  await client.query(
    `INSERT INTO timeline_events (org_id, role_id, kind, title, detail, created_by)
     VALUES ($1,$2,$3,$4,$5,$6)`,
    [orgId, roleId, event.kind, event.title, event.detail ?? null, event.userId ?? null] as never[],
  )
}

export { auditIn, withTransaction }
