-- 0021 — how much someone trains today, so the plan fits a first-timer, a
-- comeback and a regular. Safe to run more than once. Run after 0020.
alter table public.profiles
  add column if not exists experience text,              -- null = not asked: treated as regular
  add column if not exists experience_at timestamptz;    -- when it was last answered
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_experience') then
    alter table public.profiles add constraint profiles_experience check (experience is null or experience in ('new', 'returning', 'regular'));
  end if;
end $$;
grant update (experience, experience_at) on public.profiles to authenticated;
