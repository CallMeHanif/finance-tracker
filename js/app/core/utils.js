function normalizeText(value) {
    return value === null || value === undefined ? '' : String(value).trim();
}

function normalizeMoney(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
}

function normalizeDateValue(value) {
    const raw = normalizeText(value);
    if (!raw) return '';
    const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[1]}-${match[2]}-${match[3]}`;
    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) return raw;
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
}

function parseAmount(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    let raw = normalizeText(value).replace(/\s/g, '');
    if (!raw) return 0;

    if (raw.includes(',') && raw.includes('.')) {
        raw = raw.replace(/\./g, '').replace(',', '.');
    } else if (raw.includes(',')) {
        raw = raw.replace(',', '.');
    } else if (/^\d{1,3}(\.\d{3})+$/.test(raw)) {
        raw = raw.replace(/\./g, '');
    }

    raw = raw.replace(/[^0-9.-]/g, '');
    const number = Number(raw);
    return Number.isFinite(number) ? number : 0;
}

function formatRupiah(amount, forceShow = false) {
    if (!forceShow && isBalanceHidden) return 'Rp •••••••';
    if (amount === 0 || isNaN(amount)) return 'Rp 0,00';
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        minimumFractionDigits: 2,
    }).format(amount);
}

function formatAmountInput(input) {
    let value = String(input.value || '')
        .replace(/\s/g, '')
        .replace(/[^0-9,]/g, '');

    if (!value) {
        input.value = '';
        return;
    }

    const commaIndex = value.indexOf(',');

    let integerPart;
    let decimalPart = null;

    if (commaIndex >= 0) {
        integerPart = value.slice(0, commaIndex);

        decimalPart = value
            .slice(commaIndex + 1)
            .replace(/,/g, '')
            .slice(0, 2);
    } else {
        integerPart = value;
    }

    integerPart = integerPart.replace(/^0+(?=\d)/, '');

    if (integerPart === '') {
        integerPart = '0';
    }

    const formattedInteger = new Intl.NumberFormat('id-ID', {
        maximumFractionDigits: 0,
    }).format(Number(integerPart));

    input.value = decimalPart === null ? formattedInteger : `${formattedInteger},${decimalPart}`;
}

// Same as formatAmountInput, but keeps a leading minus sign.
function formatSignedAmountInput(input) {
    const negative = /^\s*-/.test(input.value);
    formatAmountInput(input);
    if (negative) input.value = `-${input.value}`;
}

function parseSignedAmount(value) {
    const text = String(value ?? '').trim();
    const amount = parseAmount(text.replace(/^-/, ''));
    return text.startsWith('-') ? -amount : amount;
}

// Number -> "1.111.111,11" for putting back into an amount field.
function formatAmountForInput(amount) {
    const number = normalizeMoney(amount);
    const decimals = Number.isInteger(number) ? 0 : 2;
    return new Intl.NumberFormat('id-ID', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: 2,
    }).format(number);
}

function getToday() {
    const today = new Date();

    return [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, '0'),
        String(today.getDate()).padStart(2, '0'),
    ].join('-');
}

function getCurrentMonth() {
    const now = new Date();

    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getMonthFromDate(dateStr) {
    const value = normalizeDateValue(dateStr);
    const match = value.match(/^(\d{4})-(\d{2})/);
    return match ? `${match[1]}-${match[2]}` : '';
}

function formatDate(stringIso) {
    const value = normalizeDateValue(stringIso);
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return value || '-';
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

// "2026-12" -> "Des 2026"
function formatShortMonthLabel(monthValue) {
    const match = String(monthValue || '').match(/^(\d{4})-(\d{2})$/);
    if (!match) return monthValue;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, 1);
    return date.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
}

function formatMonthLabel(monthValue) {
    const match = String(monthValue || '').match(/^(\d{4})-(\d{2})$/);

    if (!match) return monthValue;

    const date = new Date(Number(match[1]), Number(match[2]) - 1, 1);

    return date.toLocaleDateString('id-ID', {
        month: 'long',
        year: 'numeric',
    });
}

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function encodeActionValue(value) {
    return btoa(unescape(encodeURIComponent(String(value))));
}

function decodeActionValue(value) {
    return decodeURIComponent(escape(atob(value)));
}

function hashText(value) {
    let hash = 2166136261;
    const text = String(value);
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
}

function createTransactionId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return window.crypto.randomUUID();
    }
    return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function createLoanId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return window.crypto.randomUUID();
    }

    return `loan-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
