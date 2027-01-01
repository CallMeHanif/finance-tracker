// Tutorial ARAH. After sign-in a new user is asked whether they want a guide; if yes, they go through every step
// (no skipping) while trying each one in the real app. The card shrinks into a pill while they work and comes back
// on its own when the step is done. It can be opened again from Settings.
//
// To add a step for a new feature, add one entry to TUTORIAL_STEPS:
//   id         unique, never changed
//   icon       lucide icon name
//   title      short, imperative
//   text       one or two sentences: what it is and why
//   action     label of the button that starts the step
//   go()       takes the user to the right place (page + form)
//   coach      optional; instead of opening the form for the user, dim the screen and point at each control they
//              should tap in turn: [{ target, text(el), done() }]. target is a selector (or a list; the first one
//              on screen is used), done() is true once that tap has happened
//   done()     true once the user has really done it (checked every second)
//   required   the user must have done it; users who have done all required steps are never asked again
//   available  optional; false leaves the step out (for example on a computer)
//   confirm    optional; a step the app cannot check gets an "I did it" button with this label after go()

const OB_VIDEO_ID = 'q5QNIbqdoUY';
const OB_VIDEO_URL = 'https://youtu.be/q5QNIbqdoUY';

const RECOMMENDED_CATEGORIES = {
    income: [
        ['Gaji', 'Uang masuk dari pekerjaan.'],
        ['Keuntungan', 'Uang masuk dari hasil penjualan, atau bagi hasil dari platform investasi.'],
        ['Hadiah', 'Uang masuk pemberian orang lain, misalnya hadiah ulang tahun atau THR.'],
    ],
    expense: [
        ['Otomotif', 'Kebutuhan kendaraan: servis, bensin, atau ojek online.'],
        ['Makan', 'Semua pengeluaran makan, supaya mudah dicek di akhir bulan.'],
        ['Langganan', 'Tagihan bulanan seperti WiFi, CapCut, Canva, dan langganan lainnya.'],
        ['Kebutuhan', 'Kebutuhan harian atau bulanan: air, listrik, IPL, laundry, dan lainnya.'],
        ['Hiburan', 'Buku, tiket konser, dan hiburan lainnya.'],
    ],
    neutral: [
        ['Hutang', 'Uang masuk dari pinjaman yang nanti harus kamu kembalikan.'],
        ['Piutang', 'Uang yang kamu pinjamkan ke orang lain dan nanti dikembalikan.'],
        [
            'Lainnya',
            'Uang masuk atau keluar yang tidak dihitung sebagai pemasukan atau pengeluaran.',
        ],
    ],
};
const OB_TYPE_LABEL = {
    income: ['Uang masuk', '#10b981', 'gaji, penjualan, hadiah.'],
    expense: ['Uang keluar', '#f43f5e', 'makan, bensin, langganan.'],
    neutral: [
        'Netral',
        '#94a3b8',
        'tidak dihitung sebagai uang masuk atau keluar, misalnya hutang dan piutang.',
    ],
};

const TUTORIAL_STEPS = [
    {
        id: 'account',
        required: true,
        icon: 'wallet',
        title: 'Tambah akun keuangan',
        text: 'Akun adalah tempat uangmu disimpan: rekening bank, e-wallet seperti GoPay atau DANA, atau uang tunai.',
        action: 'Tambah akun',
        go() {
            switchPage('settings');
        },
        coach: [
            {
                target: `#page-settings button[onclick="switchPage('settings-accounts')"]`,
                text: () =>
                    `${obTap()} <b>Akun Keuangan</b>. Di sini kamu menyimpan semua tempat uangmu: rekening, e-wallet, dan uang tunai.`,
                done: () => activePage === 'settings-accounts',
            },
            {
                target: `#page-settings-accounts button[onclick="openSettingsModal('account')"]`,
                text: () =>
                    `${obTap()} tombol <b>Tambah</b>, lalu isi nama akun, saldo yang ada sekarang, dan tanggalnya.`,
                done: () => obBlockingModalOpen(),
            },
        ],
        done: () => userAccounts.length > 0,
    },
    {
        id: 'category',
        required: true,
        icon: 'tags',
        title: 'Atur kategori',
        text: `Kategori mengelompokkan setiap transaksi.\nJika kamu bingung, kamu bisa pakai 11 kategori rekomendasi dari Hanif.`,
        action: 'Buat kategori sendiri',
        go() {
            switchPage('settings');
        },
        coach: [
            {
                target: `#page-settings button[onclick="switchPage('settings-categories')"]`,
                text: () =>
                    `${obTap()} <b>Kategori Transaksi</b>. Di sini kamu mengatur kelompok uang masuk, uang keluar, dan netral.`,
                done: () => activePage === 'settings-categories',
            },
            {
                target: `#page-settings-categories button[onclick="openSettingsModal('category')"]`,
                text: () =>
                    `${obTap()} tombol <b>Tambah</b>, lalu tulis nama kategori dan pilih jenisnya.`,
                done: () => obBlockingModalOpen(),
            },
        ],
        done: () =>
            userCategories.income.length +
                userCategories.expense.length +
                userCategories.neutral.length >
            0,
    },
    {
        id: 'transaction',
        required: true,
        icon: 'arrow-left-right',
        title: 'Catat transaksi pertama',
        text: 'Catat uang masuk atau keluar hari ini: pilih akun, kategori, lalu isi jumlahnya.',
        action: 'Catat transaksi',
        go() {
            // Phones have the + button in the bottom bar on every page; computers use the Transaksi page.
            if (obWide()) switchPage('transactions');
        },
        coach: [
            {
                target: [
                    '#inlineAddTransactionBtn',
                    '#bottomMobileNav button[onclick="openTransactionModal()"]',
                    'main button[onclick="openTransactionModal()"]',
                ],
                text: el =>
                    el?.closest('#bottomMobileNav')
                        ? `${obTap()} tombol <b>+</b> setiap ada uang masuk atau keluar. Coba catat satu transaksi hari ini.`
                        : `${obTap()} <b>Tambah Transaksi</b> setiap ada uang masuk atau keluar. Coba catat satu transaksi hari ini.`,
                done: () => obBlockingModalOpen(),
            },
        ],
        done: () => transactions.length > 0,
    },
    {
        id: 'install',
        icon: 'smartphone',
        title: 'Pasang ARAH di Layar Utama',
        text: 'Dengan begitu ARAH bisa dibuka seperti aplikasi biasa, langsung dari ikon di HP-mu.',
        action: 'Lihat caranya',
        confirm: 'Sudah terpasang',
        available: () => obIsMobile(),
        go() {
            openInstallApp();
        },
        done: () => obStandalone() || Boolean(ob.state.installConfirmed),
    },
    {
        id: 'reminder',
        icon: 'bell-ring',
        title: 'Nyalakan pengingat harian',
        text: 'Setiap malam ARAH mengingatkanmu untuk mencatat, supaya tidak ada transaksi yang terlewat.',
        action: 'Nyalakan pengingat',
        available: () =>
            obIsMobile() &&
            typeof isPushSupported === 'function' &&
            isPushSupported() &&
            !(typeof needsHomeScreenForPush === 'function' && needsHomeScreenForPush()),
        go() {
            switchPage('settings');
            toggleNotifications();
        },
        done: () =>
            document.getElementById('notificationSwitch')?.getAttribute('aria-checked') === 'true',
    },
];

// Feature icons on the first screen, on two orbits so every icon keeps the same distance from the logo, the cyan
// ring and the title: icon, colour, angle (degrees, clockwise from the right), radius, size (px).
// The inner orbit sits between the logo and the ring; the outer one only uses the diagonals, where there is room.
const OB_CHIPS = [
    ['tags', '#8b5cf6', -90, 74, 28],
    ['chart-pie', '#10b981', 0, 74, 26],
    ['arrow-left-right', '#f59e0b', 90, 74, 28],
    ['wallet', '#0ea5e9', 180, 74, 26],
    ['bell-ring', '#f43f5e', -132, 150, 24],
    ['smartphone', '#64748b', -46, 144, 22],
    ['hand-coins', '#14b8a6', 42, 150, 24],
    ['shield-check', '#6366f1', 136, 144, 22],
];

const ob = {
    state: {},
    steps: [],
    index: 0,
    view: '',
    minimized: false,
    timer: null,
    confirmCategories: false,
    cssReady: null,
    coach: null,
    coachUsed: false,
};

// ---------- helpers ----------
const obIsMobile = () =>
    (typeof isIosDevice === 'function' && isIosDevice()) ||
    (typeof isAndroidDevice === 'function' && isAndroidDevice());
const obWide = () => window.matchMedia('(min-width: 768px)').matches;
const obTap = () => (obWide() ? 'Klik' : 'Ketuk');
const obStandalone = () => typeof isInstalledApp === 'function' && isInstalledApp();

function obKey() {
    return `arahTutorial2:${window.ARAHAuth?.getSession?.()?.user?.id || 'anon'}`;
}
function obLoad() {
    try {
        return JSON.parse(localStorage.getItem(obKey())) || {};
    } catch (_) {
        return {};
    }
}
function obSave() {
    try {
        localStorage.setItem(obKey(), JSON.stringify(ob.state));
    } catch (_) {}
}
function obDone(step) {
    try {
        return Boolean(step.done());
    } catch (_) {
        return false;
    }
}
function obAvailableSteps() {
    return TUTORIAL_STEPS.filter(step => {
        try {
            return step.available ? step.available() : true;
        } catch (_) {
            return false;
        }
    });
}
function obEscape(value) {
    return String(value ?? '').replace(
        /[&<>"']/g,
        char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
    );
}
function obLoadCss() {
    if (!ob.cssReady) {
        ob.cssReady = new Promise(resolve => {
            const version = document
                .querySelector('script[src*="onboarding.js"]')
                ?.getAttribute('src')
                .split('?')[1];
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = `css/onboarding.css${version ? `?${version}` : ''}`;
            link.onload = resolve;
            link.onerror = resolve;
            document.head.appendChild(link);
        });
    }
    return ob.cssReady;
}
function obBlockingModalOpen() {
    return [...document.querySelectorAll('.fixed.inset-0')].some(
        element =>
            !element.classList.contains('hidden') && getComputedStyle(element).display !== 'none'
    );
}

// ---------- pieces of the hero ----------
function obRingHtml() {
    let dots = '';
    for (let i = 0; i < 28; i++) {
        const wave = (1 - Math.cos((2 * Math.PI * i) / 28)) / 2;
        const color = `rgb(${Math.round(34 * wave)},${Math.round(86 + 125 * wave)},${Math.round(163 + 75 * wave)})`;
        dots += `<span class="ob-dot" style="--i:${i}"><i style="--c:${color};--s:${(0.55 + 0.5 * wave).toFixed(2)};--o:${(0.45 + 0.55 * wave).toFixed(2)}"></i></span>`;
    }
    return `<div class="ob-halo"></div><div class="ob-ring">${dots}</div>`;
}
function obChipsHtml() {
    const orbit = outer =>
        OB_CHIPS.filter(([, , , radius]) => radius > 108 === outer)
            .map(([icon, color, angle, radius, size]) => {
                const index = OB_CHIPS.findIndex(chip => chip[0] === icon);
                const rad = (angle * Math.PI) / 180;
                const x = Math.round(Math.cos(rad) * radius);
                const y = Math.round(Math.sin(rad) * radius);
                return `<span class="ob-chip" style="--x:${x}px;--y:${y}px;--z:${size}px;--c:${color};--d:${(0.85 + index * 0.09).toFixed(2)}s;--f:${(3.4 + (index % 3) * 0.7).toFixed(1)}s"><span class="ob-chip-up"><span><i data-lucide="${icon}"></i></span></span></span>`;
            })
            .join('');
    return `<div class="ob-orbit is-in">${orbit(false)}</div><div class="ob-orbit is-out">${orbit(true)}</div>`;
}
function obProgressHtml() {
    return ob.steps
        .map((_, index) => {
            let state = '';
            if (ob.view === 'finish') state = 'is-done is-finish';
            else state = index < ob.index ? 'is-done' : index === ob.index ? 'is-current' : '';
            return `<span class="ob-seg ${state}" aria-hidden="true"><i></i></span>`;
        })
        .join('');
}

// ---------- views ----------
function obWelcomeHtml() {
    return `        <div class="ob-content">
            <div class="ob-rotator" aria-live="polite"><span>Selamat datang di ARAH</span><span>Butuh panduan?</span></div>
            <div class="ob-stage is-welcome">${obRingHtml()}${obChipsHtml()}<div class="ob-logo"><img src="./assets/icons/icon-192.png" alt="ARAH"></div></div>
            <div class="ob-actions">
                <button type="button" class="ob-btn" onclick="obAccept()">Ya</button>
                <button type="button" class="ob-link" onclick="obDecline()">Nanti saja</button>
            </div>
        </div>`;
}

function obVideoHtml(label, sub) {
    return `<a class="ob-video" href="${OB_VIDEO_URL}" target="_blank" rel="noopener">
            <span class="ob-video-thumb"><img src="https://i.ytimg.com/vi/${OB_VIDEO_ID}/mqdefault.jpg" alt="" loading="lazy"><span><i data-lucide="play" class="w-5 h-5"></i></span></span>
            <span class="min-w-0"><span class="block text-xs font-bold text-slate-900 dark:text-white">${label}</span>${sub ? `<span class="block text-[11px] text-slate-400">${sub}</span>` : ''}</span>
        </a>`;
}

function obCategoryExtraHtml() {
    return obVideoHtml(
        'Video tutorial ARAH',
        'Jika kamu masih bingung, kamu bisa buka tutorial berikut ya!'
    );
}

function obCategoryConfirmHtml() {
    const missing = obMissingRecommended();
    const groups = Object.entries(RECOMMENDED_CATEGORIES)
        .map(([type, items]) => {
            const [label, color] = OB_TYPE_LABEL[type];
            const rows = items
                .filter(([name]) => missing.some(([, missingName]) => missingName === name))
                .map(
                    ([name, note]) =>
                        `<li><b>${obEscape(name)}</b><span>${obEscape(note)}</span></li>`
                )
                .join('');
            return rows
                ? `<p class="ob-group"><span style="background:${color}"></span>${label}</p><ul class="ob-list">${rows}</ul>`
                : '';
        })
        .join('');
    return `<div class="ob-content">
            <p class="ob-eyebrow">Kategori rekomendasi</p>
            <h2 class="ob-title">Tambahkan ${missing.length} kategori ini?</h2>
            <p class="ob-text">Kategori <b>Netral</b> tidak dihitung sebagai uang masuk atau keluar. Semuanya bisa kamu ganti atau hapus nanti di Pengaturan.</p>
            <div class="ob-confirm-list">${groups}</div>
            <div class="ob-actions">
                <button type="button" class="ob-btn" onclick="obApplyRecommended()">Tambahkan ${missing.length} kategori</button>
                <button type="button" class="ob-link" onclick="obShowCategoryConfirm(false)">Kembali</button>
            </div>
        </div>`;
}

function obShowCategoryConfirm(show) {
    ob.confirmCategories = show;
    obRender();
}

function obStepHtml() {
    const step = ob.steps[ob.index];
    const finished = obDone(step);
    const isCategory = step.id === 'category';

    let actions;
    if (finished) {
        actions = `<button type="button" class="ob-btn" onclick="obNext()">Lanjut</button>`;
    } else if (isCategory) {
        const missing = obMissingRecommended().length;
        actions = `${missing ? `<button type="button" class="ob-btn" onclick="obShowCategoryConfirm(true)">Lihat kategori rekomendasi</button>` : ''}
            <button type="button" class="${missing ? 'ob-link' : 'ob-btn'}" onclick="obRunStep()">${obEscape(step.action)}</button>`;
    } else if (step.confirm && ob.state[`${step.id}Opened`]) {
        actions = `<button type="button" class="ob-btn" onclick="obConfirmStep()">${obEscape(step.confirm)}</button>
            <button type="button" class="ob-link" onclick="obRunStep()">${obEscape(step.action)} lagi</button>`;
    } else {
        actions = `<button type="button" class="ob-btn" onclick="obRunStep()">${obEscape(step.action)}</button>`;
    }

    return `        <div class="ob-content">
            <div class="ob-stage ">${obRingHtml()}<div class="ob-icon ${finished ? 'is-done' : ''}"><i data-lucide="${finished ? 'check' : step.icon}"></i></div></div>
            <p class="ob-eyebrow">Langkah ${ob.index + 1} dari ${ob.steps.length}</p>
            <h2 class="ob-title">${obEscape(step.title)}</h2>
            <p class="ob-text">${finished ? 'Langkah ini sudah selesai.' : obEscape(step.text).replace(/\n/g, '<br>')}</p>
            ${isCategory && !finished ? obCategoryExtraHtml() : ''}
            <div class="ob-actions">${actions}</div>
        </div>`;
}

function obFinishHtml() {
    const iosNote =
        typeof isIosDevice === 'function' && isIosDevice() && !obStandalone()
            ? `<p class="ob-text">Buka ARAH dari ikon di Layar Utama untuk menyalakan pengingat harian.</p>`
            : '';
    return `<div class="ob-content">
            <div class="ob-finish-ring">
                <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="ob-finish-track" cx="60" cy="60" r="52" fill="none" stroke-width="9"/><circle class="ob-finish-bar" cx="60" cy="60" r="52" fill="none" stroke-width="9" stroke-linecap="round"/></svg>
                <div class="ob-finish-check"><i data-lucide="check"></i></div>
            </div>
            <h2 class="ob-title">Panduannya Selesai!</h2>
            <p class="ob-text">Catat setiap transaksi, dan lihat kemana ARAH uangmu.</p>
            ${iosNote}
            ${obVideoHtml('Video tutorial ARAH', 'Jika kamu masih bingung, kamu bisa buka tutorial berikut ya!')}
            <div class="ob-actions"><button type="button" class="ob-btn" onclick="obClose('finished')">Mulai pakai ARAH</button></div>
        </div>`;
}

function obPillHtml() {
    if (ob.view === 'welcome') {
        return `<span class="ob-pill-ring" style="--p:0"><i data-lucide="sparkles"></i></span><span class="text-xs font-bold text-slate-800 dark:text-white">Butuh panduan?</span>`;
    }
    const step = ob.steps[ob.index];
    if (!step) return '';
    const percent = Math.round((ob.index / ob.steps.length) * 100);
    return `<span class="ob-pill-ring" style="--p:${percent}"><i data-lucide="${step.icon}"></i></span>
        <span class="min-w-0 text-left">
            <span class="block text-[10px] font-bold uppercase tracking-wider text-blueSystem-500 dark:text-blue-400">Langkah ${ob.index + 1}/${ob.steps.length}</span>
            <span class="block truncate text-xs font-semibold text-slate-800 dark:text-white">${obEscape(step.title)}</span>
        </span>
        <i data-lucide="chevron-down" class="w-4 h-4 shrink-0 text-slate-400"></i>`;
}

// ---------- rendering ----------
function obEnsureDom() {
    let overlay = document.getElementById('obOverlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'obOverlay';
        overlay.className = 'ob-overlay is-min is-gone';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', 'Tutorial ARAH');
        overlay.innerHTML = `<div class="ob-wrap"><div class="ob-progress" id="obProgress"></div><div class="ob-card" id="obCard"></div></div>`;
        // A tap outside the card shrinks the tutorial into the pill.
        overlay.addEventListener('click', event => {
            // A button that re-renders the card is no longer in the page when its click gets here.
            if (!event.target.isConnected || event.target.closest('.ob-card')) return;
            if (ob.view !== 'finish') obMinimize();
        });
        document.body.appendChild(overlay);

        const pill = document.createElement('button');
        pill.type = 'button';
        pill.id = 'obPill';
        pill.className = 'ob-pill';
        pill.setAttribute('aria-label', 'Buka tutorial');
        pill.onclick = () => obExpand();
        document.body.appendChild(pill);
    }
    return overlay;
}

function obRender() {
    const overlay = obEnsureDom();
    const progress = document.getElementById('obProgress');
    progress.innerHTML = ob.view === 'welcome' ? '' : obProgressHtml();
    progress.classList.toggle('hidden', ob.view === 'welcome');
    let card = ob.confirmCategories ? obCategoryConfirmHtml : obStepHtml;
    if (ob.view === 'welcome') card = obWelcomeHtml;
    if (ob.view === 'finish') card = obFinishHtml;
    document.getElementById('obCard').innerHTML = card();
    document.getElementById('obPill').innerHTML = ob.view === 'finish' ? '' : obPillHtml();
    window.lucide?.createIcons?.();
    return overlay;
}

function obExpand() {
    obCoachStop();
    ob.coachUsed = false;
    const overlay = obRender();
    overlay.classList.remove('is-gone');
    void overlay.offsetWidth; // start the transition from the minimized state
    overlay.classList.remove('is-min');
    document.getElementById('obPill')?.classList.remove('is-on');
    ob.minimized = false;
}

function obMinimize({ pill = true } = {}) {
    const overlay = document.getElementById('obOverlay');
    if (!overlay) return;
    ob.minimized = true;
    overlay.classList.add('is-min');
    if (pill) document.getElementById('obPill')?.classList.add('is-on');
    setTimeout(() => {
        if (ob.minimized) overlay.classList.add('is-gone');
    }, 560);
}

function obClose(status) {
    obCoachStop();
    clearInterval(ob.timer);
    ob.timer = null;
    ob.view = '';
    if (status) {
        ob.state.status = status;
        obSave();
    }
    const overlay = document.getElementById('obOverlay');
    overlay?.classList.add('is-min');
    document.getElementById('obPill')?.classList.remove('is-on');
    setTimeout(() => {
        overlay?.remove();
        document.getElementById('obPill')?.remove();
    }, 560);
}

// ---------- flow ----------
async function obShowWelcome() {
    await obLoadCss();
    ob.steps = obAvailableSteps();
    ob.view = 'welcome';
    obExpand();
}

function obAccept() {
    obStart({});
}

function obDecline() {
    obClose('declined');
}

async function obStart({ replay = false }) {
    await obLoadCss();
    ob.steps = obAvailableSteps();
    ob.index = replay ? 0 : ob.steps.findIndex(step => !obDone(step));
    ob.state.status = 'active';
    obSave();
    if (ob.index === -1) {
        obFinish();
        return;
    }
    ob.view = 'step';
    obExpand();
    clearInterval(ob.timer);
    ob.timer = setInterval(obTick, 900);
}

function obRunStep() {
    const step = ob.steps[ob.index];
    if (!step) return;
    if (step.confirm) {
        ob.state[`${step.id}Opened`] = true;
        obSave();
    }
    obMinimize({ pill: !step.coach });
    setTimeout(() => {
        step.go();
        if (step.coach) setTimeout(() => obCoachStart(step), 380);
    }, 120);
}

function obConfirmStep() {
    const step = ob.steps[ob.index];
    ob.state[`${step.id}Confirmed`] = true;
    obSave();
    obNext();
}

function obNext() {
    ob.confirmCategories = false;
    ob.index += 1;
    if (ob.index >= ob.steps.length) {
        obFinish();
        return;
    }
    ob.view = 'step';
    obExpand();
}

function obFinish() {
    clearInterval(ob.timer);
    ob.timer = null;
    ob.view = 'finish';
    ob.state.status = 'finished';
    obSave();
    obExpand();
    obConfetti();
}

function obTick() {
    if (ob.view !== 'step') return;
    const step = ob.steps[ob.index];
    if (!step) return;

    // The user closed the form without saving: point at the button again.
    if (
        ob.minimized &&
        step.coach &&
        ob.coachUsed &&
        !ob.coach &&
        !obDone(step) &&
        !obBlockingModalOpen()
    ) {
        obCoachStart(step);
        return;
    }

    if (!ob.minimized || !obDone(step)) return;
    // Done: come back once the user has closed the form they were filling in.
    if (obBlockingModalOpen()) return;
    obNext();
}

// ---------- coach marks: dim everything except the control the user should tap ----------
function obVisible(element) {
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
}
function obFindTarget(target) {
    for (const selector of [].concat(target)) {
        const element = [...document.querySelectorAll(selector)].find(obVisible);
        if (element) return element;
    }
    return null;
}

function obCoachStart(step) {
    obCoachStop();
    ob.coachUsed = true;
    const layer = document.createElement('div');
    layer.className = 'ob-coach';
    layer.innerHTML = `<div class="ob-spot"></div>
        <div class="ob-tip" role="status" aria-live="polite">
            <p class="ob-tip-count"></p>
            <p class="ob-tip-text"></p>
            <button type="button" class="ob-tip-back">Kembali ke panduan</button>
        </div>`;
    layer.querySelector('.ob-tip-back').onclick = () => obExpand();
    document.body.appendChild(layer);
    document.getElementById('obPill')?.classList.remove('is-on');

    ob.coach = { step, layer, index: -1, el: null, timer: setInterval(obCoachTick, 250) };
    document.addEventListener('click', obCoachGuard, true);
    document.addEventListener('scroll', obCoachPlace, true);
    window.addEventListener('resize', obCoachPlace);
    obCoachTick();
    requestAnimationFrame(() => layer.classList.add('is-on'));
}

function obCoachStop() {
    const coach = ob.coach;
    if (!coach) return;
    ob.coach = null;
    clearInterval(coach.timer);
    document.removeEventListener('click', obCoachGuard, true);
    document.removeEventListener('scroll', obCoachPlace, true);
    window.removeEventListener('resize', obCoachPlace);
    coach.layer.classList.remove('is-on');
    setTimeout(() => coach.layer.remove(), 450);
    if (ob.minimized) document.getElementById('obPill')?.classList.add('is-on');
}

function obCoachTick() {
    const coach = ob.coach;
    if (!coach) return;
    const items = coach.step.coach;
    const index = items.findIndex(item => !item.done());
    if (index === -1) {
        obCoachStop();
        return;
    }
    if (index !== coach.index || !coach.el?.isConnected || !obVisible(coach.el)) {
        const element = obFindTarget(items[index].target);
        if (!element) return; // the page is still drawing; try again on the next tick
        const changed = index !== coach.index;
        coach.index = index;
        coach.el = element;
        if (changed) {
            const tip = coach.layer.querySelector('.ob-tip');
            tip.querySelector('.ob-tip-count').textContent =
                items.length > 1 ? `${index + 1} dari ${items.length}` : '';
            tip.querySelector('.ob-tip-text').innerHTML = items[index].text(element);
            tip.classList.remove('is-new');
            void tip.offsetWidth;
            tip.classList.add('is-new');
            element.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
    }
    obCoachPlace();
}

function obCoachPlace() {
    const coach = ob.coach;
    if (!coach?.el) return;
    const rect = coach.el.getBoundingClientRect();
    const pad = 10;
    const spot = coach.layer.querySelector('.ob-spot');
    const radius = parseFloat(getComputedStyle(coach.el).borderTopLeftRadius) || 12;
    spot.style.width = `${rect.width + pad * 2}px`;
    spot.style.height = `${rect.height + pad * 2}px`;
    spot.style.borderRadius = `${Math.min(radius + pad, (rect.height + pad * 2) / 2)}px`;
    spot.style.transform = `translate(${rect.left - pad}px, ${rect.top - pad}px)`;

    // The text sits in the dark part, on whichever side of the button has more room.
    const tip = coach.layer.querySelector('.ob-tip');
    const gap = 26;
    const below = rect.top + rect.height / 2 < window.innerHeight / 2;
    const x = Math.min(
        Math.max(rect.left + rect.width / 2 - tip.offsetWidth / 2, 16),
        window.innerWidth - tip.offsetWidth - 16
    );
    const y = below ? rect.bottom + pad + gap : rect.top - pad - gap - tip.offsetHeight;
    tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}

// Only the highlighted control (and the text box) can be tapped while the screen is dimmed.
function obCoachGuard(event) {
    const coach = ob.coach;
    if (!coach) return;
    if (event.target.closest?.('.ob-tip')) return;
    if (coach.el?.contains(event.target)) {
        setTimeout(obCoachTick, 60);
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    coach.layer.classList.remove('is-nudge');
    void coach.layer.offsetWidth;
    coach.layer.classList.add('is-nudge');
}

// ---------- categories ----------
function obMissingRecommended() {
    const existing = [
        ...userCategories.income,
        ...userCategories.expense,
        ...userCategories.neutral,
    ].map(name => String(name).toLocaleLowerCase('id-ID'));
    return Object.entries(RECOMMENDED_CATEGORIES).flatMap(([type, items]) =>
        items
            .filter(([name]) => !existing.includes(name.toLocaleLowerCase('id-ID')))
            .map(([name]) => [type, name])
    );
}

function obApplyRecommended() {
    const missing = obMissingRecommended();
    missing.forEach(([type, name]) => userCategories[type].push(name));
    if (missing.length) commitDataChange();
    obNext();
}

// ---------- finish ----------
function obConfetti() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const colors = ['#0056a3', '#22d3ee', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6'];
    const money = ['💵', '💸', '🪙'];
    let pieces = '';
    for (let i = 0; i < 34; i++) {
        const style = `--x:${(Math.random() * 100).toFixed(1)}vw;--dx:${(Math.random() * 30 - 15).toFixed(1)}vw;--r:${Math.round(Math.random() * 720 - 360)}deg;--d:${(1.4 + Math.random() * 0.6).toFixed(2)}s;--t:${(1.8 + Math.random() * 1.2).toFixed(2)}s;--c:${colors[i % colors.length]}`;
        pieces +=
            i % 4 === 0
                ? `<span class="ob-cf is-money" style="${style}">${money[i % money.length]}</span>`
                : `<span class="ob-cf" style="${style}"></span>`;
    }
    const layer = document.createElement('div');
    layer.className = 'ob-confetti';
    layer.innerHTML = pieces;
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 4800);
}

// ---------- entry points ----------
function openTutorialFromSettings() {
    ob.state = obLoad();
    obStart({ replay: true });
}

// Called by license.js once ARAH and the user's data have loaded.
window.arahOnboardingReady = function () {
    // Give the notification switch a moment to show its real state.
    setTimeout(() => {
        if (!obDecideOnLoad()) window.arahPromoReady?.();
    }, 900);
};

// Returns whether the tutorial opens.
function obDecideOnLoad() {
    ob.state = obLoad();
    const steps = obAvailableSteps();
    const requiredDone = steps.filter(step => step.required).every(obDone);

    if (ob.state.status === 'active') {
        obStart({});
        return true;
    }
    if (!requiredDone) {
        if (ob.state.status === 'declined') return false;
        obShowWelcome();
        return true;
    }

    // iPhone: reminders only work in the installed app, which has its own storage. A new account that opens the
    // installed app for the first time continues the tutorial there with the reminder step.
    const createdAt = Date.parse(window.ARAHAuth?.getSession?.()?.user?.created_at || '');
    const isNewAccount = createdAt && Date.now() - createdAt < 3 * 24 * 60 * 60 * 1000;
    const reminder = steps.find(step => step.id === 'reminder');
    if (
        obStandalone() &&
        isNewAccount &&
        ob.state.status !== 'finished' &&
        reminder &&
        !obDone(reminder)
    ) {
        obStart({});
        return true;
    }
    return false;
}
