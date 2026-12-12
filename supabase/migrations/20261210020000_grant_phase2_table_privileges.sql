-- Phase 2 fix: table privileges for the PostgREST roles.
--
-- RLS policies decide *which rows* a role may see; they do not grant access to
-- the table itself. The Phase 2 tables were missing privileges for service_role
-- (used by trusted server routes) and, defensively, SELECT for authenticated
-- (used by the document page and chat reads).
--
-- No privileges are granted to anon. No write privileges are granted to
-- authenticated: all Phase 2 writes go through server routes after an explicit
-- document ownership check.

-- Server-side routes: the minimum operations they perform.
grant select, insert, update on table public.document_pages to service_role;
grant select, insert, update on table public.document_analyses to service_role;
grant select, insert, update on table public.conversations to service_role;
grant select, insert on table public.messages to service_role;

-- User-session reads. RLS still restricts every row to its owner.
grant select on table public.document_pages to authenticated;
grant select on table public.document_analyses to authenticated;
grant select on table public.conversations to authenticated;
grant select on table public.messages to authenticated;
