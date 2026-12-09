-- Web push: one row per device/browser that turned on ARAH notifications.
create table if not exists public.push_subscriptions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete cascade,
    endpoint text not null unique,
    p256dh text not null,
    auth text not null,
    user_agent text,
    created_at timestamptz not null default now(),
    last_success_at timestamptz,
    failure_count integer not null default 0
);

create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

-- Users manage only their own devices. Sending happens in the push-send edge function (service role).
create policy "push_subscriptions_select_own" on public.push_subscriptions
    for select to authenticated using ((select auth.uid()) = user_id);
create policy "push_subscriptions_delete_own" on public.push_subscriptions
    for delete to authenticated using ((select auth.uid()) = user_id);

-- Saving goes through this function so a device that changes accounts (logout, login as someone
-- else) moves to the new user instead of failing on the unique endpoint.
create or replace function public.save_push_subscription(
    p_endpoint text,
    p_p256dh text,
    p_auth text,
    p_user_agent text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if auth.uid() is null then
        raise exception 'not authenticated';
    end if;
    if coalesce(p_endpoint, '') !~ '^https://' or length(p_endpoint) > 1000
        or coalesce(p_p256dh, '') = '' or coalesce(p_auth, '') = '' then
        raise exception 'invalid subscription';
    end if;

    insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
    values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
    on conflict (endpoint) do update
        set user_id = excluded.user_id,
            p256dh = excluded.p256dh,
            auth = excluded.auth,
            user_agent = excluded.user_agent,
            failure_count = 0;
end;
$$;

revoke all on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

-- Signed-in users can read and remove their own devices (RLS above limits the rows).
revoke all on table public.push_subscriptions from anon;
grant select, delete on table public.push_subscriptions to authenticated;
-- The push-send edge function (service role) reads devices, records successes, removes dead ones.
grant select, insert, update, delete on table public.push_subscriptions to service_role;
