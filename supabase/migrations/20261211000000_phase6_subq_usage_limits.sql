-- Phase 6.2.1: SubQ usage ledger, per-user request limits, credit budgets
-- and concurrent-operation protection.
--
-- Run after the Phase 1-5 migrations. This migration is additive; it does not
-- change any existing table, policy or function.
--
-- Security model
--   * Row level security is enabled and no policy is created for browser
--     roles. Only the service role (trusted server code) can read or write.
--   * anon/authenticated receive no table or function privileges.
--   * Users can never edit their own usage rows or raise their own limits;
--     limits are server-side configuration passed by the service role.
--
-- Budget model
--   * Requests, not credits, are counted. The provider does not expose a
--     reliable credit balance, so the budget is explicitly request-based.
--   * The ledger counts attempted SubQ requests. Cached results never reach
--     this table because a reservation is only made immediately before a
--     billable SubQ call.
--   * Token usage is stored only when the provider actually returns it.

-- ---------------------------------------------------------------------------
-- 1. Usage ledger
-- ---------------------------------------------------------------------------
create table if not exists public.subq_usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Idempotency key for one billable attempt.
  request_id uuid not null,
  operation text not null check (
    operation in (
      'analysis',
      'research_intelligence',
      'document_chat',
      'comparison',
      'comparison_chat'
    )
  ),
  document_id uuid references public.documents (id) on delete set null,
  comparison_id uuid references public.comparisons (id) on delete set null,
  status text not null default 'processing' check (
    status in ('processing', 'succeeded', 'failed', 'interrupted')
  ),
  outcome text,
  error_code text,
  usage_reported boolean not null default false,
  input_tokens integer check (input_tokens is null or input_tokens >= 0),
  output_tokens integer check (output_tokens is null or output_tokens >= 0),
  total_tokens integer check (total_tokens is null or total_tokens >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, request_id)
);

create index if not exists subq_usage_events_user_created_at_idx
  on public.subq_usage_events (user_id, created_at desc);

create index if not exists subq_usage_events_user_status_created_at_idx
  on public.subq_usage_events (user_id, status, created_at desc);

drop trigger if exists subq_usage_events_set_updated_at
  on public.subq_usage_events;
create trigger subq_usage_events_set_updated_at
  before update on public.subq_usage_events
  for each row
  execute function public.set_updated_at();

alter table public.subq_usage_events enable row level security;

-- No policy for anon/authenticated: the ledger is server-only.
revoke all on table public.subq_usage_events from public, anon, authenticated;
grant select, insert, update on table public.subq_usage_events to service_role;

-- ---------------------------------------------------------------------------
-- 2. Atomic reservation
-- ---------------------------------------------------------------------------
-- One transaction per user, serialised with an advisory lock, so concurrent
-- requests cannot all observe the same below-limit counts.
create or replace function public.reserve_subq_usage(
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
  v_existing public.subq_usage_events%rowtype;
  v_event_id uuid;
  v_now timestamptz := now();
  v_minute integer;
  v_concurrent integer;
  v_day integer;
  v_month integer;
  v_retry integer;
  v_counts jsonb;
begin
  if p_per_minute < 1 or p_concurrent < 1 or p_daily < 1
     or p_monthly < 1 or p_stale_minutes < 1 then
    raise exception 'invalid usage limits';
  end if;

  -- Serialise every reservation for this user for the rest of the transaction.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  select *
  into v_existing
  from public.subq_usage_events
  where user_id = p_user_id
    and request_id = p_request_id;

  if found then
    if v_existing.operation is distinct from p_operation
       or v_existing.document_id is distinct from p_document_id
       or v_existing.comparison_id is distinct from p_comparison_id then
      return jsonb_build_object(
        'allowed', false,
        'reason', 'request_mismatch',
        'retryAfterSeconds', null,
        'eventId', v_existing.id,
        'counts', '{}'::jsonb
      );
    end if;

    return jsonb_build_object(
      'allowed', false,
      'reason', case
        when v_existing.status = 'processing' then 'duplicate_processing'
        else 'duplicate_completed'
      end,
      'retryAfterSeconds', null,
      'eventId', v_existing.id,
      'counts', '{}'::jsonb
    );
  end if;

  select count(*)::int
  into v_minute
  from public.subq_usage_events
  where user_id = p_user_id
    and created_at >= v_now - interval '1 minute';

  select count(*)::int
  into v_concurrent
  from public.subq_usage_events
  where user_id = p_user_id
    and status = 'processing'
    and created_at >= v_now - make_interval(mins => p_stale_minutes);

  select count(*)::int
  into v_day
  from public.subq_usage_events
  where user_id = p_user_id
    and created_at >= date_trunc('day', v_now);

  select count(*)::int
  into v_month
  from public.subq_usage_events
  where user_id = p_user_id
    and created_at >= date_trunc('month', v_now);

  v_counts := jsonb_build_object(
    'lastMinute', v_minute,
    'concurrent', v_concurrent,
    'today', v_day,
    'thisMonth', v_month
  );

  if v_minute >= p_per_minute then
    select greatest(
      1,
      ceil(60 - extract(epoch from (v_now - min(created_at))))
    )::int
    into v_retry
    from public.subq_usage_events
    where user_id = p_user_id
      and created_at >= v_now - interval '1 minute';

    return jsonb_build_object(
      'allowed', false,
      'reason', 'rate_limit',
      'retryAfterSeconds', coalesce(v_retry, 60),
      'eventId', null,
      'counts', v_counts
    );
  end if;

  if v_concurrent >= p_concurrent then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'concurrency',
      'retryAfterSeconds', 30,
      'eventId', null,
      'counts', v_counts
    );
  end if;

  if v_day >= p_daily then
    v_retry := greatest(
      1,
      ceil(extract(epoch from (
        (date_trunc('day', v_now) + interval '1 day') - v_now
      )))
    )::int;

    return jsonb_build_object(
      'allowed', false,
      'reason', 'daily_budget',
      'retryAfterSeconds', v_retry,
      'eventId', null,
      'counts', v_counts
    );
  end if;

  if v_month >= p_monthly then
    v_retry := greatest(
      1,
      ceil(extract(epoch from (
        (date_trunc('month', v_now) + interval '1 month') - v_now
      )))
    )::int;

    return jsonb_build_object(
      'allowed', false,
      'reason', 'monthly_budget',
      'retryAfterSeconds', v_retry,
      'eventId', null,
      'counts', v_counts
    );
  end if;

  insert into public.subq_usage_events (
    user_id,
    request_id,
    operation,
    document_id,
    comparison_id,
    status
  )
  values (
    p_user_id,
    p_request_id,
    p_operation,
    p_document_id,
    p_comparison_id,
    'processing'
  )
  returning id into v_event_id;

  return jsonb_build_object(
    'allowed', true,
    'reason', 'ok',
    'retryAfterSeconds', null,
    'eventId', v_event_id,
    'counts', jsonb_build_object(
      'lastMinute', v_minute + 1,
      'concurrent', v_concurrent + 1,
      'today', v_day + 1,
      'thisMonth', v_month + 1
    )
  );
end;
$$;

revoke all on function public.reserve_subq_usage(
  uuid, uuid, text, uuid, uuid, integer, integer, integer, integer, integer
) from public, anon, authenticated;
grant execute on function public.reserve_subq_usage(
  uuid, uuid, text, uuid, uuid, integer, integer, integer, integer, integer
) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Idempotent completion
-- ---------------------------------------------------------------------------
create or replace function public.complete_subq_usage(
  p_user_id uuid,
  p_request_id uuid,
  p_status text,
  p_outcome text,
  p_error_code text,
  p_usage_reported boolean,
  p_input_tokens integer,
  p_output_tokens integer,
  p_total_tokens integer
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_row public.subq_usage_events%rowtype;
begin
  if p_status not in ('succeeded', 'failed', 'interrupted') then
    raise exception 'invalid usage status';
  end if;

  update public.subq_usage_events
  set
    status = p_status,
    outcome = left(coalesce(p_outcome, ''), 200),
    error_code = left(coalesce(p_error_code, ''), 100),
    usage_reported = p_usage_reported,
    input_tokens = p_input_tokens,
    output_tokens = p_output_tokens,
    total_tokens = p_total_tokens,
    completed_at = now()
  where user_id = p_user_id
    and request_id = p_request_id
    and status = 'processing'
  returning * into v_row;

  if not found then
    -- Already completed (or never reserved). Return the existing row without
    -- charging or changing it twice.
    select *
    into v_row
    from public.subq_usage_events
    where user_id = p_user_id
      and request_id = p_request_id;
  end if;

  if v_row.id is null then
    return jsonb_build_object('updated', false, 'reason', 'not_found');
  end if;

  return jsonb_build_object(
    'updated', true,
    'eventId', v_row.id,
    'status', v_row.status,
    'usageReported', v_row.usage_reported
  );
end;
$$;

revoke all on function public.complete_subq_usage(
  uuid, uuid, text, text, text, boolean, integer, integer, integer
) from public, anon, authenticated;
grant execute on function public.complete_subq_usage(
  uuid, uuid, text, text, text, boolean, integer, integer, integer
) to service_role;
