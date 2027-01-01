// Langganan: what the user pays every month, year or other fixed period. Only expenses in the
// category "Langganan" count. Payments with the same name belong to one subscription, and its
// status follows them, so it is never stored. A saved record only holds what the user added or
// changed by hand.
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

// A cycle is 'monthly', 'yearly', or a number of days or months such as '90d' and '3m'.
function subCycleParts(cycle) {
    if (cycle === 'yearly') return { count: 12, unit: 'm' };
    const match = /^(\d+)([dm])$/.exec(cycle);
    return match ? { count: Number(match[1]), unit: match[2] } : { count: 1, unit: 'm' };
}

function normalizeSubCycle(cycle) {
    if (cycle === 'yearly' || cycle === '12m') return 'yearly';
    return /^[1-9]\d{0,2}[dm]$/.test(cycle) && cycle !== '1m' ? cycle : 'monthly';
}

function subCycleDays(cycle) {
    const { count, unit } = subCycleParts(cycle);
    return unit === 'd' ? count : (count * 365) / 12;
}

function subCycleKind(cycle) {
    return cycle === 'monthly' || cycle === 'yearly' ? cycle : 'other';
}

// The renewal date count periods after start; the 31st becomes the last day of a shorter month.
function subAddPeriods(start, count, cycle) {
    const step = subCycleParts(cycle);
    if (step.unit === 'd') return subAddDays(start, count * step.count);
    const [year, month, day] = start.split('-').map(Number);
    const index = year * 12 + (month - 1) + count * step.count;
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

// A payment buys one full period, so the next renewal is one period after the last payment. When
// that lands near the usual renewal day, the usual day is kept: paying a bit early or late does
// not move it.
function subDueAfterPayment(last, date, cycle) {
    const next = subAddPeriods(last, 1, cycle);
    const days = subCycleDays(cycle);
    const near = Math.min(days / 2, cycle === 'monthly' ? 16 : 25);
    const guess = Math.round(subDaysBetween(date, next) / days);
    const usual = [guess - 1, guess, guess + 1]
        .map(count => subAddPeriods(date, count, cycle))
        .sort((a, b) => Math.abs(subDaysBetween(a, next)) - Math.abs(subDaysBetween(b, next)))[0];
    return usual > last && Math.abs(subDaysBetween(usual, next)) <= near ? usual : next;
}

// The user picked the renewal date: only a payment made shortly before it, or later, moves it.
function subDueFromChosenDate(last, date, cycle) {
    const covered = last && subAddDays(last, Math.min(30, Math.floor(subCycleDays(cycle) / 4)));
    let periods = 0;
    while (covered && subAddPeriods(date, periods, cycle) <= covered) periods += 1;
    return subAddPeriods(date, periods, cycle);
}

function subStatus({ cycle, date, dateChosen }, payments) {
    const today = getToday();
    const last = payments[0]?.date || '';
    const due =
        last && !dateChosen
            ? subDueAfterPayment(last, date, cycle)
            : subDueFromChosenDate(last, date, cycle);

    const month = today.slice(0, 7);
    const unpaid = due.slice(0, 7) <= month;
    const paid = !unpaid && Boolean(last);
    const paidThisMonth = !unpaid && last.startsWith(month);
    return { due, unpaid, paid, paidThisMonth, days: subDaysBetween(today, due) };
}

// Yearly after two payments about a year apart. Other cycles need the same gap twice, because a
// single long gap can also be a skipped month.
function subGuessCycle(payments) {
    const [last, second, third] = payments.map(payment => payment.date);
    const gap = second ? subDaysBetween(second, last) : 0;
    if (gap >= 300) return 'yearly';
    const gapBefore = third ? subDaysBetween(third, second) : 0;
    if (gap < 45 || gapBefore < 45 || Math.abs(gap - gapBefore) > 5) return 'monthly';
    const months = Math.round((gap * 12) / 365);
    const sameDay = subAddPeriods(second, 1, `${months}m`) === last;
    return normalizeSubCycle(gap === gapBefore && !sameDay ? `${gap}d` : `${months}m`);
}

// Not paid for two periods in a row: the user has most likely stopped it.
function subLooksStopped(last, cycle) {
    return subAddPeriods(last, 2, cycle) < getToday();
}

function subIsSubscriptionCategory(category) {
    return /\b(ber)?langganan\b|\bsubscriptions?\b/i.test(normalizeText(category));
}

// Subscriptions that exist only because of the category of their transactions. They are not
// saved until the user edits or stops one; the saved record then takes over.
function subFromCategory(groups) {
    const saved = new Set(subscriptions.map(item => subNameKey(item.name)));
    const savedIds = new Set(subscriptions.map(item => item.id));
    const found = [];

    groups.forEach((payments, key) => {
        if (!key || saved.has(key) || excludedSubscriptionNames.includes(key)) return;
        const last = payments[0];
        const cycle = subGuessCycle(payments);
        const stopped = subLooksStopped(last.date, cycle);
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
    const dateChosen = Boolean(item.dateChosen);
    return { kind, id, name, amount, cycle, date, dateChosen, account, category, status };
}

// ---------- loading and saving ----------
function normalizeSubscription(record) {
    const date = normalizeDateValue(record?.date);
    const subscription = {
        kind: 'subscription',
        id: normalizeText(record?.id),
        name: normalizeText(record?.name),
        amount: Math.max(0, normalizeMoney(record?.amount)),
        cycle: normalizeSubCycle(record?.cycle),
        date,
        dateChosen: record?.dateChosen === true,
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
        // One message is enough when there is no internet.
        if (!(await putSubscription({ ...item, account: newName }))) return;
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
    if (item.cycle === 'yearly') return 'Tahunan';
    if (item.cycle === 'monthly') return 'Bulanan';
    const { count, unit } = subCycleParts(item.cycle);
    return `Per ${count} ${unit === 'd' ? 'Hari' : 'Bulan'}`;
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
        .filter(
            item => !subscriptionCycleFilter || subCycleKind(item.cycle) === subscriptionCycleFilter
        )
        .filter(item => !subscriptionStatusFilter || statusOf(item) === subscriptionStatusFilter)
        .sort((a, b) => (a.status === 'stopped') - (b.status === 'stopped'));

    // Amounts only add up within one cycle, so the total needs monthly or yearly to be chosen.
    const total = list
        .filter(item => item.status === 'active' || subscriptionStatusFilter === 'stopped')
        .reduce((sum, item) => sum + item.amount, 0);
    const unit = subscriptionCycleFilter === 'yearly' ? 'tahun' : 'bulan';
    table.innerHTML = list.length
        ? subTableHeadHtml() +
          list.map(subTableRowHtml).join('') +
          `<div class="px-4 py-3 flex items-center justify-between gap-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span>${list.length} langganan</span>
                <span>${['monthly', 'yearly'].includes(subscriptionCycleFilter) ? `Total ${formatRupiah(total, true)} / ${unit}` : ''}</span>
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

    // Nothing can show up here without the category, so that comes first.
    if (!all.length && !userCategories.expense.some(subIsSubscriptionCategory)) {
        page.innerHTML =
            subHeadingHtml() +
            subEmptyHtml(
                'tag',
                'Tambahkan kategori Langganan',
                `<p class="mt-1 text-xs text-slate-400">Hanya transaksi berkategori Langganan yang muncul di sini.</p>
                <button type="button" onclick="ensureSubscriptionCategory()" class="mt-4 ${SUB_PRIMARY_BUTTON}">
                    <i data-lucide="plus" class="w-4 h-4"></i>
                    Tambah Kategori
                </button>`
            );
        return;
    }

    if (!all.length) {
        page.innerHTML =
            subHeadingHtml() +
            subEmptyHtml('repeat', 'Belum ada langganan', subAddButtonHtml('mt-4'));
        return;
    }

    const sum = list => list.reduce((total, item) => total + item.amount, 0);
    const monthlyList = active.filter(item => item.cycle === 'monthly');
    const yearlyList = active.filter(item => item.cycle === 'yearly');
    const otherList = active.filter(item => subCycleKind(item.cycle) === 'other');
    const perYear = active.reduce((total, item) => {
        const { count, unit } = subCycleParts(item.cycle);
        return total + (item.amount * (unit === 'd' ? 365 : 12)) / count;
    }, 0);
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
                ${otherList.length ? `<div><dt>Lainnya</dt><dd>${subHeroMoney(sum(otherList))}</dd><dt>${count(otherList)}</dt></div>` : ''}
                <div><dt>Total per tahun</dt><dd>${subHeroMoney(Math.round(perYear))}</dd><dt>${count(active)}</dt></div>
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
                        ['other', 'Lainnya'],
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
                    <h1 class="user-page-title truncate pb-1 -mb-1">${escapeHtml(item.name)}</h1>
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
                <p>${{ monthly: 'Per bulan', yearly: 'Per tahun' }[item.cycle] || subCycleText(item).replace(/(Hari|Bulan)$/, unit => unit.toLowerCase())}</p>
                <div class="sub-hero-row">
                    <strong>${subHeroMoney(item.amount)}</strong>
                    <span class="sub-hero-status">${subStatusText(item)}</span>
                </div>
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

// ---------- confirmation ----------
let answerSubscriptionConfirm = null;

function askSubscriptionConfirm(title, message) {
    closeSubscriptionConfirm(false);
    document.getElementById('subscriptionConfirmTitle').textContent = title;
    document.getElementById('subscriptionConfirmMessage').textContent = message;
    document.getElementById('subscriptionConfirmModal').classList.remove('hidden');
    document.getElementById('subscriptionConfirmCancel').focus();
    return new Promise(resolve => {
        answerSubscriptionConfirm = resolve;
    });
}

function closeSubscriptionConfirm(confirmed) {
    document.getElementById('subscriptionConfirmModal').classList.add('hidden');
    answerSubscriptionConfirm?.(confirmed);
    answerSubscriptionConfirm = null;
}

document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && answerSubscriptionConfirm) closeSubscriptionConfirm(false);
});

// "Bukan Langganan": the transactions stay as they are, only this page leaves the name out.
async function excludeSubscription() {
    const item = subWithStatus().find(entry => entry.id === subscriptionDetailId);
    if (!item) return;
    const confirmed = await askSubscriptionConfirm(
        'Bukan Langganan?',
        `${item.name} akan dihapus dari Langganan. Transaksinya tetap ada.`
    );
    if (!confirmed) return;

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
    const kind = subCycleKind(cycle);
    document
        .querySelectorAll('#subscriptionForm [data-cycle]')
        .forEach(button => button.setAttribute('aria-pressed', button.dataset.cycle === kind));
    document.getElementById('subscriptionCustomCycle').classList.toggle('hidden', kind !== 'other');
    if (kind === 'other') {
        const { count, unit } = subCycleParts(cycle);
        document.getElementById('subscription-cycle-count').value = count;
        document.getElementById('subscription-cycle-unit').value = unit;
    }
    followSubscriptionCycle();
}

function changeCustomCycle() {
    const count = document.getElementById('subscription-cycle-count').value;
    const unit = document.getElementById('subscription-cycle-unit').value;
    // Kept as typed, so "1 bulan" does not jump to Bulanan while the user is still typing.
    subscriptionFormCycle = `${Number(count)}${unit}`;
    if (/^[1-9]\d{0,2}[dm]$/.test(subscriptionFormCycle)) followSubscriptionCycle();
}

// Another cycle means another renewal date, unless the user picked the date.
function followSubscriptionCycle() {
    const id = document.getElementById('subscription-edit-id').value;
    const item = id ? subWithStatus().find(entry => entry.id === id) : null;
    const field = document.getElementById('subscription-date');
    if (!item?.payments.length || normalizeDateValue(field.value) !== subscriptionFormDate) return;
    const cycle = normalizeSubCycle(subscriptionFormCycle);
    subscriptionFormDate =
        cycle === item.cycle ? item.due : subAddPeriods(item.payments[0].date, 1, cycle);
    setDateControlValue('subscription-date', subscriptionFormDate);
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

    if (!/^([1-9]\d{0,2}[dm]|monthly|yearly)$/.test(subscriptionFormCycle)) {
        alert('Isi siklus dengan angka 1 sampai 999.');
        return;
    }

    const cycle = normalizeSubCycle(subscriptionFormCycle);
    const last = existing?.payments[0]?.date;
    const sameDate = Boolean(existing) && date === subscriptionFormDate;
    const sameCycle = existing?.cycle === cycle;
    let renewal = { date, dateChosen: true };
    if (sameDate && sameCycle) renewal = { date: existing.date, dateChosen: existing.dateChosen };
    else if (sameDate && last) renewal = { date: last, dateChosen: false };

    // "Sudah Berhenti" was only a guess here, made with the old cycle.
    const guessed = existing && !subscriptions.some(item => item.id === id);
    let status = existing ? existing.status : 'active';
    if (guessed) status = subLooksStopped(last, cycle) ? 'stopped' : 'active';

    const button = document.getElementById('subscriptionSaveButton');
    button.disabled = true;
    const saved = await putSubscription({
        kind: 'subscription',
        id: existing ? existing.id : createTransactionId(),
        name,
        amount,
        cycle,
        ...renewal,
        dateChosen: Boolean(renewal.dateChosen),
        account: document.getElementById('subscription-account').value,
        category: ensureSubscriptionCategory(),
        status,
    });
    button.disabled = false;
    if (saved) closeSubscriptionForm();
}

async function deleteSubscription() {
    const id = document.getElementById('subscription-edit-id').value;
    const item = subscriptions.find(entry => entry.id === id);
    if (!item) return;
    const confirmed = await askSubscriptionConfirm(
        'Hapus Langganan?',
        `${item.name} akan dihapus dari Langganan.`
    );
    if (!confirmed) return;
    const removed = await writeSubscription(
        () => window.ARAHSubscriptions.remove(id),
        () => {
            subscriptions = subscriptions.filter(entry => entry.id !== id);
        }
    );
    if (removed) closeSubscriptionForm();
}
