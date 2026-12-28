// Langganan: what the user pays every month or year. A subscription is paid as soon as an expense
// with the same name exists, so the status always follows the transactions and is never stored.
let subscriptions = [];
let ignoredSubscriptionNames = [];
let subscriptionsState = 'loading';
let subscriptionsVersion = 0;
let subscriptionFilter = 'all';
let subscriptionDetailId = null;
let subscriptionFormCycle = 'monthly';
let subscriptionFormDate = '';

const SUB_MONTHS =
    'januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|' +
    'jan|feb|mar|apr|jun|jul|agu|agt|sep|sept|okt|nov|des';
const SUB_NAME_TAIL = new RegExp(`\\s+(?:(?:${SUB_MONTHS})(?:\\s+(?:20)?\\d{2})?|20\\d{2})$`, 'i');
// A payment this many days before a renewal still counts for that renewal.
const SUB_EARLY_DAYS = { monthly: 7, yearly: 30 };
const SUB_COLORS = ['#0ea5e9', '#8b5cf6', '#10b981', '#f59e0b', '#f43f5e', '#6366f1', '#14b8a6'];

// ---------- names, dates and payments ----------
// "Bayar listrik Desember 2026" and "bayar listrik" are the same subscription.
function subNameKey(name) {
    const key = normalizeText(name).toLocaleLowerCase('id-ID').replace(/\s+/g, ' ');
    return key.replace(SUB_NAME_TAIL, '').trim() || key;
}

// The same name without the month, for new subscriptions and suggestions.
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
    return !transaction.isTransfer && !transaction.loanId && Number(transaction.credit) > 0;
}

// Expenses grouped by name, newest first.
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

    const periodEnd = cycle === 'yearly' ? `${today.slice(0, 4)}-12-31` : `${today.slice(0, 7)}-31`;
    const unpaid = due <= periodEnd;
    const paid = !unpaid && Boolean(covered) && covered >= subAddPeriods(due, -1, cycle);
    return { due, unpaid, paid, days: subDaysBetween(today, due) };
}

function subWithStatus() {
    const groups = subPaymentsByName();
    return subscriptions
        .map(subscription => {
            const payments = groups.get(subNameKey(subscription.name)) || [];
            return { ...subscription, payments, ...subStatus(subscription, payments) };
        })
        .sort((a, b) => a.due.localeCompare(b.due) || a.name.localeCompare(b.name, 'id-ID'));
}

// Expenses that come back about every month or every year and are not tracked yet.
function subSuggestions() {
    const known = new Set([
        ...subscriptions.map(item => subNameKey(item.name)),
        ...ignoredSubscriptionNames,
    ]);
    const today = getToday();
    const found = [];

    subPaymentsByName().forEach((payments, key) => {
        if (!key || known.has(key) || payments.length < 2) return;
        const recent = payments.slice(0, 4);
        const gaps = recent.slice(1).map((item, i) => subDaysBetween(item.date, recent[i].date));
        const amounts = recent.map(item => Number(item.credit));
        if (Math.max(...amounts) > Math.min(...amounts) * 1.3) return;

        const age = subDaysBetween(recent[0].date, today);
        if (gaps.every(gap => gap >= 25 && gap <= 35) && age <= 45)
            found.push({ cycle: 'monthly', payment: recent[0] });
        else if (gaps.every(gap => gap >= 350 && gap <= 380) && age <= 400)
            found.push({ cycle: 'yearly', payment: recent[0] });
    });
    return found;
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
            .filter(Boolean);
        ignoredSubscriptionNames = records
            .filter(record => record.kind === 'ignored')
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
    return writeSubscription(
        () => window.ARAHSubscriptions.save(subscription),
        () => {
            subscriptions = [
                ...subscriptions.filter(item => item.id !== subscription.id),
                subscription,
            ];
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
            ignoredSubscriptionNames = [];
        }
    );
}

// ---------- pieces ----------
function subMoney(amount) {
    return formatRupiah(amount).replace(/,00$/, '');
}

function subIconHtml(name, className = '') {
    const color = SUB_COLORS[parseInt(hashText(subNameKey(name)), 36) % SUB_COLORS.length];
    const letter = [...normalizeText(name)][0] || '?';
    return `<span class="sub-icon ${className}" style="--c:${color}">${escapeHtml(letter.toUpperCase())}</span>`;
}

function subPillHtml(item) {
    if (item.status === 'stopped') return '<span class="sub-pill">Berhenti</span>';
    if (item.paid) return '<span class="sub-pill is-paid">Lunas</span>';
    if (item.days < 0) return `<span class="sub-pill is-late">Telat ${-item.days} hari</span>`;
    const text =
        item.days === 0 ? 'Hari ini' : item.days === 1 ? 'Besok' : `${item.days} hari lagi`;
    return `<span class="sub-pill ${item.days <= 7 ? 'is-due' : ''}">${text}</span>`;
}

function subRowHtml(item) {
    const date =
        item.status === 'stopped'
            ? item.cycle === 'yearly'
                ? 'Tahunan'
                : 'Bulanan'
            : `${item.paid ? 'Berikutnya ' : ''}${formatDate(item.due)}`;
    return `
        <button type="button" class="sub-row" onclick="openSubscriptionDetail('${escapeHtml(item.id)}')">
            ${subIconHtml(item.name)}
            <span class="sub-row-text"><b>${escapeHtml(item.name)}</b><small>${escapeHtml(date)}</small></span>
            <span class="sub-row-end"><b>${subMoney(item.amount)}</b>${subPillHtml(item)}</span>
        </button>`;
}

function subEmptyHtml(icon, title, button = '') {
    return `
        <div class="sub-empty">
            <span class="sub-empty-art"><i data-lucide="${icon}"></i></span>
            <p>${title}</p>
            ${button}
        </div>`;
}

function subHeadingHtml(button = '') {
    return `
        <div class="px-1 user-page-heading sub-heading">
            <div class="min-w-0">
                <h1 class="user-page-title">Langganan</h1>
                <p class="user-page-description">Semua langganan aktifmu.</p>
            </div>
            ${button}
        </div>`;
}

// The card next to Pinjaman on the phone dashboard.
function renderSubscriptionShortcut() {
    const text = document.getElementById('subscriptionShortcutText');
    if (!text) return;
    const waiting = subWithStatus().filter(item => item.status === 'active' && item.unpaid).length;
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
                      '<button type="button" class="sub-button" onclick="loadSubscriptions()">Coba lagi</button>'
                  )
                : subEmptyHtml('repeat', 'Memuat langganan...'));
        return;
    }

    const addButton = `
        <button type="button" class="sub-button" onclick="openSubscriptionForm()">
            <i data-lucide="plus"></i>Tambah
        </button>`;
    const all = subWithStatus();
    const active = all.filter(item => item.status === 'active');
    const suggestion = subSuggestions()[0];

    const suggestionHtml = suggestion
        ? `
        <div class="sub-card sub-suggestion">
            <div class="sub-suggestion-main">
                ${subIconHtml(suggestion.payment.name)}
                <span class="sub-row-text">
                    <b>${escapeHtml(subCleanName(suggestion.payment.name))} sepertinya langganan</b>
                    <small>${subMoney(Number(suggestion.payment.credit))} per ${suggestion.cycle === 'yearly' ? 'tahun' : 'bulan'}</small>
                </span>
            </div>
            <div class="sub-actions">
                <button type="button" class="sub-button" onclick="addSuggestedSubscription()">Tambahkan</button>
                <button type="button" class="sub-button is-quiet" onclick="ignoreSuggestedSubscription()">Abaikan</button>
            </div>
        </div>`
        : '';

    if (!all.length) {
        page.innerHTML =
            subHeadingHtml() +
            suggestionHtml +
            subEmptyHtml('repeat', 'Belum ada langganan.', addButton);
        return;
    }

    const sum = list => list.reduce((total, item) => total + item.amount, 0);
    const monthly = active.filter(item => item.cycle === 'monthly');
    const yearly = active.filter(item => item.cycle === 'yearly');
    const shown = all.filter(
        item => subscriptionFilter === 'all' || item.cycle === subscriptionFilter
    );
    const shownActive = shown.filter(item => item.status === 'active');
    const groupHtml = (title, list) =>
        list.length
            ? `<section><h2 class="sub-group-title">${title}</h2><div class="sub-card sub-list">${list.map(subRowHtml).join('')}</div></section>`
            : '';
    const unpaidHtml = groupHtml(
        'Belum dibayar',
        shownActive.filter(item => item.unpaid)
    );
    const restHtml =
        groupHtml(
            'Sudah dibayar',
            shownActive.filter(item => item.paid)
        ) +
        groupHtml(
            'Akan datang',
            shownActive.filter(item => !item.unpaid && !item.paid)
        ) +
        groupHtml(
            'Berhenti',
            shown.filter(item => item.status === 'stopped')
        );

    page.innerHTML = `
        ${subHeadingHtml(addButton)}
        <div class="sub-totals">
            <div class="sub-card">
                <p>Bulanan</p><strong>${subMoney(sum(monthly))}</strong>
                <small>Sisa bulan ini<b>${subMoney(sum(monthly.filter(item => item.unpaid)))}</b></small>
            </div>
            <div class="sub-card">
                <p>Tahunan</p><strong>${subMoney(sum(yearly))}</strong>
                <small>Sisa tahun ini<b>${subMoney(sum(yearly.filter(item => item.unpaid)))}</b></small>
            </div>
            <div class="sub-card">
                <p>Total seluruh langganan</p>
                <strong>${subMoney(sum(monthly) * 12 + sum(yearly))}<span> / tahun</span></strong>
                <small><b>${active.length} langganan aktif</b></small>
            </div>
        </div>
        ${suggestionHtml}
        <div class="sub-segment sub-filter" role="group" aria-label="Filter siklus">
            ${[
                ['all', 'Semua'],
                ['monthly', 'Bulanan'],
                ['yearly', 'Tahunan'],
            ]
                .map(
                    ([value, label]) =>
                        `<button type="button" aria-pressed="${subscriptionFilter === value}" onclick="setSubscriptionFilter('${value}')">${label}</button>`
                )
                .join('')}
        </div>
        ${
            shown.length
                ? `<div class="sub-columns ${unpaidHtml && restHtml ? '' : 'is-single'}">
                    ${unpaidHtml ? `<div>${unpaidHtml}</div>` : ''}
                    ${restHtml ? `<div>${restHtml}</div>` : ''}
                </div>`
                : subEmptyHtml('repeat', 'Tidak ada langganan di sini.')
        }`;
}

function setSubscriptionFilter(value) {
    subscriptionFilter = value;
    renderDashboard();
}

function addSuggestedSubscription() {
    const suggestion = subSuggestions()[0];
    if (!suggestion) return;
    const { payment, cycle } = suggestion;
    void putSubscription({
        kind: 'subscription',
        id: createTransactionId(),
        name: subCleanName(payment.name),
        amount: Number(payment.credit),
        cycle,
        // Starts at the payment itself, so removing that transaction makes it unpaid again.
        date: payment.date,
        account: payment.account,
        category: payment.category,
        status: 'active',
    });
}

function ignoreSuggestedSubscription() {
    const suggestion = subSuggestions()[0];
    if (!suggestion) return;
    const name = subNameKey(suggestion.payment.name);
    void writeSubscription(
        () => window.ARAHSubscriptions.save({ kind: 'ignored', id: `ignored:${name}`, name }),
        () => ignoredSubscriptionNames.push(name)
    );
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

    const yearly = item.cycle === 'yearly';
    const stopped = item.status === 'stopped';
    const total = item.payments.reduce((sum, payment) => sum + Number(payment.credit), 0);
    const facts = [
        ...(stopped
            ? []
            : [[item.unpaid ? 'Jatuh tempo' : 'Perpanjang berikutnya', formatDate(item.due)]]),
        ['Akun pembayaran', item.account || '-'],
        ['Kategori', item.category || '-'],
        ['Total terbayar', subMoney(total)],
    ];

    page.innerHTML = `
        <div class="px-1 user-page-heading sub-heading">
            <div class="sub-back">
                <button type="button" onclick="switchPage('subscriptions')" aria-label="Kembali"><i data-lucide="arrow-left"></i></button>
                <h1 class="user-page-title">${escapeHtml(item.name)}</h1>
            </div>
            <button type="button" class="sub-button is-quiet" onclick="openSubscriptionForm('${escapeHtml(item.id)}')">Edit</button>
        </div>
        <div class="sub-detail">
            <div>
                <div class="sub-card sub-hero">
                    ${subIconHtml(item.name, 'is-large')}
                    <strong>${subMoney(item.amount)}</strong>
                    <p>per ${yearly ? 'tahun' : 'bulan'}</p>
                    ${subPillHtml(item)}
                </div>
                <dl class="sub-card sub-facts">
                    ${facts.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}
                </dl>
                <button type="button" class="sub-button is-quiet is-wide ${stopped ? '' : 'is-danger'}" onclick="toggleSubscriptionStatus()">
                    ${stopped ? 'Aktifkan lagi' : 'Berhenti langganan'}
                </button>
            </div>
            <section>
                <h2 class="sub-group-title">Riwayat pembayaran</h2>
                <div class="sub-card sub-list">
                    ${
                        item.payments.length
                            ? item.payments
                                  .map(
                                      payment => `
                        <div class="sub-row">
                            <span class="sub-row-text"><b>${escapeHtml(formatDate(payment.date))}</b><small>${escapeHtml(payment.account)}</small></span>
                            <span class="sub-row-end"><b>${subMoney(Number(payment.credit))}</b></span>
                        </div>`
                                  )
                                  .join('')
                            : subEmptyHtml('receipt-text', 'Belum ada pembayaran.')
                    }
                </div>
            </section>
        </div>`;
}

function toggleSubscriptionStatus() {
    const item = subscriptions.find(entry => entry.id === subscriptionDetailId);
    if (!item) return;
    void putSubscription({ ...item, status: item.status === 'stopped' ? 'active' : 'stopped' });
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

    subscriptionFormDate = item ? item.due : '';
    document.getElementById('subscriptionFormTitle').textContent = item
        ? 'Edit Langganan'
        : 'Tambah Langganan';
    document.getElementById('subscription-edit-id').value = item ? item.id : '';
    document.getElementById('subscription-name').value = item ? item.name : '';
    document.getElementById('subscription-amount').value = item
        ? formatAmountForInput(item.amount)
        : '';
    setDateControlValue('subscription-date', subscriptionFormDate);
    fillSubscriptionSelect(
        'subscription-account',
        userAccounts.map(account => account.name),
        item?.account
    );
    fillSubscriptionSelect('subscription-category', userCategories.expense, item?.category);
    setSubscriptionCycle(item?.cycle || 'monthly');
    document.getElementById('subscriptionDeleteButton').classList.toggle('hidden', !item);
    document.getElementById('subscriptionPicks').classList.toggle('hidden', Boolean(item));
    renderSubscriptionPicks();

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

// Names from the user's own expenses: likely subscriptions first, narrowed while typing.
function subscriptionPickList() {
    const typed = subNameKey(document.getElementById('subscription-name').value);
    const known = new Set(subscriptions.map(item => subNameKey(item.name)));
    const guesses = subSuggestions().map(item => ({ ...item.payment, cycle: item.cycle }));
    const latest = [...subPaymentsByName().values()].map(list => list[0]);
    latest.sort((a, b) => b.date.localeCompare(a.date));

    const seen = new Set();
    return [...guesses, ...latest]
        .filter(item => {
            const key = subNameKey(item.name);
            if (seen.has(key) || known.has(key) || !key.includes(typed)) return false;
            seen.add(key);
            return true;
        })
        .slice(0, 5);
}

function renderSubscriptionPicks() {
    const picks = subscriptionPickList();
    const box = document.getElementById('subscriptionPicks');
    box.querySelector('div').innerHTML = picks
        .map(
            item =>
                `<button type="button" class="sub-chip" onclick="pickSubscriptionTransaction('${escapeHtml(encodeActionValue(item.id))}')">${escapeHtml(subCleanName(item.name))}</button>`
        )
        .join('');
    box.classList.toggle('is-empty', picks.length === 0);
}

function pickSubscriptionTransaction(encodedId) {
    const id = decodeActionValue(encodedId);
    const payment = transactions.find(item => item.id === id);
    if (!payment) return;
    const cycle =
        subSuggestions().find(item => item.payment.id === id)?.cycle || subscriptionFormCycle;

    document.getElementById('subscription-name').value = subCleanName(payment.name);
    document.getElementById('subscription-amount').value = formatAmountForInput(payment.credit);
    fillSubscriptionSelect(
        'subscription-account',
        userAccounts.map(account => account.name),
        payment.account
    );
    fillSubscriptionSelect('subscription-category', userCategories.expense, payment.category);
    setSubscriptionCycle(cycle);
    setDateControlValue('subscription-date', subAddPeriods(payment.date, 1, cycle));
    renderSubscriptionPicks();
}

async function saveSubscriptionForm(event) {
    event.preventDefault();
    const id = document.getElementById('subscription-edit-id').value;
    const existing = subscriptions.find(item => item.id === id);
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
    if (subscriptions.some(item => item.id !== id && subNameKey(item.name) === subNameKey(name))) {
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
        category: document.getElementById('subscription-category').value,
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
