-- Add to the existing schema.sql in Supabase SQL Editor.
-- Personal research catalogue; records are curated manually, not synchronized with official platforms.
create table if not exists public.rnfc_specialties (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references auth.users(id),
 code text not null, title text not null, sector text, diploma text, duration_months integer check(duration_months>=0), mode text,
 source_url text, checked_on date, notes text, created_at timestamptz default now(), unique(owner_id,code)
);
create table if not exists public.rnfc_competencies (
 id uuid primary key default gen_random_uuid(),owner_id uuid not null default auth.uid() references auth.users(id),
 specialty_id uuid not null references public.rnfc_specialties(id) on delete cascade,
 block_code text, competency_code text, title text not null, description text, source_url text
);
create table if not exists public.legal_references (
 id uuid primary key default gen_random_uuid(),owner_id uuid not null default auth.uid() references auth.users(id),
 category text not null, reference_number text not null, issued_on date, title text not null,
 source_url text, notes text, verified_on date, created_at timestamptz default now()
);
create index if not exists rnfc_owner on public.rnfc_specialties(owner_id);
create index if not exists laws_owner on public.legal_references(owner_id);
alter table public.rnfc_specialties enable row level security;
alter table public.rnfc_competencies enable row level security;
alter table public.legal_references enable row level security;
create policy rnfc_personal on public.rnfc_specialties for all to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy competencies_personal on public.rnfc_competencies for all to authenticated using(owner_id=(select auth.uid()) and exists(select 1 from public.rnfc_specialties s where s.id=specialty_id and s.owner_id=(select auth.uid()))) with check(owner_id=(select auth.uid()) and exists(select 1 from public.rnfc_specialties s where s.id=specialty_id and s.owner_id=(select auth.uid())));
create policy laws_personal on public.legal_references for all to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
grant select,insert,update,delete on public.rnfc_specialties,public.rnfc_competencies,public.legal_references to authenticated;
