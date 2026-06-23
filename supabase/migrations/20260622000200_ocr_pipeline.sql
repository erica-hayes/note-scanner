create table if not exists public.processing_runs (
  id uuid primary key default gen_random_uuid(),
  note_id uuid not null references public.notes(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  status text not null default 'uploading',
  input_image_url text not null,
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_processing_runs_note_id on public.processing_runs(note_id);
create index if not exists idx_processing_runs_user_id on public.processing_runs(user_id);
create index if not exists idx_processing_runs_status on public.processing_runs(status);

create table if not exists public.ocr_results (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.processing_runs(id) on delete cascade,
  note_id uuid not null references public.notes(id) on delete cascade,
  provider text not null,
  raw_output jsonb not null,
  corrected_output jsonb not null,
  extracted_text text not null,
  confidence double precision not null default 0,
  version int not null default 1,
  created_at timestamptz not null default now()
);

create index if not exists idx_ocr_results_run_id on public.ocr_results(run_id);
create index if not exists idx_ocr_results_note_id on public.ocr_results(note_id);

create table if not exists public.document_structures (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.processing_runs(id) on delete cascade,
  note_id uuid not null references public.notes(id) on delete cascade,
  structured_output jsonb not null,
  blocknote_json jsonb not null,
  version int not null default 1,
  created_at timestamptz not null default now()
);

create index if not exists idx_document_structures_run_id on public.document_structures(run_id);
create index if not exists idx_document_structures_note_id on public.document_structures(note_id);

create trigger set_processing_runs_updated_at
before update on public.processing_runs
for each row execute function public.set_updated_at();

alter table public.processing_runs enable row level security;
alter table public.ocr_results enable row level security;
alter table public.document_structures enable row level security;

create policy "Processing runs are visible to owner"
on public.processing_runs
for select
using (auth.uid() = user_id);

create policy "Processing runs are insertable by owner"
on public.processing_runs
for insert
with check (auth.uid() = user_id);

create policy "Processing runs are updatable by owner"
on public.processing_runs
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "OCR results are visible to owner"
on public.ocr_results
for select
using (
  exists (
    select 1
    from public.processing_runs pr
    where pr.id = ocr_results.run_id
      and pr.user_id = auth.uid()
  )
);

create policy "OCR results are insertable by owner"
on public.ocr_results
for insert
with check (
  exists (
    select 1
    from public.processing_runs pr
    where pr.id = ocr_results.run_id
      and pr.user_id = auth.uid()
  )
);

create policy "Document structures are visible to owner"
on public.document_structures
for select
using (
  exists (
    select 1
    from public.processing_runs pr
    where pr.id = document_structures.run_id
      and pr.user_id = auth.uid()
  )
);

create policy "Document structures are insertable by owner"
on public.document_structures
for insert
with check (
  exists (
    select 1
    from public.processing_runs pr
    where pr.id = document_structures.run_id
      and pr.user_id = auth.uid()
  )
);
