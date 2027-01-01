// Encrypted storage for subscriptions (langganan), in their own table: vault_subscriptions.
// Every write touches one row, so an old or stale device can never wipe the rest.
(function () {
    'use strict';

    const client = window.arahSupabase;
    const vault = window.ARAHVault;
    const table = 'vault_subscriptions';

    async function load() {
        const user = await vault.ensureUnlocked();
        const { data, error } = await client
            .from(table)
            .select('item_id,key_version,iv,ciphertext')
            .eq('user_id', user.id);
        if (error) throw error;

        const records = await Promise.all(
            (data || []).map(row =>
                vault.decryptPayload(row).catch(problem => {
                    console.warn('Satu langganan tidak dapat dibuka:', problem);
                    return null;
                })
            )
        );
        return records.filter(Boolean);
    }

    async function save(record) {
        const user = await vault.ensureUnlocked();
        const itemId = await vault.token(`subscription:${record.id}`);
        const encrypted = await vault.encryptPayload(itemId, record);
        const { error } = await client.from(table).upsert(
            {
                user_id: user.id,
                item_id: itemId,
                key_version: encrypted.keyVersion,
                iv: encrypted.iv,
                ciphertext: encrypted.ciphertext,
                updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,item_id' }
        );
        if (error) throw error;
    }

    async function remove(id) {
        const user = await vault.ensureUnlocked();
        const itemId = await vault.token(`subscription:${id}`);
        const { error } = await client
            .from(table)
            .delete()
            .eq('user_id', user.id)
            .eq('item_id', itemId);
        if (error) throw error;
    }

    async function clear() {
        const user = await vault.ensureUnlocked();
        const { error } = await client.from(table).delete().eq('user_id', user.id);
        if (error) throw error;
    }

    window.ARAHSubscriptions = { load, save, remove, clear };
})();
