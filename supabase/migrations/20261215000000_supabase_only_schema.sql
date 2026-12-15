-- ATA CRM: complete schema for Supabase-only (no Prisma).
--
-- Safe to run on a fresh database AND on the database Prisma already created:
--   * every table / column / index / FK is "if not exists"
--   * table and column names are kept EXACTLY as Prisma created them ("Company", "areaCity", ...)
--     so existing rows keep working with no data copy
--   * Prisma's "timestamp without time zone" columns are converted to timestamptz (values were UTC)
--   * Prisma generated ids/updatedAt in app code; the database now does it (defaults + trigger)
--   * row level security is ON with no policies: only the server (secret / service_role key) can read or write
--
-- Run it in: Supabase Dashboard -> SQL Editor -> paste -> Run.

-- ───────────────────────── 1. tables (id only, columns follow) ─────────────────────────
create table if not exists public."GoogleAccount"   (id text primary key default gen_random_uuid()::text);
create table if not exists public."Service"         (id text primary key default gen_random_uuid()::text);
create table if not exists public."Company"         (id text primary key default gen_random_uuid()::text);
create table if not exists public."Contact"         (id text primary key default gen_random_uuid()::text);
create table if not exists public."Deal"            (id text primary key default gen_random_uuid()::text);
create table if not exists public."DealService"     (id text primary key default gen_random_uuid()::text);
create table if not exists public."ClientProfile"   (id text primary key default gen_random_uuid()::text);
create table if not exists public."OnboardingTask"  (id text primary key default gen_random_uuid()::text);
create table if not exists public."CalendarEvent"   (id text primary key default gen_random_uuid()::text);
create table if not exists public."Activity"        (id text primary key default gen_random_uuid()::text);
create table if not exists public."TeamMember"      (id text primary key default gen_random_uuid()::text);
create table if not exists public."WorkCategory"    (id text primary key default gen_random_uuid()::text);
create table if not exists public."WorkTask"        (id text primary key default gen_random_uuid()::text);
create table if not exists public."TimeSegment"     (id text primary key default gen_random_uuid()::text);
create table if not exists public."CheckIn"         (id text primary key default gen_random_uuid()::text);
create table if not exists public."DayReview"       (id text primary key default gen_random_uuid()::text);

-- Prisma-era ids are cuid text; make sure the id default exists on tables Prisma created.
do $$
declare t text;
begin
  foreach t in array array['GoogleAccount','Service','Company','Contact','Deal','DealService','ClientProfile',
    'OnboardingTask','CalendarEvent','Activity','TeamMember','WorkCategory','WorkTask','TimeSegment','CheckIn','DayReview']
  loop
    execute format('alter table public.%I alter column id set default gen_random_uuid()::text', t);
  end loop;
end $$;

-- ───────────────────────── 2. Prisma timestamp -> timestamptz ─────────────────────────
do $$
declare r record;
begin
  for r in
    select table_name, column_name from information_schema.columns
    where table_schema = 'public' and data_type = 'timestamp without time zone'
      and table_name in ('GoogleAccount','Service','Company','Contact','Deal','DealService','ClientProfile',
        'OnboardingTask','CalendarEvent','Activity','TeamMember','WorkCategory','WorkTask','TimeSegment','CheckIn','DayReview')
  loop
    execute format('alter table public.%I alter column %I type timestamptz using %I at time zone ''UTC''',
      r.table_name, r.column_name, r.column_name);
  end loop;
end $$;

-- ───────────────────────── 3. columns ─────────────────────────
alter table public."GoogleAccount"
  add column if not exists "email"        text        not null default '',
  add column if not exists "accessToken"  text,
  add column if not exists "refreshToken" text,
  add column if not exists "expiresAt"    integer,
  add column if not exists "scope"        text,
  add column if not exists "createdAt"    timestamptz not null default now(),
  add column if not exists "updatedAt"    timestamptz not null default now();

alter table public."Service"
  add column if not exists "name"               text        not null default '',
  add column if not exists "slug"               text        not null default '',
  add column if not exists "description"        text,
  add column if not exists "defaultBillingType" text        not null default 'MONTHLY', -- MONTHLY | ONE_TIME | HYBRID
  add column if not exists "isActive"           boolean     not null default true,
  add column if not exists "onboardingSteps"    text[]      not null default '{}',
  add column if not exists "createdAt"          timestamptz not null default now(),
  add column if not exists "updatedAt"          timestamptz not null default now();

alter table public."Company"
  add column if not exists "name"              text             not null default '',
  add column if not exists "areaCity"          text,
  add column if not exists "website"           text,
  add column if not exists "gbpUrl"            text,
  add column if not exists "rating"            double precision,
  add column if not exists "reviewCount"       integer,
  add column if not exists "address"           text,
  add column if not exists "competitorName"    text,
  add column if not exists "keyword"           text,
  add column if not exists "qualificationTier" text             not null default 'GREEN', -- GREEN | YELLOW | ORANGE | GRAY
  add column if not exists "sheetSourceId"     text,
  add column if not exists "sheetTabName"      text,
  add column if not exists "sheetRowNumber"    integer,
  add column if not exists "createdAt"         timestamptz      not null default now(),
  add column if not exists "updatedAt"         timestamptz      not null default now();

alter table public."Contact"
  add column if not exists "companyId"        text        not null default '',
  add column if not exists "fullName"         text        not null default '',
  add column if not exists "role"             text,
  add column if not exists "phone"            text,
  add column if not exists "altPhone"         text,
  add column if not exists "phoneType"        text        not null default 'UNKNOWN', -- MOBILE_WHATSAPP | LANDLINE | FREEPHONE | UNKNOWN
  add column if not exists "whatsappVerified" boolean     not null default false,
  add column if not exists "email"            text,
  add column if not exists "createdAt"        timestamptz not null default now(),
  add column if not exists "updatedAt"        timestamptz not null default now();

alter table public."Deal"
  add column if not exists "companyId"      text             not null default '',
  add column if not exists "title"          text             not null default '',
  add column if not exists "stage"          text             not null default 'SHEET_LEAD', -- SHEET_LEAD | ATTEMPTING | CONNECTED | CALL_BOOKED | PROPOSAL | CLOSED_WON | CLOSED_LOST
  add column if not exists "customSetupFee" double precision not null default 0,
  add column if not exists "customMrr"      double precision not null default 0,
  add column if not exists "nextActionDate" timestamptz,
  add column if not exists "closedAt"       timestamptz,
  add column if not exists "createdAt"      timestamptz      not null default now(),
  add column if not exists "updatedAt"      timestamptz      not null default now();

alter table public."DealService"
  add column if not exists "dealId"     text             not null default '',
  add column if not exists "serviceId"  text             not null default '',
  add column if not exists "setupFee"   double precision not null default 0,
  add column if not exists "monthlyFee" double precision not null default 0;

alter table public."ClientProfile"
  add column if not exists "companyId"            text             not null default '',
  add column if not exists "status"               text             not null default 'ONBOARDING', -- ONBOARDING | SPRINT_60_DAY | TOP_3_ACHIEVED | UPSELL_READY | ACTIVE
  add column if not exists "startDate"            timestamptz      not null default now(),
  add column if not exists "targetTop3Date"       timestamptz,
  add column if not exists "aiReceptionistActive" boolean          not null default false,
  add column if not exists "monthlyRetainer"      double precision not null default 0,
  add column if not exists "createdAt"            timestamptz      not null default now(),
  add column if not exists "updatedAt"            timestamptz      not null default now();

alter table public."OnboardingTask"
  add column if not exists "clientProfileId" text        not null default '',
  add column if not exists "title"           text        not null default '',
  add column if not exists "serviceName"     text,
  add column if not exists "completed"       boolean     not null default false,
  add column if not exists "dueDate"         timestamptz,
  add column if not exists "createdAt"       timestamptz not null default now(),
  add column if not exists "updatedAt"       timestamptz not null default now();

alter table public."CalendarEvent"
  add column if not exists "companyId"     text,
  add column if not exists "googleEventId" text,
  add column if not exists "title"         text        not null default '',
  add column if not exists "eventType"     text        not null default 'DISCOVERY', -- DISCOVERY | ONBOARDING | FOLLOW_UP | AI_UPSELL
  add column if not exists "startAt"       timestamptz not null default now(),
  add column if not exists "endAt"         timestamptz not null default now(),
  add column if not exists "meetLink"      text,
  add column if not exists "createdAt"     timestamptz not null default now(),
  add column if not exists "updatedAt"     timestamptz not null default now();

alter table public."Activity"
  add column if not exists "companyId"  text        not null default '',
  add column if not exists "type"       text        not null default 'NOTE', -- COLD_CALL | WHATSAPP | EMAIL | MEETING | NOTE | STAGE_CHANGE
  add column if not exists "outcome"    text,                                -- NO_ANSWER | GATEKEEPER | CALLBACK | BOOKED | WON | LOST
  add column if not exists "notes"      text,
  add column if not exists "occurredAt" timestamptz not null default now();

alter table public."TeamMember"
  add column if not exists "name"      text        not null default '',
  add column if not exists "slug"      text        not null default '',
  add column if not exists "color"     text        not null default '#2F6F6B',
  add column if not exists "createdAt" timestamptz not null default now();

alter table public."WorkCategory"
  add column if not exists "name"      text        not null default '',
  add column if not exists "color"     text        not null default '#5B7DB1',
  add column if not exists "isWaste"   boolean     not null default false,
  add column if not exists "isActive"  boolean     not null default true,
  add column if not exists "sortOrder" integer     not null default 0,
  add column if not exists "createdAt" timestamptz not null default now();

alter table public."WorkTask"
  add column if not exists "dayKey"       text        not null default '',
  add column if not exists "memberId"     text        not null default '',
  add column if not exists "title"        text        not null default '',
  add column if not exists "notes"        text,
  add column if not exists "categoryId"   text,
  add column if not exists "priority"     text        not null default 'SHOULD', -- MUST | SHOULD | NICE
  add column if not exists "status"       text        not null default 'TODO',   -- TODO | DOING | DONE | BLOCKED | ROLLED_OVER | DROPPED
  add column if not exists "estimateMin"  integer,
  add column if not exists "companyId"    text,
  add column if not exists "rolledFromId" text,
  add column if not exists "slipReason"   text,
  add column if not exists "slipNote"     text,
  add column if not exists "sortOrder"    integer     not null default 0,
  add column if not exists "completedAt"  timestamptz,
  add column if not exists "createdAt"    timestamptz not null default now(),
  add column if not exists "updatedAt"    timestamptz not null default now();

alter table public."TimeSegment"
  add column if not exists "memberId"   text        not null default '',
  add column if not exists "taskId"     text,
  add column if not exists "categoryId" text,
  add column if not exists "dayKey"     text        not null default '',
  add column if not exists "startedAt"  timestamptz not null default now(),
  add column if not exists "endedAt"    timestamptz;                         -- null = timer is running

alter table public."CheckIn"
  add column if not exists "memberId"    text        not null default '',
  add column if not exists "taskId"      text,
  add column if not exists "categoryId"  text,
  add column if not exists "dayKey"      text        not null default '',
  add column if not exists "windowStart" timestamptz not null default now(),
  add column if not exists "windowEnd"   timestamptz not null default now(),
  add column if not exists "trackedSec"  integer     not null default 0,
  add column if not exists "text"        text        not null default '',
  add column if not exists "finished"    boolean     not null default false,
  add column if not exists "nextAction"  text,                                -- CONTINUE | SWITCH | NEW | STOP
  add column if not exists "createdAt"   timestamptz not null default now();

alter table public."DayReview"
  add column if not exists "memberId"   text        not null default '',
  add column if not exists "dayKey"     text        not null default '',
  add column if not exists "reflection" text,
  add column if not exists "closedAt"   timestamptz not null default now();

-- The placeholder defaults above only exist so ADD COLUMN works on tables that already have rows.
-- Drop them so a missing required value is an error, not a silent empty string.
do $$
declare r record;
begin
  for r in select * from (values
    ('GoogleAccount','email'),('Service','name'),('Service','slug'),('Company','name'),
    ('Contact','companyId'),('Contact','fullName'),('Deal','companyId'),('Deal','title'),
    ('DealService','dealId'),('DealService','serviceId'),('ClientProfile','companyId'),
    ('OnboardingTask','clientProfileId'),('OnboardingTask','title'),('CalendarEvent','title'),
    ('Activity','companyId'),('TeamMember','name'),('TeamMember','slug'),('WorkCategory','name'),
    ('WorkTask','dayKey'),('WorkTask','memberId'),('WorkTask','title'),
    ('TimeSegment','memberId'),('TimeSegment','dayKey'),('TimeSegment','startedAt'),
    ('CalendarEvent','startAt'),('CalendarEvent','endAt'),
    ('CheckIn','memberId'),('CheckIn','dayKey'),('CheckIn','windowStart'),('CheckIn','windowEnd'),
    ('CheckIn','trackedSec'),('CheckIn','text'),('DayReview','memberId'),('DayReview','dayKey')
  ) as t(tbl, col)
  loop
    execute format('alter table public.%I alter column %I drop default', r.tbl, r.col);
  end loop;
end $$;

-- Prisma filled "updatedAt" in app code, so on tables it created the column has no default.
-- ADD COLUMN IF NOT EXISTS above skips those, so set the default explicitly.
do $$
declare t text;
begin
  foreach t in array array['GoogleAccount','Service','Company','Contact','Deal','ClientProfile',
    'OnboardingTask','CalendarEvent','WorkTask']
  loop
    execute format('alter table public.%I alter column "updatedAt" set default now()', t);
  end loop;
end $$;

-- ───────────────────────── 4. foreign keys ─────────────────────────
do $$
declare r record;
begin
  for r in select * from (values
    ('Contact',        'Contact_companyId_fkey',         'companyId',       'Company',       'CASCADE'),
    ('Deal',           'Deal_companyId_fkey',            'companyId',       'Company',       'CASCADE'),
    ('DealService',    'DealService_dealId_fkey',        'dealId',          'Deal',          'CASCADE'),
    ('DealService',    'DealService_serviceId_fkey',     'serviceId',       'Service',       'RESTRICT'),
    ('ClientProfile',  'ClientProfile_companyId_fkey',   'companyId',       'Company',       'CASCADE'),
    ('OnboardingTask', 'OnboardingTask_clientProfileId_fkey','clientProfileId','ClientProfile','CASCADE'),
    ('CalendarEvent',  'CalendarEvent_companyId_fkey',   'companyId',       'Company',       'SET NULL'),
    ('Activity',       'Activity_companyId_fkey',        'companyId',       'Company',       'CASCADE'),
    ('WorkTask',       'WorkTask_memberId_fkey',         'memberId',        'TeamMember',    'CASCADE'),
    ('WorkTask',       'WorkTask_categoryId_fkey',       'categoryId',      'WorkCategory',  'SET NULL'),
    ('WorkTask',       'WorkTask_companyId_fkey',        'companyId',       'Company',       'SET NULL'),
    ('WorkTask',       'WorkTask_rolledFromId_fkey',     'rolledFromId',    'WorkTask',      'SET NULL'),
    ('TimeSegment',    'TimeSegment_memberId_fkey',      'memberId',        'TeamMember',    'CASCADE'),
    ('TimeSegment',    'TimeSegment_taskId_fkey',        'taskId',          'WorkTask',      'SET NULL'),
    ('TimeSegment',    'TimeSegment_categoryId_fkey',    'categoryId',      'WorkCategory',  'SET NULL'),
    ('CheckIn',        'CheckIn_memberId_fkey',          'memberId',        'TeamMember',    'CASCADE'),
    ('CheckIn',        'CheckIn_taskId_fkey',            'taskId',          'WorkTask',      'SET NULL'),
    ('CheckIn',        'CheckIn_categoryId_fkey',        'categoryId',      'WorkCategory',  'SET NULL'),
    ('DayReview',      'DayReview_memberId_fkey',        'memberId',        'TeamMember',    'CASCADE')
  ) as t(tbl, cname, col, ref, act)
  loop
    if not exists (
      select 1 from pg_constraint
      where conname = r.cname and conrelid = format('public.%I', r.tbl)::regclass
    ) then
      execute format(
        'alter table public.%I add constraint %I foreign key (%I) references public.%I(id) on update cascade on delete %s',
        r.tbl, r.cname, r.col, r.ref, r.act);
    end if;
  end loop;
end $$;

-- ───────────────────────── 5. indexes (names match Prisma's) ─────────────────────────
create unique index if not exists "GoogleAccount_email_key"        on public."GoogleAccount"("email");
create unique index if not exists "Service_name_key"               on public."Service"("name");
create unique index if not exists "Service_slug_key"               on public."Service"("slug");
create unique index if not exists "CalendarEvent_googleEventId_key" on public."CalendarEvent"("googleEventId");
create unique index if not exists "TeamMember_name_key"            on public."TeamMember"("name");
create unique index if not exists "TeamMember_slug_key"            on public."TeamMember"("slug");
create unique index if not exists "WorkCategory_name_key"          on public."WorkCategory"("name");
create unique index if not exists "DealService_dealId_serviceId_key" on public."DealService"("dealId","serviceId");
create unique index if not exists "ClientProfile_companyId_key"    on public."ClientProfile"("companyId");
create unique index if not exists "DayReview_memberId_dayKey_key"  on public."DayReview"("memberId","dayKey");

create index if not exists "Company_areaCity_idx"                  on public."Company"("areaCity");
create index if not exists "Company_sheetSourceId_sheetTabName_sheetRowNumber_idx"
  on public."Company"("sheetSourceId","sheetTabName","sheetRowNumber");
create index if not exists "Contact_phone_idx"                     on public."Contact"("phone");
create index if not exists "WorkTask_dayKey_memberId_idx"          on public."WorkTask"("dayKey","memberId");
create index if not exists "WorkTask_memberId_status_idx"          on public."WorkTask"("memberId","status");
create index if not exists "TimeSegment_memberId_endedAt_idx"      on public."TimeSegment"("memberId","endedAt");
create index if not exists "TimeSegment_dayKey_memberId_idx"       on public."TimeSegment"("dayKey","memberId");
create index if not exists "CheckIn_memberId_dayKey_idx"           on public."CheckIn"("memberId","dayKey");
-- new: indexes on foreign keys the app joins / filters by
create index if not exists "Contact_companyId_idx"                 on public."Contact"("companyId");
create index if not exists "Deal_companyId_idx"                    on public."Deal"("companyId");
create index if not exists "Activity_companyId_occurredAt_idx"     on public."Activity"("companyId","occurredAt" desc);
create index if not exists "OnboardingTask_clientProfileId_idx"    on public."OnboardingTask"("clientProfileId");
create index if not exists "TimeSegment_taskId_idx"                on public."TimeSegment"("taskId");

-- ───────────────────────── 6. updatedAt maintained by the database ─────────────────────────
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new."updatedAt" = now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['GoogleAccount','Service','Company','Contact','Deal','ClientProfile',
    'OnboardingTask','CalendarEvent','WorkTask']
  loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end $$;

-- ───────────────────────── 7. atomic helpers (supabase-js has no multi-statement transactions) ─────────────────────────
create or replace function public.work_stop(p_member text, p_now timestamptz)
returns void language plpgsql as $$
begin
  update public."TimeSegment" set "endedAt" = p_now where "memberId" = p_member and "endedAt" is null;
  update public."WorkTask" set status = 'TODO' where "memberId" = p_member and status = 'DOING';
end $$;

create or replace function public.work_start(p_member text, p_task text, p_now timestamptz, p_day_key text)
returns void language plpgsql as $$
declare v_cat text;
begin
  perform public.work_stop(p_member, p_now);
  update public."WorkTask" set status = 'DOING', "completedAt" = null
    where id = p_task and "memberId" = p_member
    returning "categoryId" into v_cat;
  if not found then
    raise exception 'Task not found';
  end if;
  insert into public."TimeSegment"("memberId","taskId","categoryId","dayKey","startedAt")
    values (p_member, p_task, v_cat, p_day_key, p_now);
end $$;

-- Creates company + contact + deal for every lead in the array, all or nothing.
create or replace function public.crm_create_leads(p_leads jsonb)
returns integer language plpgsql as $$
declare e jsonb; v_company text; n integer := 0;
begin
  for e in select * from jsonb_array_elements(p_leads) loop
    insert into public."Company"("name","areaCity","website","competitorName","keyword","sheetSourceId","sheetTabName","sheetRowNumber")
      values (e->>'name', e->>'areaCity', e->>'website', e->>'competitorName', e->>'keyword',
              e->>'sheetSourceId', e->>'sheetTabName', (e->>'sheetRowNumber')::integer)
      returning id into v_company;
    insert into public."Contact"("companyId","fullName","phone","phoneType")
      values (v_company, e->>'ownerName', e->>'phone', e->>'phoneType');
    insert into public."Deal"("companyId","title","stage","customMrr","customSetupFee")
      values (v_company, e->>'title', e->>'stage', (e->>'customMrr')::double precision, (e->>'customSetupFee')::double precision);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Keeps sheet row numbers current for companies we already have. p_rows = [{"id": "...", "sheetRowNumber": 12}, ...]
create or replace function public.crm_update_sheet_rows(p_rows jsonb)
returns void language sql as $$
  update public."Company" c set "sheetRowNumber" = r."sheetRowNumber"
  from jsonb_to_recordset(p_rows) as r(id text, "sheetRowNumber" integer)
  where c.id = r.id and c."sheetRowNumber" is distinct from r."sheetRowNumber";
$$;

-- Winning a deal -> onboarding client + its checklist. Returns the new profile id, or null if one already existed.
create or replace function public.crm_create_client(
  p_company text, p_mrr double precision, p_target timestamptz, p_service_name text, p_steps text[]
) returns text language plpgsql as $$
declare v_id text;
begin
  insert into public."ClientProfile"("companyId","monthlyRetainer","status","targetTop3Date")
    values (p_company, p_mrr, 'ONBOARDING', p_target)
    on conflict ("companyId") do nothing
    returning id into v_id;
  if v_id is not null then
    insert into public."OnboardingTask"("clientProfileId","title","serviceName","createdAt")
      select v_id, s.step, p_service_name, now() + (s.ord * interval '1 millisecond')
      from unnest(p_steps) with ordinality as s(step, ord);
  end if;
  return v_id;
end $$;

-- ───────────────────────── 8. lock the data down ─────────────────────────
-- RLS on with no policies = the public/anon (publishable) key can see and change nothing.
-- The Next.js server uses the secret (service_role) key, which bypasses RLS.
do $$
declare t text;
begin
  foreach t in array array['GoogleAccount','Service','Company','Contact','Deal','DealService','ClientProfile',
    'OnboardingTask','CalendarEvent','Activity','TeamMember','WorkCategory','WorkTask','TimeSegment','CheckIn','DayReview']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

revoke execute on function public.work_stop(text, timestamptz)                         from public, anon, authenticated;
revoke execute on function public.work_start(text, text, timestamptz, text)            from public, anon, authenticated;
revoke execute on function public.crm_create_leads(jsonb)                              from public, anon, authenticated;
revoke execute on function public.crm_update_sheet_rows(jsonb)                         from public, anon, authenticated;
revoke execute on function public.crm_create_client(text, double precision, timestamptz, text, text[]) from public, anon, authenticated;
revoke execute on function public.set_updated_at()                                     from public, anon, authenticated;
grant  execute on function public.work_stop(text, timestamptz)                         to service_role;
grant  execute on function public.work_start(text, text, timestamptz, text)            to service_role;
grant  execute on function public.crm_create_leads(jsonb)                              to service_role;
grant  execute on function public.crm_update_sheet_rows(jsonb)                         to service_role;
grant  execute on function public.crm_create_client(text, double precision, timestamptz, text, text[]) to service_role;

-- ───────────────────────── 9. core data (was prisma/seed.ts and the /api/work auto-seed) ─────────────────────────
insert into public."Service"("name","slug","description","defaultBillingType","isActive","onboardingSteps") values
  ('Local SEO, AEO & GEO', 'local-seo-aeo-geo',
   '60-day sprint to rank local businesses in Google Top 3 + AI Answer Engines.', 'HYBRID', true,
   array['Kickoff call booked on Google Calendar','Google Business Profile (GBP) Manager access granted',
         'Website CMS & Analytics access granted','Target keywords & service areas locked',
         'Baseline rank snapshot recorded (Day 1 of 60)']),
  ('AI Automation — AI Receptionist', 'ai-receptionist',
   '24/7 AI voice & call handling receptionist upsold once client hits Top 3.', 'MONTHLY', true,
   array['Call forwarding & dedicated number configured','Business hours, FAQs & pricing rules loaded',
         'Google Calendar booking rules connected','Test call QA passed & live handoff'])
on conflict do nothing;

insert into public."TeamMember"("name","slug","color") values
  ('Antonio','antonio','#2F6F6B'), ('Arhan','arhan','#C08A3E')
on conflict do nothing;

insert into public."WorkCategory"("name","color","sortOrder","isWaste") values
  ('Cold calling',           '#5B7DB1', 0, false),
  ('Local SEO work',         '#6B8E4E', 1, false),
  ('Content / GEO',          '#7A5C9E', 2, false),
  ('Client delivery',        '#3F8F9B', 3, false),
  ('Meetings & calls',       '#D17A9B', 4, false),
  ('Admin & ops',            '#8C7B6B', 5, false),
  ('Research & learning',    '#A8873C', 6, false),
  ('Distracted / unplanned', '#B4412F', 7, true)
on conflict do nothing;

-- Make PostgREST pick up the new tables / functions immediately.
notify pgrst, 'reload schema';
