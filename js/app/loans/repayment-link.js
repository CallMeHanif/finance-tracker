function getLoanRepaymentCandidateAmount(loan, transaction) {
    if (!loan || !transaction || transaction.isTransfer) {
        return 0;
    }

    return loan.type === 'Piutang'
        ? Math.max(0, Number(transaction.debit) || 0)
        : Math.max(0, Number(transaction.credit) || 0);
}

function isLoanRepaymentCandidate(loan, transaction) {
    if (!loan || !transaction || transaction.isTransfer) {
        return false;
    }

    if (
        normalizeText(transaction.loanId) ||
        normalizeText(transaction.loanRole) ||
        normalizeLoanAllocations(
            transaction.loanAllocations
        ).length > 0
    ) {
        return false;
    }

    const transactionCategory = normalizeText(
        transaction.category
    ).toLocaleLowerCase('id-ID');

    const loanCategory = normalizeText(
        loan.type
    ).toLocaleLowerCase('id-ID');

    if (transactionCategory !== loanCategory) {
        return false;
    }

    return getLoanRepaymentCandidateAmount(
        loan,
        transaction
    ) > 0;
}

function getLoanRepaymentCandidates(loan) {
    return sortTransactionsNewestFirst(
        transactions.filter(transaction =>
            isLoanRepaymentCandidate(loan, transaction)
        )
    );
}

function setLoanRepaymentMode(mode) {
    loanRepaymentMode = mode === 'new' ? 'new' : 'existing';

    const existingPanel = document.getElementById(
        'loanRepaymentExistingPanel'
    );
    const newPanel = document.getElementById(
        'loanRepaymentNewPanel'
    );
    const existingTab = document.getElementById(
        'loanRepaymentExistingTab'
    );
    const newTab = document.getElementById(
        'loanRepaymentNewTab'
    );

    existingPanel?.classList.toggle(
        'hidden',
        loanRepaymentMode !== 'existing'
    );

    newPanel?.classList.toggle(
        'hidden',
        loanRepaymentMode !== 'new'
    );

    const activeClass = [
        'bg-white',
        'dark:bg-slate-800',
        'text-blueSystem-500',
        'dark:text-white',
        'shadow-sm'
    ];

    const inactiveClass = [
        'text-slate-500',
        'dark:text-slate-400'
    ];

    [existingTab, newTab].forEach(button => {
        if (!button) return;

        button.classList.remove(
            ...activeClass,
            ...inactiveClass
        );
    });

    const activeTab = loanRepaymentMode === 'existing'
        ? existingTab
        : newTab;

    const inactiveTab = loanRepaymentMode === 'existing'
        ? newTab
        : existingTab;

    activeTab?.classList.add(...activeClass);
    inactiveTab?.classList.add(...inactiveClass);
}

function populateLoanRepaymentAccountOptions() {
    const accountSelect = document.getElementById(
        'loanRepaymentAccountInput'
    );

    if (!accountSelect) {
        return;
    }

    accountSelect.innerHTML = userAccounts.length > 0
        ? userAccounts.map(account => `
            <option value="${escapeHtml(account.name)}">
                ${escapeHtml(account.name)}
            </option>
        `).join('')
        : '<option value="">Belum ada akun</option>';
}

function handleLoanRepaymentSearch() {
    loanRepaymentSearchQuery = normalizeText(
        document.getElementById('loanRepaymentSearchInput')?.value
    ).toLocaleLowerCase('id-ID');

    const loan = getLoanById(loanRepaymentTargetId);

    if (loan) {
        renderLoanRepaymentCandidates(loan);
    }
}

function toggleLoanRepaymentCandidate(transactionId, isChecked) {
    const normalizedId = normalizeText(transactionId);

    if (!normalizedId) {
        return;
    }

    if (isChecked) {
        loanRepaymentSelectedIds.add(normalizedId);
    } else {
        loanRepaymentSelectedIds.delete(normalizedId);
    }

    updateLoanRepaymentSelection();
}

function renderLoanRepaymentCandidates(loan) {
    const container = document.getElementById(
        'loanRepaymentCandidateList'
    );

    if (!container) {
        return;
    }

    const progress = getLoanProgress(loan);
    const allCandidates = getLoanRepaymentCandidates(loan);

    const candidates = allCandidates.filter(transaction => {
        if (!loanRepaymentSearchQuery) {
            return true;
        }

        const searchableText = [
            transaction.name,
            transaction.account,
            transaction.notes,
            transaction.category,
            formatTanggalIndo(transaction.date)
        ]
            .map(value => normalizeText(value))
            .join(' ')
            .toLocaleLowerCase('id-ID');

        return searchableText.includes(
            loanRepaymentSearchQuery
        );
    });

    if (candidates.length === 0) {
        const hasSearch = Boolean(loanRepaymentSearchQuery);

        container.innerHTML = `
            <div class="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center">
                <i
                    data-lucide="${hasSearch ? 'search-x' : 'inbox'}"
                    class="w-7 h-7 mx-auto text-slate-300 dark:text-slate-700"
                ></i>

                <p class="mt-2 text-[11px] text-slate-400">
                    ${
                        hasSearch
                            ? 'Tidak ada transaksi yang cocok dengan pencarian.'
                            : 'Belum ada transaksi yang dapat dihubungkan.'
                    }
                </p>

                ${!hasSearch ? `
                    <button
                        type="button"
                        onclick="setLoanRepaymentMode('new')"
                        class="mt-3 text-[11px] font-semibold text-blueSystem-500"
                    >
                        Catat transaksi baru
                    </button>
                ` : ''}
            </div>
        `;

        updateLoanRepaymentSelection();
        lucide.createIcons();
        return;
    }

    container.innerHTML = candidates.map(transaction => {
        const amount = getLoanRepaymentCandidateAmount(
            loan,
            transaction
        );

        const exceedsRemaining = amount > progress.remaining;
        const isSelected = loanRepaymentSelectedIds.has(
            transaction.id
        );

        return `
            <label class="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3 ${
                exceedsRemaining
                    ? 'opacity-50 cursor-not-allowed'
                    : 'cursor-pointer hover:border-blueSystem-500/50'
            } transition-colors">
                <input
                    type="checkbox"
                    name="loanRepaymentCandidate"
                    value="${escapeHtml(transaction.id)}"
                    data-amount="${amount}"
                    onchange="toggleLoanRepaymentCandidate(this.value, this.checked)"
                    class="shrink-0 w-4 h-4 rounded border-slate-300 text-blueSystem-500 focus:ring-blueSystem-500"
                    ${isSelected ? 'checked' : ''}
                    ${exceedsRemaining ? 'disabled' : ''}
                >

                <div class="min-w-0 flex-1">
                    <p class="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        ${escapeHtml(transaction.name || '-')}
                    </p>

                    <p class="mt-1 text-[10px] text-slate-400 truncate">
                        ${escapeHtml(formatTanggalIndo(transaction.date))}
                        <span class="mx-1">•</span>
                        ${escapeHtml(transaction.account || '-')}
                    </p>

                    ${exceedsRemaining ? `
                        <p class="mt-1 text-[9px] font-medium text-rose-500">
                            Nominal melebihi sisa pinjaman
                        </p>
                    ` : ''}
                </div>

                <span class="shrink-0 text-xs font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                    ${formatRupiah(amount)}
                </span>
            </label>
        `;
    }).join('');

    updateLoanRepaymentSelection();
}

function updateLoanRepaymentSelection() {
    const loan = getLoanById(loanRepaymentTargetId);

    if (!loan) {
        loanRepaymentSelectedIds.clear();
    }

    const validCandidateIds = new Set(
        loan
            ? getLoanRepaymentCandidates(loan)
                .map(transaction => transaction.id)
            : []
    );

    Array.from(loanRepaymentSelectedIds).forEach(
        transactionId => {
            if (!validCandidateIds.has(transactionId)) {
                loanRepaymentSelectedIds.delete(transactionId);
            }
        }
    );

    const selectedTotal = loan
        ? transactions.reduce(
            (total, transaction) => {
                if (!loanRepaymentSelectedIds.has(transaction.id)) {
                    return total;
                }

                return total + getLoanRepaymentCandidateAmount(
                    loan,
                    transaction
                );
            },
            0
        )
        : 0;

    const totalElement = document.getElementById(
        'loanRepaymentSelectedTotal'
    );

    if (totalElement) {
        totalElement.textContent = formatRupiah(selectedTotal);
    }
}

function openLoanRepaymentModal(loanId) {
    const loan = getLoanById(loanId);

    if (!loan) {
        return;
    }

    const progress = getLoanProgress(loan);

    if (progress.status === 'paid') {
        showLoanNoticeModal('Pinjaman Sudah Lunas', 'Tidak ada sisa nominal yang perlu dilunasi.');
        return;
    }

    loanRepaymentTargetId = loan.id;
    loanRepaymentSearchQuery = '';
    loanRepaymentSelectedIds.clear();

    const subtitle = document.getElementById(
        'loanRepaymentModalSubtitle'
    );

    if (subtitle) {
        subtitle.textContent = [
            loan.type,
            loan.name,
            loan.party
        ].filter(Boolean).join(' • ');
    }

    const principalElement = document.getElementById(
        'loanRepaymentPrincipal'
    );
    const paidElement = document.getElementById(
        'loanRepaymentPaid'
    );
    const remainingElement = document.getElementById(
        'loanRepaymentRemaining'
    );

    if (principalElement) {
        principalElement.textContent = formatRupiah(progress.principal);
    }

    if (paidElement) {
        paidElement.textContent = formatRupiah(progress.paid);
    }

    if (remainingElement) {
        remainingElement.textContent = formatRupiah(progress.remaining);
    }

    const searchInput = document.getElementById(
        'loanRepaymentSearchInput'
    );

    if (searchInput) {
        searchInput.value = '';
    }

    renderLoanRepaymentCandidates(loan);
    populateLoanRepaymentAccountOptions();

    const dateInput = document.getElementById(
        'loanRepaymentDateInput'
    );
    const amountInput = document.getElementById(
        'loanRepaymentAmountInput'
    );
    const nameInput = document.getElementById(
        'loanRepaymentNameInput'
    );
    const notesInput = document.getElementById(
        'loanRepaymentNotesInput'
    );

    if (dateInput) {
        setDateControlValue(dateInput, getTodayLocalDate());
    }

    if (amountInput) {
        amountInput.value = '';
    }

    if (nameInput) {
        nameInput.value = `Pelunasan ${loan.name}`;
    }

    if (notesInput) {
        notesInput.value = '';
    }

    setLoanRepaymentMode('existing');

    const modal = document.getElementById(
        'loanRepaymentModal'
    );

    if (!modal) {
        return;
    }

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    document.body.classList.add('overflow-hidden');

    lucide.createIcons();
}

function closeLoanRepaymentModal() {
    const modal = document.getElementById(
        'loanRepaymentModal'
    );

    if (!modal) {
        return;
    }

    modal.classList.add('hidden');
    modal.style.display = '';
    document.body.classList.remove('overflow-hidden');

    loanRepaymentTargetId = null;
    loanRepaymentSearchQuery = '';
    loanRepaymentSelectedIds.clear();

    const searchInput = document.getElementById(
        'loanRepaymentSearchInput'
    );

    if (searchInput) {
        searchInput.value = '';
    }
}

function handleLoanRepaymentBackdrop(event) {
    if (event.target?.id === 'loanRepaymentModal') {
        closeLoanRepaymentModal();
    }
}

function linkSelectedLoanRepayments() {
    const loan = getLoanById(loanRepaymentTargetId);

    if (!loan) {
        closeLoanRepaymentModal();
        return;
    }

    const selectedIds = new Set(
        loanRepaymentSelectedIds
    );

    if (selectedIds.size === 0) {
        showLoanNoticeModal('Belum Ada Transaksi Dipilih', 'Pilih minimal satu transaksi pelunasan.');
        return;
    }

    const validCandidateIds = new Set(
        getLoanRepaymentCandidates(loan)
            .map(transaction => transaction.id)
    );

    const containsInvalidSelection = Array.from(
        selectedIds
    ).some(transactionId =>
        !validCandidateIds.has(transactionId)
    );

    if (containsInvalidSelection) {
        showLoanNoticeModal(
            'Transaksi Tidak Tersedia',
            'Sebagian transaksi yang dipilih sudah tidak dapat dihubungkan. ' +
            'Silakan pilih ulang.'
        );

        renderLoanRepaymentCandidates(loan);
        return;
    }

    const progress = getLoanProgress(loan);

    const selectedTotal = transactions.reduce(
        (total, transaction) => {
            if (!selectedIds.has(transaction.id)) {
                return total;
            }

            return total + getLoanRepaymentCandidateAmount(
                loan,
                transaction
            );
        },
        0
    );

    if (selectedTotal > progress.remaining) {
        showLoanNoticeModal('Nominal Melebihi Sisa', 'Total transaksi yang dipilih melebihi sisa pinjaman.');
        return;
    }

    transactions = transactions.map(transaction => {
        if (!selectedIds.has(transaction.id)) {
            return transaction;
        }

        return {
            ...transaction,
            loanId: loan.id,
            loanRole: 'repayment'
        };
    });

    closeLoanRepaymentModal();
    commitDataChange();
}

function submitNewLoanRepayment(event) {
    event.preventDefault();

    const loan = getLoanById(loanRepaymentTargetId);

    if (!loan) {
        closeLoanRepaymentModal();
        return;
    }

    const progress = getLoanProgress(loan);

    const name = normalizeText(
        document.getElementById('loanRepaymentNameInput')?.value
    );
    const date = normalizeDateValue(
        document.getElementById('loanRepaymentDateInput')?.value
    );
    const amount = Math.max(
        0,
        parseNominal(
            document.getElementById('loanRepaymentAmountInput')?.value
        )
    );
    const account = normalizeText(
        document.getElementById('loanRepaymentAccountInput')?.value
    );
    const notes = normalizeText(
        document.getElementById('loanRepaymentNotesInput')?.value
    );

    if (!name || !date) {
        showLoanNoticeModal('Data Belum Lengkap', 'Nama dan tanggal transaksi wajib diisi.');
        return;
    }

    if (amount <= 0) {
        showLoanNoticeModal('Nominal Tidak Valid', 'Nominal pelunasan harus lebih besar dari 0.');
        return;
    }

    if (amount > progress.remaining) {
        showLoanNoticeModal('Nominal Melebihi Sisa', 'Nominal pelunasan melebihi sisa pinjaman.');
        return;
    }

    const accountExists = userAccounts.some(
        item => item.name === account
    );

    if (!accountExists) {
        showLoanNoticeModal('Akun Belum Dipilih', 'Pilih akun keuangan untuk transaksi pelunasan.');
        return;
    }

    const repaymentTransaction = {
        id: createTransactionId(),
        date,
        name,
        credit: loan.type === 'Hutang' ? amount : 0,
        debit: loan.type === 'Piutang' ? amount : 0,
        category: loan.type,
        account,
        targetAccount: '',
        notes,
        loanId: loan.id,
        loanRole: 'repayment',
        isTransfer: false
    };

    if (!confirmNegativeBalances([...transactions, repaymentTransaction])) {
        return;
    }

    const categoryExists = userCategories.neutral.some(
        category => category.toLocaleLowerCase('id-ID') ===
            loan.type.toLocaleLowerCase('id-ID')
    );

    if (!categoryExists) {
        userCategories.neutral.push(loan.type);
    }

    transactions.push(repaymentTransaction);

    closeLoanRepaymentModal();
    commitDataChange();
}

