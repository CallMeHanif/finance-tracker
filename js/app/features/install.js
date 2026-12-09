// Install ARAH to the home screen (PWA) and register the service worker.
let installPromptEvent = null;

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

function updateInstallEntry() {
    const entry = document.getElementById('installAppSection');
    if (entry) entry.classList.toggle('hidden', isInstalledApp());
}

function showInstallGuide(mode) {
    document.querySelectorAll('[data-install-guide]').forEach(block => {
        block.classList.toggle('hidden', block.dataset.installGuide !== mode);
    });
    document.getElementById('installAppModal')?.classList.remove('hidden');
    lucide.createIcons();
}

async function openInstallApp() {
    // Chrome / Edge / Android: the browser's own install dialog.
    if (installPromptEvent) {
        const promptEvent = installPromptEvent;
        installPromptEvent = null;
        promptEvent.prompt();
        await promptEvent.userChoice.catch(() => null);
        updateInstallEntry();
        return;
    }

    showInstallGuide(isIosDevice() ? 'ios' : 'other');
}

function closeInstallApp() {
    document.getElementById('installAppModal')?.classList.add('hidden');
}

function handleInstallBackdrop(event) {
    if (event.target === event.currentTarget) closeInstallApp();
}

window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    installPromptEvent = event;
});

window.addEventListener('appinstalled', () => {
    installPromptEvent = null;
    updateInstallEntry();
    closeInstallApp();
});

window.addEventListener('DOMContentLoaded', updateInstallEntry);

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(error => {
            console.warn('Service worker ARAH gagal didaftarkan:', error);
        });
    });
}
