-- ============================================================
--  JOB JAR — Supabase schema
--  Paste this whole file into the Supabase SQL editor and run it.
--  Model: one household = one authenticated login (household_id = auth.uid()).
--         Family members are profile rows, not separate logins.
-- ============================================================

create extension if not exists "pgcrypto";

-- ---------- tables ----------
create table if not exists members (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default auth.uid(),
  name         text not null,
  colour       text not null default '#3d7bfa',
  rate_pence   integer not null default 0,
  created_at   timestamptz not null default now()
);

create table if not exists jobs (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default auth.uid(),
  title        text not null,
  notes        text default '',
  assignee_id  uuid references members(id) on delete set null,
  status       text not null default 'todo'   check (status   in ('todo','doing','done')),
  priority     text not null default 'normal' check (priority in ('low','normal','high')),
  due_date     date,
  done_at      timestamptz,
  has_before   boolean not null default false,
  has_after    boolean not null default false,
  created_at   timestamptz not null default now()
);

create table if not exists payments (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default auth.uid(),
  member_id    uuid not null references members(id) on delete cascade,
  amount_pence integer not null,
  minutes      integer not null,
  pay_date     date not null default current_date,
  created_at   timestamptz not null default now()
);

create table if not exists time_entries (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default auth.uid(),
  job_id       uuid not null references jobs(id) on delete cascade,
  member_id    uuid references members(id) on delete set null,
  minutes      integer not null check (minutes > 0),
  entry_date   date not null default current_date,
  note         text default '',
  paid         boolean not null default false,
  payment_id   uuid references payments(id) on delete set null,
  created_at   timestamptz not null default now()
);

create index if not exists idx_jobs_hh   on jobs(household_id);
create index if not exists idx_time_hh   on time_entries(household_id);
create index if not exists idx_time_job  on time_entries(job_id);
create index if not exists idx_time_paid on time_entries(member_id, paid);
create index if not exists idx_pay_hh    on payments(household_id);

-- ---------- row level security ----------
-- Every table: you may only see or touch rows in your own household.
alter table members      enable row level security;
alter table jobs         enable row level security;
alter table time_entries enable row level security;
alter table payments     enable row level security;

drop policy if exists "own household" on members;
drop policy if exists "own household" on jobs;
drop policy if exists "own household" on time_entries;
drop policy if exists "own household" on payments;

create policy "own household" on members
  for all using (household_id = auth.uid()) with check (household_id = auth.uid());
create policy "own household" on jobs
  for all using (household_id = auth.uid()) with check (household_id = auth.uid());
create policy "own household" on time_entries
  for all using (household_id = auth.uid()) with check (household_id = auth.uid());
create policy "own household" on payments
  for all using (household_id = auth.uid()) with check (household_id = auth.uid());

-- ---------- atomic pay run ----------
-- Sums a member's unpaid time, creates ONE payment, and marks that time paid,
-- all in a single transaction — so the same effort can never be paid twice.
create or replace function pay_member(p_member uuid)
returns payments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_hh      uuid := auth.uid();
  v_amount  integer;
  v_minutes integer;
  v_payment payments;
begin
  if not exists (select 1 from members m where m.id = p_member and m.household_id = v_hh) then
    raise exception 'member not in household';
  end if;

  select coalesce(sum(round(te.minutes * m.rate_pence / 60.0)), 0)::int,
         coalesce(sum(te.minutes), 0)::int
    into v_amount, v_minutes
  from time_entries te
  join members m on m.id = te.member_id
  where te.member_id = p_member and te.household_id = v_hh and te.paid = false;

  if v_minutes = 0 then
    raise exception 'nothing to pay';
  end if;

  insert into payments (household_id, member_id, amount_pence, minutes)
  values (v_hh, p_member, v_amount, v_minutes)
  returning * into v_payment;

  update time_entries
     set paid = true, payment_id = v_payment.id
   where member_id = p_member and household_id = v_hh and paid = false;

  return v_payment;
end;
$$;

-- Reverse a payment (corrections): unpays its entries and deletes the payment.
create or replace function undo_payment(p_payment uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare v_hh uuid := auth.uid();
begin
  if not exists (select 1 from payments p where p.id = p_payment and p.household_id = v_hh) then
    raise exception 'payment not in household';
  end if;
  update time_entries set paid = false, payment_id = null
   where payment_id = p_payment and household_id = v_hh;
  delete from payments where id = p_payment and household_id = v_hh;
end;
$$;

-- ---------- photo storage (private, per household) ----------
insert into storage.buckets (id, name, public)
values ('job-photos', 'job-photos', false)
on conflict (id) do nothing;

drop policy if exists "hh photos read"   on storage.objects;
drop policy if exists "hh photos write"  on storage.objects;
drop policy if exists "hh photos delete" on storage.objects;

create policy "hh photos read" on storage.objects for select
  using (bucket_id = 'job-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "hh photos write" on storage.objects for insert
  with check (bucket_id = 'job-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "hh photos delete" on storage.objects for delete
  using (bucket_id = 'job-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- realtime (so every phone updates live) ----------
alter publication supabase_realtime add table members;
alter publication supabase_realtime add table jobs;
alter publication supabase_realtime add table time_entries;
alter publication supabase_realtime add table payments;
