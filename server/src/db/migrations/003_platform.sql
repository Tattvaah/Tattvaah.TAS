-- =============================================================================
-- 003_platform — audit, AI, jobs, flags. Append-only where it matters.
-- =============================================================================

-- Append-only. Revoked at the database level below so application bugs cannot
-- rewrite history.
CREATE TABLE audit_logs (
  id             bigserial PRIMARY KEY,
  org_id         uuid REFERENCES organizations(id) ON DELETE SET NULL,
  actor_user_id  uuid REFERENCES users(id) ON DELETE SET NULL,
  actor_label    text NOT NULL,
  action         text NOT NULL,
  entity_type    text NOT NULL,
  entity_id      text,
  before_state   jsonb,
  after_state    jsonb,
  correlation_id text,
  ip             inet,
  user_agent     text,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_org_idx    ON audit_logs (org_id, created_at DESC);
CREATE INDEX audit_entity_idx ON audit_logs (entity_type, entity_id);
CREATE INDEX audit_actor_idx  ON audit_logs (actor_user_id, created_at DESC);

CREATE TABLE prompt_versions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key          text NOT NULL,
  version      integer NOT NULL CHECK (version > 0),
  template     text NOT NULL,
  description  text,
  is_active    boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (key, version)
);
CREATE UNIQUE INDEX prompt_active_idx ON prompt_versions (key) WHERE is_active;

CREATE TABLE ai_requests (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id            uuid REFERENCES organizations(id) ON DELETE CASCADE,
  user_id           uuid REFERENCES users(id) ON DELETE SET NULL,
  prompt_key        text NOT NULL,
  prompt_version    integer,
  provider          text NOT NULL,
  model             text,
  status            text NOT NULL CHECK (status IN ('ok','failed','unavailable','rejected')),
  input_tokens      integer,
  output_tokens     integer,
  cost_usd          numeric(10,6),
  latency_ms        integer,
  attempt           integer NOT NULL DEFAULT 1,
  fell_back_from    text,
  error_code        text,
  correlation_id    text,
  request_payload   jsonb,
  response_payload  jsonb,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_requests_org_idx ON ai_requests (org_id, created_at DESC);
CREATE INDEX ai_requests_cost_idx ON ai_requests (org_id, created_at) WHERE cost_usd IS NOT NULL;

-- Durable queue. Postgres is sufficient at this scale and removes a dependency;
-- workers claim rows with SKIP LOCKED so several can run safely.
CREATE TABLE jobs (
  id             bigserial PRIMARY KEY,
  queue          text NOT NULL DEFAULT 'default',
  kind           text NOT NULL,
  payload        jsonb NOT NULL DEFAULT '{}'::jsonb,
  org_id         uuid REFERENCES organizations(id) ON DELETE CASCADE,
  status         text NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending','running','done','failed','dead')),
  attempts       integer NOT NULL DEFAULT 0,
  max_attempts   integer NOT NULL DEFAULT 5,
  run_at         timestamptz NOT NULL DEFAULT now(),
  locked_at      timestamptz,
  locked_by      text,
  last_error     text,
  -- Rejects duplicate submissions of the same logical work.
  idempotency_key text,
  correlation_id text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  completed_at   timestamptz
);
CREATE INDEX jobs_claim_idx ON jobs (queue, status, run_at) WHERE status = 'pending';
CREATE UNIQUE INDEX jobs_idempotency_idx ON jobs (kind, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- Failed beyond retry. Kept for inspection rather than discarded.
CREATE TABLE dead_letters (
  id          bigserial PRIMARY KEY,
  job_id      bigint,
  kind        text NOT NULL,
  payload     jsonb NOT NULL,
  error       text NOT NULL,
  attempts    integer NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Replayed request results, so a retried POST cannot act twice.
CREATE TABLE idempotency_keys (
  key           text PRIMARY KEY,
  org_id        uuid REFERENCES organizations(id) ON DELETE CASCADE,
  user_id       uuid REFERENCES users(id) ON DELETE SET NULL,
  method        text NOT NULL,
  path          text NOT NULL,
  request_hash  text NOT NULL,
  status_code   integer,
  response_body jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL
);
CREATE INDEX idempotency_expiry_idx ON idempotency_keys (expires_at);

CREATE TABLE feature_flags (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key          text NOT NULL,
  org_id       uuid REFERENCES organizations(id) ON DELETE CASCADE,
  enabled      boolean NOT NULL DEFAULT false,
  description  text,
  updated_at   timestamptz NOT NULL DEFAULT now()
);
-- One global default row per key (org_id NULL), plus optional per-org overrides.
CREATE UNIQUE INDEX feature_flags_global_idx ON feature_flags (key) WHERE org_id IS NULL;
CREATE UNIQUE INDEX feature_flags_org_idx    ON feature_flags (key, org_id) WHERE org_id IS NOT NULL;

CREATE TABLE settings (
  org_id      uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  data        jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- --- keep updated_at honest ---------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER organizations_touch BEFORE UPDATE ON organizations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER users_touch BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER memberships_touch BEFORE UPDATE ON memberships
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER roles_touch BEFORE UPDATE ON roles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- --- audit_logs is append-only -------------------------------------------------
CREATE OR REPLACE FUNCTION audit_logs_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_no_update BEFORE UPDATE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable();
CREATE TRIGGER audit_logs_no_delete BEFORE DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable();
