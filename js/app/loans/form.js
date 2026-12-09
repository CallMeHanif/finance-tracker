function populateLoanMonthFilter() {
    const monthSelect = document.getElementById('loanMonthFilter');

    if (!monthSelect) {
        return;
    }

    const availableMonths = new Set();

    userLoans.forEach(loan => {
        const month = getLocalMonth(loan.date);

        if (month) {
            availableMonths.add(month);
        }
    });

    const sortedMonths = [...availableMonths]
        .sort((firstMonth, secondMonth) =>
            secondMonth.localeCompare(firstMonth)
        );

    monthSelect.innerHTML = `
        <option value="">Semua Bulan</option>
        ${sortedMonths.map(month => `
            <option value="${month}">
                ${escapeHtml(formatTransactionMonthLabel(month))}
            </option>
        `).join('')}
    `;

    if (
        loanMonthFilter &&
        !sortedMonths.includes(loanMonthFilter)
    ) {
        loanMonthFilter = '';
    }

    monthSelect.value = loanMonthFilter;
}

function handleLoanFilterChange() {
    loanTypeFilter =
        document.getElementById('loanTypeFilter')?.value || 'all';

    loanStatusFilter =
        document.getElementById('loanStatusFilter')?.value || 'unpaid';

    loanMonthFilter =
        document.getElementById('loanMonthFilter')?.value || '';

    renderLoansPage();
}

function populateLoanOriginAccountOptions() {
    const accountSelect = document.getElementById('loanOriginAccountInput');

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

function updateLoanTypeButtons() {
    const typeInput = document.getElementById('loanTypeInput');
    const hutangButton = document.getElementById('loanTypeHutangButton');
    const piutangButton = document.getElementById('loanTypePiutangButton');

    if (!typeInput || !hutangButton || !piutangButton) {
        return;
    }

    const selectedType = typeInput.value === 'Hutang'
        ? 'Hutang'
        : 'Piutang';

    const isLocked = typeInput.dataset.locked === 'true';

    const baseClasses = [
        'rounded-lg',
        'px-3',
        'py-2.5',
        'text-xs',
        'font-semibold',
        'transition-all'
    ];

    const inactiveClasses = [
        'text-slate-500',
        'dark:text-slate-400',
        'hover:bg-white/70',
        'dark:hover:bg-slate-800/70'
    ];

    const buttonConfigs = [
        {
            button: hutangButton,
            type: 'Hutang',
            activeClasses: [
                'bg-rose-600',
                'text-white',
                'shadow-sm'
            ]
        },
        {
            button: piutangButton,
            type: 'Piutang',
            activeClasses: [
                'bg-blueSystem-500',
                'text-white',
                'shadow-sm'
            ]
        }
    ];

    buttonConfigs.forEach(config => {
        const isActive = selectedType === config.type;

        config.button.className = [
            ...baseClasses,
            ...(isActive
                ? config.activeClasses
                : inactiveClasses),
            ...(isLocked
                ? ['cursor-not-allowed', 'opacity-70']
                : [])
        ].join(' ');

        config.button.disabled = isLocked;
        config.button.setAttribute(
            'aria-pressed',
            isActive ? 'true' : 'false'
        );
    });
}

function setLoanFormType(type, { force = false } = {}) {
    const typeInput = document.getElementById('loanTypeInput');

    if (!typeInput) {
        return;
    }

    if (
        typeInput.dataset.locked === 'true' &&
        !force
    ) {
        return;
    }

    typeInput.value = type === 'Hutang'
        ? 'Hutang'
        : 'Piutang';

    updateLoanTypeButtons();
    updateLoanPartyField();
    updateLoanOriginFields();
}

function setLoanFormTypeLocked(isLocked) {
    const typeInput = document.getElementById('loanTypeInput');

    if (!typeInput) {
        return;
    }

    typeInput.dataset.locked = isLocked
        ? 'true'
        : 'false';

    updateLoanTypeButtons();
}

function showLoanNoticeModal(title, message) {
    const modal = document.getElementById('loanNoticeModal');
    const titleElement = document.getElementById('loanNoticeTitle');
    const messageElement = document.getElementById('loanNoticeMessage');

    if (!modal || !titleElement || !messageElement) {
        return;
    }

    titleElement.textContent = normalizeText(title) || 'Perhatian';
    messageElement.textContent = normalizeText(message);

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    document.body.classList.add('overflow-hidden');

    lucide.createIcons();
}

function closeLoanNoticeModal() {
    const modal = document.getElementById('loanNoticeModal');

    if (!modal) {
        return;
    }

    modal.classList.add('hidden');
    modal.style.display = '';

    const hasOpenLoanModal = [
        'loanFormModal',
        'loanDetailModal',
        'loanRepaymentModal',
        'repaymentSourceModal',
        'repaymentLoanPickerModal'
    ].some(modalId => {
        const element = document.getElementById(modalId);
        return element && !element.classList.contains('hidden');
    });

    if (!hasOpenLoanModal) {
        document.body.classList.remove('overflow-hidden');
    }
}

function handleLoanNoticeBackdrop(event) {
    if (event.target?.id === 'loanNoticeModal') {
        closeLoanNoticeModal();
    }
}

function updateLoanPartyField() {
    const typeInput = document.getElementById('loanTypeInput');
    const partyLabel = document.getElementById('loanPartyLabel');
    const partyInput = document.getElementById('loanPartyInput');

    if (!typeInput) {
        return;
    }

    const type = typeInput.value === 'Hutang'
        ? 'Hutang'
        : 'Piutang';

    if (partyLabel) {
        partyLabel.textContent = type === 'Hutang'
            ? 'Pemberi Dana'
            : 'Penerima Dana';
    }

    if (partyInput) {
        partyInput.placeholder = 'Nama Orang / Toko';
    }
}

function updateLoanOriginModeButtons() {
    const modeInput = document.getElementById('loanOriginModeInput');
    const yesButton = document.getElementById('loanOriginYesButton');
    const noButton = document.getElementById('loanOriginNoButton');

    if (!modeInput || !yesButton || !noButton) {
        return;
    }

    const selectedMode = modeInput.value === 'account'
        ? 'account'
        : 'none';

    const baseClasses = [
        'rounded-lg',
        'px-3',
        'py-2',
        'text-xs',
        'font-semibold',
        'transition-all'
    ];

    const inactiveClasses = [
        'text-slate-500',
        'dark:text-slate-400',
        'hover:bg-white/70',
        'dark:hover:bg-slate-800/70'
    ];

    [
        {
            button: yesButton,
            mode: 'account'
        },
        {
            button: noButton,
            mode: 'none'
        }
    ].forEach(config => {
        const isActive = selectedMode === config.mode;

        config.button.className = [
            ...baseClasses,
            ...(isActive
                ? [
                    'bg-blueSystem-500',
                    'text-white',
                    'shadow-sm'
                ]
                : inactiveClasses)
        ].join(' ');

        config.button.setAttribute(
            'aria-pressed',
            isActive ? 'true' : 'false'
        );
    });
}

function setLoanOriginMode(mode) {
    const modeInput = document.getElementById('loanOriginModeInput');

    if (!modeInput) {
        return;
    }

    modeInput.value = mode === 'account'
        ? 'account'
        : 'none';

    updateLoanOriginModeButtons();
    updateLoanOriginFields();
}

function updateLoanOriginFields() {
    const typeInput = document.getElementById('loanTypeInput');
    const modeInput = document.getElementById('loanOriginModeInput');
    const accountContainer = document.getElementById(
        'loanOriginAccountContainer'
    );
    const helpElement = document.getElementById('loanOriginHelp');

    if (!typeInput || !modeInput || !accountContainer) {
        return;
    }

    const type = typeInput.value === 'Hutang'
        ? 'Hutang'
        : 'Piutang';

    const usesAccount = modeInput.value === 'account';

    accountContainer.classList.toggle(
        'hidden',
        !usesAccount
    );

    updateLoanPartyField();
    updateLoanOriginModeButtons();

    if (helpElement) {
        if (usesAccount) {
            helpElement.textContent = type === 'Piutang'
                ? 'Saldo berkurang saat dana diberikan.'
                : 'Saldo bertambah saat dana diterima.';
        } else {
            helpElement.textContent = type === 'Piutang'
                ? 'Saldo tidak berubah pada pencatatan awal.'
                : 'Saldo tidak berubah pada pencatatan awal.';
        }
    }
}

function setLoanFormHeader({ editing = false } = {}) {
    const title = document.getElementById('loanFormTitle');
    const submitText = document.getElementById('loanFormSubmitText');

    if (title) {
        title.textContent = editing
            ? 'Edit Pinjaman'
            : 'Tambah Pinjaman';
    }

    if (submitText) {
        submitText.textContent = editing
            ? 'Simpan Perubahan'
            : 'Simpan Pinjaman';
    }
}

function updateLoanFormLayout({ editing = false } = {}) {
    const originModeContainer = document.getElementById(
        'loanOriginModeContainer'
    );
    const originAccountContainer = document.getElementById(
        'loanOriginAccountContainer'
    );
    const originHelp = document.getElementById('loanOriginHelp');
    const partyField = document.getElementById(
        'loanPartyFieldContainer'
    );

    originModeContainer?.classList.toggle('hidden', editing);
    originAccountContainer?.classList.add('hidden');
    originHelp?.classList.toggle('hidden', editing);
    partyField?.classList.toggle('col-span-2', editing);
}

function openLoanFormModal() {
    const modal = document.getElementById('loanFormModal');
    const form = document.getElementById('loanForm');

    if (!modal || !form) {
        return;
    }

    form.reset();

    const editIdInput = document.getElementById('loanFormEditId');
    const dateInput = document.getElementById('loanDateInput');
    const modeInput = document.getElementById('loanOriginModeInput');
    const dueDateInput = document.getElementById('loanDueDateInput');

    if (editIdInput) {
        editIdInput.value = '';
    }

    if (dateInput) {
        setDateControlValue(dateInput, getTodayLocalDate());
    }

    if (modeInput) {
        modeInput.value = 'none';
    }


    if (dueDateInput) {
        setDateControlValue(dueDateInput, '');
    }

    setLoanFormTypeLocked(false);
    setLoanFormType('Piutang', { force: true });
    updateLoanFormLayout({ editing: false });
    populateLoanOriginAccountOptions();
    updateLoanOriginFields();
    setLoanFormHeader({ editing: false });

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    document.body.classList.add('overflow-hidden');

    window.setTimeout(() => {
        document.getElementById('loanNameInput')?.focus();
    }, 50);

    lucide.createIcons();
}

function getLoanPrincipalTransaction(loanId) {
    return transactions.find(
        transaction =>
            transaction.loanId === loanId &&
            transaction.loanRole === 'principal'
    ) || null;
}

// Saat edit, pilihan asal dana disembunyikan. Tampilkan asal dananya sebagai info
// supaya jelas transaksi pencairan mana yang ikut berubah.
function showLoanEditOriginInfo(loan) {
    const helpElement = document.getElementById('loanOriginHelp');

    if (!helpElement || !loan) {
        return;
    }

    const principalTransaction = getLoanPrincipalTransaction(loan.id);

    helpElement.textContent = principalTransaction
        ? `Dana ${loan.type === 'Piutang' ? 'diberikan dari' : 'diterima di'} akun ${principalTransaction.account}. Perubahan nominal dan tanggal ikut menyesuaikan transaksi tersebut.`
        : 'Pinjaman ini dicatat tanpa mengubah saldo akun.';
    helpElement.classList.remove('hidden');
}

function openLoanEditModal(loanId) {
    const loan = getLoanById(loanId);
    const modal = document.getElementById('loanFormModal');
    const form = document.getElementById('loanForm');

    if (!loan || !modal || !form) {
        return;
    }

    form.reset();

    const editIdInput = document.getElementById('loanFormEditId');

    if (editIdInput) {
        editIdInput.value = loan.id;
    }

    document.getElementById('loanNameInput').value =
        loan.name || '';

    setDateControlValue('loanDateInput', loan.date || '');

    document.getElementById('loanPrincipalInput').value =
        new Intl.NumberFormat('id-ID', {
            minimumFractionDigits:
                Number.isInteger(Number(loan.principal)) ? 0 : 2,
            maximumFractionDigits: 2
        }).format(Number(loan.principal) || 0);

    document.getElementById('loanPartyInput').value =
        loan.party || '';

    document.getElementById('loanNotesInput').value =
        loan.notes || '';

    const dueDateInput = document.getElementById('loanDueDateInput');
    const dueDate = normalizeDateValue(loan.dueDate);


    if (dueDateInput) {
        setDateControlValue(dueDateInput, dueDate);
    }

    setLoanFormType(loan.type, { force: true });
    setLoanFormTypeLocked(true);
    updateLoanFormLayout({ editing: true });
    setLoanFormHeader({ editing: true });
    showLoanEditOriginInfo(loan);

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    document.body.classList.add('overflow-hidden');

    window.setTimeout(() => {
        document.getElementById('loanNameInput')?.focus();
    }, 50);

    lucide.createIcons();
}

function closeLoanFormModal() {
    const modal = document.getElementById('loanFormModal');
    const editIdInput = document.getElementById('loanFormEditId');

    if (!modal) {
        return;
    }

    modal.classList.add('hidden');
    modal.style.display = '';

    if (editIdInput) {
        editIdInput.value = '';
    }

    setLoanFormTypeLocked(false);
    document.body.classList.remove('overflow-hidden');
}

function handleLoanFormBackdrop(event) {
    if (event.target?.id === 'loanFormModal') {
        closeLoanFormModal();
    }
}

function submitLoanForm(event) {
    event.preventDefault();

    const editId = normalizeText(
        document.getElementById('loanFormEditId')?.value
    );

    const type = normalizeText(
        document.getElementById('loanTypeInput')?.value
    );

    const name = normalizeText(
        document.getElementById('loanNameInput')?.value
    );

    const date = normalizeDateValue(
        document.getElementById('loanDateInput')?.value
    );

    const principal = Math.max(
        0,
        parseNominal(
            document.getElementById('loanPrincipalInput')?.value
        )
    );

    const party = normalizeText(
        document.getElementById('loanPartyInput')?.value
    );

    const notes = normalizeText(
        document.getElementById('loanNotesInput')?.value
    );

    const dueDate = normalizeDateValue(
        document.getElementById('loanDueDateInput')?.value
    );

    if (!['Hutang', 'Piutang'].includes(type)) {
        showLoanNoticeModal('Jenis Tidak Valid', 'Pilih Hutang atau Piutang.');
        return;
    }

    if (!name || !date) {
        showLoanNoticeModal('Data Belum Lengkap', 'Nama dan tanggal wajib diisi.');
        return;
    }

    if (principal <= 0) {
        showLoanNoticeModal('Nominal Tidak Valid', 'Nominal harus lebih besar dari 0.');
        return;
    }


    if (dueDate && dueDate < date) {
        showLoanNoticeModal('Jatuh Tempo Tidak Valid', 'Tanggal jatuh tempo tidak boleh lebih awal daripada tanggal pencatatan.');
        return;
    }

    if (editId) {
        const loan = getLoanById(editId);

        if (!loan) {
            showLoanNoticeModal('Data Tidak Ditemukan', 'Record pinjaman yang diedit tidak ditemukan.');
            return;
        }

        const progress = getLoanProgress(loan);

        if (principal < progress.totalRepayment) {
            showLoanNoticeModal(
                'Nominal Tidak Dapat Diubah',
                'Nominal tidak boleh lebih kecil daripada total ' +
                `pelunasan yang sudah tercatat (${formatRupiah(
                    progress.totalRepayment
                )}).`
            );
            return;
        }

        // Transaksi pencairan (jika pinjaman dibuat dari akun) harus ikut pokok
        // yang baru, supaya saldo akun tetap cocok dengan nominal pinjaman.
        const nextTransactions = transactions.map(transaction => {
            if (
                transaction.loanId !== editId ||
                transaction.loanRole !== 'principal'
            ) {
                return transaction;
            }

            return {
                ...transaction,
                date,
                name: transaction.name === loan.name ? name : transaction.name,
                credit: loan.type === 'Piutang' ? principal : 0,
                debit: loan.type === 'Hutang' ? principal : 0
            };
        });

        if (!confirmNegativeBalances(nextTransactions)) {
            return;
        }

        transactions = nextTransactions;

        userLoans = userLoans.map(item => {
            if (item.id !== editId) {
                return item;
            }

            return {
                ...item,
                name,
                date,
                type: item.type,
                principal,
                party,
                notes,
                dueDate
            };
        });

        closeLoanFormModal();
        commitDataChange();
        return;
    }

    const originMode =
        document.getElementById('loanOriginModeInput')?.value || 'none';

    const originAccount = normalizeText(
        document.getElementById('loanOriginAccountInput')?.value
    );

    if (originMode === 'account') {
        const accountExists = userAccounts.some(
            account => account.name === originAccount
        );

        if (!accountExists) {
            showLoanNoticeModal('Akun Belum Dipilih', 'Pilih akun yang saldonya akan berubah.');
            return;
        }
    }

    const loanId = createLoanId();

    const principalTransaction = originMode === 'account'
        ? {
            id: createTransactionId(),
            date,
            name,
            credit: type === 'Piutang' ? principal : 0,
            debit: type === 'Hutang' ? principal : 0,
            category: type,
            account: originAccount,
            targetAccount: '',
            notes: party
                ? `Pihak terkait: ${party}`
                : '',
            loanId,
            loanRole: 'principal',
            isTransfer: false
        }
        : null;

    if (
        principalTransaction &&
        !confirmNegativeBalances([...transactions, principalTransaction])
    ) {
        return;
    }

    userLoans.push({
        id: loanId,
        date,
        name,
        type,
        principal,
        party,
        notes,
        dueDate
    });

    if (principalTransaction) {
        const categoryExists = userCategories.neutral.some(
            category =>
                category.toLocaleLowerCase('id-ID') ===
                type.toLocaleLowerCase('id-ID')
        );

        if (!categoryExists) {
            userCategories.neutral.push(type);
        }

        transactions.push(principalTransaction);
    }

    closeLoanFormModal();
    commitDataChange();
}

