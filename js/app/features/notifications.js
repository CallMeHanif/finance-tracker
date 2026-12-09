// ARAH reminders via web push: the Settings switch, the permission explainer, and saving this
// device's subscription. Sending happens on the server (supabase/functions/push-send).
const ARAH_VAPID_PUBLIC_KEY =
    'BHQglHsVfRvH9IghkyhvIFQN0J8615t-hRl5KHV_2LNVUNU-xKhCrqCdJb_Q28pixMsO8hWbxjDaFOVV8omxy7A';

let notificationBusy = false;

function isPushSupported() {
    return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

// iPhone only allows notifications for ARAH opened from the Home Screen.
function needsHomeScreenForPush() {
    return isIosDevice() && !isInstalledApp();
}

function vapidKeyToBytes(base64Url) {
    const padded = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4))
        .replace(/-/g, '+')
        .replace(/_/g, '/');
    return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
}

async function getPushSubscription() {
    if (!isPushSupported()) return null;
    // getRegistration (not .ready) so this never waits forever when no service worker exists.
    const registration = await navigator.serviceWorker.getRegistration();
    return registration ? registration.pushManager.getSubscription() : null;
}

async function saveSubscription(subscription) {
    const data = subscription.toJSON();
    const { error } = await window.arahSupabase.rpc('save_push_subscription', {
        p_endpoint: data.endpoint,
        p_p256dh: data.keys?.p256dh || '',
        p_auth: data.keys?.auth || '',
        p_user_agent: String(navigator.userAgent || '').slice(0, 300),
    });
    if (error) throw error;
}

async function removeSubscription(subscription) {
    if (!subscription) return;
    await window.arahSupabase
        ?.from('push_subscriptions')
        .delete()
        .eq('endpoint', subscription.endpoint)
        .then(
            () => null,
            () => null
        );
    await subscription.unsubscribe().catch(() => false);
}

function setNotificationSwitch(isOn, note) {
    const toggle = document.getElementById('notificationSwitch');
    if (toggle) toggle.setAttribute('aria-checked', isOn ? 'true' : 'false');
    const text = document.getElementById('notificationEntryText');
    if (text) text.textContent = note;
}

async function updateNotificationEntry() {
    const section = document.getElementById('notificationSection');
    if (!section) return;
    section.classList.toggle('hidden', !isPushSupported() && !isIosDevice());

    if (needsHomeScreenForPush() || !isPushSupported()) {
        setNotificationSwitch(false, 'Pasang ARAH di Layar Utama dulu untuk menyalakan.');
        return;
    }
    if (Notification.permission === 'denied') {
        setNotificationSwitch(false, 'Diblokir di pengaturan HP. Ketuk untuk caranya.');
        return;
    }

    const subscription = await getPushSubscription().catch(() => null);
    const isOn = Notification.permission === 'granted' && Boolean(subscription);
    setNotificationSwitch(
        isOn,
        isOn ? 'Pengingat jam 9 malam menyala.' : 'Pengingat jam 9 malam untuk mencatat keuangan.'
    );
}

function showNotificationView(view) {
    document.querySelectorAll('[data-notification-view]').forEach(block => {
        block.classList.toggle('hidden', block.dataset.notificationView !== view);
    });
    document.getElementById('notificationModal')?.classList.remove('hidden');
    lucide.createIcons();
}

function closeNotificationModal() {
    document.getElementById('notificationModal')?.classList.add('hidden');
}

function handleNotificationBackdrop(event) {
    if (event.target === event.currentTarget) closeNotificationModal();
}

async function toggleNotifications() {
    if (notificationBusy) return;

    if (needsHomeScreenForPush() || !isPushSupported()) {
        showNotificationView('install');
        return;
    }
    if (Notification.permission === 'denied') {
        showNotificationView(isIosDevice() ? 'denied-ios' : 'denied-android');
        return;
    }

    const isOn =
        document.getElementById('notificationSwitch')?.getAttribute('aria-checked') === 'true';
    if (isOn) {
        notificationBusy = true;
        try {
            await removeSubscription(await getPushSubscription());
        } catch (error) {
            console.warn('Gagal mematikan notifikasi:', error);
        } finally {
            notificationBusy = false;
            updateNotificationEntry();
        }
        return;
    }

    // Explain first: if someone says no to the system prompt, the phone never asks again.
    showNotificationView('explain');
}

async function enableNotifications() {
    if (notificationBusy) return;
    notificationBusy = true;
    closeNotificationModal();

    try {
        const permission = await Notification.requestPermission();
        if (permission !== 'granted') {
            if (permission === 'denied') {
                showNotificationView(isIosDevice() ? 'denied-ios' : 'denied-android');
            }
            return;
        }

        const registration = await navigator.serviceWorker.ready;
        const subscription =
            (await registration.pushManager.getSubscription()) ||
            (await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: vapidKeyToBytes(ARAH_VAPID_PUBLIC_KEY),
            }));
        await saveSubscription(subscription);
    } catch (error) {
        console.warn('Gagal menyalakan notifikasi:', error);
        showLoanNoticeModal(
            'Notifikasi',
            'Notifikasi gagal dinyalakan. Periksa koneksi lalu coba lagi.'
        );
    } finally {
        notificationBusy = false;
        updateNotificationEntry();
    }
}

// Keeps this device's subscription saved for the signed-in user (keys can rotate).
async function refreshNotificationSubscription() {
    if (!isPushSupported() || Notification.permission !== 'granted') return;
    const subscription = await getPushSubscription().catch(() => null);
    if (subscription) await saveSubscription(subscription).catch(() => null);
}

// Runs once the user is signed in and ARAH has loaded.
window.arahNotificationsReady = function () {
    updateNotificationEntry();
    refreshNotificationSubscription();
};

// Called before signing out so the next person on this device doesn't get these reminders.
window.arahNotificationsOnSignOut = async function () {
    try {
        await removeSubscription(await getPushSubscription());
    } catch {
        /* signing out continues regardless */
    }
};
