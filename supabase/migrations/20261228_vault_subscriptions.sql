-- Encrypted subscriptions (langganan), one row each. A table of their own on purpose: older app
-- versions delete rows they do not know from vault_items, and they never touch this table.
create table if not exists public.vault_subscriptions (
    user_id uuid not null references auth.users (id) on delete cascade,
    item_id text not null,
    key_version smallint not null default 1 check (key_version > 0),
    iv text not null,
    ciphertext text not null check (length(ciphertext) < 20000),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    primary key (user_id, item_id)
);

alter table public.vault_subscriptions enable row level security;

revoke all on public.vault_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.vault_subscriptions to authenticated;

create policy vault_subscriptions_select_own on public.vault_subscriptions
    for select to authenticated
    using ((select auth.uid()) = user_id and public.arah_has_commercial_access((select auth.uid())));

create policy vault_subscriptions_insert_own on public.vault_subscriptions
    for insert to authenticated
    with check ((select auth.uid()) = user_id and public.arah_has_commercial_access((select auth.uid())));

create policy vault_subscriptions_update_own on public.vault_subscriptions
    for update to authenticated
    using ((select auth.uid()) = user_id and public.arah_has_commercial_access((select auth.uid())))
    with check ((select auth.uid()) = user_id and public.arah_has_commercial_access((select auth.uid())));

create policy vault_subscriptions_delete_own on public.vault_subscriptions
    for delete to authenticated
    using ((select auth.uid()) = user_id and public.arah_has_commercial_access((select auth.uid())));
