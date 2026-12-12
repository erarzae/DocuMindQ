-- Phase 6.3: security, infrastructure and production hardening.
--
-- Additive migration. Run after every Phase 1-6 migration.
--
-- What this migration does
--   1. Removes direct browser deletion of document metadata and stored files,
--      so deletion can only happen through the ownership-checked server route.
--   2. Adds a runtime SubQ billing kill switch controlled by administrators.
--   3. Adds a durable background-job state table with transactional claims.
--   4. Adds a Postgres-backed limiter for sensitive authentication actions.
--
-- Nothing here is applied automatically. Confirm the target project first.

-- ---------------------------------------------------------------------------
-- 1. Document deletion must go through the server route
-- ---------------------------------------------------------------------------
-- The server route removes the SubQ file, the Storage object and then the row.
-- Direct PostgREST deletion bypassed that cleanup and could orphan files.
drop policy if exists "Users can delete their own documents" on public.documents;
revoke delete on table public.documents from authenticated;

-- Stored files are deleted by trusted server code as part of the same flow.
drop policy if exists "Users can delete their own document files" on storage.objects;

-- ---------------------------------------------------------------------------
-- 2. Runtime SubQ billing control (administrator kill switch)
-- ---------------------------------------------------------------------------
create table if not exists public.subq_billing_control (
  id boolean primary key default true check (id),
  enabled boolean not null default true,
  reason text check (reason is null or char_length(reason) <= 200),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.subq_billing_control (id, enabled)
values (true, true)
on conflict (id) do nothing;

drop trigger if exists subq_billing_control_set_updated_at
  on public.subq_billing_control;
create trigger subq_billing_control_set_updated_at
  before update on public.subq_billing_control
  for each row
  execute function public.set_updated_at();

alter table public.subq_billing_control enable row level security;
revoke all on table public.subq_billing_control from public, anon, authenticated;
grant select, insert, update on table public.subq_billing_control to service_role;

-- Guarded wrapper: keeps the Phase 6.2.1 reservation function unchanged and
-- adds the administrator kill switch in front of it.
create or replace function public.reserve_subq_usage_guarded(
  p_user_id uuid,
  p_request_id uuid,
  p_operation text,
  p_document_id uuid,
  p_comparison_id uuid,
  p_per_minute integer,
  p_concurrent integer,
  p_daily integer,
  p_monthly integer,
  p_stale_minutes integer
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_enabled boolean;
begin
  select enabled
  into v_enabled
  from public.subq_billing_control
  where id = true;

  if v_enabled is false then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'billing_disabled',
      'retryAfterSeconds', null,
      'eventId', null,
      'counts', '{}'::jsonb
    );
  end if;

  return public.reserve_subq_usage(
    p_user_id,
    p_request_id,
    p_operation,
    p_document_id,
    p_comparison_id,
    p_per_minute,
    p_concurrent,
    p_daily,
    p_monthly,
    p_stale_minutes
  );
end;
$$;

revoke all on function public.reserve_subq_usage_guarded(
  uuid, uuid, text, uuid, uuid, integer, integer, integer, integer, integer
) from public, anon, authenticated;
grant execute on function public.reserve_subq_usage_guarded(
  uuid, uuid, text, uuid, uuid, integer, integer, integer, integer, integer
) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Durable background job foundation
-- ---------------------------------------------------------------------------
-- This is the durable state and claim layer. It does not by itself run jobs:
-- a worker (cron-invoked route or long-running process) must call
-- claim_background_jobs and execute the work.
create table if not exists public.background_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  operation text not null check (
    operation in ('analysis', 'research_intelligence', 'comparison')
  ),
  document_id uuid references public.documents (id) on delete cascade,
  comparison_id uuid references public.comparisons (id) on delete cascade,
  status text not null default 'queued' check (
    status in ('queued', 'processing', 'succeeded', 'failed', 'interrupted')
  ),
  attempts integer not null default 0 check (attempts >= 0),
  max_attempts integer not null default 3 check (max_attempts between 1 and 10),
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  last_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  check (
    (operation = 'comparison' and comparison_id is not null)
    or (
      operation in ('analysis', 'research_intelligence')
      and document_id is not null
    )
  )
);

create index if not exists background_jobs_status_available_idx
  on public.background_jobs (status, available_at, created_at);

create index if not exists background_jobs_user_created_at_idx
  on public.background_jobs (user_id, created_at desc);

-- One active job per artifact prevents duplicate queued work.
create unique index if not exists background_jobs_active_document_key
  on public.background_jobs (operation, document_id)
  where document_id is not null
    and status in ('queued', 'processing');

create unique index if not exists background_jobs_active_comparison_key
  on public.background_jobs (operation, comparison_id)
  where comparison_id is not null
    and status in ('queued', 'processing');

drop trigger if exists background_jobs_set_updated_at
  on public.background_jobs;
create trigger background_jobs_set_updated_at
  before update on public.background_jobs
  for each row
  execute function public.set_updated_at();

alter table public.background_jobs enable row level security;
revoke all on table public.background_jobs from public, anon, authenticated;
grant select, insert, update on table public.background_jobs to service_role;

-- Claims are serialised by FOR UPDATE SKIP LOCKED, so two workers can never
-- take the same job. Stale processing rows are recovered first.
create or replace function public.claim_background_jobs(
  p_worker_id text,
  p_limit integer,
  p_stale_minutes integer
)
returns setof public.background_jobs
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_limit < 1 or p_stale_minutes < 1 then
    raise exception 'invalid claim parameters';
  end if;

  update public.background_jobs
  set
    status = 'failed',
    completed_at = now(),
    locked_at = null,
    locked_by = null,
    last_error_code = 'worker_interrupted'
  where status = 'processing'
    and coalesce(locked_at, created_at) < now() - make_interval(mins => p_stale_minutes)
    and attempts >= max_attempts;

  update public.background_jobs
  set
    status = 'queued',
    available_at = now(),
    locked_at = null,
    locked_by = null,
    last_error_code = 'worker_interrupted'
  where status = 'processing'
    and coalesce(locked_at, created_at) < now() - make_interval(mins => p_stale_minutes)
    and attempts < max_attempts;

  return query
  with claimed as (
    select id
    from public.background_jobs
    where status = 'queued'
      and available_at <= now()
    order by created_at
    limit least(greatest(p_limit, 1), 10)
    for update skip locked
  )
  update public.background_jobs job
  set
    status = 'processing',
    attempts = job.attempts + 1,
    locked_at = now(),
    locked_by = left(coalesce(p_worker_id, 'worker'), 120)
  from claimed
  where job.id = claimed.id
  returning job.*;
end;
$$;

revoke all on function public.claim_background_jobs(
  text, integer, integer
) from public, anon, authenticated;
grant execute on function public.claim_background_jobs(
  text, integer, integer
) to service_role;

-- Records an outcome. A failed attempt is requeued with a capped quadratic
-- backoff until max_attempts, then it becomes terminal.
create or replace function public.complete_background_job(
  p_job_id uuid,
  p_status text,
  p_error_code text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.background_jobs%rowtype;
begin
  if p_status not in ('succeeded', 'failed', 'interrupted') then
    raise exception 'invalid job status';
  end if;

  update public.background_jobs
  set
    status = case
      when p_status = 'failed' and attempts < max_attempts then 'queued'
      else p_status
    end,
    available_at = case
      when p_status = 'failed' and attempts < max_attempts
        then now() + make_interval(secs => (attempts * attempts * 60)::int)
      else available_at
    end,
    completed_at = case
      when p_status = 'failed' and attempts < max_attempts then null
      else now()
    end,
    locked_at = null,
    locked_by = null,
    last_error_code = left(coalesce(p_error_code, ''), 100)
  where id = p_job_id
    and status = 'processing'
  returning * into v_row;

  if v_row.id is null then
    return jsonb_build_object('updated', false);
  end if;

  return jsonb_build_object(
    'updated', true,
    'status', v_row.status,
    'attempts', v_row.attempts,
    'availableAt', v_row.available_at
  );
end;
$$;

revoke all on function public.complete_background_job(
  uuid, text, text
) from public, anon, authenticated;
grant execute on function public.complete_background_job(
  uuid, text, text
) to service_role;

-- ---------------------------------------------------------------------------
-- 4. Authentication throttling
-- ---------------------------------------------------------------------------
-- Keys are SHA-256 hashes built in server code; raw emails are never stored.
create table if not exists public.auth_rate_limits (
  rate_key text primary key,
  window_started_at timestamptz not null default now(),
  attempts integer not null default 0 check (attempts >= 0),
  updated_at timestamptz not null default now()
);

alter table public.auth_rate_limits enable row level security;
revoke all on table public.auth_rate_limits from public, anon, authenticated;
grant select, insert, update on table public.auth_rate_limits to service_role;

create or replace function public.consume_auth_attempt(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.auth_rate_limits%rowtype;
  v_now timestamptz := now();
  v_retry integer;
begin
  if p_limit < 1 or p_window_seconds < 1 or p_key is null or p_key = '' then
    raise exception 'invalid auth limit parameters';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_key, 0));

  select *
  into v_row
  from public.auth_rate_limits
  where rate_key = p_key
  for update;

  if not found then
    insert into public.auth_rate_limits (rate_key, window_started_at, attempts)
    values (p_key, v_now, 1);

    return jsonb_build_object('allowed', true, 'remaining', p_limit - 1);
  end if;

  if v_row.window_started_at + make_interval(secs => p_window_seconds) <= v_now then
    update public.auth_rate_limits
    set window_started_at = v_now, attempts = 1, updated_at = v_now
    where rate_key = p_key;

    return jsonb_build_object('allowed', true, 'remaining', p_limit - 1);
  end if;

  if v_row.attempts >= p_limit then
    v_retry := greatest(
      1,
      ceil(extract(epoch from (
        (v_row.window_started_at + make_interval(secs => p_window_seconds)) - v_now
      )))
    )::int;

    return jsonb_build_object(
      'allowed', false,
      'retryAfterSeconds', v_retry
    );
  end if;

  update public.auth_rate_limits
  set attempts = attempts + 1, updated_at = v_now
  where rate_key = p_key;

  return jsonb_build_object(
    'allowed', true,
    'remaining', p_limit - (v_row.attempts + 1)
  );
end;
$$;

revoke all on function public.consume_auth_attempt(
  text, integer, integer
) from public, anon, authenticated;
grant execute on function public.consume_auth_attempt(
  text, integer, integer
) to service_role;
