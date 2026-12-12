-- Phase 4, Stage 1: comparison follow-up conversations and security.
-- Run after the Phase 1, Phase 2 and Phase 3 migrations.
--
-- This migration:
--   * adds comparison_conversations
--   * links comparison_messages to a conversation
--   * backfills any pre-existing messages into an imported conversation
--   * enforces that a message's conversation belongs to the same comparison
--   * enables RLS and the minimum PostgREST privileges

-- ---------------------------------------------------------------------------
-- 1. Conversation table
-- ---------------------------------------------------------------------------
create table if not exists public.comparison_conversations (
  id uuid primary key default gen_random_uuid(),
  comparison_id uuid not null
    references public.comparisons (id) on delete cascade,
  user_id uuid not null
    references auth.users (id) on delete cascade,
  title text not null default 'New conversation'
    check (char_length(title) between 1 and 200),
  subq_previous_response_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists comparison_conversations_comparison_created_at_idx
  on public.comparison_conversations (comparison_id, created_at desc);

create index if not exists comparison_conversations_user_id_idx
  on public.comparison_conversations (user_id);

-- Needed as the target of the composite foreign key below.
alter table public.comparison_conversations
  drop constraint if exists comparison_conversations_id_comparison_id_key;
alter table public.comparison_conversations
  add constraint comparison_conversations_id_comparison_id_key
  unique (id, comparison_id);

-- ---------------------------------------------------------------------------
-- 2. Link messages to conversations
-- ---------------------------------------------------------------------------
alter table public.comparison_messages
  add column if not exists conversation_id uuid;

-- If any Phase 3 messages exist, create one imported conversation per
-- comparison and attach them before enforcing NOT NULL.
insert into public.comparison_conversations (comparison_id, user_id, title)
select distinct
  m.comparison_id,
  c.user_id,
  'Imported conversation'
from public.comparison_messages m
join public.comparisons c on c.id = m.comparison_id
where m.conversation_id is null;

update public.comparison_messages m
set conversation_id = (
  select cc.id
  from public.comparison_conversations cc
  where cc.comparison_id = m.comparison_id
  order by cc.created_at
  limit 1
)
where m.conversation_id is null;

alter table public.comparison_messages
  alter column conversation_id set not null;

create index if not exists comparison_messages_conversation_created_at_idx
  on public.comparison_messages (conversation_id, created_at);

-- A message may only use a conversation from its own comparison.
alter table public.comparison_messages
  drop constraint if exists comparison_messages_conversation_comparison_fkey;
alter table public.comparison_messages
  add constraint comparison_messages_conversation_comparison_fkey
  foreign key (conversation_id, comparison_id)
  references public.comparison_conversations (id, comparison_id)
  on delete cascade;

-- ---------------------------------------------------------------------------
-- 3. updated_at trigger (reuses set_updated_at from Phase 1)
-- ---------------------------------------------------------------------------
drop trigger if exists comparison_conversations_set_updated_at
  on public.comparison_conversations;
create trigger comparison_conversations_set_updated_at
  before update on public.comparison_conversations
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Row level security
-- ---------------------------------------------------------------------------
alter table public.comparison_conversations enable row level security;

drop policy if exists "Users can read their own comparison conversations"
  on public.comparison_conversations;
create policy "Users can read their own comparison conversations"
  on public.comparison_conversations
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- No INSERT, UPDATE or DELETE policy for authenticated users: conversations
-- and previous_response_id are written by trusted server code using the
-- service role after verifying comparison ownership.

-- comparison_messages keeps its Phase 3 SELECT policy, which is scoped through
-- the owning comparison. No browser write policy is added.

-- ---------------------------------------------------------------------------
-- 5. Table privileges (RLS does not grant privileges)
-- ---------------------------------------------------------------------------
grant select, insert, update
  on table public.comparison_conversations to service_role;

grant select
  on table public.comparison_conversations to authenticated;
