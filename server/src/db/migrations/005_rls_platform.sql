-- =============================================================================
-- 005_rls_platform — finish tenant isolation, and record the deliberate exemptions.
--
-- audit_logs holds tenant data and was missed by 004. The remaining tables with
-- an org_id column are exempt on purpose:
--
--   sessions           per-user, not per-tenant; looked up during authentication
--                      before any organisation is known.
--   jobs               the worker claims work across every tenant by design.
--   idempotency_keys   keyed globally and read before a tenant is resolved.
--   feature_flags      a NULL org_id row is the global default; isolating the
--                      table would hide those defaults from every tenant.
--
-- Each is reached only through queries that scope explicitly, and none is
-- exposed by a route that returns another tenant's rows.
-- =============================================================================

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;
CREATE POLICY audit_logs_tenant_isolation ON audit_logs
  USING (current_org() IS NULL OR org_id = current_org() OR org_id IS NULL)
  WITH CHECK (current_org() IS NULL OR org_id = current_org() OR org_id IS NULL);

COMMENT ON TABLE sessions IS 'Per-user. RLS exempt: read during authentication before an org is known.';
COMMENT ON TABLE jobs IS 'Cross-tenant by design: workers claim work for every organisation.';
COMMENT ON TABLE idempotency_keys IS 'Global key space; read before a tenant is resolved.';
COMMENT ON TABLE feature_flags IS 'A NULL org_id row is the global default; isolation would hide it.';
