/** Domain model. Surface language is deliberately plain — customers never see
 *  internal methodology terms. */

export type Health = 'healthy' | 'watch' | 'drifting'
export type Confidence = 'high' | 'moderate' | 'low' | 'assumption'
export type CheckTrust = 'trusted' | 'slipping'
export type ConstraintStatus = 'fix' | 'watching' | 'kept'
export type Severity = 'info' | 'warn' | 'bad'

export interface User {
  id: string
  email: string
  name: string
  title: string
  initials: string
  orgId: string
  role: 'admin' | 'manager' | 'reviewer' | 'viewer'
}

export interface Organization {
  id: string
  name: string
  industry: string
  headcount: number
  units: BusinessUnit[]
}

export interface BusinessUnit {
  id: string
  name: string
  head: string
}

export interface Demand {
  id: string
  text: string
  note: string
  confidence: Confidence
  /** Higher = more important to outcomes. 0..1 */
  weight: number
  addedISO: string
}

export interface Constraint {
  id: string
  text: string
  note: string
  status: ConstraintStatus
  owner: string
}

export interface HiringCheck {
  id: string
  question: string
  note: string
  trust: CheckTrust
  /** Share of predictions later confirmed by real performance. 0..100 */
  accuracy: number
  sampleSize: number
}

export interface TimelineEvent {
  id: string
  roleId: string
  whenISO: string
  kind: 'business' | 'change' | 'review' | 'hire' | 'exit' | 'detection'
  title: string
  detail: string
}

export interface EvidenceRecord {
  id: string
  roleId: string
  whenISO: string
  source: string
  summary: string
  confidence: Confidence
  /** Confirmed by a later outcome, vs. a point-in-time observation. */
  outcomeConfirmed: boolean
}

export interface Recommendation {
  id: string
  roleId: string
  title: string
  rationale: string
  impact: 'high' | 'medium' | 'low'
  status: 'open' | 'accepted' | 'dismissed'
  createdISO: string
}

export interface Approval {
  id: string
  roleId: string
  title: string
  requestedBy: string
  approver: string
  status: 'pending' | 'approved' | 'rejected'
  requestedISO: string
  decidedISO?: string
  note?: string
}

export interface RoleReview {
  id: string
  roleId: string
  whenISO: string
  reviewer: string
  outcome: string
  note: string
}

export interface HiringDecision {
  id: string
  roleId: string
  candidate: string
  decidedISO: string
  decision: 'hired' | 'declined'
  /** What we predicted at entry. */
  predictedStrong: boolean
  /** What actually happened (null = too early to tell). */
  performedStrong: boolean | null
  note: string
}

export interface RoleDocument {
  id: string
  roleId: string
  name: string
  kind: 'brief' | 'notes' | 'report' | 'spec'
  addedISO: string
  addedBy: string
  summary: string
}

export interface Insight {
  id: string
  roleId: string
  title: string
  body: string
  confidence: Confidence
}

export interface Notification {
  id: string
  title: string
  body: string
  whenISO: string
  read: boolean
  severity: Severity
  link?: string
}

export interface Trigger {
  id: string
  roleId: string
  title: string
  note: string
  roleName: string
  severity: Severity
  status: 'open' | 'resolved' | 'deferred'
  createdISO: string
}

export interface DeclinedChange {
  id: string
  attempt: string
  rule: string
  actor: string
  whenISO: string
}

export interface Role {
  id: string
  orgId: string
  unitId: string
  name: string
  health: Health
  summary: string
  /** Plain-language reason behind current health. */
  reason: string
  owner: string
  stakeholders: string[]
  openings: number
  seats: number
  lastCheckedISO: string
  /** Normalised performance series 0..1 (higher = better). */
  trend: number[]
  trendLabels: string[]
  likelyCause: 'person' | 'conditions' | 'reading'
  demands: Demand[]
  constraints: Constraint[]
  checks: HiringCheck[]
  /** Percentage of hiring predictions later confirmed. */
  hiringAccuracy: number
  hiringPredicted: number[]
  hiringActual: number[]
}

export interface Database {
  version: number
  org: Organization
  users: User[]
  roles: Role[]
  timeline: TimelineEvent[]
  evidence: EvidenceRecord[]
  recommendations: Recommendation[]
  approvals: Approval[]
  reviews: RoleReview[]
  decisions: HiringDecision[]
  documents: RoleDocument[]
  insights: Insight[]
  notifications: Notification[]
  triggers: Trigger[]
  declined: DeclinedChange[]
}
