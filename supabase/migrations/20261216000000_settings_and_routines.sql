-- ATA CRM: shared settings + daily routine templates + analytics index.
-- Run AFTER 20261215000000_supabase_only_schema.sql. Idempotent: safe to run more than once.
--
-- The app keeps working without this migration (settings fall back to defaults, routines are
-- hidden), but Settings changes can only be saved once it has been run.

-- Shared settings (one row per setting, value is JSON). Visible to both founders.
create table if not exists public."Setting" (key text primary key);
alter table public."Setting"
  add column if not exists "value"     jsonb       not null default 'null'::jsonb,
  add column if not exists "updatedAt" timestamptz not null default now();

-- Recurring "daily routine" tasks for the Focus tab. memberId null = for everyone.
create table if not exists public."WorkTemplate" (id text primary key default gen_random_uuid()::text);
alter table public."WorkTemplate"
  add column if not exists "memberId"    text,
  add column if not exists "title"       text        not null default '',
  add column if not exists "categoryId"  text,
  add column if not exists "priority"    text        not null default 'SHOULD', -- MUST | SHOULD | NICE
  add column if not exists "estimateMin" integer,
  add column if not exists "sortOrder"   integer     not null default 0,
  add column if not exists "isActive"    boolean     not null default true,
  add column if not exists "createdAt"   timestamptz not null default now();
alter table public."WorkTemplate" alter column "title" drop default;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'WorkTemplate_memberId_fkey') then
    alter table public."WorkTemplate" add constraint "WorkTemplate_memberId_fkey"
      foreign key ("memberId") references public."TeamMember"(id) on update cascade on delete cascade;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'WorkTemplate_categoryId_fkey') then
    alter table public."WorkTemplate" add constraint "WorkTemplate_categoryId_fkey"
      foreign key ("categoryId") references public."WorkCategory"(id) on update cascade on delete set null;
  end if;
end $$;

create index if not exists "WorkTemplate_memberId_idx" on public."WorkTemplate"("memberId");
-- Overview analytics read the call log by type and date.
create index if not exists "Activity_type_occurredAt_idx" on public."Activity"("type", "occurredAt");

drop trigger if exists set_updated_at on public."Setting";
create trigger set_updated_at before update on public."Setting"
  for each row execute function public.set_updated_at();

-- Same lock-down as every other table: only the server's secret key can read or write.
alter table public."Setting" enable row level security;
alter table public."WorkTemplate" enable row level security;
revoke all on public."Setting" from anon, authenticated;
revoke all on public."WorkTemplate" from anon, authenticated;

notify pgrst, 'reload schema';
