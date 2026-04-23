# Runway — Data Model

## Principles

- Multi-tenant pattern from day one, even though v1 is solo. Every table has
  `user_id` and RLS enforces scoping. Future migration to household/multi-user is
  then trivial.
- Supabase Auth handles authentication. The `auth.users` table is Supabase's; we
  add a `profiles` table for app-specific user data.
- Every table has `id`, `created_at`, `updated_at`. Timestamps via trigger.
- Monetary amounts stored as integers in cents (no floating-point money). EUR only
  in v1.
- Dates stored as `date` when the time of day doesn't matter (most events). Stored
  as `timestamptz` when it does (audit timestamps).

## Tables

### `profiles`

App-specific user data, linked to Supabase Auth.

```sql
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  safety_threshold_cents integer not null default 50000, -- €500 default
  currency text not null default 'EUR' check (currency in ('EUR')), -- v1 locked
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table profiles enable row level security;

create policy "users read own profile" on profiles
  for select using (auth.uid() = id);

create policy "users update own profile" on profiles
  for update using (auth.uid() = id);

-- Insert policy: handled by trigger on auth.users signup
```

### `accounts`

One row per user in v1. Concept exists so extension is easy.

```sql
create table accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,                              -- "Main"
  current_balance_cents integer not null default 0,
  is_primary boolean not null default true,        -- v1: exactly one primary per user
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_accounts_user on accounts(user_id);

alter table accounts enable row level security;

create policy "users manage own accounts" on accounts
  for all using (auth.uid() = user_id);
```

### `events`

Scheduled income and outgoing events. A single table for both, distinguished by
`direction`.

```sql
create type event_direction as enum ('inflow', 'outflow');
create type event_recurrence as enum ('one_off', 'weekly', 'fortnightly', 'monthly', 'yearly');

create table events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete cascade,

  name text not null,                              -- "Rent", "Salary", "Netflix"
  direction event_direction not null,              -- inflow or outflow
  amount_cents integer not null check (amount_cents > 0), -- always positive, direction gives sign

  -- Scheduling
  first_occurs_on date not null,                   -- start date (or only date for one-off)
  recurrence event_recurrence not null default 'one_off',
  recurrence_end_on date,                          -- null = indefinite, only meaningful for recurring

  -- Status
  is_active boolean not null default true,
  notes text,

  -- Import tracking
  imported_from_csv_id uuid references imports(id), -- null if entered manually

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_events_user on events(user_id);
create index idx_events_account on events(account_id);
create index idx_events_first_occurs on events(first_occurs_on);

alter table events enable row level security;

create policy "users manage own events" on events
  for all using (auth.uid() = user_id);
```

**Design note on recurrence**: rather than a cron-style expression, use a simple enum
for common recurrence types. Covers 95% of real-world cases (weekly, fortnightly,
monthly, yearly). For anything exotic (every 3 weeks, last Friday of the month), the
user creates multiple one-off events. Simplicity wins for a personal app.

### `event_occurrences` (optional, v1.5)

Materialised view of expanded recurring events. Can skip in v1 — expand recurring
events in memory within the projection engine. Introduce this table if performance
becomes an issue (it won't, for one user).

Included here for completeness:

```sql
create table event_occurrences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid not null references events(id) on delete cascade,

  occurs_on date not null,
  amount_cents integer not null,
  direction event_direction not null,

  -- User can override specific occurrences
  is_modified boolean not null default false,
  override_amount_cents integer,                  -- null unless modified
  override_occurs_on date,                        -- null unless modified
  is_skipped boolean not null default false,

  created_at timestamptz not null default now()
);

create unique index idx_occurrence_unique on event_occurrences(event_id, occurs_on);
create index idx_occurrences_user_date on event_occurrences(user_id, occurs_on);

alter table event_occurrences enable row level security;

create policy "users manage own occurrences" on event_occurrences
  for all using (auth.uid() = user_id);
```

**Decision**: skip this table in v1. Expand recurring events in the projection engine
on the fly. Add the table in v1.5 only if users want to modify individual occurrences
(skip a single month's Netflix, shift a single rent payment).

### `projections`

Cached projection results. Regenerated daily or when events change.

```sql
create table projections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete cascade,

  generated_at timestamptz not null default now(),
  horizon_days integer not null default 90,

  -- Serialised projection data
  daily_balances jsonb not null,                  -- [{ date, end_of_day_balance_cents, events: [...] }]
  shortfall_dates jsonb not null default '[]',    -- [{ date, balance_cents, shortfall_cents }]
  lowest_balance_cents integer,
  lowest_balance_date date,

  created_at timestamptz not null default now()
);

create index idx_projections_user_generated on projections(user_id, generated_at desc);

alter table projections enable row level security;

create policy "users read own projections" on projections
  for select using (auth.uid() = user_id);

-- Writes via service role from backend only (no user policy for insert/update)
```

**Note**: projections can be regenerated on demand. We don't *need* to cache them,
but caching avoids recomputing on every dashboard load.

### `advisory_outputs`

Generated advisory text, cached per user per day.

```sql
create table advisory_outputs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,

  generated_at timestamptz not null default now(),
  generated_for_date date not null,               -- the date the advice is "as of"

  projection_id uuid references projections(id),  -- which projection this was based on
  summary_text text not null,                     -- LLM-generated summary
  suggestions jsonb not null default '[]',        -- [{ type, description }]

  llm_model text not null,                        -- "claude-sonnet-4-20250514" etc.
  llm_input_tokens integer,
  llm_output_tokens integer,

  created_at timestamptz not null default now()
);

create unique index idx_advisory_user_date on advisory_outputs(user_id, generated_for_date);
create index idx_advisory_user_generated on advisory_outputs(user_id, generated_at desc);

alter table advisory_outputs enable row level security;

create policy "users read own advisory" on advisory_outputs
  for select using (auth.uid() = user_id);

-- Writes via service role from backend only
```

### `imports`

CSV import history for auditability.

```sql
create table imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete cascade,

  filename text not null,
  bank_format text not null,                      -- "revolut" | "boi" | "aib" | etc.
  status text not null default 'pending',         -- pending | processed | failed

  rows_total integer,
  rows_imported integer,
  rows_skipped_duplicate integer,
  rows_failed integer,

  error_message text,
  raw_file_storage_path text,                     -- Supabase Storage path

  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create index idx_imports_user on imports(user_id);

alter table imports enable row level security;

create policy "users manage own imports" on imports
  for all using (auth.uid() = user_id);
```

## Supabase setup additions

### Trigger: create profile on signup

When a user signs up via Supabase Auth, create a corresponding `profiles` row and a
default `accounts` row.

```sql
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)));

  insert into public.accounts (user_id, name, is_primary)
  values (new.id, 'Main', true);

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();
```

### Trigger: update `updated_at`

```sql
create or replace function handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Apply to every table with updated_at:
create trigger profiles_updated_at before update on profiles
  for each row execute function handle_updated_at();
create trigger accounts_updated_at before update on accounts
  for each row execute function handle_updated_at();
create trigger events_updated_at before update on events
  for each row execute function handle_updated_at();
```

## Migration strategy

All schema changes go through migration files in `supabase/migrations/`, numbered.

### Migration 001 — Initial schema
- Create `profiles`, `accounts`, `events`, `projections`, `advisory_outputs`, `imports`
- Create enum types
- Enable RLS on all tables
- Create RLS policies
- Create triggers (new user, updated_at)
- Skip `event_occurrences` in v1

### Future migrations
- 002: (if needed) add `event_occurrences` table if users want per-occurrence overrides
- 003: (if ever) household mode — change `user_id` columns to `household_id`, add `household_members` junction table
- 004: (if ever) multi-currency — add `currency` columns, FX rate caching

## Reference queries

Queries the app will frequently run. Document these so Claude Code writes them
correctly the first time.

### Get everything needed to build a projection for one user

```sql
-- Profile + primary account
select p.*, a.id as account_id, a.current_balance_cents
from profiles p
join accounts a on a.user_id = p.id and a.is_primary = true
where p.id = auth.uid();

-- Active events in the next N days
select e.*
from events e
where e.user_id = auth.uid()
  and e.is_active = true
  and (
    e.recurrence = 'one_off' and e.first_occurs_on between current_date and current_date + 90
    or
    e.recurrence <> 'one_off' and (e.recurrence_end_on is null or e.recurrence_end_on >= current_date)
  )
order by e.first_occurs_on;
```

### Get latest projection for dashboard display

```sql
select *
from projections
where user_id = auth.uid()
order by generated_at desc
limit 1;
```

### Get latest advisory output

```sql
select *
from advisory_outputs
where user_id = auth.uid()
order by generated_at desc
limit 1;
```

## Seed data for development

For dev and testing, a simple SQL script to populate a test user with realistic data:

```sql
-- Assumes a user exists with a known UUID (the dev user)
-- Account is created by the signup trigger

-- Income: monthly salary
insert into events (user_id, account_id, name, direction, amount_cents, first_occurs_on, recurrence)
values (
  '{user_id}',
  (select id from accounts where user_id = '{user_id}' and is_primary),
  'Salary',
  'inflow',
  350000, -- €3,500
  date_trunc('month', current_date)::date + 27, -- 28th of this month
  'monthly'
);

-- Outgoings: rent, utilities, subscriptions, one-off bills
insert into events (user_id, account_id, name, direction, amount_cents, first_occurs_on, recurrence)
values
  ('{user_id}', (select id from accounts where user_id = '{user_id}' and is_primary),
   'Rent', 'outflow', 150000, date_trunc('month', current_date)::date + 1, 'monthly'),
  ('{user_id}', (select id from accounts where user_id = '{user_id}' and is_primary),
   'Electricity', 'outflow', 12000, current_date + 10, 'monthly'),
  ('{user_id}', (select id from accounts where user_id = '{user_id}' and is_primary),
   'Netflix', 'outflow', 1599, current_date + 5, 'monthly'),
  ('{user_id}', (select id from accounts where user_id = '{user_id}' and is_primary),
   'Car insurance', 'outflow', 45000, current_date + 12, 'yearly');

-- Set current balance
update accounts
set current_balance_cents = 120000 -- €1,200
where user_id = '{user_id}' and is_primary;
```

With this seed data, the projection should show a shortfall somewhere — giving the
advisory generator something meaningful to produce on first run.
