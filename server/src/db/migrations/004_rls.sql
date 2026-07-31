-- =============================================================================
-- 004_rls — tenant isolation enforced by the database.
--
-- The application sets `app.current_org` on every connection it checks out.
-- Even if a query forgets its WHERE clause, Postgres will not return another
-- tenant's rows. This is defence in depth, not a replacement for scoping.
-- =============================================================================

CREATE OR REPLACE FUNCTION current_org() RETURNS uuid AS $$
  SELECT NULLIF(current_setting('app.current_org', true), '')::uuid;
$$ LANGUAGE sql STABLE;

DO $$
DECLARE
  t text;
  tenant_tables text[] := ARRAY[
    'business_units','memberships','invitations','api_keys',
    'roles','role_versions','demands','constraints','hiring_checks',
    'hiring_decisions','role_signals','evidence','timeline_events',
    'recommendations','approvals','triggers','declined_changes',
    'role_documents','comments','notifications','role_reviews',
    'ai_requests','settings'
  ];
BEGIN
  FOREACH t IN ARRAY tenant_tables LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($f$
      CREATE POLICY %1$I_tenant_isolation ON %1$I
        USING (current_org() IS NULL OR org_id = current_org())
        WITH CHECK (current_org() IS NULL OR org_id = current_org())
    $f$, t);
  END LOOP;
END $$;

-- Organisations themselves are visible only as the current tenant.
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations FORCE ROW LEVEL SECURITY;
CREATE POLICY organizations_tenant_isolation ON organizations
  USING (current_org() IS NULL OR id = current_org())
  WITH CHECK (current_org() IS NULL OR id = current_org());
