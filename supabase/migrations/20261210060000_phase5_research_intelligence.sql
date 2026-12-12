-- Phase 5: cached research intelligence extraction.
-- Run after the Phase 1–4 migrations.

create table if not exists public.document_research_intelligence (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null unique
    references public.documents (id) on delete cascade,
  status text not null default 'processing'
    check (status in ('processing', 'completed', 'error')),
  intelligence jsonb,
  error_message text,
  model text not null,
  subq_response_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists document_research_intelligence_set_updated_at
  on public.document_research_intelligence;
create trigger document_research_intelligence_set_updated_at
  before update on public.document_research_intelligence
  for each row
  execute function public.set_updated_at();

alter table public.document_research_intelligence enable row level security;

drop policy if exists "Users can read research intelligence for their own documents"
  on public.document_research_intelligence;
create policy "Users can read research intelligence for their own documents"
  on public.document_research_intelligence
  for select
  to authenticated
  using (
    exists (
      select 1 from public.documents d
      where d.id = document_research_intelligence.document_id
        and d.user_id = (select auth.uid())
    )
  );

-- No INSERT/UPDATE/DELETE policy for authenticated users: server code writes
-- the row after verifying document ownership.

grant select, insert, update
  on table public.document_research_intelligence to service_role;
grant select
  on table public.document_research_intelligence to authenticated;
