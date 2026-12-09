function getLoanStatusClasses(status) {
    if (status === 'paid') {
        return [
            'bg-emerald-50',
            'text-emerald-600',
            'dark:bg-emerald-900/30',
            'dark:text-emerald-400'
        ];
    }

    if (status === 'partial') {
        return [
            'bg-amber-50',
            'text-amber-600',
            'dark:bg-amber-900/30',
            'dark:text-amber-400'
        ];
    }

    return [
        'bg-slate-100',
        'text-slate-600',
        'dark:bg-slate-800',
        'dark:text-slate-300'
    ];
}

function renderLoanLinkedTransactionRow(
    loan,
    transaction,
    { allowUnlink = false } = {}
) {
    const legacyRole = normalizeText(
        transaction.loanRole
    ).toLocaleLowerCase('id-ID');

    const isRepayment =
        legacyRole === 'repayment' ||
        getLoanAllocationAmount(
            transaction,
            loan.id
        ) > 0;

    const amount = isRepayment
        ? getLoanRepaymentAmount(loan, transaction)
        : Math.max(
            0,
            Number(transaction.credit) ||
            Number(transaction.debit) ||
            0
        );

    const encodedTransactionId = encodeActionValue(
        transaction.id
    );

    return `
        <div class="
            flex items-center gap-2
            rounded-xl
            bg-slate-50 dark:bg-slate-900
            border border-slate-200 dark:border-slate-800
            p-3
        ">
            <button
                type="button"
                onclick="openLinkedLoanTransactionDetail(
                    decodeActionValue('${encodedTransactionId}')
                )"
                class="
                    min-w-0 flex-1
                    flex items-center justify-between gap-3
                    text-left
                "
            >
                <div class="min-w-0">
                    <p class="
                        text-xs font-semibold
                        text-slate-900 dark:text-white
                        truncate
                    ">
                        ${escapeHtml(transaction.name || '-')}
                    </p>

                    <p class="mt-1 text-[10px] text-slate-400 truncate">
                        ${escapeHtml(formatTanggalIndo(transaction.date))}
                        <span class="mx-1">•</span>
                        ${escapeHtml(transaction.account || '-')}
                    </p>
                </div>

                <span class="
                    shrink-0 text-xs font-bold
                    text-slate-700 dark:text-slate-200
                    whitespace-nowrap
                ">
                    ${formatRupiah(amount)}
                </span>
            </button>

            ${allowUnlink ? `
                <button
                    type="button"
                    onclick="openLoanUnlinkConfirm(
                        decodeActionValue('${encodedTransactionId}')
                    )"
                    class="
                        shrink-0 w-8 h-8 rounded-lg
                        flex items-center justify-center
                        text-slate-400
                        hover:bg-amber-50 hover:text-amber-600
                        dark:hover:bg-amber-900/30
                        dark:hover:text-amber-400
                        transition-colors
                    "
                    aria-label="Batalkan tautan transaksi"
                    title="Batalkan tautan"
                >
                    <i data-lucide="unlink" class="w-3.5 h-3.5"></i>
                </button>
            ` : ''}
        </div>
    `;
}

function renderLoanDetailModalContent(loanId = loanDetailTargetId) {
    const loan = getLoanById(loanId);

    if (!loan) {
        closeLoanDetailModal();
        return;
    }

    loanDetailTargetId = loan.id;

    const progress = getLoanProgress(loan);
    const isDebt = loan.type === 'Hutang';
    const typeColor = isDebt
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-blueSystem-500 dark:text-blueSystem-100';

    const typeElement = document.getElementById(
        'loanDetailType'
    );
    const nameElement = document.getElementById(
        'loanDetailName'
    );
    const metaElement = document.getElementById(
        'loanDetailMeta'
    );
    const statusElement = document.getElementById(
        'loanDetailStatus'
    );
    const notesElement = document.getElementById(
        'loanDetailNotes'
    );
    const dueDateElement = document.getElementById(
        'loanDetailDueDate'
    );
    const principalTitleElement = document.getElementById(
        'loanDetailPrincipalTitle'
    );

    if (typeElement) {
        typeElement.className = `text-[11px] font-semibold ${typeColor}`;
        typeElement.textContent = loan.type;
    }

    if (nameElement) {
        nameElement.textContent = loan.name || '-';
    }

    if (metaElement) {
        metaElement.textContent = [
            formatTanggalIndo(loan.date),
            loan.party
        ].filter(Boolean).join(' • ');
    }

    if (statusElement) {
        statusElement.className = [
            'shrink-0',
            'inline-flex',
            'rounded-full',
            'px-2.5',
            'py-1',
            'text-[10px]',
            'font-semibold',
            ...getLoanStatusClasses(progress.status)
        ].join(' ');

        statusElement.textContent = progress.statusLabel;
    }

    if (notesElement) {
        const notes = normalizeText(loan.notes);
        notesElement.textContent = notes;
        notesElement.classList.toggle('hidden', !notes);
    }

    if (dueDateElement) {
        const dueDate = normalizeDateValue(loan.dueDate);
        const isOverdue = Boolean(
            dueDate &&
            progress.status !== 'paid' &&
            dueDate < getTodayLocalDate()
        );

        dueDateElement.textContent = dueDate
            ? `Jatuh tempo: ${formatTanggalIndo(dueDate)}${isOverdue ? ' • Terlambat' : ''}`
            : 'Tanpa jatuh tempo';

        dueDateElement.className = isOverdue
            ? 'mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400'
            : 'mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400';
    }

    if (principalTitleElement) {
        principalTitleElement.textContent = isDebt
            ? 'Dana Diterima'
            : 'Dana Diberikan';
    }

    const summaryValues = {
        loanDetailPrincipal: progress.principal,
        loanDetailPaid: progress.paid,
        loanDetailRemaining: progress.remaining
    };

    Object.entries(summaryValues).forEach(
        ([elementId, amount]) => {
            const element = document.getElementById(elementId);

            if (element) {
                element.textContent = formatRupiah(amount);
            }
        }
    );

    const principalTransactions = sortTransactionsNewestFirst(
        getLoanTransactions(loan.id, 'principal')
    );

    const repaymentTransactions = sortTransactionsNewestFirst(
        getLoanTransactions(loan.id, 'repayment')
    );

    const principalCountElement = document.getElementById(
        'loanDetailPrincipalCount'
    );
    const principalList = document.getElementById(
        'loanDetailPrincipalList'
    );

    if (principalCountElement) {
        principalCountElement.textContent = principalTransactions.length > 0
            ? `${principalTransactions.length} transaksi`
            : 'Tanpa arus kas';
    }

    if (principalList) {
        principalList.innerHTML = principalTransactions.length > 0
            ? principalTransactions
                .map(transaction =>
                    renderLoanLinkedTransactionRow(
                        loan,
                        transaction
                    )
                )
                .join('')
            : `
                <div class="
                    rounded-xl
                    border border-dashed
                    border-slate-200 dark:border-slate-800
                    p-4
                    text-[11px] leading-relaxed
                    text-slate-400
                ">
                    Record ini dibuat tanpa arus dana awal.
                </div>
            `;
    }

    const repaymentCountElement = document.getElementById(
        'loanDetailRepaymentCount'
    );
    const repaymentList = document.getElementById(
        'loanDetailRepaymentList'
    );

    if (repaymentCountElement) {
        repaymentCountElement.textContent =
            `${repaymentTransactions.length} transaksi`;
    }

    if (repaymentList) {
        repaymentList.innerHTML = repaymentTransactions.length > 0
            ? repaymentTransactions
                .map(transaction =>
                    renderLoanLinkedTransactionRow(
                        loan,
                        transaction,
                        { allowUnlink: true }
                    )
                )
                .join('')
            : `
                <div class="
                    rounded-xl
                    border border-dashed
                    border-slate-200 dark:border-slate-800
                    p-5 text-center
                ">
                    <i
                        data-lucide="receipt-text"
                        class="w-6 h-6 mx-auto text-slate-300 dark:text-slate-700"
                    ></i>

                    <p class="mt-2 text-[11px] text-slate-400">
                        Belum ada transaksi cicilan atau pelunasan.
                    </p>
                </div>
            `;
    }

    const repaymentButton = document.getElementById(
        'loanDetailRepaymentButton'
    );

    if (repaymentButton) {
        repaymentButton.classList.toggle(
            'hidden',
            progress.status === 'paid'
        );
    }

    const footerActions = document.getElementById(
        'loanDetailFooterActions'
    );

    if (footerActions) {
        footerActions.className = [
            'shrink-0',
            'grid',
            progress.status === 'paid' ? 'grid-cols-2' : 'grid-cols-3',
            'gap-2',
            'px-5',
            'py-4',
            'border-t',
            'border-slate-200',
            'dark:border-slate-800',
            'bg-white',
            'dark:bg-slate-950'
        ].join(' ');
    }

    lucide.createIcons();
}

function openLoanDetailModal(loanId) {
    const loan = getLoanById(loanId);
    const modal = document.getElementById('loanDetailModal');

    if (!loan || !modal) {
        return;
    }

    loanDetailTargetId = loan.id;
    renderLoanDetailModalContent(loan.id);

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    document.body.classList.add('overflow-hidden');
}

function closeLoanDetailModal() {
    const modal = document.getElementById('loanDetailModal');

    if (!modal) {
        return;
    }

    modal.classList.add('hidden');
    modal.style.display = '';
    document.body.classList.remove('overflow-hidden');

    loanDetailTargetId = null;
}

function handleLoanDetailBackdrop(event) {
    if (event.target?.id === 'loanDetailModal') {
        closeLoanDetailModal();
    }
}

function openLoanRepaymentFromDetail() {
    const loanId = loanDetailTargetId;

    if (!loanId) {
        return;
    }

    closeLoanDetailModal();

    window.setTimeout(() => {
        openLoanRepaymentModal(loanId);
    }, 80);
}


function openLoanEditFromDetail() {
    const loanId = loanDetailTargetId;

    if (!loanId || !getLoanById(loanId)) {
        return;
    }

    closeLoanDetailModal();

    window.setTimeout(() => {
        openLoanEditModal(loanId);
    }, 80);
}

function openLoanDeleteConfirm() {
    const loan = getLoanById(loanDetailTargetId);
    const modal = document.getElementById(
        'loanDeleteConfirmModal'
    );

    if (!loan || !modal) {
        return;
    }

    loanDeleteTargetId = loan.id;

    const progress = getLoanProgress(loan);
    const linkedTransactions = getLoanTransactions(loan.id);

    const nameElement = document.getElementById(
        'loanDeleteConfirmName'
    );
    const infoElement = document.getElementById(
        'loanDeleteConfirmInfo'
    );

    if (nameElement) {
        nameElement.textContent = loan.name || '-';
    }

    if (infoElement) {
        infoElement.textContent = [
            loan.type,
            `Nominal ${formatRupiah(progress.principal)}`,
            `${linkedTransactions.length} transaksi terkait`
        ].join(' • ');
    }

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    document.body.classList.add('overflow-hidden');

    lucide.createIcons();
}

function closeLoanDeleteConfirm() {
    const modal = document.getElementById(
        'loanDeleteConfirmModal'
    );

    if (!modal) {
        return;
    }

    modal.classList.add('hidden');
    modal.style.display = '';
    loanDeleteTargetId = null;

    const detailModal = document.getElementById(
        'loanDetailModal'
    );

    const detailIsOpen = Boolean(
        detailModal &&
        !detailModal.classList.contains('hidden')
    );

    if (!detailIsOpen) {
        document.body.classList.remove('overflow-hidden');
    }
}

function handleLoanDeleteBackdrop(event) {
    if (event.target?.id === 'loanDeleteConfirmModal') {
        closeLoanDeleteConfirm();
    }
}

function confirmLoanDelete() {
    const loanId = normalizeText(loanDeleteTargetId);
    const loan = getLoanById(loanId);

    if (!loan) {
        closeLoanDeleteConfirm();
        return;
    }

    userLoans = userLoans.filter(
        item => item.id !== loanId
    );

    transactions = transactions.map(transaction => {
        let nextTransaction = transaction;

        if (
            normalizeText(transaction.loanId) === loanId
        ) {
            nextTransaction = {
                ...nextTransaction,
                loanId: '',
                loanRole: ''
            };
        }

        const currentAllocations = normalizeLoanAllocations(
            nextTransaction.loanAllocations
        );
        const nextAllocations = currentAllocations.filter(
            allocation => allocation.loanId !== loanId
        );

        if (
            nextAllocations.length !==
            currentAllocations.length
        ) {
            nextTransaction = {
                ...nextTransaction,
                loanAllocations: nextAllocations
            };
        }

        return nextTransaction;
    });

    const deleteModal = document.getElementById(
        'loanDeleteConfirmModal'
    );
    const detailModal = document.getElementById(
        'loanDetailModal'
    );

    deleteModal?.classList.add('hidden');

    if (deleteModal) {
        deleteModal.style.display = '';
    }

    detailModal?.classList.add('hidden');

    if (detailModal) {
        detailModal.style.display = '';
    }

    loanDeleteTargetId = null;
    loanDetailTargetId = null;
    document.body.classList.remove('overflow-hidden');

    commitDataChange();
}

function openLinkedLoanTransactionDetail(transactionId) {
    closeLoanDetailModal();

    window.setTimeout(() => {
        openTransactionDetailModal(transactionId);
    }, 80);
}

function openLoanUnlinkConfirm(transactionId) {
    const transaction = transactions.find(
        item => item.id === String(transactionId)
    );
    const loan = getLoanById(loanDetailTargetId);

    if (!transaction || !loan) {
        return;
    }

    const hasLegacyRepayment =
        normalizeText(transaction.loanId) === loan.id &&
        normalizeText(transaction.loanRole)
            .toLocaleLowerCase('id-ID') === 'repayment';

    const hasAllocation = getLoanAllocationAmount(
        transaction,
        loan.id
    ) > 0;

    if (!hasLegacyRepayment && !hasAllocation) {
        return;
    }

    loanUnlinkTargetTransactionId = transaction.id;

    const nameElement = document.getElementById(
        'loanUnlinkConfirmName'
    );
    const amountElement = document.getElementById(
        'loanUnlinkConfirmAmount'
    );

    if (nameElement) {
        nameElement.textContent = transaction.name || '-';
    }

    if (amountElement) {
        amountElement.textContent = formatRupiah(
            getLoanRepaymentAmount(loan, transaction)
        );
    }

    const modal = document.getElementById(
        'loanUnlinkConfirmModal'
    );

    if (!modal) {
        return;
    }

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    document.body.classList.add('overflow-hidden');

    lucide.createIcons();
}

function closeLoanUnlinkConfirm() {
    const modal = document.getElementById(
        'loanUnlinkConfirmModal'
    );

    if (!modal) {
        return;
    }

    modal.classList.add('hidden');
    modal.style.display = '';
    loanUnlinkTargetTransactionId = null;
}

function handleLoanUnlinkBackdrop(event) {
    if (event.target?.id === 'loanUnlinkConfirmModal') {
        closeLoanUnlinkConfirm();
    }
}

function confirmLoanRepaymentUnlink() {
    const transactionId = loanUnlinkTargetTransactionId;
    const currentLoanId = normalizeText(loanDetailTargetId);

    if (!transactionId || !currentLoanId) {
        return;
    }

    const transaction = transactions.find(
        item => item.id === String(transactionId)
    );

    if (!transaction) {
        closeLoanUnlinkConfirm();
        return;
    }

    transactions = transactions.map(item => {
        if (item.id !== String(transactionId)) {
            return item;
        }

        let nextItem = item;

        if (
            normalizeText(item.loanId) === currentLoanId &&
            normalizeText(item.loanRole)
                .toLocaleLowerCase('id-ID') === 'repayment'
        ) {
            nextItem = {
                ...nextItem,
                loanId: '',
                loanRole: ''
            };
        }

        const nextAllocations = normalizeLoanAllocations(
            nextItem.loanAllocations
        ).filter(
            allocation => allocation.loanId !== currentLoanId
        );

        return {
            ...nextItem,
            loanAllocations: nextAllocations
        };
    });

    closeLoanUnlinkConfirm();
    commitDataChange();

    if (
        loanDetailTargetId &&
        loanDetailTargetId === currentLoanId
    ) {
        renderLoanDetailModalContent(currentLoanId);
    }
}

function renderLoanRecordCard(loan) {
    const progress = getLoanProgress(loan);
    const isDebt = loan.type === 'Hutang';
    const encodedLoanId = encodeActionValue(loan.id);

    const amountColor = isDebt
        ? 'text-rose-600 dark:text-rose-400'
        : 'text-blueSystem-500 dark:text-blueSystem-100';

    const statusColor = getLoanStatusClasses(
        progress.status
    ).join(' ');

    const normalizedDueDate = normalizeDateValue(
        loan.dueDate
    );

    const isOverdue = Boolean(
        progress.status !== 'paid' &&
        normalizedDueDate &&
        normalizedDueDate < getTodayLocalDate()
    );

    return `
        <article
            onclick="
                openLoanDetailModal(
                    decodeActionValue('${encodedLoanId}')
                );
            "
            onkeydown="
                if (
                    event.target === event.currentTarget &&
                    (event.key === 'Enter' || event.key === ' ')
                ) {
                    event.preventDefault();

                    openLoanDetailModal(
                        decodeActionValue('${encodedLoanId}')
                    );
                }
            "
            tabindex="0"
            class="
                relative h-full min-w-0
                cursor-pointer
                bg-white dark:bg-slate-950
                border border-slate-200 dark:border-slate-800
                rounded-2xl p-4 shadow-sm
                hover:bg-slate-50 dark:hover:bg-slate-900/60
                focus:outline-none focus:ring-2
                focus:ring-blueSystem-500/30
                transition-colors
            "
        >
            <div class="flex items-center justify-between gap-3">
                <span class="text-[11px] font-semibold ${amountColor}">
                    ${escapeHtml(loan.type)}
                </span>

                <span class="inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusColor}">
                    ${progress.statusLabel}
                </span>
            </div>

            <div class="mt-3 flex items-center justify-between gap-4">
                <div class="min-w-0 flex-1">
                    <h3 class="text-sm font-semibold text-slate-900 dark:text-white break-words">
                        ${escapeHtml(loan.name)}
                    </h3>

                    <p class="mt-1 text-[11px] text-slate-400">
                        ${escapeHtml(formatTanggalIndo(loan.date))}
                        ${loan.party
                            ? `<span class="mx-1">•</span>${escapeHtml(loan.party)}`
                            : ''}
                    </p>

                    ${normalizedDueDate ? `
                        <p class="mt-1 text-[10px] ${
                            isOverdue
                                ? 'font-semibold text-rose-600 dark:text-rose-400'
                                : 'text-slate-400'
                        }">
                            Jatuh tempo ${escapeHtml(
                                formatTanggalIndo(normalizedDueDate)
                            )}
                        </p>
                    ` : ''}
                </div>

                <div class="shrink-0 self-center text-right">
                    <p class="text-[10px] font-medium text-slate-400">
                        ${progress.status === 'paid' ? 'Nominal' : 'Sisa'}
                    </p>

                    <p class="mt-0.5 text-sm font-bold whitespace-nowrap ${amountColor}">
                        ${formatRupiah(
                            progress.status === 'paid'
                                ? progress.principal
                                : progress.remaining
                        )}
                    </p>
                </div>
            </div>

            <div class="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-3 text-[10px] text-slate-400">
                <span>
                    Nominal:<br>
                    <strong class="font-semibold text-slate-600 dark:text-slate-300">
                        ${formatRupiah(progress.principal)}
                    </strong>
                </span>

                <span class="text-right">
                    Terbayar:<br>
                    <strong class="font-semibold text-slate-600 dark:text-slate-300">
                        ${formatRupiah(progress.paid)}
                    </strong>
                </span>
            </div>
        </article>
    `;
}

function renderLoansPage() {
    populateLoanMonthFilter();

    const sortedLoans = sortTransactionsNewestFirst(
        normalizeLoans(userLoans)
    );

    const monthFilteredLoans = sortedLoans.filter(loan => {
        return !loanMonthFilter ||
            getLocalMonth(loan.date) === loanMonthFilter;
    });

    const totals = monthFilteredLoans.reduce(
        (result, loan) => {
            const progress = getLoanProgress(loan);
            const isDebt = loan.type === 'Hutang';

            if (isDebt) {
                if (progress.status === 'paid') {
                    result.debtPaid += progress.principal;
                } else {
                    result.debtUnpaid += progress.remaining;
                }
            } else if (progress.status === 'paid') {
                result.receivablePaid += progress.principal;
            } else {
                result.receivableUnpaid += progress.remaining;
            }

            return result;
        },
        {
            debtUnpaid: 0,
            receivableUnpaid: 0,
            debtPaid: 0,
            receivablePaid: 0
        }
    );

    const summaryValues = {
        loanDebtUnpaidTotal: totals.debtUnpaid,
        loanReceivableUnpaidTotal: totals.receivableUnpaid,
        loanDebtPaidTotal: totals.debtPaid,
        loanReceivablePaidTotal: totals.receivablePaid
    };

    Object.entries(summaryValues).forEach(([elementId, amount]) => {
        const element = document.getElementById(elementId);

        if (element) {
            element.textContent = formatRupiah(amount);
        }
    });

    const visibleLoans = monthFilteredLoans.filter(loan => {
        const progress = getLoanProgress(loan);

        const matchesType =
            loanTypeFilter === 'all' ||
            (loanTypeFilter === 'debt' && loan.type === 'Hutang') ||
            (loanTypeFilter === 'receivable' && loan.type === 'Piutang');

        const matchesStatus =
            loanStatusFilter === 'all' ||
            (loanStatusFilter === 'paid' && progress.status === 'paid') ||
            (loanStatusFilter === 'unpaid' && progress.status !== 'paid');

        return matchesType && matchesStatus;
    });

    if (loanStatusFilter === 'all') {
        visibleLoans.sort((firstLoan, secondLoan) => {
            const firstPaid = getLoanProgress(firstLoan).status === 'paid';
            const secondPaid = getLoanProgress(secondLoan).status === 'paid';

            if (firstPaid === secondPaid) {
                return 0;
            }

            return firstPaid ? 1 : -1;
        });
    }

    const container = document.getElementById('loanListContainer');

    if (!container) {
        return;
    }

    if (userLoans.length === 0) {
        container.className = '';
        container.innerHTML = `
            <div class="
                bg-white dark:bg-slate-950
                border border-dashed border-slate-200 dark:border-slate-800
                rounded-2xl p-8 text-center
            ">
                <i data-lucide="landmark" class="
                    w-9 h-9 mx-auto
                    text-slate-300 dark:text-slate-700
                "></i>

                <p class="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Belum ada catatan hutang atau piutang
                </p>

                <p class="mt-1 text-xs text-slate-400">
                    Tambahkan pinjaman baru tanpa mengubah transaksi lama.
                </p>

                <button
                    type="button"
                    onclick="openLoanFormModal()"
                    class="
                        mt-4 inline-flex items-center gap-1.5
                        bg-blueSystem-500 hover:bg-blueSystem-600
                        text-white px-4 py-2.5 rounded-xl
                        text-xs font-semibold transition-colors
                    "
                >
                    <i data-lucide="plus" class="w-4 h-4"></i>
                    Tambah Pinjaman
                </button>
            </div>
        `;
    } else if (visibleLoans.length === 0) {
        container.className = '';
        container.innerHTML = `
            <div class="
                bg-white dark:bg-slate-950
                border border-dashed border-slate-200 dark:border-slate-800
                rounded-2xl p-8 text-center
            ">
                <i data-lucide="search-x" class="
                    w-8 h-8 mx-auto
                    text-slate-300 dark:text-slate-700
                "></i>

                <p class="mt-3 text-xs text-slate-400 italic">
                    Tidak ada pinjaman yang sesuai dengan filter.
                </p>
            </div>
        `;
    } else {
        container.className = 'grid grid-cols-1 xl:grid-cols-2 gap-3';
        container.innerHTML = visibleLoans
            .map(renderLoanRecordCard)
            .join('');
    }

    lucide.createIcons();
}

