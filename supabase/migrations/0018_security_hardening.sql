-- 0018 — security hardening. Safe to run more than once.
--
-- Deploy the matching app code first, then run this. (The code works against
-- the old schema too; the old code would not work against this one.)
--
-- What it closes, each reproduced against a local copy before the fix:
--   1. anyone could create a friendship with anyone, without consent
--   2. the sender of a friend request could accept it themselves
--   3. streaks, badges and "completed" workouts could be forged
--   4. every account could be listed by searching "%"
--   5. the browser roles held every privilege on every table and function
--   6. no value on any row had a sane bound
-- Rule from here on: a NEW table or function is private until this file's
-- pattern grants it (see scripts/check-security.mjs, which fails otherwise).

-- ---------------------------------------------------------------- 0. helpers

-- True for "continue without an account" sessions (Supabase anonymous auth).
create or replace function public.is_guest()
returns boolean
language sql stable
set search_path = ''
as $$ select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) $$;

-- Shared counter for rate limits: serverless instances have no shared memory,
-- Postgres does. One atomic upsert, so parallel requests cannot slip past.
create table if not exists public.rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  count integer not null default 0
);
alter table public.rate_limits enable row level security;

create or replace function public.check_rate_limit(p_key text, p_max integer, p_window_seconds integer)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare v_count integer;
begin
  insert into public.rate_limits as r (key, window_start, count) values (p_key, now(), 1)
  on conflict (key) do update set
    count = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.count + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning r.count into v_count;
  return v_count <= p_max;
end $$;

-- ------------------------------------------------------- 1. blocks & reports
-- Required by both app stores for any app where people see each other's names.
create table if not exists public.user_blocks (
  blocker_id uuid not null references public.profiles(user_id) on delete cascade,
  blocked_id uuid not null references public.profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id);
alter table public.user_blocks enable row level security;
drop policy if exists "own blocks" on public.user_blocks;
create policy "own blocks" on public.user_blocks for select using (blocker_id = (select auth.uid()));

create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles(user_id) on delete set null,
  reported_id uuid not null references public.profiles(user_id) on delete cascade,
  reason text not null check (reason in ('name', 'harassment', 'spam', 'other')),
  created_at timestamptz not null default now()
);
alter table public.user_reports enable row level security; -- no policy: server only

create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  -- Only answers about the caller's own relationships, never about two others.
  select (auth.uid() is null or auth.uid() in (a, b)) and exists (
    select 1 from public.user_blocks u
    where (u.blocker_id = a and u.blocked_id = b) or (u.blocker_id = b and u.blocked_id = a)
  )
$$;

-- ------------------------------------------------------------ 2. privileges
-- Start from nothing, then grant exactly what the app's own screens use.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

grant select on public.exercises, public.badges to anon, authenticated;

grant select on public.profiles to authenticated;
grant update (handle, display_name, avatar_url, age, height_cm, weight_kg, unit_pref, goal,
              target_weight_kg, days_per_week, weekday_availability, equipment, limitations,
              activity_visibility) on public.profiles to authenticated;
grant select, insert, update, delete on public.plans, public.plan_days, public.session_exercises,
              public.exercise_logs to authenticated;
grant select, insert, update on public.workout_logs to authenticated;
grant select, insert, delete on public.weigh_ins to authenticated;
grant select, update on public.notification_prefs to authenticated;
grant select on public.streaks, public.user_badges, public.activity_events, public.feed_entries,
              public.user_blocks to authenticated;
grant select, insert, delete on public.friend_requests, public.fist_bumps to authenticated;
grant select, delete on public.friendships to authenticated;

grant execute on function public.is_guest() to authenticated;
grant execute on function public.is_blocked_between(uuid, uuid) to authenticated;
grant execute on function public.can_view_event(uuid) to authenticated;
grant execute on function public.friend_cards() to authenticated;
grant execute on function public.is_handle_available(text) to authenticated;
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- -------------------------------------------------------------- 3. policies
-- Written once per action. Streaks and badges are read-only to their owner:
-- the server computes them from the workout log.
drop policy if exists "own profile" on public.profiles;
drop policy if exists "read own profile" on public.profiles;
drop policy if exists "update own profile" on public.profiles;
create policy "read own profile" on public.profiles for select using (user_id = (select auth.uid()));
create policy "update own profile" on public.profiles for update
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "own streak" on public.streaks;
drop policy if exists "read own streak" on public.streaks;
create policy "read own streak" on public.streaks for select using (user_id = (select auth.uid()));

drop policy if exists "own badge progress" on public.user_badges;
drop policy if exists "read own badges" on public.user_badges;
create policy "read own badges" on public.user_badges for select using (user_id = (select auth.uid()));

-- A workout can be started, logged and abandoned by its owner; only the server
-- marks one complete, and a finished one is history: it cannot be edited.
drop policy if exists "own workout logs" on public.workout_logs;
drop policy if exists "read own workout logs" on public.workout_logs;
drop policy if exists "start own workout" on public.workout_logs;
drop policy if exists "edit own open workout" on public.workout_logs;
create policy "read own workout logs" on public.workout_logs for select using (user_id = (select auth.uid()));
create policy "start own workout" on public.workout_logs for insert
  with check (user_id = (select auth.uid()) and status = 'in_progress' and completed_at is null
    and (plan_day_id is null or exists (
      select 1 from public.plan_days d join public.plans p on p.id = d.plan_id
      where d.id = plan_day_id and p.user_id = (select auth.uid()))));
create policy "edit own open workout" on public.workout_logs for update
  using (user_id = (select auth.uid()) and status <> 'complete')
  with check (user_id = (select auth.uid()) and status <> 'complete');

drop policy if exists "own exercise logs" on public.exercise_logs;
drop policy if exists "read own exercise logs" on public.exercise_logs;
drop policy if exists "write own open exercise logs" on public.exercise_logs;
drop policy if exists "edit own open exercise logs" on public.exercise_logs;
drop policy if exists "undo own open exercise logs" on public.exercise_logs;
create policy "read own exercise logs" on public.exercise_logs for select
  using (exists (select 1 from public.workout_logs w where w.id = workout_log_id and w.user_id = (select auth.uid())));
create policy "write own open exercise logs" on public.exercise_logs for insert
  with check (exists (select 1 from public.workout_logs w where w.id = workout_log_id and w.user_id = (select auth.uid()) and w.status <> 'complete'));
create policy "edit own open exercise logs" on public.exercise_logs for update
  using (exists (select 1 from public.workout_logs w where w.id = workout_log_id and w.user_id = (select auth.uid()) and w.status <> 'complete'))
  with check (exists (select 1 from public.workout_logs w where w.id = workout_log_id and w.user_id = (select auth.uid()) and w.status <> 'complete'));
create policy "undo own open exercise logs" on public.exercise_logs for delete
  using (exists (select 1 from public.workout_logs w where w.id = workout_log_id and w.user_id = (select auth.uid()) and w.status <> 'complete'));

-- Friendships exist only because the addressee said yes: the server writes them.
drop policy if exists "parties create friendship" on public.friendships;
drop policy if exists "parties update request" on public.friend_requests;
drop policy if exists "parties delete request" on public.friend_requests;
drop policy if exists "requester cancels request" on public.friend_requests;
create policy "requester cancels request" on public.friend_requests for delete
  using (requester_id = (select auth.uid()) and status = 'pending');
drop policy if exists "requester creates request" on public.friend_requests;
create policy "requester creates request" on public.friend_requests for insert
  with check (
    requester_id = (select auth.uid()) and status = 'pending' and not public.is_guest()
    and not public.is_blocked_between(requester_id, addressee_id)
    and not exists (
      select 1 from public.friendships f
      where f.user_a = least(requester_id, addressee_id) and f.user_b = greatest(requester_id, addressee_id))
  );
drop policy if exists "bump a visible event" on public.fist_bumps;
create policy "bump a visible event" on public.fist_bumps for insert
  with check (from_user_id = (select auth.uid()) and not public.is_guest() and public.can_view_event(event_id));

-- One open request per pair, whoever sent it.
delete from public.friend_requests a using public.friend_requests b
where a.status = 'pending' and b.status = 'pending'
  and least(a.requester_id, a.addressee_id) = least(b.requester_id, b.addressee_id)
  and greatest(a.requester_id, a.addressee_id) = greatest(b.requester_id, b.addressee_id)
  and (a.created_at, a.id) > (b.created_at, b.id);
create unique index if not exists friend_requests_one_pending
  on public.friend_requests (least(requester_id, addressee_id), greatest(requester_id, addressee_id))
  where status = 'pending';

-- Unfriending also takes back what each side could already see of the other.
create or replace function public.forget_feed_on_unfriend()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from public.feed_entries fe using public.activity_events e
  where e.id = fe.event_id
    and ((fe.recipient_id = old.user_a and e.user_id = old.user_b)
      or (fe.recipient_id = old.user_b and e.user_id = old.user_a));
  return old;
end $$;
revoke execute on function public.forget_feed_on_unfriend() from public, anon, authenticated;
drop trigger if exists on_friendship_deleted on public.friendships;
create trigger on_friendship_deleted after delete on public.friendships
  for each row execute function public.forget_feed_on_unfriend();

-- ---------------------------------------------------------------- 4. search
-- At least two characters, wildcards taken literally, 40 searches a minute,
-- no guests, nobody who blocked you or whom you blocked.
create or replace function public.search_profiles(q text)
returns table (user_id uuid, handle text, display_name text, avatar_url text)
language plpgsql volatile security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  needle text := regexp_replace(lower(coalesce(q, '')), '[[:space:]%@]', '', 'g');
begin
  if me is null or public.is_guest() or length(needle) < 2 or length(needle) > 30 then return; end if;
  if not public.check_rate_limit('search:' || me, 40, 60) then return; end if;
  needle := replace(replace(needle, '\', '\\'), '_', '\_');
  return query
    select p.user_id, p.handle, p.display_name, p.avatar_url
    from public.profiles p join auth.users u on u.id = p.user_id
    where p.handle is not null and p.user_id <> me
      and not coalesce(u.is_anonymous, false)
      and p.handle like '%' || needle || '%'
      and not exists (select 1 from public.user_blocks b
        where (b.blocker_id = me and b.blocked_id = p.user_id) or (b.blocker_id = p.user_id and b.blocked_id = me))
    order by (p.handle like needle || '%') desc, length(p.handle), p.handle
    limit 10;
end $$;
revoke execute on function public.search_profiles(text) from public, anon;
grant execute on function public.search_profiles(text) to authenticated, service_role;

-- ---------------------------------------------------------------- 5. bounds
-- NOT VALID: applies to every write from now on without failing on old rows.
do $$
declare r record;
begin
  for r in select * from (values
    ('profiles', 'profiles_handle_format', $c$handle is null or (char_length(handle) between 2 and 40 and handle !~ '[[:space:]%]')$c$),
    ('profiles', 'profiles_name_len', $c$display_name is null or char_length(display_name) between 1 and 60$c$),
    ('profiles', 'profiles_avatar', $c$avatar_url is null or (avatar_url like 'https://%' and char_length(avatar_url) <= 500)$c$),
    ('profiles', 'profiles_age', $c$age is null or age between 13 and 110$c$),
    ('profiles', 'profiles_height', $c$height_cm is null or height_cm between 80 and 260$c$),
    ('profiles', 'profiles_weight', $c$weight_kg is null or weight_kg between 20 and 500$c$),
    ('profiles', 'profiles_target', $c$target_weight_kg is null or target_weight_kg between 20 and 500$c$),
    ('profiles', 'profiles_days', $c$(days_per_week is null or days_per_week between 0 and 7) and cardinality(weekday_availability) <= 7 and weekday_availability <@ array[0,1,2,3,4,5,6]$c$),
    ('profiles', 'profiles_limits', $c$cardinality(limitations) <= 20$c$),
    ('plans', 'plans_name_len', $c$char_length(name) <= 80$c$),
    ('plan_days', 'plan_days_bounds', $c$(session_title is null or char_length(session_title) <= 80) and cardinality(focus_muscles) <= 20 and (est_duration_min is null or est_duration_min between 0 and 600)$c$),
    ('session_exercises', 'session_exercises_bounds', $c$(sets is null or sets between 1 and 20) and (reps_min is null or reps_min between 1 and 500) and (reps_max is null or reps_max between 1 and 500) and (seconds is null or seconds between 1 and 7200) and (rest_seconds is null or rest_seconds between 0 and 1800) and order_index between 0 and 200$c$),
    ('workout_logs', 'workout_logs_bounds', $c$total_reps between 0 and 20000 and (duration_seconds is null or duration_seconds between 0 and 86400)$c$),
    ('exercise_logs', 'exercise_logs_bounds', $c$jsonb_typeof(sets_completed) = 'array' and jsonb_array_length(sets_completed) <= 40 and pg_column_size(sets_completed) <= 6000 and (removed_reason is null or char_length(removed_reason) <= 200)$c$),
    ('weigh_ins', 'weigh_ins_bounds', $c$weight_kg between 20 and 500$c$)
  ) as t(tbl, name, expr) loop
    if not exists (select 1 from pg_constraint where conname = r.name and conrelid = ('public.' || r.tbl)::regclass) then
      execute format('alter table public.%I add constraint %I check (%s) not valid', r.tbl, r.name, r.expr);
    end if;
  end loop;
end $$;

-- New handles are plain a-z 0-9 _ . (no look-alike letters to impersonate a
-- friend with). Checked only when a handle changes, so nobody who already has
-- a different one is locked out of saving their profile.
create or replace function public.check_new_handle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.handle is distinct from old.handle and new.handle is not null and new.handle !~ '^[a-z0-9_.]{3,30}$' then
    raise exception 'invalid handle' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists profiles_check_handle on public.profiles;
create trigger profiles_check_handle before update of handle on public.profiles
  for each row execute function public.check_new_handle();
revoke execute on function public.check_new_handle() from public, anon, authenticated;

-- --------------------------------------------------------------- 6. indexes
-- Every one of these backs a filter used on every screen load or RLS check.
create index if not exists plans_user_idx on public.plans (user_id, status, generated_at desc);
create index if not exists plan_days_plan_idx on public.plan_days (plan_id);
create index if not exists session_exercises_day_idx on public.session_exercises (plan_day_id, order_index);
create index if not exists workout_logs_user_idx on public.workout_logs (user_id, started_at desc);
create index if not exists workout_logs_day_idx on public.workout_logs (plan_day_id);
create index if not exists exercise_logs_log_idx on public.exercise_logs (workout_log_id);
create index if not exists weigh_ins_user_idx on public.weigh_ins (user_id, logged_at desc);
create index if not exists friendships_b_idx on public.friendships (user_b);
create index if not exists friend_requests_addressee_idx on public.friend_requests (addressee_id, status);
create index if not exists feed_entries_recipient_idx on public.feed_entries (recipient_id, created_at desc);
create index if not exists feed_entries_event_idx on public.feed_entries (event_id);
create index if not exists activity_events_user_idx on public.activity_events (user_id, created_at desc);

-- ----------------------------------------------------------- 7. housekeeping
-- Guest accounts nobody came back to, and expired counters. Called by the
-- scheduled job with the service role.
create or replace function public.purge_stale(p_guest_days integer default 60)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare n integer;
begin
  delete from public.rate_limits where window_start < now() - interval '2 days';
  delete from auth.users u
  where u.is_anonymous
    and greatest(u.created_at, coalesce(u.last_sign_in_at, u.created_at)) < now() - make_interval(days => greatest(p_guest_days, 14))
    and not exists (select 1 from public.workout_logs w where w.user_id = u.id and w.started_at > now() - make_interval(days => greatest(p_guest_days, 14)));
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function public.check_rate_limit(text, integer, integer) from public, anon, authenticated;
revoke execute on function public.purge_stale(integer) from public, anon, authenticated;
grant execute on function public.check_rate_limit(text, integer, integer), public.purge_stale(integer) to service_role;
