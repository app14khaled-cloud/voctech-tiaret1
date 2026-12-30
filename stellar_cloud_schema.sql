-- STELLAR V2 Cloud Schema for Supabase / PostgreSQL (V14.3)
-- Execute in Supabase SQL Editor. Owner-scoped via Row Level Security (auth.uid()).

create extension if not exists pgcrypto;

create table if not exists public.stellar_runs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  idea text not null check (char_length(idea) >= 3 and char_length(idea) <= 2000),
  seed integer not null default 41 check (seed between 1 and 9999),
  constraints_json jsonb not null,
  weights_json jsonb not null,
  best_arch_id text not null,
  best_score integer not null check (best_score between 0 and 100),
  pareto_frontier jsonb not null default '[]'::jsonb,
  evolution_trace jsonb not null default '[]'::jsonb,
  candidates jsonb not null default '[]'::jsonb,
  runtime_benchmark jsonb not null default '{}'::jsonb,
  prev_hash text not null default 'GENESIS',
  entry_hash text not null
);

create table if not exists public.stellar_blueprints (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.stellar_runs(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  arch_id text not null,
  markdown_content text not null,
  created_at timestamptz not null default now()
);

-- Append-only audit log: no UPDATE or DELETE allowed via RLS
create table if not exists public.stellar_audit_log (
  id bigserial primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  run_id uuid references public.stellar_runs(id) on delete set null,
  event_type text not null,
  entry_hash text not null,
  created_at timestamptz not null default now()
);

alter table public.stellar_runs enable row level security;
alter table public.stellar_blueprints enable row level security;
alter table public.stellar_audit_log enable row level security;

create policy "stellar_runs_select_own" on public.stellar_runs
  for select using (auth.uid() = owner_id);
create policy "stellar_runs_insert_own" on public.stellar_runs
  for insert with check (auth.uid() = owner_id);

create policy "stellar_blueprints_select_own" on public.stellar_blueprints
  for select using (auth.uid() = owner_id);
create policy "stellar_blueprints_insert_own" on public.stellar_blueprints
  for insert with check (auth.uid() = owner_id);

create policy "stellar_audit_select_own" on public.stellar_audit_log
  for select using (auth.uid() = owner_id);
create policy "stellar_audit_insert_own" on public.stellar_audit_log
  for insert with check (auth.uid() = owner_id);
-- Intentionally NO update/delete policies on stellar_audit_log (append-only).

create index if not exists idx_stellar_runs_owner_created
  on public.stellar_runs(owner_id, created_at desc);
