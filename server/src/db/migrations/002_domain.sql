-- =============================================================================
-- 002_domain — roles and everything that hangs off them.
-- Roles are versioned: `roles` holds identity, `role_versions` holds the content
-- that changes over time, so history is never overwritten.
-- =============================================================================

CREATE TABLE roles (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id             uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  business_unit_id   uuid REFERENCES business_units(id) ON DELETE SET NULL,
  name               text NOT NULL CHECK (length(btrim(name)) > 0),
  owner_name         text,
  owner_user_id      uuid REFERENCES users(id) ON DELETE SET NULL,
  openings           integer NOT NULL DEFAULT 0 CHECK (openings >= 0),
  seats              integer NOT NULL DEFAULT 0 CHECK (seats >= 0),
  -- Derived by the engine; stored so lists stay fast and history is auditable.
  health             text NOT NULL DEFAULT 'watch'
                       CHECK (health IN ('healthy', 'watch', 'drifting')),
  likely_cause       text CHECK (likely_cause IN ('person', 'conditions', 'reading')),
  summary            text,
  reason             text,
  last_checked_at    timestamptz NOT NULL DEFAULT now(),
  -- Optimistic locking: every write must present the version it read.
  lock_version       integer NOT NULL DEFAULT 1,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  deleted_at         timestamptz,
  UNIQUE (org_id, name)
);
CREATE INDEX roles_org_idx     ON roles (org_id) WHERE deleted_at IS NULL;
CREATE INDEX roles_health_idx  ON roles (org_id, health) WHERE deleted_at IS NULL;
CREATE INDEX roles_name_trgm   ON roles USING gin (name gin_trgm_ops);

-- Immutable snapshots. A new row is written on every accepted change.
CREATE TABLE role_versions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id      uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  version      integer NOT NULL CHECK (version > 0),
  snapshot     jsonb NOT NULL,
  reason       text,
  created_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (role_id, version)
);
CREATE INDEX role_versions_role_idx ON role_versions (role_id, version DESC);

-- What the business needs from the role.
CREATE TABLE demands (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id     uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  text        text NOT NULL CHECK (length(btrim(text)) > 0),
  note        text,
  confidence  text NOT NULL CHECK (confidence IN ('high', 'moderate', 'low', 'assumption')),
  weight      numeric(4,3) NOT NULL DEFAULT 0.5 CHECK (weight >= 0 AND weight <= 1),
  position    integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);
CREATE INDEX demands_role_idx ON demands (role_id) WHERE deleted_at IS NULL;

-- What gets in the way of the role performing.
CREATE TABLE constraints (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id     uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  text        text NOT NULL CHECK (length(btrim(text)) > 0),
  note        text,
  status      text NOT NULL CHECK (status IN ('fix', 'watching', 'kept')),
  owner_name  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  deleted_at  timestamptz
);
CREATE INDEX constraints_role_idx ON constraints (role_id) WHERE deleted_at IS NULL;

-- How candidates are checked. Accuracy is computed from decisions, not typed in.
CREATE TABLE hiring_checks (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id     uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  question    text NOT NULL CHECK (length(btrim(question)) > 0),
  note        text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  retired_at  timestamptz,
  retired_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  retire_reason text
);
CREATE INDEX hiring_checks_role_idx ON hiring_checks (role_id) WHERE retired_at IS NULL;

-- Each hire is a prediction; the outcome is recorded later and graded.
CREATE TABLE hiring_decisions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id            uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id           uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  check_id          uuid REFERENCES hiring_checks(id) ON DELETE SET NULL,
  candidate_ref     text NOT NULL,
  decision          text NOT NULL CHECK (decision IN ('hired', 'declined')),
  predicted_strong  boolean NOT NULL,
  performed_strong  boolean,
  outcome_recorded_at timestamptz,
  note              text,
  decided_at        timestamptz NOT NULL DEFAULT now(),
  created_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (performed_strong IS NULL OR outcome_recorded_at IS NOT NULL)
);
CREATE INDEX hiring_decisions_role_idx  ON hiring_decisions (role_id, decided_at DESC);
CREATE INDEX hiring_decisions_check_idx ON hiring_decisions (check_id);

-- Measurements over time; the engine reads these to decide health.
CREATE TABLE role_signals (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id      uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  measured_on  date NOT NULL,
  observed     numeric(5,4) NOT NULL CHECK (observed >= 0 AND observed <= 1),
  expected     numeric(5,4) NOT NULL CHECK (expected >= 0 AND expected <= 1),
  source       text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (role_id, measured_on)
);
CREATE INDEX role_signals_role_idx ON role_signals (role_id, measured_on);

CREATE TABLE evidence (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id            uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id           uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  source            text NOT NULL,
  summary           text NOT NULL,
  confidence        text NOT NULL CHECK (confidence IN ('high', 'moderate', 'low', 'assumption')),
  outcome_confirmed boolean NOT NULL DEFAULT false,
  observed_at       timestamptz NOT NULL DEFAULT now(),
  created_by        uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz
);
CREATE INDEX evidence_role_idx ON evidence (role_id, observed_at DESC) WHERE deleted_at IS NULL;

CREATE TABLE timeline_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id      uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  kind         text NOT NULL CHECK (kind IN ('business','change','review','hire','exit','detection')),
  title        text NOT NULL,
  detail       text,
  occurred_at  timestamptz NOT NULL DEFAULT now(),
  created_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX timeline_role_idx ON timeline_events (role_id, occurred_at DESC);

CREATE TABLE recommendations (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id      uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  title        text NOT NULL,
  rationale    text NOT NULL,
  impact       text NOT NULL CHECK (impact IN ('high', 'medium', 'low')),
  status       text NOT NULL DEFAULT 'open' CHECK (status IN ('open','accepted','dismissed')),
  -- How this was produced, so every suggestion is reproducible.
  origin       text NOT NULL DEFAULT 'engine' CHECK (origin IN ('engine','ai','human')),
  basis        jsonb NOT NULL DEFAULT '{}'::jsonb,
  decided_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  decided_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'open') = (decided_at IS NULL))
);
CREATE INDEX recommendations_role_idx ON recommendations (role_id, status);

CREATE TABLE approvals (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id       uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  title         text NOT NULL,
  detail        text,
  requested_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  approver_id   uuid REFERENCES users(id) ON DELETE SET NULL,
  status        text NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending', 'approved', 'rejected', 'withdrawn')),
  note          text,
  requested_at  timestamptz NOT NULL DEFAULT now(),
  decided_at    timestamptz,
  CHECK ((status = 'pending') = (decided_at IS NULL))
);
CREATE INDEX approvals_role_idx   ON approvals (role_id, status);
CREATE INDEX approvals_pending_idx ON approvals (org_id) WHERE status = 'pending';

-- Things that need a person's attention.
CREATE TABLE triggers (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id      uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  title        text NOT NULL,
  note         text,
  severity     text NOT NULL DEFAULT 'warn' CHECK (severity IN ('info','warn','bad')),
  status       text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','deferred')),
  -- Prevents the scheduler raising the same thing twice.
  dedupe_key   text,
  resolved_by  uuid REFERENCES users(id) ON DELETE SET NULL,
  resolved_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX triggers_dedupe_idx ON triggers (org_id, dedupe_key)
  WHERE dedupe_key IS NOT NULL AND status = 'open';
CREATE INDEX triggers_open_idx ON triggers (org_id, created_at DESC) WHERE status = 'open';

-- Changes the system would not accept, and why.
CREATE TABLE declined_changes (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id      uuid REFERENCES roles(id) ON DELETE CASCADE,
  attempt      text NOT NULL,
  rule_code    text NOT NULL,
  rule_text    text NOT NULL,
  actor_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  actor_label  text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX declined_org_idx ON declined_changes (org_id, created_at DESC);

CREATE TABLE role_documents (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id        uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id       uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  name          text NOT NULL,
  kind          text NOT NULL CHECK (kind IN ('brief','notes','report','spec')),
  summary       text,
  storage_key   text,
  content_type  text,
  size_bytes    bigint CHECK (size_bytes IS NULL OR size_bytes >= 0),
  scan_status   text NOT NULL DEFAULT 'pending'
                  CHECK (scan_status IN ('pending','clean','infected','skipped')),
  uploaded_by   uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz
);
CREATE INDEX role_documents_role_idx ON role_documents (role_id) WHERE deleted_at IS NULL;

CREATE TABLE comments (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id     uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  author_id   uuid REFERENCES users(id) ON DELETE SET NULL,
  body        text NOT NULL CHECK (length(btrim(body)) > 0),
  created_at  timestamptz NOT NULL DEFAULT now(),
  edited_at   timestamptz,
  deleted_at  timestamptz
);
CREATE INDEX comments_role_idx ON comments (role_id, created_at DESC) WHERE deleted_at IS NULL;

CREATE TABLE notifications (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title        text NOT NULL,
  body         text,
  severity     text NOT NULL DEFAULT 'info' CHECK (severity IN ('info','warn','bad')),
  link         text,
  read_at      timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx   ON notifications (user_id, created_at DESC);
CREATE INDEX notifications_unread_idx ON notifications (user_id) WHERE read_at IS NULL;

CREATE TABLE role_reviews (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  role_id      uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  reviewer_id  uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewer_name text,
  outcome      text NOT NULL,
  note         text,
  reviewed_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX role_reviews_role_idx ON role_reviews (role_id, reviewed_at DESC);
