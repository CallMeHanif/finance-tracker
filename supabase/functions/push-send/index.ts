// Sends ARAH web push notifications.
// Callers: the Admin panel (tests, broadcast to everyone, Update announcements) and the
// pg_cron job at 21:00 WIB, authenticated with the x-cron-secret header checked against Vault.
// Secrets needed: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { DAILY_MESSAGES } from './daily-messages.ts';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            ...corsHeaders,
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
        },
    });
}

function isAdminRole(role: unknown) {
    return ['admin', 'superadmin'].includes(String(role || ''));
}

function cleanText(value: unknown, max: number) {
    return String(value ?? '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max);
}

async function findUserByEmail(admin: any, email: string) {
    let page = 1;
    while (true) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
        if (error) throw error;
        const users = data?.users || [];
        const match = users.find((user: any) => String(user.email || '').toLowerCase() === email);
        if (match) return match;
        if (users.length < 1000) return null;
        page += 1;
    }
}

// Supabase returns at most 1000 rows per request, so read big lists page by page.
async function fetchAllRows(makeQuery: () => any) {
    const rows: any[] = [];
    for (let from = 0; ; from += 1000) {
        const { data, error } = await makeQuery().range(from, from + 999);
        if (error) throw error;
        rows.push(...(data || []));
        if (!data || data.length < 1000) return rows;
    }
}

// Today's message, the same for everyone, rotating one step per WIB day.
const DAILY_TITLE = 'Pengingat Harian';

function todaysDailyMessage() {
    const wibDay = Math.floor((Date.now() + 7 * 60 * 60 * 1000) / 86_400_000);
    return DAILY_MESSAGES[wibDay % DAILY_MESSAGES.length];
}

// Sends one payload to every device of the given users. Dead devices (404/410) are removed.
async function sendToUsers(admin: any, userIds: string[], payload: Record<string, unknown>) {
    const { data: subs, error } = await admin
        .from('push_subscriptions')
        .select('id, endpoint, p256dh, auth')
        .in('user_id', userIds);
    if (error) throw error;
    return sendToDevices(admin, subs || [], payload);
}

// Sends in batches of 50 so a large user base doesn't open thousands of requests at once.
// ttl: how long the push service keeps trying if the phone is offline (seconds).
async function sendToDevices(
    admin: any,
    subs: any[],
    payload: Record<string, unknown>,
    ttl = 60 * 60 * 12
) {
    const result = { devices: subs.length, sent: 0, removed: 0, failed: 0 };
    const body = JSON.stringify(payload);

    for (let start = 0; start < subs.length; start += 50) {
        await Promise.all(
            subs.slice(start, start + 50).map(async (sub: any) => {
                try {
                    await webpush.sendNotification(
                        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
                        body,
                        { TTL: ttl, urgency: 'high' }
                    );
                    result.sent += 1;
                    await admin
                        .from('push_subscriptions')
                        .update({ last_success_at: new Date().toISOString(), failure_count: 0 })
                        .eq('id', sub.id);
                } catch (err: any) {
                    const status = Number(err?.statusCode || 0);
                    if (status === 404 || status === 410) {
                        result.removed += 1;
                        await admin.from('push_subscriptions').delete().eq('id', sub.id);
                    } else {
                        result.failed += 1;
                        console.error('push gagal:', status, err?.body || err?.message);
                    }
                }
            })
        );
    }

    return result;
}

Deno.serve(async req => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method !== 'POST') return json({ ok: false, error: 'Method tidak didukung.' }, 405);

    try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL');
        const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
        const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY');
        const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY');
        const vapidSubject = Deno.env.get('VAPID_SUBJECT');
        if (!supabaseUrl || !serviceRoleKey)
            throw new Error('Konfigurasi server ARAH tidak tersedia.');
        if (!vapidPublic || !vapidPrivate || !vapidSubject) {
            return json(
                { ok: false, error: 'Kunci notifikasi (VAPID) belum diatur di Supabase.' },
                500
            );
        }
        webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

        const admin = createClient(supabaseUrl, serviceRoleKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        });

        // Scheduled daily reminder from pg_cron.
        const cronSecret = req.headers.get('x-cron-secret') || '';
        if (cronSecret) {
            const { data: allowed } = await admin.rpc('push_cron_secret_matches', {
                p_secret: cronSecret,
            });
            if (allowed !== true) return json({ ok: false, error: 'Tidak diizinkan.' }, 403);

            const targets = await fetchAllRows(() => admin.rpc('push_daily_targets').order('id'));
            const message = todaysDailyMessage();
            // A 21:00 reminder arriving the next morning would be odd, so it expires after 3 hours.
            const result = await sendToDevices(
                admin,
                targets,
                { title: DAILY_TITLE, body: message, url: './', tag: 'arah-daily' },
                60 * 60 * 3
            );
            console.log('pengingat harian:', JSON.stringify(result));
            return json({ ok: true, message, ...result });
        }

        const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
        if (!token) return json({ ok: false, error: 'Sesi Admin tidak ditemukan.' }, 401);
        const { data: authData, error: authError } = await admin.auth.getUser(token);
        const caller = authData?.user;
        if (authError || !caller?.id)
            return json({ ok: false, error: 'Sesi Admin tidak valid.' }, 401);
        if (!isAdminRole(caller.app_metadata?.role)) {
            return json({ ok: false, error: 'Akses Admin ARAH ditolak.' }, 403);
        }

        const body = await req.json().catch(() => ({}));
        const action = String(body?.action || '');

        if (action === 'send-test') {
            const email = cleanText(body?.email, 320).toLowerCase();
            // An empty title is allowed: iPhone already adds "from ARAH" under it.
            const title = cleanText(body?.title, 80);
            const message = cleanText(body?.message, 240);
            if (!email || !message)
                return json({ ok: false, error: 'Email dan isi pesan wajib diisi.' }, 400);

            const target = await findUserByEmail(admin, email);
            if (!target)
                return json({ ok: false, error: 'User dengan email itu tidak ditemukan.' }, 404);

            const result = await sendToUsers(admin, [target.id], {
                title,
                body: message,
                url: './',
            });
            await admin.from('admin_audit_logs').insert({
                admin_user_id: caller.id,
                action: 'push-send-test',
                target_user_id: target.id,
                metadata: { title, ...result },
            });
            return json({ ok: true, ...result });
        }

        // Sends today's daily reminder to one user right away (ignores whether they opened ARAH).
        if (action === 'send-daily-test') {
            const email = cleanText(body?.email, 320).toLowerCase();
            if (!email) return json({ ok: false, error: 'Email wajib diisi.' }, 400);
            const target = await findUserByEmail(admin, email);
            if (!target)
                return json({ ok: false, error: 'User dengan email itu tidak ditemukan.' }, 404);

            const message = todaysDailyMessage();
            const result = await sendToUsers(admin, [target.id], {
                title: DAILY_TITLE,
                body: message,
                url: './',
                tag: 'arah-daily',
            });
            await admin.from('admin_audit_logs').insert({
                admin_user_id: caller.id,
                action: 'push-send-daily-test',
                target_user_id: target.id,
                metadata: { message, ...result },
            });
            return json({ ok: true, message, ...result });
        }

        // How many devices/users a broadcast would reach.
        if (action === 'stats') {
            const subs = await fetchAllRows(() =>
                admin.from('push_subscriptions').select('user_id').order('id')
            );
            const users = new Set(subs.map((sub: any) => sub.user_id)).size;
            return json({ ok: true, devices: subs.length, users });
        }

        // Sends one message to every device that turned on notifications. Superadmin only.
        if (action === 'broadcast') {
            if (String(caller.app_metadata?.role || '') !== 'superadmin') {
                return json(
                    { ok: false, error: 'Hanya Superadmin yang bisa mengirim ke semua user.' },
                    403
                );
            }
            const title = cleanText(body?.title, 80);
            const message = cleanText(body?.message, 240);
            const source = body?.source === 'update' ? 'update' : 'manual';
            if (!message) return json({ ok: false, error: 'Isi notifikasi wajib diisi.' }, 400);

            const subs = await fetchAllRows(() =>
                admin.from('push_subscriptions').select('id, endpoint, p256dh, auth').order('id')
            );

            const result = await sendToDevices(admin, subs, {
                title,
                body: message,
                url: './',
                tag: source === 'update' ? 'arah-update' : 'arah-broadcast',
            });
            await admin.from('admin_audit_logs').insert({
                admin_user_id: caller.id,
                action: 'push-broadcast',
                metadata: { source, title, message, ...result },
            });
            return json({ ok: true, ...result });
        }

        return json({ ok: false, error: 'Aksi tidak dikenal.' }, 400);
    } catch (error: any) {
        console.error('push-send error:', error?.message || error);
        return json({ ok: false, error: 'Gagal mengirim notifikasi.' }, 500);
    }
});
