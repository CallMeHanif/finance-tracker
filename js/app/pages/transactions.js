function syncTransactionSearch(source = 'desktop') {
    const desktopInput = document.getElementById('txSearchBar');
    const mobileInput = document.getElementById('txSearchBarMobile');
    const sourceInput = source === 'mobile' ? mobileInput : desktopInput;
    const targetInput = source === 'mobile' ? desktopInput : mobileInput;

    if (sourceInput && targetInput) {
        targetInput.value = sourceInput.value;
    }

    scheduleTransactionSearch();
}

function syncTransactionFilters(source = 'desktop') {
    const pairs = [
        ['txMonthFilter', 'txMonthFilterMobile'],
        ['txFilterAccount', 'txFilterAccountMobile'],
        ['txFilterCategory', 'txFilterCategoryMobile']
    ];

    pairs.forEach(([desktopId, mobileId]) => {
        const desktop = document.getElementById(desktopId);
        const mobile = document.getElementById(mobileId);
        const from = source === 'mobile' ? mobile : desktop;
        const to = source === 'mobile' ? desktop : mobile;

        if (from && to) {
            to.value = from.value;
        }
    });

    const selectedMonth =
        document.getElementById(
            'txMonthFilter'
        )?.value ?? '';

    localStorage.setItem(
        'arahTransactionMonthFilter',
        selectedMonth
    );

    renderTransactionsPage(selectedMonth);
}

function scheduleTransactionSearch() {
    clearTimeout(
        transactionSearchTimer
    );

    transactionSearchTimer = setTimeout(
        () => {
            renderDashboard();
        },
        200
    );
}

function renderTransactionsPage(selectedMonth) {
    const currentMonth = getCurrentYearMonth();
    const summaryMonth = selectedMonth || currentMonth;
    const liveBalances = calculateBalancesUntil(summaryMonth);

    const balanceContainer = document.getElementById(
        'txAccountBalancesContainer'
    );

    if (balanceContainer) {
        if (userAccounts.length === 0) {
            balanceContainer.innerHTML = emptyStateHTML;
        } else {
            balanceContainer.innerHTML = userAccounts
                .map(account => `
                    <div class="flex items-center justify-between p-2 bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl">
                        <span class="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                            ${escapeHtml(account.name)}
                        </span>
                        <span class="text-[11px] font-bold text-slate-900 dark:text-slate-200">
                            ${formatRupiah(liveBalances[account.name] || 0)}
                        </span>
                    </div>
                `)
                .join('');
        }
    }

    const desktopSearch = document.getElementById('txSearchBar');
    const mobileSearch = document.getElementById('txSearchBarMobile');
    const searchInput = mobileSearch?.value
        ? mobileSearch
        : desktopSearch;

    const keyword = normalizeText(
        searchInput?.value
    ).toLowerCase();

    const filterAccount =
        document.getElementById('txFilterAccount')?.value || '';

    const filterCategory =
        document.getElementById('txFilterCategory')?.value || '';

    const matchesActiveFilters = transaction => {
        const transactionName = normalizeText(
            transaction.name
        ).toLowerCase();

        const transactionNotes = normalizeText(
            transaction.notes
        ).toLowerCase();

        const matchKeyword =
            transactionName.includes(keyword) ||
            transactionNotes.includes(keyword);

        const matchAccount =
            filterAccount === '' ||
            transaction.account === filterAccount ||
            (
                transaction.isTransfer &&
                transaction.targetAccount === filterAccount
            );

        const matchCategory =
            filterCategory === '' ||
            transaction.category === filterCategory;

        return (
            matchKeyword &&
            matchAccount &&
            matchCategory
        );
    };

    const filteredTransactions = transactions.filter(transaction => {
        const matchMonth = selectedMonth
            ? getLocalMonth(transaction.date) === selectedMonth
            : true;

        return (
            matchMonth &&
            matchesActiveFilters(transaction)
        );
    });

    const summaryTransactions = transactions.filter(transaction => {
        return (
            getLocalMonth(transaction.date) === summaryMonth &&
            matchesActiveFilters(transaction)
        );
    });

    let incomeTotal = 0;
    let expenseTotal = 0;

    summaryTransactions.forEach(transaction => {
        if (
            transaction.isTransfer ||
            !isCategoryCalculatedToIncomeExpense(
                transaction.category
            )
        ) {
            return;
        }

        incomeTotal += Number(transaction.debit) || 0;
        expenseTotal += Number(transaction.credit) || 0;
    });

    const incomeElement = document.getElementById(
        'tx-summary-Income'
    );

    const expenseElement = document.getElementById(
        'tx-summary-Expenses'
    );

    if (incomeElement) {
        incomeElement.innerText = formatRupiah(incomeTotal);
    }

    if (expenseElement) {
        expenseElement.innerText = formatRupiah(expenseTotal);
    }

    renderTransactionList(
        sortTransactionsNewestFirst(filteredTransactions)
    );

    lucide.createIcons();
}

function getTransactionListPresentation(transaction) {
    let amount = Number(transaction.credit) || 0;
    let amountClass = 'text-rose-600 dark:text-rose-400';
    let icon = 'arrow-up-right';
    let iconClass = [
        'bg-rose-50',
        'text-rose-600',
        'dark:bg-rose-950/30',
        'dark:text-rose-400'
    ].join(' ');

    let category = transaction.category || '-';
    let account = transaction.account || '-';

    if (transaction.isTransfer) {
        amount =
            Number(transaction.credit) ||
            Number(transaction.debit) ||
            0;

        amountClass =
            'text-blueSystem-500 dark:text-blueSystem-100';

        icon = 'repeat-2';
        iconClass = [
            'bg-blueSystem-50',
            'text-blueSystem-500',
            'dark:bg-blueSystem-900/30',
            'dark:text-blueSystem-100'
        ].join(' ');

        category = 'Transfer Dana';
        account =
            `${transaction.account} ➔ ${transaction.targetAccount}`;
    } else if (Number(transaction.debit) > 0) {
        amount = Number(transaction.debit) || 0;
        amountClass =
            'text-emerald-600 dark:text-emerald-400';

        icon = 'arrow-down-left';
        iconClass = [
            'bg-emerald-50',
            'text-emerald-600',
            'dark:bg-emerald-900/30',
            'dark:text-emerald-400'
        ].join(' ');
    }

    return {
        amount,
        amountClass,
        icon,
        iconClass,
        category,
        account
    };
}

function getTransactionExpenseAmount(
    transaction
) {
    if (
        !transaction ||
        transaction.isTransfer ||
        !isCategoryCalculatedToIncomeExpense(
            transaction.category
        )
    ) {
        return 0;
    }

    return Math.max(
        0,
        Number(transaction.credit) || 0
    );
}

function renderTransactionList(transactionList) {
    const container = document.getElementById(
        'txTransactionList'
    );

    if (!container) return;

    if (!transactionList.length) {
        container.innerHTML = `
            <div class="py-10 text-center">
                <i
                    data-lucide="receipt-text"
                    class="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700"
                ></i>
                <p class="mt-2 text-xs text-slate-400">
                    Tidak ada transaksi yang sesuai.
                </p>
            </div>
        `;

        if (window.lucide) {
            lucide.createIcons();
        }

        return;
    }

        let html = '';
    let currentDate = '';

    const dailyExpenseTotals =
        transactionList.reduce(
            (
                totals,
                transaction
            ) => {

                const date =
                    normalizeDateValue(
                        transaction.date
                    );

                if (!date) {
                    return totals;
                }

                totals.set(
                    date,

                    (
                        totals.get(date) ||
                        0
                    ) +
                    getTransactionExpenseAmount(
                        transaction
                    )
                );

                return totals;
            },
            new Map()
        );

    transactionList.forEach(
        transaction => {
        if (transaction.date !== currentDate) {
            if (currentDate) {
                html += '</div></div></section>';
            }

                        currentDate =
                transaction.date;

            const dailyExpense =
                dailyExpenseTotals.get(
                    normalizeDateValue(
                        currentDate
                    )
                ) || 0;

            html += `
                <section class="mb-5 last:mb-0">

                    <div class="
                        px-1 pb-2 pt-1
                        flex items-center
                        justify-between gap-3
                    ">

                        <h3 class="
                            min-w-0
                            text-xs font-bold
                            text-slate-500
                            dark:text-slate-400
                        ">
                            ${escapeHtml(
                                formatTanggalIndo(
                                    transaction.date
                                )
                            )}
                        </h3>

                        ${dailyExpense > 0 ? `
                            <span
                                class="
                                    shrink-0
                                    whitespace-nowrap
                                    text-[11px]
                                    font-bold
                                    text-rose-600
                                    dark:text-rose-400
                                "
                                title="Total pengeluaran pada tanggal ini"
                            >
                                − ${formatRupiah(
                                    dailyExpense,
                                    true
                                )}
                            </span>
                        ` : ''}

                    </div>

                    <div class="
                        rounded-2xl
                        border border-slate-200 dark:border-slate-800
                        bg-white dark:bg-slate-950
                        shadow-sm
                        overflow-hidden
                    ">
                        <div class="
                            divide-y divide-slate-200
                            dark:divide-slate-800
                        ">
            `;
        }

        const presentation =
            getTransactionListPresentation(transaction);

        const encodedId = encodeActionValue(transaction.id);
        const note = normalizeText(transaction.notes);

        html += `
            <button
                type="button"
                onclick="
                    openTransactionDetailModal(
                        decodeActionValue('${encodedId}')
                    )
                "
                class="
                    w-full py-3.5 px-3 md:px-4
                    flex items-center gap-3
                    text-left
                    hover:bg-slate-50
                    dark:hover:bg-slate-900
                    active:bg-slate-100
                    dark:active:bg-slate-900
                    transition-colors
                "
            >
                <span class="
                    shrink-0 w-9 h-9 rounded-xl
                    flex items-center justify-center
                    ${presentation.iconClass}
                ">
                    <i
                        data-lucide="${presentation.icon}"
                        class="w-4 h-4"
                    ></i>
                </span>

                <span class="min-w-0 flex-1">
                    <span class="
                        block text-sm font-semibold
                        text-slate-900 dark:text-white
                        truncate
                    ">
                        ${escapeHtml(transaction.name || '-')}
                    </span>

                    <span class="
                        mt-1 block text-[10px]
                        text-slate-400 truncate
                    ">
                        ${escapeHtml(presentation.category)}
                        ${note ? `
                            <span class="mx-1">•</span>
                            ${escapeHtml(note)}
                        ` : ''}
                    </span>
                </span>

                <span
                    class="shrink-0 text-right"
                    style="max-width: 44%;"
                >
                    <span class="
                        block text-sm font-bold
                        whitespace-nowrap
                        ${presentation.amountClass}
                    ">
                        ${formatRupiah(presentation.amount, true)}
                    </span>

                    <span class="
                        mt-1 inline-block max-w-full
                        truncate rounded
                        bg-slate-100 dark:bg-slate-800
                        px-1.5 py-0.5
                        text-[9px] font-medium
                        text-slate-500 dark:text-slate-300
                    ">
                        ${escapeHtml(presentation.account)}
                    </span>
                </span>
            </button>
        `;
    });

    if (currentDate) {
        html += '</div></div></section>';
    }

    container.innerHTML = html;

    if (window.lucide) {
        lucide.createIcons();
    }
}

