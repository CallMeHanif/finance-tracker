function setTransactionType(flowType, selectedCategory = '') {
    const typeInput =
        document.getElementById('form-type');

    if (!typeInput) return;

    typeInput.value = flowType;

    const activeColorClasses = [
        'bg-red-500',
        'bg-emerald-500',
        'bg-blueSystem-500',
        'text-white',
        'shadow-sm'
    ];

    const inactiveColorClasses = [
        'text-slate-500',
        'dark:text-slate-400'
    ];

    document
        .querySelectorAll('[data-transaction-type]')
        .forEach(button => {
            const isActive =
                button.dataset.transactionType === flowType;

            button.classList.remove(
                ...activeColorClasses,
                ...inactiveColorClasses
            );

            if (isActive) {
                if (flowType === 'Credit') {
                    button.classList.add(
                        'bg-red-500',
                        'text-white',
                        'shadow-sm'
                    );
                }

                if (flowType === 'Debit') {
                    button.classList.add(
                        'bg-emerald-500',
                        'text-white',
                        'shadow-sm'
                    );
                }

                if (flowType === 'Transfer') {
                    button.classList.add(
                        'bg-blueSystem-500',
                        'text-white',
                        'shadow-sm'
                    );
                }
            } else {
                button.classList.add(
                    'text-slate-500',
                    'dark:text-slate-400'
                );
            }

            button.setAttribute(
                'aria-pressed',
                String(isActive)
            );
        });

    updateTransactionFormFields();
    updateCategoryDropdown(selectedCategory);
}

function updateTransactionFormFields() {
    const flowType = document.getElementById('form-type').value;
    const catContainer = document.getElementById('categoryContainer');
    const targetAccContainer = document.getElementById('targetAccountContainer');
    const accLabel = document.getElementById('accountLabel');

    if (flowType === 'Transfer') {
        catContainer.classList.add('hidden');
        targetAccContainer.classList.remove('hidden');
        accLabel.innerText = 'Akun Asal';
    } else {
        catContainer.classList.remove('hidden');
        targetAccContainer.classList.add('hidden');
        accLabel.innerText = 'Akun Keuangan';
    }
}

function openTransactionModal() {
    if (userAccounts.length === 0) {
        openNoAccountModal();
        return;
    }

    const modal = document.getElementById('transactionModal');
    document.getElementById('modalTxTitle').innerHTML = `<i data-lucide="plus-circle" class="text-blueSystem-500 w-4 h-4"></i> Tambah Transaksi`;
    document.getElementById('form-edit-id').value = '';
    document.getElementById('form-name').value = '';
    document.getElementById('form-amount').value = '';
    document.getElementById('form-notes').value = '';

    const now = new Date();
    setDateControlValue(
        'form-date',
        `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    );

    populateFormDropdowns();
    setTransactionType('Credit');

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    lucide.createIcons();
}

function closeTransactionModal() { 
    const modal = document.getElementById('transactionModal');
    modal.classList.add('hidden'); modal.style.display = ''; 
}

function validateLinkedLoanTransactionUpdate(
    transactionId,
    payload
) {
    const existingTransaction = transactions.find(
        transaction => transaction.id === String(transactionId)
    );

    if (!existingTransaction) {
        return {
            valid: true,
            message: ''
        };
    }

    const allocations = normalizeLoanAllocations(
        existingTransaction.loanAllocations
    );

    if (allocations.length > 0) {
        const linkedLoans = allocations
            .map(allocation => getLoanById(allocation.loanId))
            .filter(Boolean);

        if (payload.isTransfer) {
            return {
                valid: false,
                message:
                    'Transaksi ini terhubung dengan pelunasan pinjaman dan tidak dapat diubah menjadi transfer. Lepaskan tautannya dari Rincian Pinjaman terlebih dahulu.'
            };
        }

        const types = new Set(
            linkedLoans.map(loan => loan.type)
        );

        const linkedType = linkedLoans[0]?.type || '';

        if (
            types.size > 1 ||
            !linkedType ||
            normalizeText(payload.category)
                .toLocaleLowerCase('id-ID') !==
                linkedType.toLocaleLowerCase('id-ID')
        ) {
            return {
                valid: false,
                message:
                    'Kategori transaksi harus tetap sesuai jenis pinjaman selama masih terhubung dengan pelunasan.'
            };
        }

        const credit = Math.max(
            0,
            Number(payload.credit) || 0
        );
        const debit = Math.max(
            0,
            Number(payload.debit) || 0
        );

        const usesCorrectDirection = linkedType === 'Piutang'
            ? debit > 0 && credit === 0
            : credit > 0 && debit === 0;

        if (!usesCorrectDirection) {
            return {
                valid: false,
                message:
                    `Jenis aliran transaksi harus tetap ${
                        linkedType === 'Piutang'
                            ? 'Debit / uang masuk'
                            : 'Credit / uang keluar'
                    } selama masih digunakan sebagai pelunasan.`
            };
        }

        const newAmount = linkedType === 'Piutang'
            ? debit
            : credit;
        const allocatedTotal = allocations.reduce(
            (total, allocation) => total + allocation.amount,
            0
        );

        if (newAmount < allocatedTotal) {
            return {
                valid: false,
                message:
                    'Nominal transaksi tidak boleh lebih kecil daripada total pelunasan yang sudah dikaitkan.'
            };
        }

        return {
            valid: true,
            message: ''
        };
    }

    const loanId = normalizeText(existingTransaction.loanId);
    const loanRole = normalizeText(existingTransaction.loanRole)
        .toLocaleLowerCase('id-ID');

    if (!loanId || !['principal', 'repayment'].includes(loanRole)) {
        return {
            valid: true,
            message: ''
        };
    }

    const loan = getLoanById(loanId);

    if (!loan) {
        return {
            valid: true,
            message: ''
        };
    }

    if (payload.isTransfer) {
        return {
            valid: false,
            message:
                'Transaksi ini terhubung dengan record pinjaman dan ' +
                'tidak dapat diubah menjadi transfer. Lepaskan tautannya ' +
                'dari Rincian Pinjaman terlebih dahulu.'
        };
    }

    if (
        normalizeText(payload.category)
            .toLocaleLowerCase('id-ID') !==
        loan.type.toLocaleLowerCase('id-ID')
    ) {
        return {
            valid: false,
            message:
                `Kategori transaksi harus tetap “${loan.type}” selama ` +
                'masih terhubung dengan record pinjaman.'
        };
    }

    const credit = Math.max(0, Number(payload.credit) || 0);
    const debit = Math.max(0, Number(payload.debit) || 0);

    const usesCorrectDirection = loanRole === 'principal'
        ? (
            loan.type === 'Piutang'
                ? credit > 0 && debit === 0
                : debit > 0 && credit === 0
        )
        : (
            loan.type === 'Piutang'
                ? debit > 0 && credit === 0
                : credit > 0 && debit === 0
        );

    if (!usesCorrectDirection) {
        const expectedDirection = loanRole === 'principal'
            ? (
                loan.type === 'Piutang'
                    ? 'Credit / uang keluar'
                    : 'Debit / uang masuk'
            )
            : (
                loan.type === 'Piutang'
                    ? 'Debit / uang masuk'
                    : 'Credit / uang keluar'
            );

        return {
            valid: false,
            message:
                `Transaksi ini terhubung sebagai ${
                    loanRole === 'principal'
                        ? 'transaksi awal'
                        : 'pelunasan'
                } ${loan.type}. Jenis alirannya harus tetap ` +
                `${expectedDirection}.`
        };
    }

    if (loanRole === 'repayment') {
        const newAmount = loan.type === 'Piutang'
            ? debit
            : credit;

        const otherRepaymentTotal = getLoanTransactions(
            loan.id,
            'repayment'
        )
            .filter(transaction =>
                transaction.id !== String(transactionId)
            )
            .reduce(
                (total, transaction) =>
                    total + getLoanRepaymentAmount(
                        loan,
                        transaction
                    ),
                0
            );

        const maximumAmount = Math.max(
            0,
            Number(loan.principal) - otherRepaymentTotal
        );

        if (newAmount > maximumAmount) {
            return {
                valid: false,
                message:
                    'Nominal pelunasan terlalu besar. Maksimal nominal ' +
                    `yang dapat digunakan adalah ${formatRupiah(
                        maximumAmount
                    )}.`
            };
        }
    }

    return {
        valid: true,
        message: ''
    };
}

// Saldo akhir tiap akun kalau daftar transaksi diganti dengan nextTransactions.
// Memakai calculateBalancesUntil supaya aturan tanggal saldo awal tetap berlaku.
function getAccountBalancesWithTransactions(nextTransactions) {
    const currentTransactions = transactions;

    transactions = nextTransactions;

    try {
        return calculateBalancesUntil();
    } finally {
        transactions = currentTransactions;
    }
}

// Tanya dulu kalau perubahan ini membuat saldo akun turun sampai minus.
// Akun yang sudah minus sebelumnya dan tidak bertambah minus tidak ditanyakan lagi.
// Mengembalikan true kalau boleh lanjut menyimpan.
function confirmNegativeBalances(nextTransactions) {
    const before = calculateBalancesUntil();
    const after = getAccountBalancesWithTransactions(nextTransactions);

    const affected = Object.keys(after).filter(accountName =>
        after[accountName] < 0 &&
        after[accountName] < (before[accountName] ?? 0) - 0.004
    );

    if (affected.length === 0) {
        return true;
    }

    const lines = affected
        .map(accountName => `• ${accountName}: ${formatRupiah(after[accountName])}`)
        .join('\n');

    return window.confirm(
        `Saldo akun berikut akan menjadi minus:\n${lines}\n\nTetap simpan?`
    );
}

function handleTransactionSubmit(e) {
    e.preventDefault();
    const editId = normalizeText(document.getElementById('form-edit-id').value);
    const flowType = document.getElementById('form-type').value;
    const amount = parseAmount(document.getElementById('form-amount').value);
    const sourceAccount = normalizeText(document.getElementById('form-account').value);
    const targetAccount = normalizeText(document.getElementById('form-target-account').value);
    const category = normalizeText(document.getElementById('form-category').value);
    const name = normalizeText(document.getElementById('form-name').value);
    const date = normalizeDateValue(document.getElementById('form-date').value);

    if (!date || !name || !sourceAccount) {
        alert('Tanggal, deskripsi, dan akun wajib diisi.');
        return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
        alert('Nominal harus lebih besar dari 0.');
        return;
    }
    if (!userAccounts.some(account => account.name === sourceAccount)) {
        alert('Akun keuangan tidak valid.');
        return;
    }
    if (flowType === 'Transfer') {
        if (!targetAccount || !userAccounts.some(account => account.name === targetAccount)) {
            alert('Akun tujuan wajib dipilih.');
            return;
        }
        if (sourceAccount === targetAccount) {
            alert('Akun asal dan tujuan tidak boleh sama.');
            return;
        }
    } else if (!category) {
        alert('Kategori wajib dipilih.');
        return;
    }

    const payload = {
        date,
        name,
        notes: normalizeText(document.getElementById('form-notes').value),
        account: sourceAccount,
        isTransfer: flowType === 'Transfer',
        credit: flowType === 'Debit' ? 0 : amount,
        debit: flowType === 'Debit' ? amount : 0,
        category: flowType === 'Transfer' ? '' : category,
        targetAccount: flowType === 'Transfer' ? targetAccount : ''
    };

    if (editId) {
        const validation =
            validateLinkedLoanTransactionUpdate(
                editId,
                payload
            );

        if (!validation.valid) {
            alert(validation.message);
            return;
        }
    }

    let nextTransactions;

    if (editId) {
        const index = transactions.findIndex(transaction => transaction.id === editId);
        if (index === -1) {
            alert('Transaksi yang diedit tidak ditemukan.');
            return;
        }
        nextTransactions = transactions.map(transaction =>
            transaction.id === editId
                ? { ...transaction, ...payload, id: editId }
                : transaction
        );
    } else {
        nextTransactions = [
            ...transactions,
            { ...payload, id: createTransactionId() }
        ];
    }

    if (!confirmNegativeBalances(nextTransactions)) {
        return;
    }

    transactions = nextTransactions;

    closeTransactionModal();
    commitDataChange();
}

function openTransactionDetailModal(id) {
    const transaction = transactions.find(
        item => item.id === String(id)
    );

    if (!transaction) {
        console.warn('Transaksi tidak ditemukan:', id);
        return;
    }

    detailTransactionId = transaction.id;

    const isTransfer = Boolean(transaction.isTransfer);
    const isIncome =
        !isTransfer &&
        Number(transaction.debit) > 0;

    const amount = isTransfer
        ? Number(transaction.credit || transaction.debit) || 0
        : isIncome
            ? Number(transaction.debit) || 0
            : Number(transaction.credit) || 0;

    let typeLabel;
    let amountPrefix;
    let iconName;
    let iconContainerClass;
    let badgeClass;
    let amountClass;

    if (isTransfer) {
        typeLabel = 'Transfer Dana';
        amountPrefix = '';
        iconName = 'arrow-right-left';

        iconContainerClass =
            'w-12 h-12 rounded-2xl flex items-center justify-center ' +
            'bg-blue-50 dark:bg-blue-950/40 ' +
            'text-blueSystem-500';

        badgeClass =
            'inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ' +
            'bg-blue-100 text-blue-700 ' +
            'dark:bg-blue-900/30 dark:text-blue-300';

        amountClass =
            'mt-0.5 text-xl font-bold ' +
            'text-blueSystem-500 dark:text-blue-300';
    } else if (isIncome) {
        typeLabel = 'Pendapatan';
        amountPrefix = '+';
        iconName = 'trending-up';

        iconContainerClass =
            'w-12 h-12 rounded-2xl flex items-center justify-center ' +
            'bg-emerald-50 dark:bg-emerald-950/40 ' +
            'text-emerald-600 dark:text-emerald-400';

        badgeClass =
            'inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ' +
            'bg-emerald-100 text-emerald-700 ' +
            'dark:bg-emerald-900/30 dark:text-emerald-400';

        amountClass =
            'mt-0.5 text-xl font-bold ' +
            'text-emerald-600 dark:text-emerald-400';
    } else {
        typeLabel = 'Pengeluaran';
        amountPrefix = '-';
        iconName = 'trending-down';

        iconContainerClass =
            'w-12 h-12 rounded-2xl flex items-center justify-center ' +
            'bg-rose-50 dark:bg-rose-950/40 ' +
            'text-rose-600 dark:text-rose-400';

        badgeClass =
            'inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ' +
            'bg-rose-100 text-rose-700 ' +
            'dark:bg-rose-900/30 dark:text-rose-400';

        amountClass =
            'mt-0.5 text-xl font-bold ' +
            'text-rose-600 dark:text-rose-400';
    }

    const iconContainer = document.getElementById(
        'detailTransactionIconContainer'
    );

    const icon = document.getElementById(
        'detailTransactionIcon'
    );

    const typeElement = document.getElementById(
        'detailTransactionType'
    );

    const amountElement = document.getElementById(
        'detailTransactionAmount'
    );

    iconContainer.className = iconContainerClass;
    icon.setAttribute('data-lucide', iconName);

    typeElement.className = badgeClass;
    typeElement.textContent = typeLabel;

    amountElement.className = amountClass;
    amountElement.textContent =
        `${amountPrefix}${formatRupiah(amount, true)}`;

    document.getElementById(
        'detailTransactionName'
    ).textContent = transaction.name || '-';

    document.getElementById(
        'detailTransactionDate'
    ).textContent = formatDate(transaction.date);

    document.getElementById(
        'detailTransactionCategory'
    ).textContent = isTransfer
        ? 'Transfer Dana'
        : transaction.category || '-';

    document.getElementById(
        'detailTransactionAccountLabel'
    ).textContent = isTransfer
        ? 'Akun Asal'
        : 'Akun';

    document.getElementById(
        'detailTransactionAccount'
    ).textContent = transaction.account || '-';

    const targetRow = document.getElementById(
        'detailTransactionTargetRow'
    );

    if (isTransfer) {
        targetRow.classList.remove('hidden');

        document.getElementById(
            'detailTransactionTargetAccount'
        ).textContent = transaction.targetAccount || '-';
    } else {
        targetRow.classList.add('hidden');

        document.getElementById(
            'detailTransactionTargetAccount'
        ).textContent = '-';
    }

    document.getElementById(
        'detailTransactionNotes'
    ).textContent = transaction.notes || '-';

    const editButton = document.getElementById(
        'detailEditTransactionBtn'
    );

    editButton.onclick = function () {
        const transactionId = detailTransactionId;

        closeTransactionDetailModal();

        if (transactionId) {
            editTransaction(transactionId);
        }
    };

    const deleteButton = document.getElementById(
    'detailDeleteTransactionBtn'
    );

    deleteButton.onclick = function () {
        const transactionId = detailTransactionId;

        closeTransactionDetailModal();

        if (transactionId) {
            openDeleteConfirm(
                transactionId,
                'transaction'
            );
        }
    };

    const modal = document.getElementById(
        'transactionDetailModal'
    );

    modal.classList.remove('hidden');
    modal.style.display = 'flex';

    document.body.classList.add('overflow-hidden');

    lucide.createIcons();
}

function closeTransactionDetailModal() {
    const modal = document.getElementById(
        'transactionDetailModal'
    );

    if (!modal) return;

    modal.classList.add('hidden');
    modal.style.display = '';

    detailTransactionId = null;

    document.body.classList.remove('overflow-hidden');
}

function handleTransactionDetailBackdrop(event) {
    if (
        event.target &&
        event.target.id === 'transactionDetailModal'
    ) {
        closeTransactionDetailModal();
    }
}

function editTransaction(id) {
    const transaction = transactions.find(
        item => item.id === String(id)
    );

    if (!transaction) return;

    document.getElementById('modalTxTitle').innerHTML = `
        <i data-lucide="edit-2" class="text-blueSystem-500 w-4 h-4"></i>
        Edit Transaksi
    `;

    document.getElementById('form-edit-id').value = transaction.id;
    setDateControlValue('form-date', transaction.date);

    let flowValue = 'Credit';

    if (transaction.isTransfer) {
        flowValue = 'Transfer';
    } else if (Number(transaction.debit) > 0) {
        flowValue = 'Debit';
    }

    populateFormDropdowns();

    setTransactionType(
    flowValue,
    transaction.category || ''
    );

    document.getElementById('form-name').value =
        transaction.name || '';

    const transactionAmount =
        Number(transaction.debit) > 0
            ? Number(transaction.debit)
            : Number(transaction.credit) || 0;

    document.getElementById('form-amount').value =
        new Intl.NumberFormat('id-ID', {
            minimumFractionDigits:
                Number.isInteger(transactionAmount) ? 0 : 2,
            maximumFractionDigits: 2
        }).format(transactionAmount);

    document.getElementById('form-account').value =
        transaction.account || '';

    if (transaction.isTransfer) {
        document.getElementById('form-target-account').value =
            transaction.targetAccount || '';
    }

    document.getElementById('form-notes').value =
        transaction.notes || '';

    const modal = document.getElementById('transactionModal');

    modal.classList.remove('hidden');
    modal.style.display = 'flex';

    lucide.createIcons();
}

function openDeleteConfirm(id, type) {
    deleteTargetId = id;
    deleteTypeContext = type;

    const titleElement = document.getElementById('deleteModalTitle');
    const messageElement = document.getElementById('deleteModalMessage');

    if (type === 'account') {
        titleElement.textContent = `Hapus Akun "${id}"?`;

        if (messageElement) {
            messageElement.textContent =
                'Akun hanya dapat dihapus jika tidak digunakan oleh transaksi.';
        }
    } else if (type.startsWith('category')) {
        titleElement.textContent = `Hapus Kategori "${id}"?`;

        if (messageElement) {
            messageElement.textContent =
                'Kategori hanya dapat dihapus jika tidak digunakan oleh transaksi.';
        }
    } else {
        const transaction = transactions.find(
            item => item.id === String(id)
        );

        const allocations = normalizeLoanAllocations(
            transaction?.loanAllocations
        );

        if (allocations.length > 0) {
            titleElement.textContent = 'Hapus Transaksi Pelunasan?';

            if (messageElement) {
                messageElement.textContent =
                    `Transaksi akan dihapus permanen dan status ${allocations.length} pinjaman terkait akan dihitung ulang.`;
            }
        } else {
            const loanId = normalizeText(transaction?.loanId);
            const loanRole = normalizeText(transaction?.loanRole)
                .toLocaleLowerCase('id-ID');
            const loan = loanId ? getLoanById(loanId) : null;

            if (loan && loanRole === 'repayment') {
                titleElement.textContent = 'Hapus Transaksi Pelunasan?';

                if (messageElement) {
                    messageElement.textContent =
                        `Transaksi akan dihapus permanen. Sisa dan status ${
                            loan.type.toLocaleLowerCase('id-ID')
                        } “${loan.name}” akan dihitung ulang.`;
                }
            } else if (loan && loanRole === 'principal') {
                const principalLabel = loan.type === 'Hutang'
                    ? 'Dana Diterima'
                    : 'Dana Diberikan';

                titleElement.textContent = `Hapus ${principalLabel}?`;

                if (messageElement) {
                    messageElement.textContent =
                        'Transaksi akan dihapus permanen, tetapi record pinjaman ' +
                        'tetap tersimpan tanpa arus dana awal.';
                }
            } else {
                titleElement.textContent = 'Hapus Transaksi Ini?';

                if (messageElement) {
                    messageElement.textContent =
                        'Tindakan ini bersifat permanen.';
                }
            }
        }
    }

    document.getElementById('deleteConfirmModal')
        .classList.remove('hidden');

    lucide.createIcons();
}

function closeDeleteConfirm() {
    document.getElementById('deleteConfirmModal').classList.add('hidden');
    deleteTargetId = null;
    deleteTypeContext = 'transaction';
}
function confirmDelete() {
    const targetId = normalizeText(deleteTargetId);

    if (!targetId) {
        closeDeleteConfirm();
        return;
    }

    if (deleteTypeContext === 'account') {
        const isUsed = transactions.some(transaction =>
            transaction.account === targetId ||
            transaction.targetAccount === targetId
        );

        if (isUsed) {
            alert(
                'Akun ini masih digunakan oleh transaksi. ' +
                'Hapus atau pindahkan transaksi tersebut terlebih dahulu.'
            );
            return;
        }

        userAccounts = userAccounts.filter(
            account => account.name !== targetId
        );
    } else if (deleteTypeContext.startsWith('category_')) {
        const typeMap = {
            category_in: 'income',
            category_out: 'expense',
            category_neutral: 'neutral'
        };

        const categoryType = typeMap[deleteTypeContext];

        if (!categoryType) {
            closeDeleteConfirm();
            return;
        }

        const isUsed = transactions.some(
            transaction => transaction.category === targetId
        );

        if (isUsed) {
            alert(
                'Kategori ini masih digunakan oleh transaksi. ' +
                'Ubah atau hapus transaksi tersebut terlebih dahulu.'
            );
            return;
        }

        userCategories[categoryType] =
            userCategories[categoryType].filter(
                category => category !== targetId
            );
    } else {
        const transactionExists = transactions.some(
            transaction => transaction.id === targetId
        );

        if (!transactionExists) {
            closeDeleteConfirm();
            return;
        }

        transactions = transactions.filter(
            transaction => transaction.id !== targetId
        );
    }

    closeDeleteConfirm();
    commitDataChange();
}


function deleteAllData() {
    userAccounts = [];
    transactions = [];
    userLoans = [];

    userCategories = {
        income: [],
        expense: [],
        neutral: []
    };

    closeDeleteAllModal();
    commitDataChange({ sync: false, render: true });
    scheduleSave({ immediate: true });
}

