-- Phase 2: cached document analysis, page text and document chat.
-- Run this after the Phase 1 migration.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

-- Extracted page text is used to verify citations. It is never re-sent to SubQ.
create table if not exists public.document_pages (
  document_id uuid not null references public.documents (id) on delete cascade,
  page_number integer not null check (page_number > 0),
  page_text text not null default '',
  created_at timestamptz not null default now(),
  primary key (document_id, page_number)
);

-- One cached analysis per document. Re-opening a document never re-runs SubQ.
create table if not exists public.document_analyses (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null unique references public.documents (id) on delete cascade,
  status text not null default 'processing'
    check (status in ('processing', 'completed', 'error')),
  analysis jsonb,
  error_message text,
  model text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One conversation per user + document for the MVP. previous_response_id keeps
-- follow-ups cheap: only the new question is sent after the first turn.
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  document_id uuid not null references public.documents (id) on delete cascade,
  subq_previous_response_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, document_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  citations jsonb not null default '[]'::jsonb,
  general_knowledge text,
  insufficient_evidence boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  subq_response_id text,
  created_at timestamptz not null default now()
);

create index if not exists messages_conversation_created_at_idx
  on public.messages (conversation_id, created_at);

create index if not exists conversations_document_id_idx
  on public.conversations (document_id);

-- ---------------------------------------------------------------------------
-- 2. updated_at triggers (reuses set_updated_at from Phase 1)
-- ---------------------------------------------------------------------------
drop trigger if exists document_analyses_set_updated_at on public.document_analyses;
create trigger document_analyses_set_updated_at
  before update on public.document_analyses
  for each row
  execute function public.set_updated_at();

drop trigger if exists conversations_set_updated_at on public.conversations;
create trigger conversations_set_updated_at
  before update on public.conversations
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Row level security
-- ---------------------------------------------------------------------------
alter table public.document_pages enable row level security;
alter table public.document_analyses enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

-- Page text: read-only for the owning user.
drop policy if exists "Users can read pages of their own documents" on public.document_pages;
create policy "Users can read pages of their own documents"
  on public.document_pages
  for select
  to authenticated
  using (
    exists (
      select 1 from public.documents d
      where d.id = document_pages.document_id
        and d.user_id = (select auth.uid())
    )
  );

-- Analyses: read-only for the owning user. Writes use the service role.
drop policy if exists "Users can read analyses of their own documents" on public.document_analyses;
create policy "Users can read analyses of their own documents"
  on public.document_analyses
  for select
  to authenticated
  using (
    exists (
      select 1 from public.documents d
      where d.id = document_analyses.document_id
        and d.user_id = (select auth.uid())
    )
  );

-- Conversations: users own them, but previous_response_id is updated by the
-- server only (no UPDATE policy).
drop policy if exists "Users can read their own conversations" on public.conversations;
create policy "Users can read their own conversations"
  on public.conversations
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own conversations" on public.conversations;
create policy "Users can create their own conversations"
  on public.conversations
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own conversations" on public.conversations;
create policy "Users can delete their own conversations"
  on public.conversations
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Messages: read-only for the owner of the parent conversation.
drop policy if exists "Users can read messages in their conversations" on public.messages;
create policy "Users can read messages in their conversations"
  on public.messages
  for select
  to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and c.user_id = (select auth.uid())
    )
  );
