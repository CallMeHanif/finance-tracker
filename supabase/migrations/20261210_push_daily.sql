-- Daily 21:00 WIB reminder support.

-- Secret shared by the pg_cron job and the push-send function. Generated inside the database
-- and never leaves it: the function checks it through push_cron_secret_matches().
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'push_cron_secret')
where not exists (select 1 from vault.secrets where name = 'push_cron_secret');

create or replace function public.push_cron_secret_matches(p_secret text)
returns boolean
language sql
security definer
set search_path = ''
as $$
    select coalesce(p_secret, '') <> '' and exists (
        select 1 from vault.decrypted_secrets
        where name = 'push_cron_secret' and decrypted_secret = p_secret
    );
$$;

-- Devices whose owner has not opened ARAH since 00:00 WIB today.
create or replace function public.push_daily_targets()
returns table (id uuid, endpoint text, p256dh text, auth text)
language sql
security definer
set search_path = ''
as $$
    select s.id, s.endpoint, s.p256dh, s.auth
    from public.push_subscriptions s
    where not exists (
        select 1 from public.user_activity a
        where a.user_id = s.user_id
          and a.last_seen_at >= (date_trunc('day', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta')
    );
$$;

revoke all on function public.push_cron_secret_matches(text) from public, anon, authenticated;
revoke all on function public.push_daily_targets() from public, anon, authenticated;
grant execute on function public.push_cron_secret_matches(text) to service_role;
grant execute on function public.push_daily_targets() to service_role;
