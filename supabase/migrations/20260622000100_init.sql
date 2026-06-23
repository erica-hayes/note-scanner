-- Extensions
create extension if not exists pgcrypto;

-- Profiles table tied to Supabase auth.users
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  avatar_url text,
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Core notes table stores editable BlockNote JSON and metadata for future AI normalization.
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Untitled Note',
  content_json jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  source_type text not null default 'scan',
  status text not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_notes_user_id on public.notes(user_id);
create index if not exists idx_notes_updated_at on public.notes(updated_at desc);
create index if not exists idx_notes_metadata_gin on public.notes using gin(metadata);

create table if not exists public.note_images (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.notes(id) on delete cascade,
  storage_path text not null,
  public_url text not null,
  mime_type text not null,
  width int,
  height int,
  uploaded_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_note_images_note_id on public.note_images(note_id);

-- Processing jobs records OCR/AI pipeline activity to support future orchestration
create table if not exists public.processing_jobs (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.notes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  job_type text not null,
  provider text not null,
  status text not null default 'queued',
  input_payload jsonb not null default '{}'::jsonb,
  output_payload jsonb,
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_processing_jobs_note_id on public.processing_jobs(note_id);
create index if not exists idx_processing_jobs_status on public.processing_jobs(status);
create index if not exists idx_processing_jobs_provider on public.processing_jobs(provider);

-- Auto-updated timestamps helper
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger set_profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create trigger set_notes_updated_at
before update on public.notes
for each row execute function public.set_updated_at();

create trigger set_processing_jobs_updated_at
before update on public.processing_jobs
for each row execute function public.set_updated_at();

-- Ensure profile row exists for each new auth user
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.notes enable row level security;
alter table public.note_images enable row level security;
alter table public.processing_jobs enable row level security;

create policy "Profiles are visible to owner"
on public.profiles
for select
using (auth.uid() = id);

create policy "Profiles are editable by owner"
on public.profiles
for update
using (auth.uid() = id)
with check (auth.uid() = id);

create policy "Notes are visible to owner"
on public.notes
for select
using (auth.uid() = user_id);

create policy "Notes are insertable by owner"
on public.notes
for insert
with check (auth.uid() = user_id);

create policy "Notes are updatable by owner"
on public.notes
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Notes are deletable by owner"
on public.notes
for delete
using (auth.uid() = user_id);

create policy "Images are visible to owner"
on public.note_images
for select
using (
  exists (
    select 1
    from public.notes n
    where n.id = note_images.note_id
      and n.user_id = auth.uid()
  )
);

create policy "Images are insertable by owner"
on public.note_images
for insert
with check (
  exists (
    select 1
    from public.notes n
    where n.id = note_images.note_id
      and n.user_id = auth.uid()
  )
);

create policy "Jobs are visible to owner"
on public.processing_jobs
for select
using (auth.uid() = user_id);

create policy "Jobs are insertable by owner"
on public.processing_jobs
for insert
with check (auth.uid() = user_id);

create policy "Jobs are updatable by owner"
on public.processing_jobs
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);
