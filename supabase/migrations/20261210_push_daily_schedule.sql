-- Runs the daily reminder at 14:00 UTC = 21:00 WIB.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.unschedule('arah-daily-reminder')
where exists (select 1 from cron.job where jobname = 'arah-daily-reminder');

select cron.schedule(
    'arah-daily-reminder',
    '0 14 * * *',
    $job$
    select net.http_post(
        url := 'https://czyaenuymmhkitfnuehg.supabase.co/functions/v1/push-send',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret')
        ),
        body := '{"action":"daily"}'::jsonb,
        timeout_milliseconds := 60000
    );
    $job$
);
