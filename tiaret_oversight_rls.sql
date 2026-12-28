-- Execute in a NEW Supabase project. Create users in Authentication first.
create extension if not exists pgcrypto;
create table public.centers(id uuid primary key default gen_random_uuid(),name text not null,code text unique not null,city text,created_at timestamptz default now());
create table public.memberships(user_id uuid not null references auth.users(id) on delete cascade,center_id uuid not null references public.centers(id) on delete cascade,role text not null check(role in ('director','finance','technical','pedagogy','viewer')),primary key(user_id,center_id));
create table public.records(id uuid primary key default gen_random_uuid(),center_id uuid not null references public.centers(id) on delete cascade,domain text not null check(domain in ('finance','technical','pedagogy')),title text not null,details text,amount numeric(14,2) check(amount>=0),status text not null default 'جديد',record_date date not null default current_date,created_at timestamptz default now(),created_by uuid references auth.users(id));
create index on public.records(center_id,domain,record_date);
create index on public.memberships(user_id);
-- A director may access all centers via membership rows. Provision memberships through the SQL editor only.
create function public.can_read_center(cid uuid) returns boolean language sql stable security definer set search_path = '' as $$select exists(select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.center_id=cid)$$;
create function public.can_write_domain(cid uuid, dom text) returns boolean language sql stable security definer set search_path = '' as $$select exists(select 1 from public.memberships m where m.user_id=(select auth.uid()) and m.center_id=cid and (m.role='director' or (m.role='finance' and dom='finance') or (m.role='technical' and dom='technical') or (m.role='pedagogy' and dom='pedagogy')))$$;
alter table public.centers enable row level security;
alter table public.memberships enable row level security;
alter table public.records enable row level security;
create policy centers_read on public.centers for select to authenticated using(public.can_read_center(id));
create policy memberships_read on public.memberships for select to authenticated using(user_id=(select auth.uid()));
create policy records_read on public.records for select to authenticated using(public.can_read_center(center_id));
create policy records_insert on public.records for insert to authenticated with check(public.can_write_domain(center_id,domain) and created_by=(select auth.uid()));
create policy records_update on public.records for update to authenticated using(public.can_write_domain(center_id,domain)) with check(public.can_write_domain(center_id,domain));
-- No delete policy: preserve oversight history.
grant select on public.centers,public.memberships to authenticated;
grant select,insert,update on public.records to authenticated;
grant execute on function public.can_read_center(uuid),public.can_write_domain(uuid,text) to authenticated;
-- Example provisioning after creating auth users (replace placeholders):
-- insert into public.centers(name,code,city) values ('مركز نموذجي','CFPA-001','وهران');
-- insert into public.memberships(user_id,center_id,role) values ('USER_UUID','CENTER_UUID','director');
