function normalizeMoney(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
}

function normalizeText(value) {
    return value === null || value === undefined ? '' : String(value).trim();
}

function syncDateControlDisplay(inputOrId) {
    const input = typeof inputOrId === 'string'
        ? document.getElementById(inputOrId)
        : inputOrId;

    if (!input || !input.id) return;

    const display = document.querySelector(
        `[data-date-display-for="${input.id}"]`
    );

    if (!display) return;

    const shell = display.closest('.arah-date-shell');
    const value = normalizeDateValue(input.value);

    display.textContent = value
        ? formatTanggalIndo(value)
        : '';

    shell?.classList.toggle('has-value', Boolean(value));
}

function setDateControlValue(inputOrId, value) {
    const input = typeof inputOrId === 'string'
        ? document.getElementById(inputOrId)
        : inputOrId;

    if (!input) return;

    input.value = normalizeDateValue(value);
    syncDateControlDisplay(input);
}

function initializeDateControls() {
    document.querySelectorAll('.arah-date-native').forEach(input => {
        if (input.dataset.arahDateReady !== 'true') {
            input.addEventListener('input', () => {
                syncDateControlDisplay(input);
            });

            input.addEventListener('change', () => {
                syncDateControlDisplay(input);
            });

            input.dataset.arahDateReady = 'true';
        }

        syncDateControlDisplay(input);
    });
}

function openPickerSafely(input) {
    if (
        !input ||
        input.disabled ||
        input.getAttribute('aria-disabled') === 'true'
    ) {
        return;
    }

    if (typeof input.showPicker === 'function') {
        try {
            input.showPicker();
            return;
        } catch (error) {
        }
    }

    try {
        input.focus({ preventScroll: true });
    } catch (error) {
        input.focus();
    }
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

function createTransactionId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return window.crypto.randomUUID();
    }
    return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function createLoanId() {
    if (
        window.crypto &&
        typeof window.crypto.randomUUID ===
            'function'
    ) {
        return window.crypto.randomUUID();
    }

    return `loan-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 10)}`;
}

function simpleHash(value) {
    let hash = 2166136261;
    const text = String(value);
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
}

function normalizeAccounts(input) {
    if (!Array.isArray(input)) return [];
    const seen = new Set();
    const result = [];

    input.forEach(account => {
        const name = normalizeText(account && account.name);
        if (!name) return;
        const key = name.toLocaleLowerCase('id-ID');
        if (seen.has(key)) return;
        seen.add(key);
        result.push({
            name,
            type: normalizeText(account.type) || 'Cash',
            initial: normalizeMoney(account.initial),
            initialDate: normalizeDateValue(
                account.initialDate
            )
        });
    });

    return result;
}

function normalizeCategories(input) {
    const source = input && typeof input === 'object' ? input : {};
    const normalizeList = list => {
        if (!Array.isArray(list)) return [];
        const seen = new Set();
        return list.map(normalizeText).filter(name => {
            const key = name.toLocaleLowerCase('id-ID');
            if (!name || seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    };

    const result = {
        income: normalizeList(source.income),
        expense: normalizeList(source.expense),
        neutral: normalizeList(source.neutral)
    };

    const globalSeen = new Set();
    ['income', 'expense', 'neutral'].forEach(type => {
        result[type] = result[type].filter(name => {
            const key = name.toLocaleLowerCase('id-ID');
            if (globalSeen.has(key)) return false;
            globalSeen.add(key);
            return true;
        });
    });

    return result;
}

function normalizeLoans(input) {
    if (!Array.isArray(input)) {
        return [];
    }

    const byId = new Map();

    input.forEach(loan => {
        if (
            !loan ||
            typeof loan !== 'object'
        ) {
            return;
        }

        const rawType =
            normalizeText(
                loan.type
            ).toLocaleLowerCase('id-ID');

        let type = '';

        if (rawType === 'hutang') {
            type = 'Hutang';
        }

        if (rawType === 'piutang') {
            type = 'Piutang';
        }

        const normalized = {
            id:
                normalizeText(loan.id) ||
                createLoanId(),

            date:
                normalizeDateValue(
                    loan.date
                ),

            name:
                normalizeText(
                    loan.name
                ),

            type,

            principal:
                Math.max(
                    0,
                    normalizeMoney(
                        loan.principal
                    )
                ),

            party:
                normalizeText(
                    loan.party
                ),

            notes:
                normalizeText(
                    loan.notes
                ),

            dueDate:
                normalizeDateValue(
                    loan.dueDate
                )
        };

        if (
            !normalized.name ||
            !normalized.type ||
            normalized.principal <= 0
        ) {
            return;
        }

        byId.set(
            normalized.id,
            normalized
        );
    });

    return Array.from(
        byId.values()
    );
}

function normalizeLoanAllocations(input) {
    if (!Array.isArray(input)) {
        return [];
    }

    const totals = new Map();

    input.forEach(item => {
        const loanId = normalizeText(item?.loanId);
        const amount = Math.max(
            0,
            normalizeMoney(item?.amount)
        );

        if (!loanId || amount <= 0) {
            return;
        }

        totals.set(
            loanId,
            (totals.get(loanId) || 0) + amount
        );
    });

    return Array.from(totals.entries()).map(
        ([loanId, amount]) => ({
            loanId,
            amount
        })
    );
}

function normalizeTransactions(input) {
    if (!Array.isArray(input)) {
        return [];
    }

    const byId = new Map();

    input.forEach(
        (transaction, index) => {
            if (
                !transaction ||
                typeof transaction !== 'object'
            ) {
                return;
            }

            const rawLoanRole = normalizeText(
                transaction.loanRole
            ).toLocaleLowerCase('id-ID');

            const loanAllocations = normalizeLoanAllocations(
                transaction.loanAllocations
            );

            const normalized = {
                id: normalizeText(transaction.id),
                date: normalizeDateValue(transaction.date),
                name: normalizeText(transaction.name),
                credit: Math.max(
                    0,
                    normalizeMoney(transaction.credit)
                ),
                debit: Math.max(
                    0,
                    normalizeMoney(transaction.debit)
                ),
                category: normalizeText(transaction.category),
                account: normalizeText(transaction.account),
                targetAccount: normalizeText(
                    transaction.targetAccount
                ),
                notes: normalizeText(transaction.notes),
                loanId: normalizeText(transaction.loanId),
                loanRole: (
                    rawLoanRole === 'principal' ||
                    rawLoanRole === 'repayment'
                )
                    ? rawLoanRole
                    : '',
                isTransfer: Boolean(
                    transaction.isTransfer ||
                    normalizeText(transaction.targetAccount)
                )
            };

            if (loanAllocations.length > 0) {
                normalized.loanAllocations = loanAllocations;
            }

            if (!normalized.id) {
                const legacySignature = JSON.stringify([
                    normalized.date,
                    normalized.name,
                    normalized.credit,
                    normalized.debit,
                    normalized.category,
                    normalized.account,
                    normalized.targetAccount,
                    normalized.notes,
                    index
                ]);

                normalized.id = `legacy-${simpleHash(
                    legacySignature
                )}`;
            }

            if (normalized.isTransfer) {
                normalized.category = '';

                const amount =
                    normalized.credit ||
                    normalized.debit;

                normalized.credit = amount;
                normalized.debit = 0;
                normalized.loanId = '';
                normalized.loanRole = '';
                delete normalized.loanAllocations;
            }

            if (!normalized.loanId) {
                normalized.loanRole = '';
            }

            byId.set(
                normalized.id,
                normalized
            );
        }
    );

    return Array.from(byId.values());
}

function commitDataChange({
    sync = true,
    render = true
} = {}) {
    userAccounts =
        normalizeAccounts(userAccounts);

    userCategories =
        normalizeCategories(
            userCategories
        );

    transactions =
        normalizeTransactions(
            transactions
        );

    userLoans =
        normalizeLoans(userLoans);

    localMutationVersion += 1;

    populateFormDropdowns();

    if (render) {
        renderDashboard();
    }

    if (sync) {
        scheduleSave();
    }
}


function buildWorkspacePayload() {
    return {
        userAccounts: normalizeAccounts(userAccounts),
        userCategories: normalizeCategories(userCategories),
        transactions: normalizeTransactions(transactions),
        userLoans: normalizeLoans(userLoans)
    };
}

function getWorkspaceSignature(
    data = null
) {
    const source = data || {
        userAccounts,
        userCategories,
        transactions,
        userLoans
    };

    return simpleHash(
        JSON.stringify({
            userAccounts:
                normalizeAccounts(
                    source.userAccounts || []
                ),

            userCategories:
                normalizeCategories(
                    source.userCategories || {}
                ),

            transactions:
                normalizeTransactions(
                    source.transactions || []
                ),

            userLoans:
                normalizeLoans(
                    source.userLoans || []
                )
        })
    );
}

function parseNominal(value) {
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



