-- Enum types
create type event_direction as enum ('inflow', 'outflow');
create type event_recurrence as enum ('one_off', 'weekly', 'fortnightly', 'monthly', 'yearly');

-- Updated at trigger function
create or replace function handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- New user trigger function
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

-- Profiles table
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  safety_threshold_cents integer not null default 50000,
  currency text not null default 'EUR' check (currency in ('EUR')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table profiles enable row level security;

create policy "users read own profile" on profiles
  for select using (auth.uid() = id);

create policy "users update own profile" on profiles
  for update using (auth.uid() = id);

create trigger profiles_updated_at before update on profiles
  for each row execute function handle_updated_at();

-- Accounts table
create table accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  current_balance_cents integer not null default 0,
  is_primary boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_accounts_user on accounts(user_id);

alter table accounts enable row level security;

create policy "users manage own accounts" on accounts
  for all using (auth.uid() = user_id);

create trigger accounts_updated_at before update on accounts
  for each row execute function handle_updated_at();

-- Events table
create table events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete cascade,
  name text not null,
  direction event_direction not null,
  amount_cents integer not null check (amount_cents > 0),
  first_occurs_on date not null,
  recurrence event_recurrence not null default 'one_off',
  recurrence_end_on date,
  is_active boolean not null default true,
  notes text,
  imported_from_csv_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_events_user on events(user_id);
create index idx_events_account on events(account_id);
create index idx_events_first_occurs on events(first_occurs_on);

alter table events enable row level security;

create policy "users manage own events" on events
  for all using (auth.uid() = user_id);

create trigger events_updated_at before update on events
  for each row execute function handle_updated_at();

-- Projections table
create table projections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete cascade,
  generated_at timestamptz not null default now(),
  horizon_days integer not null default 90,
  daily_balances jsonb not null,
  shortfall_dates jsonb not null default '[]',
  lowest_balance_cents integer,
  lowest_balance_date date,
  created_at timestamptz not null default now()
);

create index idx_projections_user_generated on projections(user_id, generated_at desc);

alter table projections enable row level security;

create policy "users read own projections" on projections
  for select using (auth.uid() = user_id);

-- Advisory outputs table
create table advisory_outputs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  generated_at timestamptz not null default now(),
  generated_for_date date not null,
  projection_id uuid references projections(id),
  summary_text text not null,
  suggestions jsonb not null default '[]',
  llm_model text not null,
  llm_input_tokens integer,
  llm_output_tokens integer,
  created_at timestamptz not null default now()
);

create unique index idx_advisory_user_date on advisory_outputs(user_id, generated_for_date);
create index idx_advisory_user_generated on advisory_outputs(user_id, generated_at desc);

alter table advisory_outputs enable row level security;

create policy "users read own advisory" on advisory_outputs
  for select using (auth.uid() = user_id);

-- Imports table
create table imports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete cascade,
  filename text not null,
  bank_format text not null,
  status text not null default 'pending' check (status in ('pending', 'processed', 'failed')),
  rows_total integer,
  rows_imported integer,
  rows_skipped_duplicate integer,
  rows_failed integer,
  error_message text,
  raw_file_storage_path text,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create index idx_imports_user on imports(user_id);

alter table imports enable row level security;

create policy "users manage own imports" on imports
  for all using (auth.uid() = user_id);

-- Trigger to create profile and account on signup
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();
