-- Phase 4: stronger duplicate-request protection for comparison follow-ups.
--
-- IMPORTANT: this migration only creates the storage and constraints. The chat
-- route must insert a claim BEFORE calling SubQ and must treat a unique
-- conflict as "already claimed" without making another SubQ request.
--
-- Do not apply until approved.

-- ---------------------------------------------------------------------------
-- 1. Request claims
-- ---------------------------------------------------------------------------
create table if not exists public.comparison_chat_requests (
  id uuid primary key default gen_random_uuid(),
  comparison_id uuid not null
    references public.comparisons (id) on delete cascade,
  conversation_id uuid
    references public.comparison_conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  client_request_id uuid not null,
  status text not null default 'processing'
    check (status in ('processing', 'completed', 'error')),
  assistant_message_id uuid
    references public.comparison_messages (id) on delete set null,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (comparison_id, client_request_id)
);

create index if not exists comparison_chat_requests_user_created_at_idx
  on public.comparison_chat_requests (user_id, created_at desc);

create index if not exists comparison_chat_requests_status_created_at_idx
  on public.comparison_chat_requests (status, created_at);

-- ---------------------------------------------------------------------------
-- 2. updated_at trigger (reuses set_updated_at from Phase 1)
-- ---------------------------------------------------------------------------
drop trigger if exists comparison_chat_requests_set_updated_at
  on public.comparison_chat_requests;
create trigger comparison_chat_requests_set_updated_at
  before update on public.comparison_chat_requests
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. RLS: users may read their own claims; only the service role writes
-- ---------------------------------------------------------------------------
alter table public.comparison_chat_requests enable row level security;

drop policy if exists "Users can read their own comparison chat requests"
  on public.comparison_chat_requests;
create policy "Users can read their own comparison chat requests"
  on public.comparison_chat_requests
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- No INSERT, UPDATE or DELETE policy for authenticated users.

grant select, insert, update
  on table public.comparison_chat_requests to service_role;
grant select
  on table public.comparison_chat_requests to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Second guard: one assistant message per comparison request
-- ---------------------------------------------------------------------------
-- The user and assistant rows share the same clientRequestId in metadata, so
-- the predicate limits the index to assistant rows only.
create unique index if not exists comparison_messages_client_request_id_key
  on public.comparison_messages (
    comparison_id,
    (metadata->>'clientRequestId')
  )
  where role = 'assistant'
    and (metadata ? 'clientRequestId');
