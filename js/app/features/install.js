// Install ARAH to the home screen (PWA) and register the service worker.

function isInstalledApp() {
    return (
        window.matchMedia('(display-mode: standalone)').matches ||
        window.navigator.standalone === true
    );
}

function isIosDevice() {
    const ua = navigator.userAgent || '';
    // iPadOS reports itself as a Mac, so also check for touch support.
    return (
        /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1)
    );
}

function isAndroidDevice() {
    return /Android/i.test(navigator.userAgent || '');
}

let arahAlreadyInstalled = false;

// Chrome on Android can tell whether ARAH is already on the home screen (see related_applications
// in the manifest). Safari cannot, so iPhone always gets the guide.
async function checkAlreadyInstalled() {
    if (!navigator.getInstalledRelatedApps) return false;
    try {
        const apps = await navigator.getInstalledRelatedApps();
        arahAlreadyInstalled = apps.length > 0;
    } catch {
        arahAlreadyInstalled = false;
    }
    return arahAlreadyInstalled;
}

// Only phones and tablets get the install entry; desktop browsers have their own install button.
function updateInstallEntry() {
    const entry = document.getElementById('installAppSection');
    const isMobile = isIosDevice() || isAndroidDevice();
    if (entry) entry.classList.toggle('hidden', !isMobile || isInstalledApp());

    const title = document.getElementById('installEntryTitle');
    const text = document.getElementById('installEntryText');
    if (title)
        title.textContent = arahAlreadyInstalled ? 'ARAH sudah terpasang' : 'Pasang ARAH di HP';
    if (text) {
        text.textContent = arahAlreadyInstalled
            ? 'Buka dari ikon ARAH di Layar Utama.'
            : 'Buka ARAH langsung dari Layar Utama.';
    }
    // Already installed: nothing to do here, so the entry is frozen.
    const button = document.getElementById('installEntryButton');
    if (button) button.disabled = arahAlreadyInstalled;
    document
        .getElementById('installEntryChevron')
        ?.classList.toggle('invisible', arahAlreadyInstalled);
}

function showInstallGuide(mode) {
    document.querySelectorAll('[data-install-guide]').forEach(block => {
        block.classList.toggle('hidden', block.dataset.installGuide !== mode);
    });
    updateInstallNowButton();
    document.getElementById('installAppModal')?.classList.remove('hidden');
    lucide.createIcons();
}

// Chrome may deliver the install prompt a moment after the page opens.
function waitForInstallPrompt(timeout) {
    if (window.arahInstallPrompt) return Promise.resolve(window.arahInstallPrompt);
    return new Promise(resolve => {
        const done = () => resolve(window.arahInstallPrompt || null);
        window.addEventListener('beforeinstallprompt', () => setTimeout(done), { once: true });
        setTimeout(done, timeout);
    });
}

async function openInstallApp() {
    if (isIosDevice()) {
        showInstallGuide('ios');
        return;
    }

    // Chrome / Edge / Samsung Internet on Android: the browser's own install dialog.
    const promptEvent = await waitForInstallPrompt(1500);
    if (promptEvent) {
        window.arahInstallPrompt = null;
        closeInstallApp();
        updateInstallNowButton();
        promptEvent.prompt();
        await promptEvent.userChoice.catch(() => null);
        updateInstallEntry();
        return;
    }

    if (await checkAlreadyInstalled()) {
        updateInstallEntry();
        return;
    }

    showInstallGuide('other');
}

// When Chrome becomes ready while the guide is open, offer its install dialog right away.
function updateInstallNowButton() {
    const hasPrompt = Boolean(window.arahInstallPrompt) && !isIosDevice();
    document.getElementById('installNowButton')?.classList.toggle('hidden', !hasPrompt);
    const closeButton = document.getElementById('installCloseButton');
    if (closeButton) {
        closeButton.textContent = hasPrompt ? 'Nanti saja' : 'Mengerti';
        closeButton.classList.toggle('bg-blueSystem-500', !hasPrompt);
        closeButton.classList.toggle('hover:bg-blueSystem-600', !hasPrompt);
        closeButton.classList.toggle('text-white', !hasPrompt);
        closeButton.classList.toggle('bg-slate-100', hasPrompt);
        closeButton.classList.toggle('dark:bg-slate-900', hasPrompt);
        closeButton.classList.toggle('text-slate-600', hasPrompt);
        closeButton.classList.toggle('dark:text-slate-300', hasPrompt);
    }
}

window.addEventListener('beforeinstallprompt', () => setTimeout(updateInstallNowButton));

function closeInstallApp() {
    document.getElementById('installAppModal')?.classList.add('hidden');
}

function handleInstallBackdrop(event) {
    if (event.target === event.currentTarget) closeInstallApp();
}

window.addEventListener('appinstalled', () => {
    window.arahInstallPrompt = null;
    arahAlreadyInstalled = true;
    updateInstallEntry();
    closeInstallApp();
});

window.addEventListener('DOMContentLoaded', () => {
    updateInstallEntry();
    if (isAndroidDevice()) checkAlreadyInstalled().then(updateInstallEntry);
});

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(error => {
            console.warn('Service worker ARAH gagal didaftarkan:', error);
        });
    });
}
