// Langganan: what the user pays every month or year. Only expenses in the category "Langganan"
// count. Payments with the same name belong to one subscription, and its status follows them, so
// it is never stored. A saved record only holds what the user added or changed by hand.
let subscriptions = [];
// Names the user marked as "Bukan Langganan".
let excludedSubscriptionNames = [];
let subscriptionsState = 'loading';
let subscriptionsVersion = 0;
let subscriptionDetailId = null;
let subscriptionFormCycle = 'monthly';
let subscriptionCycleFilter = '';
let subscriptionStatusFilter = '';
let subscriptionFormDate = '';

const SUB_MONTHS =
    'januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|' +
    'jan|feb|mar|apr|jun|jul|agu|agt|sep|sept|okt|nov|des';
const SUB_NAME_TAIL = new RegExp(`\\s+(?:(?:${SUB_MONTHS})(?:\\s+(?:20)?\\d{2})?|20\\d{2})$`, 'i');
// A payment this many days before a renewal still counts for that renewal.
const SUB_EARLY_DAYS = { monthly: 7, yearly: 30 };
// ---------- names, dates and payments ----------
// "Bayar listrik Desember 2026" and "bayar listrik" are the same subscription.
function subNameKey(name) {
    const key = normalizeText(name).toLocaleLowerCase('id-ID').replace(/\s+/g, ' ');
    return key.replace(SUB_NAME_TAIL, '').trim() || key;
}

// The same name without the month, for new subscriptions.
function subCleanName(name) {
    const text = normalizeText(name);
    return text.replace(SUB_NAME_TAIL, '').trim() || text;
}

function subAddDays(date, days) {
    const [year, month, day] = date.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function subDaysBetween(from, to) {
    return Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
}

// The renewal date count periods after start; the 31st becomes the last day of a shorter month.
function subAddPeriods(start, count, cycle) {
    const [year, month, day] = start.split('-').map(Number);
    const index = year * 12 + (month - 1) + count * (cycle === 'yearly' ? 12 : 1);
    const lastDay = new Date(Date.UTC(Math.floor(index / 12), (index % 12) + 1, 0)).getUTCDate();
    return [
        Math.floor(index / 12),
        String((index % 12) + 1).padStart(2, '0'),
        String(Math.min(day, lastDay)).padStart(2, '0'),
    ].join('-');
}

function subIsExpense(transaction) {
    return (
        !transaction.isTransfer &&
        !transaction.loanId &&
        Number(transaction.credit) > 0 &&
        subIsSubscriptionCategory(transaction.category)
    );
}

// Expenses in the category Langganan, grouped by name, newest first.
function subPaymentsByName() {
    const groups = new Map();
    transactions.forEach(transaction => {
        if (!subIsExpense(transaction) || !/^\d{4}-\d{2}-\d{2}$/.test(transaction.date)) return;
        const key = subNameKey(transaction.name);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(transaction);
    });
    groups.forEach(list => list.sort((a, b) => b.date.localeCompare(a.date)));
    return groups;
}

function subStatus(subscription, payments) {
    const { cycle, date } = subscription;
    const today = getToday();
    const last = payments[0]?.date || '';
    const covered = last ? subAddDays(last, SUB_EARLY_DAYS[cycle]) : '';

    let periods = 0;
    while (covered && subAddPeriods(date, periods, cycle) <= covered) periods += 1;
    const due = subAddPeriods(date, periods, cycle);

    const month = today.slice(0, 7);
    const unpaid = due.slice(0, 7) <= month;
    const paid = !unpaid && Boolean(covered) && covered >= subAddPeriods(due, -1, cycle);
    const paidThisMonth = !unpaid && last.startsWith(month);
    return { due, unpaid, paid, paidThisMonth, days: subDaysBetween(today, due) };
}

function subIsSubscriptionCategory(category) {
    return /\b(ber)?langganan\b|\bsubscriptions?\b/i.test(normalizeText(category));
}

// Subscriptions that exist only because of the category of their transactions. They are not
// saved until the user edits or stops one; the saved record then takes over.
function subFromCategory(groups) {
    const saved = new Set(subscriptions.map(item => subNameKey(item.name)));
    const savedIds = new Set(subscriptions.map(item => item.id));
    const today = getToday();
    const found = [];

    groups.forEach((payments, key) => {
        if (!key || saved.has(key) || excludedSubscriptionNames.includes(key)) return;
        const [last, previous] = payments;
        const cycle =
            previous && subDaysBetween(previous.date, last.date) >= 300 ? 'yearly' : 'monthly';
        // Not paid for two periods in a row: the user has most likely stopped it.
        const stopped = subAddPeriods(last.date, 2, cycle) < today;
        let id = `auto:${key}`;
        while (savedIds.has(id)) id += '+';
        found.push({
            kind: 'subscription',
            id,
            name: subCleanName(last.name),
            amount: Number(last.credit),
            cycle,
            date: last.date,
            account: last.account,
            category: last.category,
            status: stopped ? 'stopped' : 'active',
        });
    });
    return found;
}

function subWithStatus() {
    const groups = subPaymentsByName();
    return [...subscriptions, ...subFromCategory(groups)]
        .map(subscription => {
            const payments = groups.get(subNameKey(subscription.name)) || [];
            return { ...subscription, payments, ...subStatus(subscription, payments) };
        })
        .sort((a, b) => a.due.localeCompare(b.due) || a.name.localeCompare(b.name, 'id-ID'));
}

// The part of a listed subscription that is saved.
function subRecord(item) {
    const { kind, id, name, amount, cycle, date, account, category, status } = item;
    return { kind, id, name, amount, cycle, date, account, category, status };
}

// ---------- loading and saving ----------
function normalizeSubscription(record) {
    const date = normalizeDateValue(record?.date);
    const subscription = {
        kind: 'subscription',
        id: normalizeText(record?.id),
        name: normalizeText(record?.name),
        amount: Math.max(0, normalizeMoney(record?.amount)),
        cycle: record?.cycle === 'yearly' ? 'yearly' : 'monthly',
        date,
        account: normalizeText(record?.account),
        category: normalizeText(record?.category),
        status: record?.status === 'stopped' ? 'stopped' : 'active',
    };
    const valid =
        subscription.id &&
        subscription.name &&
        subscription.amount > 0 &&
        /^\d{4}-\d{2}-\d{2}$/.test(date);
    return valid ? subscription : null;
}

async function loadSubscriptions() {
    if (!window.ARAHSubscriptions) return;
    const versionAtStart = subscriptionsVersion;

    try {
        const records = await window.ARAHSubscriptions.load();
        // Something was saved while this was loading: what is on screen is newer.
        if (versionAtStart !== subscriptionsVersion) return;
        subscriptions = records
            .filter(record => record.kind === 'subscription')
            .map(normalizeSubscription)
            .filter(item => item && subIsSubscriptionCategory(item.category));
        excludedSubscriptionNames = records
            .filter(record => record.kind === 'excluded')
            .map(record => record.name);
        subscriptionsState = 'ready';
    } catch (error) {
        console.warn('Langganan belum dapat dimuat:', error);
        if (subscriptionsState !== 'ready') subscriptionsState = 'error';
    }
    refreshSubscriptionViews();
}

function refreshSubscriptionViews() {
    renderSubscriptionShortcut();
    if (activePage.startsWith('subscriptions')) renderDashboard();
}

// Runs one write; the screen only changes after it worked.
async function writeSubscription(action, apply) {
    subscriptionsVersion += 1;
    try {
        await action();
        apply();
        subscriptionsVersion += 1;
        refreshSubscriptionViews();
        return true;
    } catch (error) {
        console.error('Gagal menyimpan langganan:', error);
        alert('Langganan belum tersimpan. Periksa internet lalu coba lagi.');
        return false;
    }
}

function putSubscription(subscription) {
    const name = subNameKey(subscription.name);
    const wasExcluded = excludedSubscriptionNames.includes(name);
    return writeSubscription(
        async () => {
            await window.ARAHSubscriptions.save(subscription);
            if (wasExcluded) await window.ARAHSubscriptions.remove(`excluded:${name}`);
        },
        () => {
            subscriptions = [
                ...subscriptions.filter(item => item.id !== subscription.id),
                subscription,
            ];
            excludedSubscriptionNames = excludedSubscriptionNames.filter(item => item !== name);
        }
    );
}

// Called after an account got a new name.
async function renameSubscriptionAccount(oldName, newName) {
    if (oldName === newName) return;
    for (const item of subscriptions.filter(entry => entry.account === oldName)) {
        await putSubscription({ ...item, account: newName });
    }
}

// Called by "Hapus Seluruh Data".
function clearSubscriptions() {
    return writeSubscription(
        () => window.ARAHSubscriptions.clear(),
        () => {
            subscriptions = [];
            excludedSubscriptionNames = [];
        }
    );
}

// ---------- pieces ----------
// The same classes as on the Dashboard, Transaksi and Pinjaman pages.
const SUB_CARD =
    'bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm';
const SUB_PRIMARY_BUTTON =
    'inline-flex items-center justify-center gap-1.5 border border-transparent bg-blueSystem-500 hover:bg-blueSystem-600 text-white px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors';
const SUB_SECONDARY_BUTTON =
    'inline-flex items-center justify-center gap-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-blueSystem-500 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors';

// Shorter amounts, so the three totals fit side by side in the blue card on a phone.
function subHeroMoney(amount) {
    return formatRupiah(amount).replace(/,00$/, '');
}

function subCycleText(item) {
    return item.cycle === 'yearly' ? 'Tahunan' : 'Bulanan';
}

function subStatusText(item) {
    if (item.status === 'stopped') return 'Sudah Berhenti';
    return item.paid ? 'Sudah Lunas' : 'Belum Dibayar';
}

function subDueText(item) {
    if (item.days < 0) return `Telat ${-item.days} hari`;
    if (item.days === 0) return 'Hari ini';
    return item.days === 1 ? 'Besok' : `${item.days} hari lagi`;
}

function subStatusClass(item) {
    if (item.status === 'stopped')
        return 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300';
    if (item.paid)
        return 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400';
    return item.days < 0
        ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400'
        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400';
}

function subChipHtml(text, classes) {
    return `<span class="inline-block max-w-full truncate rounded px-1.5 py-0.5 text-[10px] font-semibold ${classes}">${escapeHtml(text)}</span>`;
}

// The same row as "Transaksi Terbaru" on the Dashboard, without the icon.
function subListRowHtml({ action, title, details, amount, amountClass, chip }) {
    return `
        <button type="button" onclick="${action}" class="w-full px-4 py-3.5 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-900/60 transition-colors">
            <span class="min-w-0 flex-1">
                <span class="block text-xs font-semibold text-slate-900 dark:text-white truncate">${escapeHtml(title)}</span>
                <span class="mt-1 block text-[10px] text-slate-400 truncate">${details.map(escapeHtml).join('<span class="mx-1">•</span>')}</span>
            </span>
            <span class="shrink-0 text-right" style="max-width: 46%;">
                <span class="block text-xs font-bold whitespace-nowrap ${amountClass}">${formatRupiah(amount, true)}</span>
                <span class="mt-1 block">${chip}</span>
            </span>
        </button>`;
}

const SUB_EXPENSE_TEXT = 'text-rose-600 dark:text-rose-400';

function subOpenAction(item) {
    return `openSubscriptionDetail(decodeActionValue('${encodeActionValue(item.id)}'))`;
}

function subBillRowHtml(item) {
    return subListRowHtml({
        action: subOpenAction(item),
        title: item.name,
        details: [`Jatuh tempo ${formatDate(item.due)}`, subCycleText(item)],
        amount: item.amount,
        amountClass: SUB_EXPENSE_TEXT,
        chip: subChipHtml(
            subDueText(item),
            subStatusClass(item.unpaid ? item : { status: 'stopped' })
        ),
    });
}

// "Langganan Kamu": columns on a computer, two lines on a phone.
const SUB_TABLE_COLUMNS =
    'md:grid md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.1fr)_minmax(0,1.2fr)] md:gap-4';

function subTableHeadHtml() {
    return `
        <div class="hidden ${SUB_TABLE_COLUMNS} px-4 py-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
            <span>Nama</span><span>Siklus</span><span>Jatuh Tempo</span><span>Status</span><span class="text-right">Biaya</span>
        </div>`;
}

function subTableRowHtml(item) {
    const stopped = item.status === 'stopped';
    const due = stopped ? '-' : formatDate(item.due);
    const chip = subChipHtml(subStatusText(item), subStatusClass(item));
    const cell = 'hidden md:block text-xs text-slate-500 dark:text-slate-400';
    return `
        <button type="button" onclick="${subOpenAction(item)}" class="w-full px-4 py-3.5 flex items-center gap-3 ${SUB_TABLE_COLUMNS} text-left hover:bg-slate-50 dark:hover:bg-slate-900/60 transition-colors">
            <span class="min-w-0 flex-1">
                <span class="block text-xs font-semibold text-slate-900 dark:text-white truncate">${escapeHtml(item.name)}</span>
                <span class="md:hidden mt-1 block text-[10px] text-slate-400 truncate">${stopped ? '' : `Jatuh tempo ${escapeHtml(due)}<span class="mx-1">•</span>`}${subCycleText(item)}</span>
            </span>
            <span class="${cell}">${subCycleText(item)}</span>
            <span class="${cell}">${escapeHtml(due)}</span>
            <span class="hidden md:flex md:items-center">${chip}</span>
            <span class="shrink-0 text-right">
                <span class="block text-xs font-bold whitespace-nowrap ${stopped ? 'text-slate-400' : SUB_EXPENSE_TEXT}">${formatRupiah(item.amount, true)}</span>
                <span class="md:hidden mt-1 block">${chip}</span>
            </span>
        </button>`;
}

function subFilterHtml(name, label, options, selected) {
    return `
        <div class="tx-filter-control sub-filter">
            <select onchange="setSubscriptionFilter('${name}', this.value)" aria-label="${label}" class="tx-filter-select block bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl pl-3 py-2 text-xs focus:outline-none focus:border-blueSystem-500">
                ${options.map(([value, text]) => `<option value="${value}" ${value === selected ? 'selected' : ''}>${text}</option>`).join('')}
            </select>
            <i data-lucide="chevron-down" class="tx-filter-chevron"></i>
        </div>`;
}

function setSubscriptionFilter(name, value) {
    if (name === 'cycle') subscriptionCycleFilter = value;
    else subscriptionStatusFilter = value;
    renderSubscriptionTable();
}

// Only the rows, so the filter that was just used keeps its focus.
function renderSubscriptionTable() {
    const table = document.getElementById('subscriptionTable');
    if (!table) return;
    const statusOf = item =>
        item.status === 'stopped' ? 'stopped' : item.paid ? 'paid' : 'unpaid';
    const list = subWithStatus()
        .filter(item => !subscriptionCycleFilter || item.cycle === subscriptionCycleFilter)
        .filter(item => !subscriptionStatusFilter || statusOf(item) === subscriptionStatusFilter)
        .sort((a, b) => (a.status === 'stopped') - (b.status === 'stopped'));

    // Monthly and yearly amounts do not add up, so the total needs a chosen cycle.
    const total = list
        .filter(item => item.status === 'active' || subscriptionStatusFilter === 'stopped')
        .reduce((sum, item) => sum + item.amount, 0);
    const unit = subscriptionCycleFilter === 'yearly' ? 'tahun' : 'bulan';
    table.innerHTML = list.length
        ? subTableHeadHtml() +
          list.map(subTableRowHtml).join('') +
          `<div class="px-4 py-3 flex items-center justify-between gap-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span>${list.length} langganan</span>
                <span>${subscriptionCycleFilter ? `Total ${formatRupiah(total, true)} / ${unit}` : ''}</span>
           </div>`
        : '<p class="px-4 py-8 text-center text-xs text-slate-400">Tidak ada langganan yang sesuai.</p>';
}

// One card with its title inside, like "Transaksi Terbaru" on the Dashboard.
function subCardHtml({ icon, title, note = '', classes = 'col-span-full', bodyId = '', body }) {
    return `
        <section class="min-w-0 ${classes} ${SUB_CARD} overflow-hidden">
            <div class="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <h3 class="min-w-0 text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                    <i data-lucide="${icon}" class="w-4 h-4 shrink-0 text-blueSystem-500"></i>
                    ${title}
                </h3>
                <div class="shrink-0 text-right text-[11px] font-semibold text-slate-500 dark:text-slate-400">${note}</div>
            </div>
            <div ${bodyId && `id="${bodyId}"`} class="divide-y divide-slate-100 dark:divide-slate-800">${body}</div>
        </section>`;
}

function subEmptyHtml(icon, title, button = '') {
    return `
        <div class="col-span-full bg-white dark:bg-slate-950 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center">
            <i data-lucide="${icon}" class="w-9 h-9 mx-auto text-slate-300 dark:text-slate-700"></i>
            <p class="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-300">${title}</p>
            ${button}
        </div>`;
}

function subAddButtonHtml(classes) {
    return `
        <button type="button" onclick="openSubscriptionForm()" class="${classes} ${SUB_PRIMARY_BUTTON}">
            <i data-lucide="plus" class="w-4 h-4"></i>
            Tambah Langganan
        </button>`;
}

function subHeadingHtml(button = '') {
    return `
        <div class="col-span-full px-1 pb-1 user-page-heading flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div class="min-w-0">
                <h1 class="user-page-title">Langganan</h1>
                <p class="user-page-description">Pantau semua langganan dan tanggal perpanjangnya.</p>
            </div>
            ${button}
        </div>`;
}

// The card next to Pinjaman on the phone dashboard.
function renderSubscriptionShortcut() {
    const text = document.getElementById('subscriptionShortcutText');
    if (!text) return;
    const waiting =
        subscriptionsState === 'ready'
            ? subWithStatus().filter(item => item.status === 'active' && item.unpaid).length
            : 0;
    text.textContent = waiting ? `${waiting} belum dibayar` : 'Lacak semua langganan';
    text.classList.toggle('is-due', waiting > 0);
}

// ---------- list page ----------
function renderSubscriptionsPage() {
    const page = document.getElementById('page-subscriptions');
    if (!page) return;

    if (subscriptionsState !== 'ready') {
        page.innerHTML =
            subHeadingHtml() +
            (subscriptionsState === 'error'
                ? subEmptyHtml(
                      'cloud-off',
                      'Langganan belum bisa dimuat.',
                      `<button type="button" onclick="loadSubscriptions()" class="mt-4 ${SUB_PRIMARY_BUTTON}">Coba lagi</button>`
                  )
                : subEmptyHtml('repeat', 'Memuat langganan...'));
        return;
    }

    const all = subWithStatus();
    const active = all.filter(item => item.status === 'active');

    if (!all.length) {
        page.innerHTML =
            subHeadingHtml() +
            subEmptyHtml('repeat', 'Belum ada langganan', subAddButtonHtml('mt-4'));
        return;
    }

    const sum = list => list.reduce((total, item) => total + item.amount, 0);
    const monthlyList = active.filter(item => item.cycle === 'monthly');
    const yearlyList = active.filter(item => item.cycle === 'yearly');
    const unpaidList = active.filter(item => item.unpaid);
    const monthly = sum(monthlyList);
    const yearly = sum(yearlyList);
    const left = sum(unpaidList);
    const paid = sum(active.filter(item => item.paidThisMonth));
    const month = left + paid;
    const progress = month ? Math.round((paid / month) * 100) : 100;
    const count = list => `${list.length} langganan`;
    // Everything still open this month, or else the bill that comes next.
    const bills = unpaidList.length
        ? unpaidList
        : active.filter(item => item.due === active[0].due);

    page.innerHTML = `
        ${subHeadingHtml(subAddButtonHtml('w-full sm:w-auto shrink-0'))}
        <div class="col-span-full sub-hero is-wide">
            <div>
                <p>Biaya Langganan Bulan Ini</p>
                <strong>${subHeroMoney(month)}</strong>
                <div class="sub-progress"><span style="width:${progress}%"></span></div>
                <small>${!month ? 'Tidak ada tagihan bulan ini' : left ? `${subHeroMoney(paid)} sudah dibayar, sisa ${subHeroMoney(left)}` : 'Semua sudah dibayar'}</small>
            </div>
            <dl>
                <div><dt>Bulanan</dt><dd>${subHeroMoney(monthly)}</dd><dt>${count(monthlyList)}</dt></div>
                <div><dt>Tahunan</dt><dd>${subHeroMoney(yearly)}</dd><dt>${count(yearlyList)}</dt></div>
                <div><dt>Total per tahun</dt><dd>${subHeroMoney(monthly * 12 + yearly)}</dd><dt>${count(active)}</dt></div>
            </dl>
        </div>
        ${
            bills.length
                ? subCardHtml({
                      icon: 'calendar-clock',
                      title: 'Tagihan Berikutnya',
                      note: formatRupiah(sum(bills), true),
                      body: bills.map(subBillRowHtml).join(''),
                  })
                : ''
        }
        ${subCardHtml({
            icon: 'repeat',
            title: 'Langganan Kamu',
            note: `<div class="flex gap-2">${
                subFilterHtml(
                    'cycle',
                    'Filter siklus',
                    [
                        ['', 'Semua Siklus'],
                        ['monthly', 'Bulanan'],
                        ['yearly', 'Tahunan'],
                    ],
                    subscriptionCycleFilter
                ) +
                subFilterHtml(
                    'status',
                    'Filter status',
                    [
                        ['', 'Semua Status'],
                        ['unpaid', 'Belum Dibayar'],
                        ['paid', 'Sudah Lunas'],
                        ['stopped', 'Sudah Berhenti'],
                    ],
                    subscriptionStatusFilter
                )
            }</div>`,
            bodyId: 'subscriptionTable',
            body: '',
        })}`;
    renderSubscriptionTable();
}

// ---------- detail page ----------
function openSubscriptionDetail(id) {
    subscriptionDetailId = id;
    switchPage('subscriptions-detail');
    window.scrollTo(0, 0);
}

function renderSubscriptionDetail() {
    const page = document.getElementById('page-subscriptions-detail');
    const item = subWithStatus().find(entry => entry.id === subscriptionDetailId);
    if (!page) return;
    if (!item) {
        switchPage('subscriptions');
        return;
    }

    const stopped = item.status === 'stopped';
    const total = item.payments.reduce((sum, payment) => sum + Number(payment.credit), 0);
    const facts = [
        ...(stopped
            ? []
            : [[item.unpaid ? 'Jatuh tempo' : 'Perpanjang berikutnya', formatDate(item.due)]]),
        ['Akun pembayaran', item.account || '-'],
        ['Kategori', item.category || '-'],
        ['Total terbayar', formatRupiah(total)],
    ];

    page.innerHTML = `
        <div class="col-span-full px-1 pb-1 user-page-heading flex items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
                <button type="button" onclick="switchPage('subscriptions')" aria-label="Kembali" class="-ml-2 p-2 text-slate-400 hover:text-blueSystem-500"><i data-lucide="arrow-left" class="w-5 h-5"></i></button>
                <div class="min-w-0">
                    <h1 class="user-page-title truncate">${escapeHtml(item.name)}</h1>
                    <p class="user-page-description">Langganan ${subCycleText(item).toLowerCase()}</p>
                </div>
            </div>
            <button type="button" onclick="openSubscriptionForm(decodeActionValue('${encodeActionValue(item.id)}'))" class="shrink-0 text-slate-600 dark:text-slate-300 hover:text-blueSystem-500 ${SUB_SECONDARY_BUTTON}">
                <i data-lucide="pencil" class="w-4 h-4"></i>
                Edit
            </button>
        </div>
        <div class="min-w-0 lg:col-span-4 space-y-3 lg:space-y-4 lg:sticky lg:top-24">
            <div class="sub-hero">
                <p>${item.cycle === 'yearly' ? 'Per tahun' : 'Per bulan'}</p>
                <strong>${subHeroMoney(item.amount)}</strong>
                <span class="sub-hero-status">${subStatusText(item)}</span>
            </div>
            <dl class="sub-facts">
                ${facts.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}
            </dl>
            <div class="grid grid-cols-2 gap-2">
                <button type="button" onclick="excludeSubscription()" class="text-slate-600 dark:text-slate-300 hover:text-blueSystem-500 ${SUB_SECONDARY_BUTTON}">Bukan Langganan</button>
                <button type="button" onclick="toggleSubscriptionStatus()" class="${stopped ? 'text-slate-600 dark:text-slate-300 hover:text-blueSystem-500' : 'text-rose-600 dark:text-rose-400'} ${SUB_SECONDARY_BUTTON}">${stopped ? 'Langganan Kembali' : 'Sudah Berhenti'}</button>
            </div>
        </div>
        ${subCardHtml({
            icon: 'history',
            title: 'Riwayat Pembayaran',
            note: item.payments.length ? `${item.payments.length} pembayaran` : '',
            classes: 'lg:col-span-8',
            body:
                item.payments
                    .map(payment =>
                        subListRowHtml({
                            action: `openTransactionDetailModal(decodeActionValue('${encodeActionValue(payment.id)}'))`,
                            title: payment.name,
                            details: [formatDate(payment.date), payment.category || '-'],
                            amount: Number(payment.credit),
                            amountClass: SUB_EXPENSE_TEXT,
                            chip: subChipHtml(
                                payment.account || '-',
                                'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300'
                            ),
                        })
                    )
                    .join('') ||
                '<p class="px-4 py-8 text-center text-xs text-slate-400">Belum ada pembayaran.</p>',
        })}`;
}

function toggleSubscriptionStatus() {
    const item = subWithStatus().find(entry => entry.id === subscriptionDetailId);
    if (!item) return;
    void putSubscription({
        ...subRecord(item),
        status: item.status === 'stopped' ? 'active' : 'stopped',
    });
}

// "Bukan Langganan": the transactions stay as they are, only this page leaves the name out.
async function excludeSubscription() {
    const item = subWithStatus().find(entry => entry.id === subscriptionDetailId);
    if (!item) return;
    const message = `${item.name} tidak akan muncul lagi di Langganan. Transaksinya tetap ada. Lanjutkan?`;
    if (!window.confirm(message)) return;

    const name = subNameKey(item.name);
    const saved = subscriptions.some(entry => entry.id === item.id);
    const done = await writeSubscription(
        async () => {
            if (item.payments.length)
                await window.ARAHSubscriptions.save({
                    kind: 'excluded',
                    id: `excluded:${name}`,
                    name,
                });
            if (saved) await window.ARAHSubscriptions.remove(item.id);
        },
        () => {
            if (item.payments.length) excludedSubscriptionNames.push(name);
            subscriptions = subscriptions.filter(entry => entry.id !== item.id);
        }
    );
    if (done && activePage === 'subscriptions-detail') switchPage('subscriptions');
}

// ---------- form ----------
function fillSubscriptionSelect(id, values, selected) {
    const list = selected && !values.includes(selected) ? [selected, ...values] : values;
    const select = document.getElementById(id);
    select.innerHTML = list
        .map(value => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`)
        .join('');
    if (selected) select.value = selected;
}

function setSubscriptionCycle(cycle) {
    subscriptionFormCycle = cycle;
    document
        .querySelectorAll('#subscriptionForm [data-cycle]')
        .forEach(button => button.setAttribute('aria-pressed', button.dataset.cycle === cycle));
}

function openSubscriptionForm(id = '') {
    if (subscriptionsState !== 'ready') return;
    const item = id ? subWithStatus().find(entry => entry.id === id) : null;
    // These come from the category of the transactions: the name ties them together, and
    // deleting would only bring them back.
    const fromCategory = Boolean(item?.payments.length);

    subscriptionFormDate = item ? item.due : '';
    document.getElementById('subscriptionFormTitle').textContent = item
        ? 'Edit Langganan'
        : 'Tambah Langganan';
    document.getElementById('subscription-edit-id').value = item ? item.id : '';
    document.getElementById('subscription-name').value = item ? item.name : '';
    document.getElementById('subscription-name').readOnly = fromCategory;
    document.getElementById('subscription-amount').value = item
        ? formatAmountForInput(item.amount)
        : '';
    setDateControlValue('subscription-date', subscriptionFormDate);
    fillSubscriptionSelect(
        'subscription-account',
        userAccounts.map(account => account.name),
        item?.account
    );
    setSubscriptionCycle(item?.cycle || 'monthly');
    document
        .getElementById('subscriptionDeleteButton')
        .classList.toggle('hidden', !item || fromCategory);

    const modal = document.getElementById('subscriptionFormModal');
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    lucide.createIcons();
}

function closeSubscriptionForm() {
    const modal = document.getElementById('subscriptionFormModal');
    modal.classList.add('hidden');
    modal.style.display = '';
}

// The user's own "Langganan" category; made when it does not exist yet.
function ensureSubscriptionCategory() {
    const existing = userCategories.expense.find(subIsSubscriptionCategory);
    if (existing) return existing;
    userCategories.expense.push('Langganan');
    populateFormDropdowns();
    commitDataChange();
    return 'Langganan';
}

async function saveSubscriptionForm(event) {
    event.preventDefault();
    const id = document.getElementById('subscription-edit-id').value;
    const listed = subWithStatus();
    const existing = listed.find(item => item.id === id);
    const name = normalizeText(document.getElementById('subscription-name').value);
    const amount = parseAmount(document.getElementById('subscription-amount').value);
    const date = normalizeDateValue(document.getElementById('subscription-date').value);

    if (!name || !date) {
        alert('Nama dan tanggal perpanjang wajib diisi.');
        return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
        alert('Nominal harus lebih besar dari 0.');
        return;
    }
    if (listed.some(item => item.id !== id && subNameKey(item.name) === subNameKey(name))) {
        alert('Langganan dengan nama ini sudah ada.');
        return;
    }

    const keepsDate =
        existing && date === subscriptionFormDate && existing.cycle === subscriptionFormCycle;
    const button = document.getElementById('subscriptionSaveButton');
    button.disabled = true;
    const saved = await putSubscription({
        kind: 'subscription',
        id: existing ? existing.id : createTransactionId(),
        name,
        amount,
        cycle: subscriptionFormCycle,
        date: keepsDate ? existing.date : date,
        account: document.getElementById('subscription-account').value,
        category: ensureSubscriptionCategory(),
        status: existing ? existing.status : 'active',
    });
    button.disabled = false;
    if (saved) closeSubscriptionForm();
}

async function deleteSubscription() {
    const id = document.getElementById('subscription-edit-id').value;
    const item = subscriptions.find(entry => entry.id === id);
    if (!item || !window.confirm(`Hapus langganan ${item.name}? Transaksinya tetap ada.`)) return;
    const removed = await writeSubscription(
        () => window.ARAHSubscriptions.remove(id),
        () => {
            subscriptions = subscriptions.filter(entry => entry.id !== id);
        }
    );
    if (removed) closeSubscriptionForm();
}
