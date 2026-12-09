function getRepaymentFlowSourceAmount() {
    if (repaymentFlowSourceMode === 'existing') {
        const transaction = transactions.find(
            item => item.id === repaymentFlowSourceTransactionId
        );

        if (!transaction) return 0;

        return repaymentFlowType === 'Piutang'
            ? Math.max(0, Number(transaction.debit) || 0)
            : Math.max(0, Number(transaction.credit) || 0);
    }

    return Math.max(
        0,
        parseNominal(
            document.getElementById('repaymentNewAmountInput')?.value
        )
    );
}


function getRepaymentTransactionType(transaction) {
    if (!transaction || transaction.isTransfer) return '';

    const category = normalizeText(
        transaction.category
    ).toLocaleLowerCase('id-ID');

    if (category === 'piutang' && Number(transaction.debit) > 0) {
        return 'Piutang';
    }

    if (category === 'hutang' && Number(transaction.credit) > 0) {
        return 'Hutang';
    }

    return '';
}


function getRepaymentSourceCandidates() {
    return sortTransactionsNewestFirst(
        transactions.filter(transaction => {
            if (
                normalizeText(transaction.loanId) ||
                normalizeText(transaction.loanRole) ||
                normalizeLoanAllocations(
                    transaction.loanAllocations
                ).length > 0
            ) {
                return false;
            }

            return Boolean(
                getRepaymentTransactionType(transaction)
            );
        })
    );
}

function renderRepaymentSourceCandidates() {
    const container = document.getElementById(
        'repaymentTransactionList'
    );

    if (!container) return;

    const candidates = getRepaymentSourceCandidates()
        .filter(transaction => {
            if (!repaymentFlowTransactionSearch) return true;

            return [
                transaction.name,
                transaction.account,
                transaction.notes,
                formatTanggalIndo(transaction.date)
            ]
                .join(' ')
                .toLocaleLowerCase('id-ID')
                .includes(repaymentFlowTransactionSearch);
        });

    if (!candidates.length) {
        container.innerHTML = `
            <div class="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center">
                <p class="text-[11px] text-slate-400">
                    Tidak ada transaksi yang bisa digunakan.
                </p>
            </div>
        `;
        return;
    }

    container.innerHTML = candidates.map(transaction => {
        const type = getRepaymentTransactionType(transaction);
        const amount = type === 'Piutang'
            ? Number(transaction.debit) || 0
            : Number(transaction.credit) || 0;

        const selected =
            repaymentFlowSourceTransactionId === transaction.id;

        const amountClass = type === 'Piutang'
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-rose-600 dark:text-rose-400';

        const encodedId = encodeActionValue(transaction.id);

        return `
            <label class="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3 cursor-pointer hover:border-blueSystem-500/50 transition-colors">
                <input
                    type="radio"
                    name="repaymentSourceTransaction"
                    ${selected ? 'checked' : ''}
                    onchange="selectRepaymentSourceTransaction('${encodedId}')"
                    class="shrink-0 w-4 h-4 border-slate-300 text-blueSystem-500 focus:ring-blueSystem-500"
                >

                <span class="min-w-0 flex-1">
                    <span class="block text-xs font-semibold text-slate-900 dark:text-white truncate">
                        ${escapeHtml(transaction.name || '-')}
                    </span>
                    <span class="mt-1 block text-[10px] text-slate-400 truncate">
                        ${escapeHtml(formatTanggalIndo(transaction.date))}
                        •
                        ${escapeHtml(transaction.account || '-')}
                    </span>
                </span>

                <span class="shrink-0 text-xs font-bold whitespace-nowrap ${amountClass}">
                    ${formatRupiah(amount, true)}
                </span>
            </label>
        `;
    }).join('');
}


function populateRepaymentNewAccountOptions() {
    const select = document.getElementById(
        'repaymentNewAccountInput'
    );

    if (!select) return;

    select.innerHTML = userAccounts.length
        ? userAccounts.map(account => `
            <option value="${escapeHtml(account.name)}">
                ${escapeHtml(account.name)}
            </option>
        `).join('')
        : '<option value="">Belum ada akun</option>';
}


function updateRepaymentSourceModeUI() {
    const existingButton = document.getElementById(
        'repaymentSourceExistingButton'
    );
    const newButton = document.getElementById(
        'repaymentSourceNewButton'
    );
    const existingPanel = document.getElementById(
        'repaymentExistingSourcePanel'
    );
    const newPanel = document.getElementById(
        'repaymentNewSourcePanel'
    );

    existingPanel?.classList.toggle(
        'hidden',
        repaymentFlowSourceMode !== 'existing'
    );
    newPanel?.classList.toggle(
        'hidden',
        repaymentFlowSourceMode !== 'new'
    );

    [
        {
            button: existingButton,
            active: repaymentFlowSourceMode === 'existing'
        },
        {
            button: newButton,
            active: repaymentFlowSourceMode === 'new'
        }
    ].forEach(item => {
        if (!item.button) return;

        item.button.className = [
            'rounded-lg',
            'px-3',
            'py-2',
            'text-[11px]',
            'font-semibold',
            'transition-all',
            item.active
                ? 'bg-white dark:bg-slate-800 text-blueSystem-500 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
        ].join(' ');
    });

    updateRepaymentSourceContinueButton();
}


function setRepaymentSourceMode(mode) {
    repaymentFlowSourceMode =
        mode === 'new' ? 'new' : 'existing';

    updateRepaymentSourceModeUI();
}


function selectRepaymentSourceTransaction(encodedId) {
    const transactionId = decodeActionValue(encodedId);
    const transaction = transactions.find(
        item => item.id === transactionId
    );

    if (!transaction) return;

    repaymentFlowSourceTransactionId = transaction.id;
    repaymentFlowType =
        getRepaymentTransactionType(transaction) || 'Piutang';

    renderRepaymentSourceCandidates();
    updateRepaymentSourceContinueButton();
}


function handleRepaymentTransactionSearch() {
    repaymentFlowTransactionSearch = normalizeText(
        document.getElementById(
            'repaymentTransactionSearchInput'
        )?.value
    ).toLocaleLowerCase('id-ID');

    renderRepaymentSourceCandidates();
}


function updateRepaymentSourceContinueButton() {
    const button = document.getElementById(
        'repaymentSourceContinueButton'
    );

    if (!button) return;

    let valid = false;

    if (repaymentFlowSourceMode === 'existing') {
        valid = Boolean(repaymentFlowSourceTransactionId);
    } else {
        const amount = getRepaymentFlowSourceAmount();
        const date = normalizeDateValue(
            document.getElementById(
                'repaymentNewDateInput'
            )?.value
        );
        const account = normalizeText(
            document.getElementById(
                'repaymentNewAccountInput'
            )?.value
        );

        valid =
            amount > 0 &&
            Boolean(date) &&
            Boolean(account);
    }

    button.disabled = !valid;
}


function openRepaymentSourceModal() {
    repaymentFlowSourceMode = 'existing';
    repaymentFlowSourceTransactionId = '';
    repaymentFlowTransactionSearch = '';
    repaymentFlowLoanSearch = '';
    repaymentFlowSelectedLoanIds = [];
    repaymentFlowType =
        loanTypeFilter === 'debt'
            ? 'Hutang'
            : 'Piutang';

    const searchInput = document.getElementById(
        'repaymentTransactionSearchInput'
    );
    const amountInput = document.getElementById(
        'repaymentNewAmountInput'
    );

    if (searchInput) searchInput.value = '';
    if (amountInput) amountInput.value = '';

    populateRepaymentNewAccountOptions();
    setDateControlValue(
        'repaymentNewDateInput',
        getTodayLocalDate()
    );
    renderRepaymentSourceCandidates();
    updateRepaymentSourceModeUI();

    const modal = document.getElementById(
        'repaymentSourceModal'
    );

    if (!modal) return;

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    document.body.classList.add('overflow-hidden');

    window.lucide?.createIcons?.();
}


function closeRepaymentSourceModal() {
    const modal = document.getElementById(
        'repaymentSourceModal'
    );

    if (!modal) return;

    modal.classList.add('hidden');
    modal.style.display = '';
    document.body.classList.remove('overflow-hidden');
}


function handleRepaymentSourceBackdrop(event) {
    if (event.target?.id === 'repaymentSourceModal') {
        closeRepaymentSourceModal();
    }
}


function continueRepaymentFlow() {
    if (getRepaymentFlowSourceAmount() <= 0) return;

    if (repaymentFlowSourceMode === 'existing') {
        const transaction = transactions.find(
            item => item.id === repaymentFlowSourceTransactionId
        );

        if (!transaction) return;

        repaymentFlowType =
            getRepaymentTransactionType(transaction);

        if (!repaymentFlowType) return;
    }

    repaymentFlowSelectedLoanIds = [];
    closeRepaymentSourceModal();
    openRepaymentLoanPickerModal();
}


function updateRepaymentTypeButtons() {
    const hutang = document.getElementById(
        'repaymentTypeHutangButton'
    );
    const piutang = document.getElementById(
        'repaymentTypePiutangButton'
    );

    [
        {
            button: hutang,
            type: 'Hutang'
        },
        {
            button: piutang,
            type: 'Piutang'
        }
    ].forEach(item => {
        if (!item.button) return;

        const active =
            item.type === repaymentFlowType;

        item.button.className = [
            'rounded-lg',
            'px-3',
            'py-2',
            'text-[11px]',
            'font-semibold',
            'transition-all',
            active
                ? 'bg-white dark:bg-slate-800 text-blueSystem-500 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
        ].join(' ');

        item.button.disabled =
            repaymentFlowSourceMode === 'existing' &&
            !active;

        item.button.classList.toggle(
            'opacity-40',
            item.button.disabled
        );
        item.button.classList.toggle(
            'cursor-not-allowed',
            item.button.disabled
        );
    });
}


function setRepaymentFlowType(type) {
    if (repaymentFlowSourceMode === 'existing') return;

    repaymentFlowType =
        type === 'Hutang'
            ? 'Hutang'
            : 'Piutang';

    repaymentFlowSelectedLoanIds = [];

    updateRepaymentTypeButtons();
    renderRepaymentLoanList();
    updateRepaymentFlowSummary();
}


function getRepaymentFlowLoans() {
    return userLoans.filter(loan => {
        return (
            loan.type === repaymentFlowType &&
            getLoanProgress(loan).remaining > 0
        );
    });
}


function handleRepaymentLoanSearch() {
    repaymentFlowLoanSearch = normalizeText(
        document.getElementById(
            'repaymentLoanSearchInput'
        )?.value
    ).toLocaleLowerCase('id-ID');

    renderRepaymentLoanList();
}


function toggleRepaymentFlowLoan(encodedId, isChecked) {
    const loanId = decodeActionValue(encodedId);
    const index = repaymentFlowSelectedLoanIds.indexOf(loanId);

    if (isChecked && index < 0) {
        repaymentFlowSelectedLoanIds.push(loanId);
    }

    if (!isChecked && index >= 0) {
        repaymentFlowSelectedLoanIds.splice(index, 1);
    }

    renderRepaymentLoanList();
    updateRepaymentFlowSummary();
}

function renderRepaymentLoanList() {
    const container = document.getElementById(
        'repaymentLoanList'
    );

    if (!container) return;

    const loans = getRepaymentFlowLoans()
        .filter(loan => {
            if (!repaymentFlowLoanSearch) return true;

            return [
                loan.name,
                loan.party,
                loan.notes
            ]
                .join(' ')
                .toLocaleLowerCase('id-ID')
                .includes(repaymentFlowLoanSearch);
        });

    if (!loans.length) {
        container.innerHTML = `
            <div class="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center">
                <p class="text-[11px] text-slate-400">
                    Tidak ada ${repaymentFlowType.toLowerCase()} yang perlu dilunasi.
                </p>
            </div>
        `;
        return;
    }

    container.innerHTML = loans.map(loan => {
        const progress = getLoanProgress(loan);
        const selected =
            repaymentFlowSelectedLoanIds.includes(loan.id);
        const encodedId = encodeActionValue(loan.id);

        return `
            <label class="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3 cursor-pointer hover:border-blueSystem-500/50 transition-colors">
                <input
                    type="checkbox"
                    ${selected ? 'checked' : ''}
                    onchange="toggleRepaymentFlowLoan('${encodedId}', this.checked)"
                    class="shrink-0 w-4 h-4 rounded border-slate-300 text-blueSystem-500 focus:ring-blueSystem-500"
                >

                <span class="min-w-0 flex-1">
                    <span class="block text-xs font-semibold text-slate-900 dark:text-white truncate">
                        ${escapeHtml(loan.name)}
                    </span>
                    <span class="mt-1 block text-[10px] text-slate-400 truncate">
                        ${escapeHtml(loan.party || 'Tanpa pihak')}
                    </span>
                </span>

                <span class="shrink-0 text-right">
                    <span class="block text-[9px] text-slate-400">Sisa</span>
                    <span class="mt-0.5 block text-xs font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                        ${formatRupiah(progress.remaining, true)}
                    </span>
                </span>
            </label>
        `;
    }).join('');
}


function getRepaymentFlowSelectedRemaining() {
    return repaymentFlowSelectedLoanIds.reduce(
        (total, loanId) => {
            const loan = getLoanById(loanId);

            if (!loan) return total;

            return total + getLoanProgress(loan).remaining;
        },
        0
    );
}


function updateRepaymentFlowSummary() {
    const sourcePayment = getRepaymentFlowSourceAmount();
    const totalLoan = getRepaymentFlowSelectedRemaining();
    const totalRepayment = Math.min(
        sourcePayment,
        totalLoan
    );
    const difference = repaymentFlowSelectedLoanIds.length
        ? Math.abs(sourcePayment - totalLoan)
        : 0;

    const totalLoanElement = document.getElementById(
        'repaymentFlowPaymentTotal'
    );
    const totalRepaymentElement = document.getElementById(
        'repaymentFlowAllocatedTotal'
    );
    const differenceElement = document.getElementById(
        'repaymentFlowDifference'
    );
    const help = document.getElementById(
        'repaymentFlowHelp'
    );
    const saveButton = document.getElementById(
        'repaymentFlowSaveButton'
    );

    if (totalLoanElement) {
        totalLoanElement.textContent = formatRupiah(
            totalLoan,
            true
        );
    }

    if (totalRepaymentElement) {
        totalRepaymentElement.textContent = formatRupiah(
            totalRepayment,
            true
        );
    }

    if (differenceElement) {
        differenceElement.textContent = formatRupiah(
            difference,
            true
        );
    }

    if (help) {
        help.textContent = '';
        help.classList.add('hidden');
    }

    if (saveButton) {
        saveButton.disabled = !(
            repaymentFlowSelectedLoanIds.length > 0 &&
            totalRepayment > 0
        );
    }
}

function buildRepaymentFlowAllocations() {
    let remainingPayment = getRepaymentFlowSourceAmount();
    const allocations = [];

    repaymentFlowSelectedLoanIds.forEach(loanId => {
        if (remainingPayment <= 0) {
            return;
        }

        const loan = getLoanById(loanId);

        if (!loan || loan.type !== repaymentFlowType) {
            return;
        }

        const remainingLoan = getLoanProgress(loan).remaining;
        const amount = Math.min(
            remainingPayment,
            remainingLoan
        );

        if (amount <= 0) {
            return;
        }

        allocations.push({
            loanId: loan.id,
            amount
        });

        remainingPayment -= amount;
    });

    return normalizeLoanAllocations(allocations);
}

async function saveRepaymentFlow() {
    const amount = getRepaymentFlowSourceAmount();
    const allocations = buildRepaymentFlowAllocations();

    if (amount <= 0 || allocations.length === 0) {
        showLoanNoticeModal(
            'Pelunasan Belum Lengkap',
            'Pilih minimal satu pinjaman yang akan dilunasi.'
        );
        return;
    }

    // Transaksi baru dibuat sebesar nominal yang diisi. Kalau melebihi sisa
    // pinjaman yang dipilih, selisihnya akan keluar dari akun tanpa tercatat
    // sebagai pelunasan, jadi ditolak (sama seperti pelunasan dari detail pinjaman).
    const allocatedTotal = allocations.reduce(
        (total, allocation) => total + (Number(allocation.amount) || 0),
        0
    );

    if (
        repaymentFlowSourceMode === 'new' &&
        amount - allocatedTotal > 0.004
    ) {
        showLoanNoticeModal(
            'Nominal Melebihi Sisa',
            `Nominal pelunasan ${formatRupiah(amount)} lebih besar ` +
            `${formatRupiah(amount - allocatedTotal)} dari sisa pinjaman ` +
            `yang dipilih (${formatRupiah(allocatedTotal)}). ` +
            'Kurangi nominal atau pilih pinjaman lain.'
        );
        return;
    }

    if (repaymentFlowSourceMode === 'existing') {
        const index = transactions.findIndex(
            transaction =>
                transaction.id ===
                repaymentFlowSourceTransactionId
        );

        if (index < 0) {
            showLoanNoticeModal(
                'Transaksi Tidak Ditemukan',
                'Transaksi sumber pelunasan sudah tidak tersedia.'
            );
            return;
        }

        const transaction = transactions[index];

        if (
            normalizeText(transaction.loanId) ||
            normalizeText(transaction.loanRole) ||
            normalizeLoanAllocations(
                transaction.loanAllocations
            ).length > 0 ||
            getRepaymentTransactionType(transaction) !==
                repaymentFlowType
        ) {
            showLoanNoticeModal(
                'Transaksi Tidak Tersedia',
                'Transaksi ini sudah tidak dapat digunakan sebagai sumber pelunasan.'
            );
            return;
        }

        transactions[index] = {
            ...transaction,
            loanAllocations: allocations
        };
    } else {
        const date = normalizeDateValue(
            document.getElementById(
                'repaymentNewDateInput'
            )?.value
        );
        const account = normalizeText(
            document.getElementById(
                'repaymentNewAccountInput'
            )?.value
        );

        if (!date || !account) {
            showLoanNoticeModal(
                'Data Belum Lengkap',
                'Tanggal dan akun keuangan wajib dipilih.'
            );
            return;
        }

        if (
            !userAccounts.some(
                item => item.name === account
            )
        ) {
            showLoanNoticeModal(
                'Akun Tidak Valid',
                'Akun keuangan yang dipilih tidak tersedia.'
            );
            return;
        }

        const selectedLoans = allocations
            .map(allocation => getLoanById(allocation.loanId))
            .filter(Boolean);

        const name = selectedLoans.length === 1
            ? `Pelunasan ${selectedLoans[0].name}`
            : `Pelunasan ${repaymentFlowType}`;

        const repaymentTransaction = {
            id: createTransactionId(),
            date,
            name,
            credit: repaymentFlowType === 'Hutang'
                ? amount
                : 0,
            debit: repaymentFlowType === 'Piutang'
                ? amount
                : 0,
            category: repaymentFlowType,
            account,
            targetAccount: '',
            notes: '',
            loanId: '',
            loanRole: '',
            loanAllocations: allocations,
            isTransfer: false
        };

        if (!confirmNegativeBalances([...transactions, repaymentTransaction])) {
            return;
        }

        const categoryExists = userCategories.neutral.some(
            category =>
                category.toLocaleLowerCase('id-ID') ===
                repaymentFlowType.toLocaleLowerCase('id-ID')
        );

        if (!categoryExists) {
            userCategories.neutral.push(repaymentFlowType);
        }

        transactions.push(repaymentTransaction);
    }

    closeRepaymentLoanPickerModal();
    commitDataChange({ sync: false });

    await waitForSaveIdle();
    const saved = await persistWorkspace();

    if (saved) {
        openSuccessModal('Pelunasan berhasil ditambahkan.');
    }
}

function openRepaymentLoanPickerModal() {
    const searchInput = document.getElementById(
        'repaymentLoanSearchInput'
    );

    if (searchInput) searchInput.value = '';

    repaymentFlowLoanSearch = '';

    const sourceSummary = document.getElementById(
        'repaymentSourceSummary'
    );

    if (sourceSummary) {
        if (repaymentFlowSourceMode === 'existing') {
            const transaction = transactions.find(
                item => item.id === repaymentFlowSourceTransactionId
            );

            sourceSummary.textContent = transaction
                ? `${transaction.name} • ${formatRupiah(
                    getRepaymentFlowSourceAmount(),
                    true
                )}`
                : '';
        } else {
            sourceSummary.textContent =
                `Transaksi baru • ${formatRupiah(
                    getRepaymentFlowSourceAmount(),
                    true
                )}`;
        }
    }

    updateRepaymentTypeButtons();
    renderRepaymentLoanList();
    updateRepaymentFlowSummary();

    const modal = document.getElementById(
        'repaymentLoanPickerModal'
    );

    if (!modal) return;

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    document.body.classList.add('overflow-hidden');

    window.lucide?.createIcons?.();
}


function closeRepaymentLoanPickerModal() {
    const modal = document.getElementById(
        'repaymentLoanPickerModal'
    );

    if (!modal) return;

    modal.classList.add('hidden');
    modal.style.display = '';
    document.body.classList.remove('overflow-hidden');
}


function handleRepaymentLoanPickerBackdrop(event) {
    if (event.target?.id === 'repaymentLoanPickerModal') {
        closeRepaymentLoanPickerModal();
    }
}


function backToRepaymentSource() {
    closeRepaymentLoanPickerModal();

    const modal = document.getElementById(
        'repaymentSourceModal'
    );

    if (!modal) return;

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    document.body.classList.add('overflow-hidden');

    window.lucide?.createIcons?.();
}

function getLoanById(loanId) {
    const normalizedLoanId = normalizeText(loanId);

    return userLoans.find(
        loan => normalizeText(loan.id) === normalizedLoanId
    ) || null;
}

