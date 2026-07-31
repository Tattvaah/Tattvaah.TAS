import { queryOne, withTransaction } from './pool.js'
import { hashPassword } from '@/lib/password.js'
import { recomputeRole } from '@/modules/roles.service.js'
import { logger } from '@/lib/logger.js'

/**
 * The demonstration workspace: Happiest Minds, one flagship role, eighteen
 * months of history. Health, hiring accuracy and recommendations are NOT seeded
 * — they are computed by the engine from the seeded signals and outcomes, which
 * is the honest test that the engine works.
 */

export const DEMO_EMAIL = 'demo@happiestminds.com'
export const DEMO_PASSWORD = 'Demonstration2026'

const monthsAgo = (n: number) => {
  const d = new Date()
  d.setMonth(d.getMonth() - n)
  return d
}
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000)

export async function seedIfEmpty(): Promise<boolean> {
  const existing = await queryOne<{ count: number }>('SELECT count(*)::int AS count FROM organizations')
  if ((existing?.count ?? 0) > 0) return false
  await seed()
  return true
}

export async function seed(): Promise<void> {
  const passwordHash = await hashPassword(DEMO_PASSWORD)

  const orgId = await withTransaction(async (client) => {
    const { rows: orgRows } = await client.query<{ id: string }>(
      `INSERT INTO organizations (name, industry, headcount, tenancy)
       VALUES ('Happiest Minds Technologies','IT & digital engineering services',5600,'shared')
       RETURNING id`,
    )
    const org = orgRows[0]!.id

    const units: Record<string, string> = {}
    for (const [name, head] of [
      ['Generative AI Business Services', 'Ravi Venkatesan'],
      ['Product & Digital Engineering', 'Anjali Rao'],
      ['Infrastructure & Security', 'Deepak Nair'],
    ]) {
      const { rows } = await client.query<{ id: string }>(
        'INSERT INTO business_units (org_id, name, head_name) VALUES ($1,$2,$3) RETURNING id',
        [org, name, head] as never[],
      )
      units[name!] = rows[0]!.id
    }

    const people: Record<string, string> = {}
    const staff = [
      [DEMO_EMAIL, 'Arjun Menon', 'Delivery Head, GenAI Business Services', 'owner'],
      ['r.iyer@happiestminds.com', 'Rohit Iyer', 'Engineering Manager', 'manager'],
      ['a.mehta@happiestminds.com', 'Aditi Mehta', 'Talent Acquisition Lead', 'reviewer'],
      ['r.venkatesan@happiestminds.com', 'Ravi Venkatesan', 'Head, GenAI Business Services', 'admin'],
    ]
    for (const [email, name, title, role] of staff) {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO users (email, password_hash, name, title, email_verified_at)
         VALUES ($1,$2,$3,$4, now()) RETURNING id`,
        [email, passwordHash, name, title] as never[],
      )
      people[email!] = rows[0]!.id
      await client.query('INSERT INTO memberships (org_id, user_id, role) VALUES ($1,$2,$3)', [
        org,
        rows[0]!.id,
        role,
      ] as never[])
    }
    await client.query('INSERT INTO settings (org_id) VALUES ($1)', [org] as never[])

    // --- the flagship role ---------------------------------------------------
    const { rows: roleRows } = await client.query<{ id: string }>(
      `INSERT INTO roles (org_id, business_unit_id, name, owner_name, owner_user_id, openings, seats)
       VALUES ($1,$2,'Senior GenAI Engineer','Rohit Iyer',$3,4,11) RETURNING id`,
      [org, units['Generative AI Business Services'], people['r.iyer@happiestminds.com']] as never[],
    )
    const genai = roleRows[0]!.id

    // Twelve months of results against expectation — the shape the engine reads.
    const observed = [0.78, 0.79, 0.77, 0.78, 0.76, 0.72, 0.68, 0.62, 0.56, 0.5, 0.45, 0.42]
    for (const [i, value] of observed.entries()) {
      const when = monthsAgo(observed.length - 1 - i)
      await client.query(
        `INSERT INTO role_signals (org_id, role_id, measured_on, observed, expected, source)
         VALUES ($1,$2,$3,$4,0.80,'delivery review')`,
        [org, genai, when.toISOString().slice(0, 10), value] as never[],
      )
    }

    const demands: [string, string, string, number][] = [
      ['Turns a vague product ask into a shipped GenAI feature', 'The clearest difference between strong and typical performers', 'high', 0.95],
      ['Debugs a failing model pipeline under delivery pressure', 'Observed repeatedly in incident reviews across four accounts', 'high', 0.9],
      ['Designs evaluation for a task with no obvious right answer', 'Became essential after the unit moved to LLM delivery', 'moderate', 0.82],
      ['Explains model behaviour to a client stakeholder', 'Newly important — client-facing work grew this year', 'moderate', 0.7],
      ['Keeps three delivery teams aligned on shared components', 'Drives retention more than day-to-day output', 'low', 0.4],
    ]
    for (const [text, note, confidence, weight] of demands) {
      await client.query(
        `INSERT INTO demands (org_id, role_id, text, note, confidence, weight)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [org, genai, text, note, confidence, weight] as never[],
      )
    }

    const constraints: [string, string, string, string][] = [
      ['No shared staging environment for model evaluation', 'Every new joiner builds their own; ramp is about three weeks longer than it should be', 'fix', 'Rohit Iyer'],
      ['Client data access approvals take 9 days on average', 'Blocks the first useful contribution for most new hires', 'fix', 'Deepak Nair'],
      ['On-call rotation overlaps delivery sprints', 'Refined last quarter; watching whether it still costs focus', 'watching', 'Arjun Menon'],
      ['Evaluation codebase has a clear owner', 'Kept as-is — this one is working', 'kept', 'Rohit Iyer'],
    ]
    for (const [text, note, status, owner] of constraints) {
      await client.query(
        `INSERT INTO constraints (org_id, role_id, text, note, status, owner_name)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [org, genai, text, note, status, owner] as never[],
      )
    }

    // Checks, then the outcomes that grade them.
    const checkIds: Record<string, string> = {}
    for (const [question, note] of [
      ['Can they debug a failing pipeline?', 'Practical exercise on a broken build'],
      ['System design under ambiguity', 'Whiteboard exercise, introduced two years ago'],
      ['Can they design an evaluation for a fuzzy task?', 'Added in May after the work changed'],
    ]) {
      const { rows } = await client.query<{ id: string }>(
        'INSERT INTO hiring_checks (org_id, role_id, question, note) VALUES ($1,$2,$3,$4) RETURNING id',
        [org, genai, question, note] as never[],
      )
      checkIds[question!] = rows[0]!.id
    }

    // The system design check is the one that stopped working.
    const decisions: [string, string, string, boolean, boolean | null, number, string][] = [
      ['A-114', 'hired', 'Can they debug a failing pipeline?', true, true, 240, 'Strong on pipeline debugging. Performing as expected.'],
      ['A-116', 'hired', 'Can they debug a failing pipeline?', true, true, 232, 'Consistent contributor from week four.'],
      ['A-119', 'hired', 'Can they debug a failing pipeline?', true, true, 220, 'Handles incidents calmly.'],
      ['A-121', 'hired', 'System design under ambiguity', true, false, 205, 'Passed system design comfortably; struggling with open-ended evaluation work.'],
      ['A-126', 'hired', 'Can they debug a failing pipeline?', true, true, 198, 'Reliable on delivery.'],
      ['A-129', 'hired', 'System design under ambiguity', true, false, 186, 'Same pattern — strong on the whiteboard, slow on live delivery.'],
      ['A-133', 'hired', 'System design under ambiguity', true, false, 150, 'Strong assessment, slow to contribute.'],
      ['A-137', 'hired', 'System design under ambiguity', true, true, 142, 'The exception rather than the rule.'],
      ['A-140', 'declined', 'System design under ambiguity', false, null, 120, 'Declined on evaluation depth.'],
      ['A-144', 'hired', 'Can they debug a failing pipeline?', true, true, 112, 'Performing above expectation.'],
      ['A-149', 'hired', 'System design under ambiguity', true, false, 96, 'Fourth in a row with the same shortfall.'],
      ['A-152', 'hired', 'Can they debug a failing pipeline?', true, true, 84, 'Solid.'],
      ['A-158', 'hired', 'Can they design an evaluation for a fuzzy task?', true, true, 40, 'First hire assessed with the new check. Contributing in week three.'],
      ['A-160', 'hired', 'Can they design an evaluation for a fuzzy task?', true, true, 30, 'Ramped quickly.'],
      ['A-163', 'hired', 'Can they design an evaluation for a fuzzy task?', true, null, 12, 'Too early to tell — review due in six weeks.'],
    ]
    for (const [ref, decision, check, predicted, performed, days, note] of decisions) {
      await client.query(
        `INSERT INTO hiring_decisions
           (org_id, role_id, check_id, candidate_ref, decision, predicted_strong,
            performed_strong, outcome_recorded_at, note, decided_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          org,
          genai,
          checkIds[check!],
          `Candidate ${ref}`,
          decision,
          predicted,
          performed,
          performed === null ? null : daysAgo(Math.max(1, (days as number) - 60)),
          note,
          daysAgo(days as number),
        ] as never[],
      )
    }

    const timeline: [number, string, string, string][] = [
      [430, 'business', 'GenAI Business Services unit launched', 'A dedicated unit was created to take generative AI work to enterprise clients.'],
      [410, 'review', 'Role first described', 'Written up from how the strongest engineers actually worked, rather than from a template.'],
      [300, 'business', 'Two enterprise LLM programmes won', 'Client commitments shifted the unit from model building toward shipping and evaluating LLM systems.'],
      [210, 'hire', 'Four engineers hired against the original description', 'All four passed the system design assessment comfortably.'],
      [150, 'detection', 'Results began separating from expectation', 'Output started falling below what the people and conditions should produce.'],
      [96, 'change', 'What the business needs was updated', 'Two expectations added: designing evaluation for open-ended tasks, and explaining model behaviour to clients.'],
      [64, 'exit', 'A strong performer resigned', 'Exit conversation traced the decision to weeks lost rebuilding an evaluation environment.'],
      [38, 'review', 'Quarterly review with delivery and talent', 'Agreed the cause was working conditions rather than the people in the role.'],
      [21, 'detection', 'Hiring check flagged as unreliable', 'The system design assessment stopped predicting performance.'],
      [9, 'change', 'New evaluation-design check introduced', 'Early results are tracking real performance closely.'],
    ]
    for (const [days, kind, title, detail] of timeline) {
      await client.query(
        `INSERT INTO timeline_events (org_id, role_id, kind, title, detail, occurred_at)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [org, genai, kind, title, detail, daysAgo(days as number)] as never[],
      )
    }

    const evidence: [number, string, string, string, boolean][] = [
      [102, 'Delivery retrospectives (4 accounts)', 'Evaluation design was the blocking skill in eleven of fourteen retrospectives.', 'high', true],
      [88, 'Manager interviews (6 leads, independent)', 'Six leads independently described the same shift from model building to system delivery.', 'high', true],
      [64, 'Exit conversation', 'Departure attributed to time lost rebuilding tooling, not compensation or management.', 'moderate', true],
      [45, 'Ramp timing across 9 hires', 'Median time to first useful contribution is 7.4 weeks, against a 4-week expectation.', 'high', true],
      [21, 'Assessment outcomes vs. performance ratings', 'System design scores show almost no relationship to performance after six months.', 'high', true],
      [6, 'Client feedback, two accounts', 'Clients asked for clearer explanations of model behaviour in steering meetings.', 'moderate', false],
    ]
    for (const [days, source, summary, confidence, confirmed] of evidence) {
      await client.query(
        `INSERT INTO evidence (org_id, role_id, source, summary, confidence, outcome_confirmed, observed_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [org, genai, source, summary, confidence, confirmed, daysAgo(days as number)] as never[],
      )
    }

    for (const [days, reviewer, outcome, note] of [
      [38, 'Arjun Menon', 'Conditions, not people', 'The team is strong. What is missing is shared tooling and faster data access.'],
      [128, 'Rohit Iyer', 'Role has changed', 'The work moved toward LLM delivery. The description had not caught up.'],
    ] as [number, string, string, string][]) {
      await client.query(
        `INSERT INTO role_reviews (org_id, role_id, reviewer_name, outcome, note, reviewed_at)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [org, genai, reviewer, outcome, note, daysAgo(days)] as never[],
      )
    }

    for (const [name, kind, summary, days, by] of [
      ['GenAI unit delivery review — Q2', 'report', 'Quarterly delivery performance across four enterprise LLM accounts.', 40, 'Arjun Menon'],
      ['Manager interview notes (6 leads)', 'notes', 'Independent accounts of how the role changed after the LLM programmes began.', 88, 'Rohit Iyer'],
      ['Ramp timing analysis', 'report', 'Time to first useful contribution across the last nine hires.', 45, 'Aditi Mehta'],
      ['Evaluation environment proposal', 'spec', 'Scope and cost for a shared staging environment.', 2, 'Rohit Iyer'],
    ] as [string, string, string, number, string][]) {
      await client.query(
        `INSERT INTO role_documents (org_id, role_id, name, kind, summary, scan_status, created_at)
         VALUES ($1,$2,$3,$4,$5,'clean',$6)`,
        [org, genai, name, kind, summary, daysAgo(days)] as never[],
      )
    }

    await client.query(
      `INSERT INTO approvals (org_id, role_id, title, detail, requested_by, approver_id, status, requested_at)
       VALUES ($1,$2,'Fund a shared evaluation environment',
               'Removes the most common reason people leave this role.',$3,$4,'pending', now() - interval '2 days')`,
      [org, genai, people['r.iyer@happiestminds.com'], people[DEMO_EMAIL]] as never[],
    )

    for (const [title, note, severity, days] of [
      ['A strong performer just left', 'reason traced to missing shared tooling', 'bad', 0.2],
      ['A hiring check is no longer reliable', 'two of three who passed are underperforming', 'warn', 1.2],
    ] as [string, string, string, number][]) {
      await client.query(
        `INSERT INTO triggers (org_id, role_id, title, note, severity, created_at)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [org, genai, title, note, severity, daysAgo(days)] as never[],
      )
    }

    for (const [attempt, code, text, actor, days] of [
      ["Record one interviewer's opinion as fact", 'insufficient_sources', 'A single interview view is not enough to change what the business expects. Three independent observations are needed.', 'a.mehta@happiestminds.com', 0.15],
      ['Change the role from a single comment', 'below_threshold', 'One comment is not enough signal to act on. It has been kept for the next review instead.', 'r.iyer@happiestminds.com', 0.9],
      ['Save a rating that would follow a person', 'portable_rating', 'Ratings describe whether someone fits a role in context — never the person in general.', 'system', 2.1],
    ] as [string, string, string, string, number][]) {
      await client.query(
        `INSERT INTO declined_changes (org_id, role_id, attempt, rule_code, rule_text, actor_label, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [org, genai, attempt, code, text, actor, daysAgo(days)] as never[],
      )
    }

    // --- two supporting roles -------------------------------------------------
    for (const [name, unit, owner, series, seats] of [
      ['Data Engineer', 'Product & Digital Engineering', 'Anjali Rao', [0.74, 0.75, 0.74, 0.76, 0.75, 0.74, 0.73, 0.72, 0.71, 0.7, 0.69, 0.69], 8],
      ['Product Designer', 'Product & Digital Engineering', 'Anjali Rao', [0.81, 0.82, 0.83, 0.82, 0.84, 0.83, 0.84, 0.85, 0.84, 0.85, 0.86, 0.85], 6],
    ] as [string, string, string, number[], number][]) {
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO roles (org_id, business_unit_id, name, owner_name, seats)
         VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [org, units[unit], name, owner, seats] as never[],
      )
      const id = rows[0]!.id
      for (const [i, value] of series.entries()) {
        await client.query(
          `INSERT INTO role_signals (org_id, role_id, measured_on, observed, expected, source)
           VALUES ($1,$2,$3,$4,0.80,'delivery review')`,
          [org, id, monthsAgo(series.length - 1 - i).toISOString().slice(0, 10), value] as never[],
        )
      }
      const { rows: checkRow } = await client.query<{ id: string }>(
        'INSERT INTO hiring_checks (org_id, role_id, question, note) VALUES ($1,$2,$3,$4) RETURNING id',
        [org, id, `Core skill check for ${name}`, 'Practical exercise'] as never[],
      )
      for (let i = 0; i < 8; i++) {
        await client.query(
          `INSERT INTO hiring_decisions
             (org_id, role_id, check_id, candidate_ref, decision, predicted_strong,
              performed_strong, outcome_recorded_at, decided_at)
           VALUES ($1,$2,$3,$4,'hired',true,$5, now(), $6)`,
          [org, id, checkRow[0]!.id, `Candidate ${name[0]}-${100 + i}`, i !== 6, daysAgo(200 - i * 20)] as never[],
        )
      }
    }
    return org
  })

  // Health, accuracy and recommendations come from the engine, not the seed.
  await withTransaction(
    async (client) => {
      const { rows } = await client.query<{ id: string }>(
        'SELECT id FROM roles WHERE org_id = $1',
        [orgId] as never[],
      )
      for (const role of rows) await recomputeRole(client, orgId, role.id)
    },
    { orgId },
  )

  logger.info({ orgId }, 'demonstration workspace created')
}

const invokedDirectly = process.argv[1]?.includes('seed')
if (invokedDirectly) {
  const { closePool } = await import('./pool.js')
  try {
    await seed()
    console.log(`Seeded. Sign in with ${DEMO_EMAIL} / ${DEMO_PASSWORD}`)
  } catch (err) {
    console.error((err as Error).message)
    process.exitCode = 1
  } finally {
    await closePool()
  }
}
