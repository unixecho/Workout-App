-- 0019 — the coach: goals it reminds you of, what it learns about your
-- training, fuel (water, protein, creatine…), and where to send a nudge.
-- Safe to run more than once. Run after 0018.

-- ------------------------------------------------- what the coach knows
alter table public.profiles
  add column if not exists why text,                                  -- "I want to…" in the person's own words
  add column if not exists coach_tone text not null default 'coach',  -- how hard it nags
  add column if not exists timezone text,
  add column if not exists quiet_start smallint not null default 22,  -- hours, local time
  add column if not exists quiet_end smallint not null default 8,
  add column if not exists gear text[] not null default '{}';         -- what is in the home gym

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_coach') then
    alter table public.profiles add constraint profiles_coach check (
      (why is null or char_length(why) <= 160)
      and coach_tone in ('gentle', 'coach', 'relentless')
      and (timezone is null or char_length(timezone) <= 64)
      and quiet_start between 0 and 23 and quiet_end between 0 and 23
      and gear <@ array['dumbbells','barbell','bench','pullup_bar','kettlebell','bands','cable']::text[]);
  end if;
end $$;
grant update (why, coach_tone, timezone, quiet_start, quiet_end, gear) on public.profiles to authenticated;

alter table public.notification_prefs
  add column if not exists fuel_enabled boolean not null default true,
  add column if not exists nudges_enabled boolean not null default true;

-- One day can be trained somewhere else than usual (gym in the week, home on
-- Friday). Null = the profile's usual place.
alter table public.plan_days add column if not exists equipment public.equipment_enum;

-- 1 too easy · 2 just right · 3 too hard. Drives the next weight suggestion.
alter table public.workout_logs add column if not exists effort smallint;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'workout_logs_effort') then
    alter table public.workout_logs add constraint workout_logs_effort check (effort is null or effort between 1 and 3);
  end if;
end $$;

-- Learned taste: swapped away = down, picked by hand = up. The plan generator
-- reads it; at -2 or lower an exercise is no longer chosen.
create table if not exists public.exercise_prefs (
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  score smallint not null default 0 check (score between -5 and 5),
  updated_at timestamptz not null default now(),
  primary key (user_id, exercise_id)
);
alter table public.exercise_prefs enable row level security;
drop policy if exists "own exercise prefs" on public.exercise_prefs;
create policy "own exercise prefs" on public.exercise_prefs for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.exercise_prefs to authenticated;

-- ---------------------------------------------------------------- fuel
create table if not exists public.fuel_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  kind text not null check (kind in ('water','protein','whey','creatine','aminos','calories','vitamins','custom')),
  name text check (name is null or char_length(name) between 1 and 40),   -- only custom items carry a name
  unit text not null check (unit in ('ml','g','scoop','kcal','pill','x')),
  daily_target numeric not null check (daily_target > 0 and daily_target <= 20000),
  step numeric not null check (step > 0 and step <= 5000),
  remind_hours smallint[] not null default '{}' check (cardinality(remind_hours) <= 12 and remind_hours <@ array[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23]::smallint[]),
  sort smallint not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  check ((kind = 'custom') = (name is not null))
);
create index if not exists fuel_items_user_idx on public.fuel_items (user_id) where not archived;
create unique index if not exists fuel_items_one_kind on public.fuel_items (user_id, kind) where not archived and kind <> 'custom';

create table if not exists public.fuel_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  item_id uuid not null references public.fuel_items(id) on delete cascade,
  amount numeric not null check (amount > 0 and amount <= 5000),
  local_date date not null,
  logged_at timestamptz not null default now()
);
create index if not exists fuel_logs_day_idx on public.fuel_logs (user_id, local_date);
create index if not exists fuel_logs_item_idx on public.fuel_logs (item_id);

alter table public.fuel_items enable row level security;
alter table public.fuel_logs enable row level security;
drop policy if exists "own fuel items" on public.fuel_items;
create policy "own fuel items" on public.fuel_items for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own fuel logs" on public.fuel_logs;
create policy "own fuel logs" on public.fuel_logs for all
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.fuel_items i where i.id = item_id and i.user_id = (select auth.uid())));
grant select, insert, update, delete on public.fuel_items, public.fuel_logs to authenticated;

-- A person cannot fill the database from the browser: 30 items, 200 entries a day.
create or replace function public.cap_fuel()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'fuel_items' then
    if (select count(*) from public.fuel_items where user_id = new.user_id) >= 30 then
      raise exception 'too many items' using errcode = '23514';
    end if;
  elsif (select count(*) from public.fuel_logs where user_id = new.user_id and logged_at > now() - interval '1 day') >= 200 then
    raise exception 'too many entries' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.cap_fuel() from public, anon, authenticated;
drop trigger if exists fuel_items_cap on public.fuel_items;
create trigger fuel_items_cap before insert on public.fuel_items for each row execute function public.cap_fuel();
drop trigger if exists fuel_logs_cap on public.fuel_logs;
create trigger fuel_logs_cap before insert on public.fuel_logs for each row execute function public.cap_fuel();

-- --------------------------------------------------------- notifications
-- Server only: no policy and no grant to the browser roles on purpose.
create table if not exists public.push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  locale text not null default 'he' check (locale in ('he', 'en')),
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;

-- One row per nudge sent, so a retried or overlapping job never repeats one.
create table if not exists public.nudge_log (
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  local_date date not null,
  key text not null check (char_length(key) <= 80),
  sent_at timestamptz not null default now(),
  primary key (user_id, local_date, key)
);
alter table public.nudge_log enable row level security;

grant all on public.exercise_prefs, public.fuel_items, public.fuel_logs, public.push_subscriptions, public.nudge_log to service_role;
revoke all on public.push_subscriptions, public.nudge_log from anon, authenticated;
