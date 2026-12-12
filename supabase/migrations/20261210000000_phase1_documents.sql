-- Phase 1: private document storage, document metadata and row level security.
-- Run this in the Supabase SQL editor (or with `supabase db push`).

-- ---------------------------------------------------------------------------
-- 1. Private storage bucket
-- ---------------------------------------------------------------------------
insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'documents',
  'documents',
  false,
  20971520, -- 20 MiB, must match MAX_PDF_SIZE_BYTES in the app
  array['application/pdf']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- 2. Document metadata
-- ---------------------------------------------------------------------------
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  filename text not null check (char_length(filename) between 1 and 255),
  storage_path text not null unique,
  file_size bigint not null check (file_size > 0 and file_size <= 20971520),
  mime_type text not null check (mime_type = 'application/pdf'),
  subq_file_id text,
  processing_status text not null default 'pending'
    check (processing_status in ('pending', 'processing', 'processed', 'error')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists documents_user_id_created_at_idx
  on public.documents (user_id, created_at desc);

-- A SubQ file may only belong to one document row.
create unique index if not exists documents_subq_file_id_key
  on public.documents (subq_file_id)
  where subq_file_id is not null;

-- Keep updated_at accurate without trusting the application.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists documents_set_updated_at on public.documents;
create trigger documents_set_updated_at
  before update on public.documents
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Row level security: metadata
-- ---------------------------------------------------------------------------
alter table public.documents enable row level security;

drop policy if exists "Users can read their own documents" on public.documents;
create policy "Users can read their own documents"
  on public.documents
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own documents" on public.documents;
create policy "Users can create their own documents"
  on public.documents
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own documents" on public.documents;
create policy "Users can delete their own documents"
  on public.documents
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- No UPDATE policy on purpose: processing_status is only changed by
-- trusted server code using the service role.

-- ---------------------------------------------------------------------------
-- 4. Row level security: storage objects
-- Files live at documents/<user_id>/<document_id>.pdf
-- ---------------------------------------------------------------------------
drop policy if exists "Users can upload their own document files" on storage.objects;
create policy "Users can upload their own document files"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can read their own document files" on storage.objects;
create policy "Users can read their own document files"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can delete their own document files" on storage.objects;
create policy "Users can delete their own document files"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
