let arahMessageState = {
    items: [],
    readIds: new Set(),
    channel: null,
    refreshTimer: null
};

function escapeMessageHtml(value) {
    return String(value ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
}

function formatUserMessageDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    }).format(date);
}

function userMessageKindLabel(kind) {
    const labels = {
        update: 'UPDATE',
        info: 'INFORMASI',
        maintenance: 'MAINTENANCE'
    };
    return labels[String(kind || '')] || 'UPDATE';
}

function renderUserMessages() {
    const list = document.getElementById('userMessageList');
    const badge = document.getElementById('userMessageBadge');
    const markAll = document.getElementById('userMessageMarkAll');
    const subtitle = document.getElementById('userMessageSubtitle');

    if (!list || !badge) return;

    const unreadCount = arahMessageState.items.filter(
        item => !arahMessageState.readIds.has(item.id)
    ).length;

    badge.hidden = unreadCount <= 0;
    badge.textContent = unreadCount > 0
        ? (unreadCount > 99 ? '99+' : String(unreadCount))
        : '';

    if (markAll) markAll.disabled = unreadCount <= 0;

    if (!arahMessageState.items.length) {
        list.innerHTML = '<div class="user-message-empty">Belum ada update.</div>';
        window.lucide?.createIcons?.();
        return;
    }

    list.innerHTML = arahMessageState.items.map(item => {
        const unread = !arahMessageState.readIds.has(item.id);
        return `
            <button type="button"
                class="user-message-item ${unread ? 'is-unread' : ''}"
                data-user-message-id="${escapeMessageHtml(item.id)}">
                ${unread ? '<span class="user-message-unread-dot" aria-hidden="true"></span>' : ''}
                <div class="flex items-center gap-2 pr-5">
                    <span class="user-message-kind">${escapeMessageHtml(userMessageKindLabel(item.kind))}</span>
                    <span class="text-[9px] text-slate-400">${escapeMessageHtml(formatUserMessageDate(item.created_at))}</span>
                </div>
                <h3 class="mt-2 pr-5 text-xs font-bold text-slate-900 dark:text-white">${escapeMessageHtml(item.title)}</h3>
                <p class="mt-1 text-[10px] leading-relaxed text-slate-500 dark:text-slate-400 whitespace-pre-line">${escapeMessageHtml(item.message)}</p>
            </button>
        `;
    }).join('');

    window.lucide?.createIcons?.();
}

async function loadUserMessages({ silent = false } = {}) {
    const client = window.ARAHAuth?.client;
    const user = window.ARAHAuth?.getUser?.();
    if (!client || !user?.id) return;

    try {
        const { data: messages, error: messageError } = await client
            .from('announcements')
            .select('id,title,message,kind,created_at')
            .eq('is_published', true)
            .order('created_at', { ascending: false })
            .limit(50);

        if (messageError) throw messageError;

        const items = Array.isArray(messages) ? messages : [];
        let readIds = new Set();

        if (items.length) {
            const ids = items.map(item => item.id);
            const { data: reads, error: readError } = await client
                .from('announcement_reads')
                .select('announcement_id')
                .eq('user_id', user.id)
                .in('announcement_id', ids);

            if (readError) throw readError;
            readIds = new Set((reads || []).map(item => item.announcement_id));
        }

        arahMessageState.items = items;
        arahMessageState.readIds = readIds;
        renderUserMessages();
    } catch (error) {
        if (!silent) console.warn('Update ARAH belum dapat dimuat:', error);
    }
}

async function markUserMessageRead(messageId) {
    const id = String(messageId || '');
    const client = window.ARAHAuth?.client;
    const user = window.ARAHAuth?.getUser?.();

    if (!id || !client || !user?.id || arahMessageState.readIds.has(id)) return;

    arahMessageState.readIds.add(id);
    renderUserMessages();

    const { error } = await client
        .from('announcement_reads')
        .upsert({
            announcement_id: id,
            user_id: user.id,
            read_at: new Date().toISOString()
        }, {
            onConflict: 'announcement_id,user_id'
        });

    if (error) {
        arahMessageState.readIds.delete(id);
        renderUserMessages();
        console.warn('Status update belum dapat disimpan:', error);
    }
}

async function markAllUserMessagesRead() {
    const client = window.ARAHAuth?.client;
    const user = window.ARAHAuth?.getUser?.();
    if (!client || !user?.id) return;

    const unread = arahMessageState.items.filter(
        item => !arahMessageState.readIds.has(item.id)
    );

    if (!unread.length) return;

    const previousReadIds = new Set(arahMessageState.readIds);
    unread.forEach(item => arahMessageState.readIds.add(item.id));
    renderUserMessages();

    const rows = unread.map(item => ({
        announcement_id: item.id,
        user_id: user.id,
        read_at: new Date().toISOString()
    }));

    const { error } = await client
        .from('announcement_reads')
        .upsert(rows, {
            onConflict: 'announcement_id,user_id'
        });

    if (error) {
        arahMessageState.readIds = previousReadIds;
        renderUserMessages();
        console.warn('Status update belum dapat disimpan:', error);
    }
}

function toggleUserMessagePanel(forceOpen) {
    const panel = document.getElementById('userMessagePanel');
    const button = document.getElementById('userMessageButton');
    if (!panel || !button) return;

    const currentlyOpen = !panel.classList.contains('hidden');
    const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : !currentlyOpen;

    panel.classList.toggle('hidden', !shouldOpen);
    button.classList.toggle('is-open', shouldOpen);
    button.setAttribute('aria-expanded', shouldOpen ? 'true' : 'false');

    if (shouldOpen) {
        loadUserMessages({ silent: true });
    }
}

function initializeUserMessageCenter() {
    const client = window.ARAHAuth?.client;
    if (!client) return;

    if (arahMessageState.channel) {
        client.removeChannel(arahMessageState.channel);
    }

    arahMessageState.channel = client
        .channel('arah-user-announcements')
        .on(
            'postgres_changes',
            {
                event: '*',
                schema: 'public',
                table: 'announcements'
            },
            () => loadUserMessages({ silent: true })
        )
        .subscribe();

    if (arahMessageState.refreshTimer) {
        window.clearInterval(arahMessageState.refreshTimer);
    }

    arahMessageState.refreshTimer = window.setInterval(
        () => loadUserMessages({ silent: true }),
        60000
    );

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            loadUserMessages({ silent: true });
        }
    });
}


