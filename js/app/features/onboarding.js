// Tutorial ARAH: a welcome question after the first sign-in, then a small guide that walks the user through the
// first steps while they try them. It can be opened again from Settings.
//
// To add a tutorial for a new feature, add one entry to TUTORIAL_STEPS. Users who already finished the tutorial
// are offered only the steps they have not seen yet ("Ada panduan fitur baru").
//
//   id         unique and never changed (progress is stored by id)
//   icon       lucide icon name
//   title      short, imperative
//   text       one or two sentences on what and why
//   action     button label
//   go()       takes the user to the right place (page + form)
//   done()     true once the user has actually done it (checked every second)
//   available  optional; false hides the step (for example when the phone cannot do it)
const TUTORIAL_STEPS = [
    {
        id: 'account',
        icon: 'wallet',
        title: 'Tambah akun keuangan',
        text: 'Akun adalah tempat uangmu disimpan: rekening bank, e-wallet, atau uang tunai. Isi saldo yang ada sekarang.',
        action: 'Tambah akun',
        go() {
            switchPage('settings-accounts');
            openSettingsModal('account');
        },
        done: () => userAccounts.length > 0,
    },
    {
        id: 'category',
        icon: 'tags',
        title: 'Buat kategori',
        text: 'Kategori mengelompokkan transaksimu, misalnya Makan, Transport, atau Gaji. Mulai dari satu dulu.',
        action: 'Tambah kategori',
        go() {
            switchPage('settings-categories');
            openSettingsModal('category');
        },
        done: () =>
            userCategories.income.length +
                userCategories.expense.length +
                userCategories.neutral.length >
            0,
    },
    {
        id: 'transaction',
        icon: 'circle-plus',
        title: 'Catat transaksi pertama',
        text: 'Catat uang masuk atau keluar hari ini. Nanti cukup ketuk tombol + setiap ada transaksi.',
        action: 'Catat transaksi',
        go() {
            switchPage('dashboard');
            openTransactionModal();
        },
        done: () => transactions.length > 0,
    },
    {
        id: 'reports',
        icon: 'chart-no-axes-combined',
        title: 'Lihat laporan',
        text: 'Di Laporan kamu bisa melihat ke mana saja uangmu pergi setiap bulan.',
        action: 'Buka laporan',
        go() {
            switchPage('reports');
            tutorialState.visited.reports = true;
        },
        done: () => Boolean(tutorialState?.visited?.reports) || activePage === 'reports',
    },
    {
        id: 'reminder',
        icon: 'bell',
        title: 'Nyalakan pengingat harian',
        text: 'ARAH akan mengingatkanmu mencatat di jam 9 malam, hanya kalau hari itu kamu belum membuka ARAH.',
        action: 'Nyalakan',
        available: () =>
            !document.getElementById('notificationSection')?.classList.contains('hidden'),
        go() {
            switchPage('settings');
            if (typeof toggleNotifications === 'function') toggleNotifications();
        },
        done: () =>
            document.getElementById('notificationSwitch')?.getAttribute('aria-checked') === 'true',
    },
];

let tutorialState = null; // { status, seen: [], skipped: [], visited: {} }
let tutorialSteps = []; // the steps shown in the current run
let tutorialMinimized = false;
let tutorialTimer = null;
let tutorialLastDone = new Set();
let tutorialMode = 'full'; // 'full', or 'new' when only guides for new features are shown

function tutorialStorageKey() {
    const userId = window.ARAHAuth?.getSession?.()?.user?.id || 'anon';
    return `arahTutorial:${userId}`;
}

function loadTutorialState() {
    try {
        const raw = localStorage.getItem(tutorialStorageKey());
        return raw ? JSON.parse(raw) : null;
    } catch (_) {
        return null;
    }
}

function saveTutorialState() {
    try {
        localStorage.setItem(tutorialStorageKey(), JSON.stringify(tutorialState));
    } catch (_) {}
}

function availableTutorialSteps() {
    return TUTORIAL_STEPS.filter(step => (step.available ? step.available() : true));
}

function isTutorialStepDone(step) {
    try {
        return Boolean(step.done()) || tutorialState.skipped.includes(step.id);
    } catch (_) {
        return false;
    }
}

function currentTutorialStep() {
    return tutorialSteps.find(step => !isTutorialStepDone(step)) || null;
}

function anyBlockingModalOpen() {
    return [...document.querySelectorAll('.fixed.inset-0')].some(
        element =>
            element.id !== 'tutorialWelcomeModal' &&
            !element.classList.contains('hidden') &&
            getComputedStyle(element).display !== 'none'
    );
}

// ---- welcome modal ----
function openTutorialWelcome() {
    const modal = document.getElementById('tutorialWelcomeModal');
    if (!modal) return;
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    window.lucide?.createIcons?.();
}

function closeTutorialWelcome() {
    const modal = document.getElementById('tutorialWelcomeModal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.style.display = '';
}

function declineTutorial() {
    closeTutorialWelcome();
    tutorialState.status = 'dismissed';
    tutorialState.seen = TUTORIAL_STEPS.map(step => step.id);
    saveTutorialState();
}

function acceptTutorial() {
    closeTutorialWelcome();
    startTutorial(availableTutorialSteps());
}

// ---- the guide ----
function startTutorial(steps, mode = 'full') {
    tutorialSteps = steps;
    tutorialMode = mode;
    tutorialState.status = 'active';
    tutorialState.skipped = tutorialState.skipped.filter(id => !steps.some(step => step.id === id));
    tutorialState.seen = [...new Set([...tutorialState.seen, ...steps.map(step => step.id)])];
    saveTutorialState();
    tutorialMinimized = false;
    tutorialLastDone = new Set(steps.filter(isTutorialStepDone).map(step => step.id));
    renderTutorialPanel();
    clearInterval(tutorialTimer);
    tutorialTimer = setInterval(checkTutorialProgress, 900);
}

// Opened from Settings: the full tutorial again, with steps already done shown as done.
function openTutorialFromSettings() {
    if (!tutorialState) tutorialState = { status: 'new', seen: [], skipped: [], visited: {} };
    tutorialState.visited = {};
    tutorialState.skipped = [];
    startTutorial(availableTutorialSteps());
}

function runTutorialStep(stepId) {
    const step = tutorialSteps.find(item => item.id === stepId);
    if (!step) return;
    tutorialMinimized = true;
    renderTutorialPanel();
    step.go();
    saveTutorialState();
}

function skipTutorialStep(stepId) {
    if (!tutorialState.skipped.includes(stepId)) tutorialState.skipped.push(stepId);
    saveTutorialState();
    tutorialLastDone.add(stepId);
    renderTutorialPanel();
}

function toggleTutorialPanel(minimized = !tutorialMinimized) {
    tutorialMinimized = minimized;
    renderTutorialPanel();
}

function closeTutorial() {
    clearInterval(tutorialTimer);
    tutorialTimer = null;
    const done = !currentTutorialStep();
    tutorialState.status = done ? 'done' : 'dismissed';
    saveTutorialState();
    document.getElementById('tutorialPanel')?.classList.add('hidden');
}

function checkTutorialProgress() {
    if (tutorialState?.status !== 'active') return;
    if (activePage === 'reports' && !tutorialState.visited.reports) {
        tutorialState.visited.reports = true;
        saveTutorialState();
    }
    const nowDone = tutorialSteps.filter(isTutorialStepDone).map(step => step.id);
    const fresh = nowDone.filter(id => !tutorialLastDone.has(id));
    tutorialLastDone = new Set(nowDone);
    if (!fresh.length) return;
    // A step was just finished: open the guide again (once the form has closed) to show the next one.
    const reopen = () => {
        if (anyBlockingModalOpen()) return setTimeout(reopen, 500);
        tutorialMinimized = false;
        renderTutorialPanel(fresh[fresh.length - 1]);
    };
    reopen();
}

function renderTutorialPanel(justDoneId = '') {
    const panel = document.getElementById('tutorialPanel');
    if (!panel || !tutorialState) return;
    panel.classList.remove('hidden');

    const total = tutorialSteps.length;
    const doneCount = tutorialSteps.filter(isTutorialStepDone).length;
    const current = currentTutorialStep();
    const percent = total ? Math.round((doneCount / total) * 100) : 100;
    const justDone = TUTORIAL_STEPS.find(step => step.id === justDoneId);

    panel.classList.toggle('is-minimized', tutorialMinimized);

    if (tutorialMinimized) {
        panel.innerHTML = `
            <button type="button" class="tutorial-pill" onclick="toggleTutorialPanel(false)" aria-label="Buka tutorial">
                <span class="tutorial-pill-ring" style="--p:${percent}"><i data-lucide="${current ? current.icon : 'check'}" class="w-3.5 h-3.5"></i></span>
                <span class="min-w-0 text-left">
                    <span class="block text-[10px] font-bold uppercase tracking-wider text-blueSystem-500 dark:text-blue-300">${tutorialMode === 'new' ? 'Panduan fitur baru' : `Tutorial ${Math.min(doneCount + 1, total)}/${total}`}</span>
                    <span class="block truncate text-xs font-semibold text-slate-800 dark:text-white">${current ? escapeTutorialText(current.title) : 'Tutorial selesai'}</span>
                </span>
                <i data-lucide="chevron-up" class="w-4 h-4 shrink-0 text-slate-400"></i>
            </button>`;
        window.lucide?.createIcons?.();
        return;
    }

    const list = tutorialSteps
        .map((step, index) => {
            const done = isTutorialStepDone(step);
            const skipped = tutorialState.skipped.includes(step.id) && !step.done();
            const active = current && step.id === current.id;
            const badge = done
                ? `<span class="tutorial-step-badge is-done"><i data-lucide="check" class="w-3 h-3"></i></span>`
                : `<span class="tutorial-step-badge ${active ? 'is-active' : ''}">${index + 1}</span>`;
            const body = active
                ? `<p class="mt-1 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">${escapeTutorialText(step.text)}</p>
                   <div class="mt-3 flex items-center gap-2">
                       <button type="button" onclick="runTutorialStep('${step.id}')" class="flex-1 bg-blueSystem-500 hover:bg-blueSystem-600 text-white font-semibold py-2 rounded-xl text-xs transition-all">${escapeTutorialText(step.action)}</button>
                       <button type="button" onclick="skipTutorialStep('${step.id}')" class="px-3 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900">Lewati</button>
                   </div>`
                : '';
            return `
                <li class="tutorial-step ${active ? 'is-active' : ''} ${done ? 'is-done' : ''}">
                    ${badge}
                    <div class="min-w-0 flex-1">
                        <p class="text-xs font-semibold ${done ? 'text-slate-400 line-through decoration-slate-300' : 'text-slate-800 dark:text-white'}">${escapeTutorialText(step.title)}${skipped ? ' <span class="no-underline text-[10px] font-medium text-slate-400">(dilewati)</span>' : ''}</p>
                        ${body}
                    </div>
                </li>`;
        })
        .join('');

    const finished = !current;
    panel.innerHTML = `
        <div class="tutorial-card">
            <div class="flex items-center justify-between gap-2 px-4 pt-3">
                <div class="flex items-center gap-2 min-w-0">
                    <i data-lucide="graduation-cap" class="w-4 h-4 text-blueSystem-500 dark:text-blue-300"></i>
                    <p class="text-xs font-bold text-slate-900 dark:text-white">Tutorial ARAH</p>
                    <span class="text-[10px] font-semibold text-slate-400">${doneCount}/${total}</span>
                </div>
                <div class="flex items-center">
                    ${finished ? '' : `<button type="button" onclick="toggleTutorialPanel(true)" class="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900" aria-label="Kecilkan"><i data-lucide="chevron-down" class="w-4 h-4"></i></button>`}
                    <button type="button" onclick="closeTutorial()" class="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900" aria-label="Tutup tutorial"><i data-lucide="x" class="w-4 h-4"></i></button>
                </div>
            </div>
            <div class="mx-4 mt-2 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"><div class="h-full rounded-full bg-blueSystem-500 transition-all duration-500" style="width:${percent}%"></div></div>
            ${justDone && !finished ? `<p class="mx-4 mt-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Mantap! "${escapeTutorialText(justDone.title)}" selesai.</p>` : ''}
            ${
                finished
                    ? `<div class="px-4 py-4 text-center">
                           <div class="mx-auto w-11 h-11 rounded-full bg-emerald-50 dark:bg-emerald-950/30 text-emerald-500 flex items-center justify-center"><i data-lucide="party-popper" class="w-5 h-5"></i></div>
                           <p class="mt-2 text-sm font-bold text-slate-900 dark:text-white">Kamu siap pakai ARAH!</p>
                           <p class="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Tutorial ini bisa dibuka lagi kapan saja di Pengaturan.</p>
                           <button type="button" onclick="closeTutorial()" class="mt-3 w-full bg-blueSystem-500 hover:bg-blueSystem-600 text-white font-semibold py-2.5 rounded-xl text-xs">Selesai</button>
                       </div>`
                    : `<ol class="px-4 py-3 space-y-1">${list}</ol>`
            }
        </div>`;
    window.lucide?.createIcons?.();
}

function escapeTutorialText(value) {
    return String(value ?? '').replace(
        /[&<>"']/g,
        char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
    );
}

// Called by license.js once ARAH and the user's data have loaded.
window.arahOnboardingReady = function () {
    tutorialState = loadTutorialState();
    const steps = availableTutorialSteps();

    if (!tutorialState) {
        tutorialState = { status: 'new', seen: [], skipped: [], visited: {} };
        // Someone who already uses ARAH (new device, or from before the tutorial existed) is not asked.
        if (userAccounts.length > 0 || transactions.length > 0) {
            tutorialState.status = 'done';
            tutorialState.seen = TUTORIAL_STEPS.map(step => step.id);
            saveTutorialState();
            return;
        }
        saveTutorialState();
        openTutorialWelcome();
        return;
    }

    tutorialState.seen ||= [];
    tutorialState.skipped ||= [];
    tutorialState.visited ||= {};

    if (tutorialState.status === 'new') {
        openTutorialWelcome();
        return;
    }
    if (tutorialState.status === 'active') {
        startTutorial(steps);
        tutorialMinimized = true;
        renderTutorialPanel();
        return;
    }
    // Finished or declined earlier: offer only the guides for features added since.
    const fresh = steps.filter(step => !tutorialState.seen.includes(step.id));
    if (fresh.length) {
        startTutorial(fresh, 'new');
        tutorialMinimized = true;
        renderTutorialPanel();
    }
};
