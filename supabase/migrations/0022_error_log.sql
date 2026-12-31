-- 0022 — a small error log for debugging. Safe to run more than once.
--
-- Only the server reads or writes it. The app removes personal data before a
-- line gets here (src/lib/server/log.ts), equal errors of one day share a row,
-- a day holds at most 300 rows, and rows are deleted after 30 days.

create table if not exists public.error_log (
  day date not null default (now() at time zone 'utc')::date,
  area text not null check (char_length(area) between 1 and 60),
  message text not null check (char_length(message) between 1 and 300),
  release text not null default '' check (char_length(release) <= 12),
  count integer not null default 1,
  first_at timestamptz not null default now(),
  last_at timestamptz not null default now(),
  primary key (day, area, message, release)
);
alter table public.error_log enable row level security; -- no policy: server only
revoke all on public.error_log from anon, authenticated;
grant all on public.error_log to service_role;

create or replace function public.log_error(p_area text, p_message text, p_release text default '')
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'utc')::date;
  v_area text := coalesce(nullif(left(p_area, 60), ''), 'unknown');
  v_message text := coalesce(nullif(left(p_message, 300), ''), 'no message');
  v_release text := left(coalesce(p_release, ''), 12);
begin
  update public.error_log e set count = e.count + 1, last_at = now()
    where e.day = v_day and e.area = v_area and e.message = v_message and e.release = v_release;
  if found or (select count(*) from public.error_log e where e.day = v_day) >= 300 then return; end if;
  insert into public.error_log as e (day, area, message, release) values (v_day, v_area, v_message, v_release)
    on conflict (day, area, message, release) do update set count = e.count + 1, last_at = now();
end $$;
revoke execute on function public.log_error(text, text, text) from public, anon, authenticated;
grant execute on function public.log_error(text, text, text) to service_role;

-- The nightly clean-up now takes old errors along.
create or replace function public.purge_stale(p_guest_days integer default 60)
returns integer
language plpgsql security definer
set search_path = ''
as $$
declare n integer;
begin
  delete from public.error_log where day < (now() at time zone 'utc')::date - 30;
  delete from public.rate_limits where window_start < now() - interval '2 days';
  delete from auth.users u
  where u.is_anonymous
    and greatest(u.created_at, coalesce(u.last_sign_in_at, u.created_at)) < now() - make_interval(days => greatest(p_guest_days, 14))
    and not exists (select 1 from public.workout_logs w where w.user_id = u.id and w.started_at > now() - make_interval(days => greatest(p_guest_days, 14)));
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.purge_stale(integer) from public, anon, authenticated;
grant execute on function public.purge_stale(integer) to service_role;

-- Asking "is this name free?" without a limit lets a script list every name.
create or replace function public.is_handle_available(check_handle text)
returns boolean
language plpgsql volatile security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or check_handle is null or char_length(check_handle) > 40 then return false; end if;
  if not public.check_rate_limit('handle:' || auth.uid(), 60, 60) then return false; end if;
  return not exists (select 1 from public.profiles p where p.handle = lower(check_handle) and p.user_id is distinct from auth.uid());
end $$;
revoke execute on function public.is_handle_available(text) from public, anon;
grant execute on function public.is_handle_available(text) to authenticated, service_role;
