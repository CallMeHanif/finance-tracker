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
//   done()     true once the user has really done it (checked every second)
//   doneText   short line shown when the step is finished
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
        text: 'Akun adalah tempat uangmu disimpan: rekening bank, e-wallet seperti GoPay atau DANA, atau uang tunai. Isi saldo yang ada sekarang supaya ARAH bisa menghitung sisa uangmu.',
        action: 'Tambah akun',
        doneText: 'Akun keuangan tersimpan',
        go() {
            switchPage('settings-accounts');
            openSettingsModal('account');
        },
        done: () => userAccounts.length > 0,
    },
    {
        id: 'category',
        required: true,
        icon: 'tags',
        title: 'Atur kategori',
        text: 'Kategori mengelompokkan setiap transaksi, supaya di Laporan kamu tahu uangmu datang dari mana dan habis ke mana.',
        action: 'Buat kategori sendiri',
        doneText: 'Kategori siap dipakai',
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
        required: true,
        icon: 'arrow-left-right',
        title: 'Catat transaksi pertama',
        text: 'Catat uang masuk atau keluar hari ini: pilih akun, kategori, lalu isi jumlahnya. Ke depannya cukup ketuk tombol + setiap ada transaksi.',
        action: 'Catat transaksi',
        doneText: 'Transaksi pertama tercatat',
        go() {
            switchPage('dashboard');
            openTransactionModal();
        },
        done: () => transactions.length > 0,
    },
    {
        id: 'reports',
        icon: 'chart-pie',
        title: 'Lihat laporan',
        text: 'Di Laporan kamu bisa melihat ke mana saja uangmu pergi setiap bulan, per kategori dan per akun.',
        action: 'Buka laporan',
        doneText: 'Kamu sudah tahu letak Laporan',
        go() {
            switchPage('reports');
        },
        done: () => Boolean(ob.state.reportsSeen),
    },
    {
        id: 'install',
        icon: 'smartphone',
        title: 'Pasang ARAH di Layar Utama',
        text: 'Dengan begitu ARAH bisa dibuka seperti aplikasi biasa, langsung dari ikon di HP-mu.',
        action: 'Lihat caranya',
        confirm: 'Sudah terpasang',
        doneText: 'ARAH terpasang di HP',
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
        doneText: 'Pengingat harian menyala',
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

// Feature icons around the logo on the first screen: icon, colour, x, y, size (px from the centre).
const OB_CHIPS = [
    ['tags', '#8b5cf6', 40, -109, 34],
    ['arrow-left-right', '#f59e0b', 94, -44, 40],
    ['chart-pie', '#10b981', 109, 40, 34],
    ['bell-ring', '#f43f5e', 44, 94, 38],
    ['hand-coins', '#14b8a6', -40, 109, 34],
    ['shield-check', '#6366f1', -94, 44, 36],
    ['wallet', '#0ea5e9', -109, -40, 42],
    ['smartphone', '#64748b', -44, -94, 30],
];

const ob = {
    state: {},
    steps: [],
    index: 0,
    view: '',
    minimized: false,
    justDone: '',
    timer: null,
    reportsSince: 0,
    cssReady: null,
};

// ---------- helpers ----------
const obIsMobile = () =>
    (typeof isIosDevice === 'function' && isIosDevice()) ||
    (typeof isAndroidDevice === 'function' && isAndroidDevice());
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
    return `<div class="ob-halo"></div><div class="ob-orbit"></div><div class="ob-ring">${dots}</div>`;
}
function obChipsHtml() {
    return OB_CHIPS.map(
        ([icon, color, x, y, size], index) =>
            `<span class="ob-chip" style="--x:${x}px;--y:${y}px;--z:${size}px;--c:${color};--d:${(0.85 + index * 0.09).toFixed(2)}s;--f:${(3.4 + (index % 3) * 0.7).toFixed(1)}s"><span><i data-lucide="${icon}"></i></span></span>`
    ).join('');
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
const OB_MIN_BUTTON = `<button type="button" class="ob-min-btn" onclick="obMinimize()" aria-label="Kecilkan tutorial"><i data-lucide="chevron-up" class="w-4 h-4"></i></button>`;

// ---------- views ----------
function obWelcomeHtml() {
    return `${OB_MIN_BUTTON}
        <div class="ob-content">
            <div class="ob-rotator" aria-live="polite"><span>Selamat datang di ARAH</span><span>Butuh panduan?</span></div>
            <div class="ob-stage">${obRingHtml()}${obChipsHtml()}<div class="ob-logo"><img src="./assets/icons/icon-192.png" alt="ARAH"></div></div>
            <p class="ob-text">Kami pandu kamu menyiapkan ARAH langkah demi langkah, sambil langsung mencobanya. Cukup sekitar 3 menit.</p>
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
    const types = Object.entries(OB_TYPE_LABEL)
        .map(([type, [label, color, about]]) => {
            const tags = RECOMMENDED_CATEGORIES[type]
                .map(([name]) => `<span class="ob-tag">${obEscape(name)}</span>`)
                .join('');
            return `<div class="ob-type"><span class="ob-type-dot" style="background:${color}"></span><div><b>${label}</b>: ${about}<div class="ob-tags">${tags}</div></div></div>`;
        })
        .join('');
    return `<div class="ob-types">${types}</div>${obVideoHtml('Video tutorial ARAH', 'Lihat cara pakai ARAH dari awal di YouTube.')}`;
}

function obStepHtml() {
    const step = ob.steps[ob.index];
    const finished = obDone(step);
    const isCategory = step.id === 'category';
    const note = ob.justDone ? `<p class="ob-done-note">✓ ${obEscape(ob.justDone)}</p>` : '';

    let actions;
    if (finished) {
        actions = `<button type="button" class="ob-btn" onclick="obNext()">Lanjut</button>`;
    } else if (isCategory) {
        const missing = obMissingRecommended().length;
        actions = `${missing ? `<button type="button" class="ob-btn" onclick="obApplyRecommended()">Pakai ${missing} kategori rekomendasi</button>` : ''}
            <button type="button" class="${missing ? 'ob-link' : 'ob-btn'}" onclick="obRunStep()">${obEscape(step.action)}</button>`;
    } else if (step.confirm && ob.state[`${step.id}Opened`]) {
        actions = `<button type="button" class="ob-btn" onclick="obConfirmStep()">${obEscape(step.confirm)}</button>
            <button type="button" class="ob-link" onclick="obRunStep()">${obEscape(step.action)} lagi</button>`;
    } else {
        actions = `<button type="button" class="ob-btn" onclick="obRunStep()">${obEscape(step.action)}</button>`;
    }

    return `${OB_MIN_BUTTON}
        <div class="ob-content">
            <div class="ob-stage ${isCategory ? 'is-small' : ''}">${obRingHtml()}<div class="ob-icon ${finished ? 'is-done' : ''}"><i data-lucide="${finished ? 'check' : step.icon}"></i></div></div>
            ${note}
            <p class="ob-eyebrow">Langkah ${ob.index + 1} dari ${ob.steps.length}</p>
            <h2 class="ob-title">${obEscape(step.title)}</h2>
            <p class="ob-text">${finished ? 'Langkah ini sudah selesai.' : obEscape(step.text)}</p>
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
            <h2 class="ob-title">ARAH sudah siap untuk digunakan!</h2>
            <p class="ob-text">Catat setiap transaksi, lalu lihat Laporan di akhir bulan untuk tahu ke mana uangmu pergi.</p>
            ${iosNote}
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
    let card = obStepHtml;
    if (ob.view === 'welcome') card = obWelcomeHtml;
    if (ob.view === 'finish') card = obFinishHtml;
    document.getElementById('obCard').innerHTML = card();
    document.getElementById('obPill').innerHTML = ob.view === 'finish' ? '' : obPillHtml();
    window.lucide?.createIcons?.();
    return overlay;
}

function obExpand() {
    const overlay = obRender();
    overlay.classList.remove('is-gone');
    void overlay.offsetWidth; // start the transition from the minimized state
    overlay.classList.remove('is-min');
    document.getElementById('obPill')?.classList.remove('is-on');
    ob.minimized = false;
    obSyncTips();
}

function obMinimize() {
    const overlay = document.getElementById('obOverlay');
    if (!overlay) return;
    ob.minimized = true;
    overlay.classList.add('is-min');
    document.getElementById('obPill')?.classList.add('is-on');
    setTimeout(() => {
        if (ob.minimized) overlay.classList.add('is-gone');
    }, 560);
}

function obClose(status) {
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
    obHideTips();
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
    if (replay) ob.state.reportsSeen = false;
    ob.index = replay ? 0 : ob.steps.findIndex(step => !obDone(step));
    ob.justDone = '';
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
    if (step.id === 'reports') ob.reportsSince = 0;
    obMinimize();
    setTimeout(() => step.go(), 120);
}

function obConfirmStep() {
    const step = ob.steps[ob.index];
    ob.state[`${step.id}Confirmed`] = true;
    obSave();
    obNext(step.doneText);
}

function obNext(doneText = '') {
    ob.justDone = doneText;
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
    obHideTips();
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

    // Laporan counts as seen after a short look at the page.
    if (step.id === 'reports' && activePage === 'reports') {
        ob.reportsSince ||= Date.now();
        if (Date.now() - ob.reportsSince > 2500 && !ob.state.reportsSeen) {
            ob.state.reportsSeen = true;
            obSave();
        }
    }

    obSyncTips();

    if (!ob.minimized || !obDone(step)) return;
    // Done: come back once the user has closed the form they were filling in.
    if (obBlockingModalOpen()) return;
    obNext(step.doneText);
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
    obNext(`${missing.length} kategori ditambahkan`);
}

function obFillCategory(type, name) {
    const nameInput = document.getElementById('setup-cat-name');
    const typeInput = document.getElementById('setup-cat-type');
    if (nameInput) nameInput.value = name;
    if (typeInput) typeInput.value = type;
    nameInput?.focus();
}

function obSyncTips() {
    const modal = document.getElementById('setupCategoryModal');
    const show =
        ob.view === 'step' &&
        ob.steps[ob.index]?.id === 'category' &&
        modal &&
        !modal.classList.contains('hidden');
    if (!show) {
        obHideTips();
        return;
    }
    if (document.getElementById('obTips')) return;

    modal.classList.add('ob-push-down');
    const groups = Object.entries(RECOMMENDED_CATEGORIES)
        .map(([type, items]) => {
            const [label, color] = OB_TYPE_LABEL[type];
            const rows = items
                .map(
                    ([name, note]) =>
                        `<button type="button" class="ob-tip" onclick="obFillCategory('${type}', '${obEscape(name)}')"><b>${obEscape(name)}</b>${obEscape(note)}</button>`
                )
                .join('');
            return `<p class="mt-3 mb-1 px-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400"><span class="w-2 h-2 rounded-full" style="background:${color}"></span>${label}</p>${rows}`;
        })
        .join('');
    const tips = document.createElement('aside');
    tips.id = 'obTips';
    tips.className = 'ob-tips';
    tips.innerHTML = `<p class="px-2 text-sm font-bold text-slate-900 dark:text-white">Contoh kategori</p>
        <p class="px-2 mt-0.5 text-[11px] leading-relaxed text-slate-400">Ketuk salah satu untuk mengisi form. Kategori <b>Netral</b> tidak dihitung sebagai uang masuk atau keluar.</p>
        ${groups}
        ${obVideoHtml('Tonton video tutorial ARAH', '')}`;
    document.body.appendChild(tips);
    window.lucide?.createIcons?.();
}

function obHideTips() {
    document.getElementById('obTips')?.remove();
    document.getElementById('setupCategoryModal')?.classList.remove('ob-push-down');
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
    setTimeout(obDecideOnLoad, 900);
};

function obDecideOnLoad() {
    ob.state = obLoad();
    const steps = obAvailableSteps();
    const requiredDone = steps.filter(step => step.required).every(obDone);

    if (ob.state.status === 'active') {
        obStart({});
        return;
    }
    if (!requiredDone) {
        if (ob.state.status !== 'declined') obShowWelcome();
        return;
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
        ob.state.reportsSeen = true;
        obStart({});
    }
}
