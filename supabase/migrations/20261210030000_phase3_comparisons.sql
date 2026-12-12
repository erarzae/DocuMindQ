-- Phase 3: multi-document scientific comparison.
-- Run after the Phase 1 and Phase 2 migrations.
--
-- IMPORTANT: comparison_documents.document_id uses ON DELETE RESTRICT.
-- Before applying this migration, the document delete route must be guarded
-- to return a clear 409 when a document belongs to a saved comparison.
-- Otherwise a delete could remove Storage/SubQ files and then fail on this FK.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

create table if not exists public.comparisons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  document_set_key text not null check (char_length(document_set_key) > 0),
  status text not null default 'processing'
    check (status in ('processing', 'completed', 'error')),
  result jsonb,
  error_message text,
  model text not null,
  subq_previous_response_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, document_set_key)
);

create table if not exists public.comparison_documents (
  comparison_id uuid not null references public.comparisons (id) on delete cascade,
  document_id uuid not null references public.documents (id) on delete restrict,
  position smallint not null check (position between 1 and 5),
  analysis_updated_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (comparison_id, document_id),
  unique (comparison_id, position)
);

create table if not exists public.comparison_messages (
  id uuid primary key default gen_random_uuid(),
  comparison_id uuid not null references public.comparisons (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  citations jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  subq_response_id text,
  created_at timestamptz not null default now()
);

create index if not exists comparisons_user_created_at_idx
  on public.comparisons (user_id, created_at desc);

create index if not exists comparison_documents_document_id_idx
  on public.comparison_documents (document_id);

create index if not exists comparison_messages_comparison_created_at_idx
  on public.comparison_messages (comparison_id, created_at);

-- ---------------------------------------------------------------------------
-- 2. updated_at trigger (reuses set_updated_at from Phase 1)
-- ---------------------------------------------------------------------------
drop trigger if exists comparisons_set_updated_at on public.comparisons;
create trigger comparisons_set_updated_at
  before update on public.comparisons
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Row level security
-- ---------------------------------------------------------------------------
alter table public.comparisons enable row level security;
alter table public.comparison_documents enable row level security;
alter table public.comparison_messages enable row level security;

drop policy if exists "Users can read their own comparisons" on public.comparisons;
create policy "Users can read their own comparisons"
  on public.comparisons
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own comparisons" on public.comparisons;
create policy "Users can delete their own comparisons"
  on public.comparisons
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- No INSERT or UPDATE policy for authenticated users: comparison rows and
-- processing state are written by trusted server code using the service role.

drop policy if exists "Users can read documents in their own comparisons" on public.comparison_documents;
create policy "Users can read documents in their own comparisons"
  on public.comparison_documents
  for select
  to authenticated
  using (
    exists (
      select 1 from public.comparisons c
      where c.id = comparison_documents.comparison_id
        and c.user_id = (select auth.uid())
    )
  );

drop policy if exists "Users can read messages in their own comparisons" on public.comparison_messages;
create policy "Users can read messages in their own comparisons"
  on public.comparison_messages
  for select
  to authenticated
  using (
    exists (
      select 1 from public.comparisons c
      where c.id = comparison_messages.comparison_id
        and c.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- 4. Table privileges (RLS does not grant privileges)
-- ---------------------------------------------------------------------------
grant select, insert, update on table public.comparisons to service_role;
grant select, insert on table public.comparison_documents to service_role;
grant select, insert on table public.comparison_messages to service_role;

-- Browser-session reads and user-initiated deletion. No INSERT/UPDATE.
grant select, delete on table public.comparisons to authenticated;
grant select on table public.comparison_documents to authenticated;
grant select on table public.comparison_messages to authenticated;
