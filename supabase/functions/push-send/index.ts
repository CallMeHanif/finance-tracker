// Sends ARAH web push notifications. Callers: Admin panel (test to one user).
// Secrets needed: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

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

// Sends one payload to every device of the given users. Dead devices (404/410) are removed.
async function sendToUsers(admin: any, userIds: string[], payload: Record<string, unknown>) {
    const { data: subs, error } = await admin
        .from('push_subscriptions')
        .select('id, endpoint, p256dh, auth')
        .in('user_id', userIds);
    if (error) throw error;

    const result = { devices: subs?.length || 0, sent: 0, removed: 0, failed: 0 };
    const body = JSON.stringify(payload);

    await Promise.all(
        (subs || []).map(async (sub: any) => {
            try {
                await webpush.sendNotification(
                    { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
                    body,
                    { TTL: 60 * 60 * 12, urgency: 'high' }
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

        return json({ ok: false, error: 'Aksi tidak dikenal.' }, 400);
    } catch (error: any) {
        console.error('push-send error:', error?.message || error);
        return json({ ok: false, error: 'Gagal mengirim notifikasi.' }, 500);
    }
});
