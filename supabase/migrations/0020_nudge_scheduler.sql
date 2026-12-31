-- 0020 — the timer behind coach notifications: every 15 minutes Supabase
-- calls the app's /api/cron/nudges. Safe to run more than once.
--
-- One thing to do once after running it (SQL editor), with the live address:
--   select vault.create_secret('https://YOUR-DOMAIN', 'repup_app_url');
-- Until then the timer does nothing. The password it sends is generated here,
-- lives only in Supabase Vault, and the app asks the database to check it.

create or replace function public.verify_cron_secret(p_secret text)
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if p_secret is null or char_length(p_secret) < 32 then return false; end if;
  return exists (select 1 from vault.decrypted_secrets where name = 'repup_cron' and decrypted_secret = p_secret);
exception when others then return false;
end $$;

create or replace function public.nudge_tick()
returns void
language plpgsql security definer
set search_path = ''
as $$
declare v_secret text; v_url text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'repup_cron';
  select rtrim(decrypted_secret, '/') into v_url from vault.decrypted_secrets where name = 'repup_app_url';
  if v_secret is null or v_url is null or v_url !~ '^https://' then return; end if;
  perform net.http_post(
    url := v_url || '/api/cron/nudges',
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret, 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000);
exception when others then null; -- the next tick tries again
end $$;

revoke execute on function public.verify_cron_secret(text), public.nudge_tick() from public, anon, authenticated;
grant execute on function public.verify_cron_secret(text) to service_role;

do $$
begin
  if (select count(*) from pg_available_extensions where name in ('pg_cron', 'pg_net', 'supabase_vault')) < 3 then
    raise notice 'nudge timer skipped: pg_cron, pg_net or Vault is not available here';
    return;
  end if;
  create extension if not exists pg_net with schema extensions;
  create extension if not exists pg_cron;
  if not exists (select 1 from vault.decrypted_secrets where name = 'repup_cron') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'repup_cron');
  end if;
  perform cron.schedule('repup-nudges', '*/15 * * * *', 'select public.nudge_tick()');
end $$;
