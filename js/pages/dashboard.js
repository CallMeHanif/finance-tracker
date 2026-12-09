function getAccountTransactionDelta(transaction, accountName) {
    if (!transaction || !accountName) {
        return 0;
    }

    let delta = 0;

    if (transaction.account === accountName) {
        delta +=
            (Number(transaction.debit) || 0) -
            (Number(transaction.credit) || 0);
    }

    if (
        transaction.isTransfer &&
        transaction.targetAccount === accountName
    ) {
        delta +=
            Number(transaction.credit) ||
            Number(transaction.debit) ||
            0;
    }

    return delta;
}

function getBalanceTargetDate(selectedMonthIso = null) {
    const monthValue = normalizeText(selectedMonthIso);

    if (!monthValue) {
        return '9999-12-31';
    }

    const match = monthValue.match(/^(\d{4})-(\d{2})$/);

    if (!match) {
        return normalizeDateValue(monthValue) || '9999-12-31';
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const lastDay = new Date(year, month, 0).getDate();

    return `${match[1]}-${match[2]}-${String(lastDay).padStart(2, '0')}`;
}

function calculateBalancesUntil(selectedMonthIso = null) {
    const balances = {};
    const targetDate = getBalanceTargetDate(selectedMonthIso);

    userAccounts.forEach(account => {
        const accountName = normalizeText(account.name);
        const referenceBalance = normalizeMoney(account.initial);
        const referenceDate = normalizeDateValue(account.initialDate);

        if (!accountName) {
            return;
        }

        
        if (!referenceDate) {
            let balance = referenceBalance;

            transactions.forEach(transaction => {
                const transactionDate = normalizeDateValue(
                    transaction.date
                );

                if (
                    !transactionDate ||
                    transactionDate > targetDate
                ) {
                    return;
                }

                balance += getAccountTransactionDelta(
                    transaction,
                    accountName
                );
            });

            balances[accountName] = balance;
            return;
        }

        
        if (targetDate >= referenceDate) {
            let balance = referenceBalance;

            transactions.forEach(transaction => {
                const transactionDate = normalizeDateValue(
                    transaction.date
                );

                if (
                    !transactionDate ||
                    transactionDate < referenceDate ||
                    transactionDate > targetDate
                ) {
                    return;
                }

                balance += getAccountTransactionDelta(
                    transaction,
                    accountName
                );
            });

            balances[accountName] = balance;
            return;
        }

        
        let historicalBalance = referenceBalance;

        transactions.forEach(transaction => {
            const transactionDate = normalizeDateValue(
                transaction.date
            );

            if (
                !transactionDate ||
                transactionDate <= targetDate ||
                transactionDate >= referenceDate
            ) {
                return;
            }

            historicalBalance -= getAccountTransactionDelta(
                transaction,
                accountName
            );
        });

        balances[accountName] = historicalBalance;
    });

    return balances;
}

function openBalanceDetailModal() {
    const modal =
        document.getElementById(
            'balanceDetailModal'
        );

    const listContainer =
        document.getElementById(
            'balanceDetailList'
        );

    const totalElement =
        document.getElementById(
            'balanceDetailTotal'
        );

    const monthFilter =
        document.getElementById(
            'dashboardMonthFilter'
        );

    if (
        !modal ||
        !listContainer ||
        !totalElement
    ) {
        return;
    }

    const selectedMonth =
        monthFilter?.value || '';

    const balances =
        calculateBalancesUntil(
            selectedMonth
        );

    let totalBalance = 0;

    if (userAccounts.length === 0) {
        listContainer.innerHTML = `
            <div class="
                py-8 text-center
                text-xs text-slate-400
            ">
                Belum ada akun keuangan.
            </div>
        `;
    } else {
        listContainer.innerHTML =
            userAccounts
                .map(account => {
                    const balance =
                        Number(
                            balances[account.name]
                        ) || 0;

                    totalBalance += balance;

                    const balanceColor =
                        balance < 0
                            ? `
                                text-rose-600
                                dark:text-rose-400
                            `
                            : `
                                text-slate-900
                                dark:text-white
                            `;

                    return `
    <div class="
        flex items-center
        justify-between gap-4
        p-3.5 rounded-xl
        bg-slate-50
        dark:bg-slate-900
        border border-slate-200
        dark:border-slate-800
    ">
        <div class="min-w-0 flex-1">
            <p class="
                text-sm font-semibold
                text-slate-900
                dark:text-white
                truncate
            ">
                ${escapeHtml(account.name)}
            </p>

            <p class="
                mt-0.5
                text-[10px]
                text-slate-400
                dark:text-slate-500
                truncate
            ">
                ${escapeHtml(account.type || 'Akun')}
            </p>
        </div>

        <span class="
            shrink-0
            self-center
            text-sm font-bold
            whitespace-nowrap
            ${balanceColor}
        ">
            ${formatRupiah(balance)}
        </span>
    </div>
`;
                })
                .join('');
    }

    totalElement.textContent =
        formatRupiah(totalBalance);

    modal.classList.remove('hidden');
    modal.style.display = 'flex';

    lucide.createIcons();
}

function closeBalanceDetailModal() {
    const modal =
        document.getElementById(
            'balanceDetailModal'
        );

    if (!modal) return;

    modal.classList.add('hidden');
    modal.style.display = 'none';
}

function isCategoryCalculatedToIncomeExpense(categoryName) {
    const category = normalizeText(categoryName);
    if (!category) return false;
    const neutralCategories = userCategories.neutral || [];
    return !neutralCategories.some(item => item.toLocaleLowerCase('id-ID') === category.toLocaleLowerCase('id-ID'));
}

function renderDashboard() {
    const dashMonth = document.getElementById('dashboardMonthFilter').value;
    const txMonth = document.getElementById('txMonthFilter').value;

    if (activePage === 'dashboard') {
        renderDashboardPage(dashMonth);
    } else if (activePage === 'transactions') {
        renderTransactionsPage(txMonth);
    } else if (activePage === 'loans') {
        renderLoansPage();
    } else if (activePage === 'reports') {
        renderReportsPage();
    } else if (
        activePage === 'settings' ||
        activePage === 'settings-accounts' ||
        activePage === 'settings-categories'
    ) {
        renderSettingsPage();
    }
    lucide.createIcons();
}

function parseLocalDateAtMidnight(dateValue) {
    const normalizedDate = normalizeDateValue(dateValue);

    if (!normalizedDate) {
        return null;
    }

    const match = normalizedDate.match(
        /^(\d{4})-(\d{2})-(\d{2})$/
    );

    if (!match) {
        return null;
    }

    return new Date(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3])
    );
}

function getDaysUntilLoanDueDate(dueDate) {
    const dueDateObject = parseLocalDateAtMidnight(dueDate);
    const todayObject = parseLocalDateAtMidnight(
        getTodayLocalDate()
    );

    if (!dueDateObject || !todayObject) {
        return null;
    }

    return Math.round(
        (dueDateObject.getTime() - todayObject.getTime()) /
        86400000
    );
}

function getDashboardActiveDebts() {
    return normalizeLoans(userLoans)
        .filter(loan => {
            if (loan.type !== 'Hutang') {
                return false;
            }

            return getLoanProgress(loan).remaining > 0;
        })
        .map(loan => {
            const progress = getLoanProgress(loan);
            const dueDate = normalizeDateValue(
                loan.dueDate
            );

            return {
                loan,
                progress,
                dueDate,
                daysUntilDue:
                    dueDate
                        ? getDaysUntilLoanDueDate(dueDate)
                        : null
            };
        })
        .sort((firstItem, secondItem) => {
            const firstHasDueDate = Boolean(
                firstItem.dueDate
            );

            const secondHasDueDate = Boolean(
                secondItem.dueDate
            );

            if (firstHasDueDate !== secondHasDueDate) {
                return firstHasDueDate ? -1 : 1;
            }

            if (
                firstHasDueDate &&
                firstItem.daysUntilDue !==
                    secondItem.daysUntilDue
            ) {
                return (
                    firstItem.daysUntilDue -
                    secondItem.daysUntilDue
                );
            }

            return String(secondItem.loan.date || '')
                .localeCompare(
                    String(firstItem.loan.date || '')
                );
        });
}

function getDashboardDebtReminderStyle(daysUntilDue) {
    if (daysUntilDue < 0) {
        return {
            title: 'Hutang Melewati Jatuh Tempo',
            icon: 'triangle-alert',
            containerClass: [
                'border-rose-200',
                'bg-rose-50',
                'dark:border-rose-900/50',
                'dark:bg-rose-900/30'
            ].join(' '),
            iconClass: [
                'bg-rose-100',
                'text-rose-600',
                'dark:bg-rose-900/30',
                'dark:text-rose-400'
            ].join(' '),
            accentClass:
                'text-rose-600 dark:text-rose-400'
        };
    }

    if (daysUntilDue <= 1) {
        return {
            title:
                daysUntilDue === 0
                    ? 'Hutang Jatuh Tempo Hari Ini'
                    : 'Hutang Jatuh Tempo Besok',
            icon: 'alarm-clock',
            containerClass: [
                'border-rose-200',
                'bg-rose-50',
                'dark:border-rose-900/50',
                'dark:bg-rose-900/30'
            ].join(' '),
            iconClass: [
                'bg-rose-100',
                'text-rose-600',
                'dark:bg-rose-900/30',
                'dark:text-rose-400'
            ].join(' '),
            accentClass:
                'text-rose-600 dark:text-rose-400'
        };
    }

    if (daysUntilDue <= 7) {
        return {
            title: 'Hutang Jatuh Tempo Dalam 7 Hari',
            icon: 'clock-3',
            containerClass: [
                'border-slate-200',
                'bg-amber-50',
                'dark:border-slate-800',
                'dark:bg-amber-900/30'
            ].join(' '),
            iconClass: [
                'bg-white',
                'text-amber-600',
                'dark:bg-slate-900',
                'dark:text-amber-400'
            ].join(' '),
            accentClass:
                'text-amber-600 dark:text-amber-400'
        };
    }

    return {
        title: 'Hutang Jatuh Tempo Dalam 30 Hari',
        icon: 'calendar-clock',
        containerClass: [
            'border-blueSystem-500',
            'bg-blueSystem-50',
            'dark:border-slate-800',
            'dark:bg-blueSystem-900/30'
        ].join(' '),
        iconClass: [
            'bg-white',
            'text-blueSystem-500',
            'dark:bg-slate-900',
            'dark:text-blueSystem-100'
        ].join(' '),
        accentClass:
            'text-blueSystem-500 dark:text-blueSystem-100'
    };
}

function getDashboardDebtDueText(item) {
    if (!item.dueDate) {
        return 'Tanpa jatuh tempo';
    }

    const daysUntilDue = item.daysUntilDue;

    if (daysUntilDue < 0) {
        const overdueDays = Math.abs(daysUntilDue);

        return `Terlambat ${overdueDays} hari`;
    }

    if (daysUntilDue === 0) {
        return 'Jatuh tempo hari ini';
    }

    if (daysUntilDue === 1) {
        return 'Jatuh tempo besok';
    }

    return `Jatuh tempo ${daysUntilDue} hari lagi`;
}

function openDashboardDebtList() {
    loanTypeFilter = 'debt';
    loanStatusFilter = 'unpaid';
    loanMonthFilter = '';

    switchPage('loans');

    const typeFilter = document.getElementById(
        'loanTypeFilter'
    );

    const statusFilter = document.getElementById(
        'loanStatusFilter'
    );

    const monthFilter = document.getElementById(
        'loanMonthFilter'
    );

    if (typeFilter) {
        typeFilter.value = 'debt';
    }

    if (statusFilter) {
        statusFilter.value = 'unpaid';
    }

    if (monthFilter) {
        monthFilter.value = '';
    }

    renderLoansPage();
}

function renderDashboardDebtReminder(activeDebts) {
    const section = document.getElementById(
        'dashboardDebtReminderSection'
    );

    if (!section) {
        return;
    }

    const reminderDebts = activeDebts.filter(item => {
        return (
            item.dueDate &&
            item.daysUntilDue !== null &&
            item.daysUntilDue <= 30
        );
    });

    if (reminderDebts.length === 0) {
        section.classList.add('hidden');
        section.innerHTML = '';
        return;
    }

    const nearestDebt = reminderDebts[0];
    const style = getDashboardDebtReminderStyle(
        nearestDebt.daysUntilDue
    );

    const encodedLoanId = encodeActionValue(
        nearestDebt.loan.id
    );

    const additionalCount =
        reminderDebts.length - 1;

    section.className = '';
    section.innerHTML = `
        <div class="
            rounded-2xl border p-4 shadow-sm
            ${style.containerClass}
        ">
            <div>
                <div class="min-w-0">
                    <div class="
                        flex flex-col sm:flex-row
                        sm:items-center sm:justify-between
                        gap-2
                    ">
                        <div class="min-w-0">
                            <h3 class="
                                text-sm font-bold
                                text-slate-900 dark:text-white
                            ">
                                ${escapeHtml(style.title)}
                            </h3>
                        </div>

                        ${additionalCount > 0 ? `
                            <span class="
                                self-start shrink-0
                                rounded-full px-2.5 py-1
                                bg-white/70 dark:bg-slate-950/50
                                text-[10px] font-semibold
                                text-slate-600 dark:text-slate-300
                            ">
                                +${additionalCount} lainnya
                            </span>
                        ` : ''}
                    </div>

                    <button
                        type="button"
                        onclick="
                            openLoanDetailModal(
                                decodeActionValue('${encodedLoanId}')
                            )
                        "
                        class="
                            mt-3 w-full
                            flex items-center justify-between
                            gap-4 text-left
                            rounded-xl
                            bg-white/75 dark:bg-slate-950/55
                            border border-white/80
                            dark:border-slate-800/80
                            px-3 py-3
                            hover:bg-white
                            dark:hover:bg-slate-950
                            transition-colors
                        "
                    >
                        <div class="min-w-0 flex-1">
                            <p class="
                                text-xs font-semibold
                                text-slate-900 dark:text-white
                                truncate
                            ">
                                ${escapeHtml(nearestDebt.loan.name)}
                            </p>

                            <p class="
                                mt-1 text-[10px]
                                ${style.accentClass}
                            ">
                                ${escapeHtml(
                                    formatTanggalIndo(
                                        nearestDebt.dueDate
                                    )
                                )}
                            </p>
                        </div>

                        <div class="shrink-0 text-right">
                            <p class="
                                text-[9px] font-medium
                                text-slate-400 uppercase
                                tracking-wider
                            ">
                                Sisa
                            </p>

                            <p class="
                                mt-0.5 text-sm font-bold
                                whitespace-nowrap
                                ${style.accentClass}
                            ">
                                ${formatRupiah(
                                    nearestDebt.progress.remaining
                                )}
                            </p>
                        </div>
                    </button>
                </div>
            </div>
        </div>
    `;
}

function renderDashboardActiveDebts(activeDebts) {
    const section = document.getElementById(
        'dashboardActiveDebtSection'
    );

    if (!section) {
        return;
    }

    if (activeDebts.length === 0) {
        section.classList.add('hidden');
        section.innerHTML = '';
        return;
    }

    const totalRemaining = activeDebts.reduce(
        (total, item) =>
            total + item.progress.remaining,
        0
    );

    const displayedDebts = activeDebts.slice(0, 3);

    const debtRows = displayedDebts.map(item => {
        const encodedLoanId = encodeActionValue(
            item.loan.id
        );

        const isUrgent = Boolean(
            item.dueDate &&
            item.daysUntilDue !== null &&
            item.daysUntilDue <= 7
        );

        const dueTextClass = isUrgent
            ? 'text-rose-600 dark:text-rose-400 font-semibold'
            : 'text-slate-400';

        return `
            <button
                type="button"
                onclick="
                    openLoanDetailModal(
                        decodeActionValue('${encodedLoanId}')
                    )
                "
                class="
                    w-full px-4 py-3
                    flex items-center justify-between
                    gap-4 text-left
                    hover:bg-slate-50
                    dark:hover:bg-slate-900/60
                    transition-colors
                "
            >
                <div class="min-w-0 flex-1">
                    <p class="
                        text-xs font-semibold
                        text-slate-900 dark:text-white
                        truncate
                    ">
                        ${escapeHtml(item.loan.name)}
                    </p>

                    <p class="
                        mt-1 text-[10px]
                        ${dueTextClass}
                    ">
                        ${escapeHtml(
                            getDashboardDebtDueText(item)
                        )}
                        ${item.loan.party ? `
                            <span class="mx-1">•</span>
                            ${escapeHtml(item.loan.party)}
                        ` : ''}
                    </p>
                </div>

                <div class="shrink-0 text-right">
                    <p class="
                        text-[9px] font-medium
                        text-slate-400 uppercase
                        tracking-wider
                    ">
                        Sisa
                    </p>

                    <p class="
                        mt-0.5 text-xs font-bold
                        text-rose-600 dark:text-rose-400
                        whitespace-nowrap
                    ">
                        ${formatRupiah(
                            item.progress.remaining
                        )}
                    </p>
                </div>

                <i
                    data-lucide="chevron-right"
                    class="
                        shrink-0 w-4 h-4
                        text-slate-300 dark:text-slate-700
                    "
                ></i>
            </button>
        `;
    }).join('');

    section.className = [
        'bg-white',
        'dark:bg-slate-950',
        'border',
        'border-slate-200',
        'dark:border-slate-800',
        'rounded-2xl',
        'shadow-sm',
        'overflow-hidden'
    ].join(' ');

    section.innerHTML = `
        <div class="
            p-4 border-b
            border-slate-100 dark:border-slate-800
            flex items-center justify-between gap-3
        ">
            <div class="min-w-0">
                <h3 class="
                    text-sm font-bold
                    text-slate-900 dark:text-white
                    flex items-center gap-1.5
                ">
                    <i
                        data-lucide="hand-coins"
                        class="w-4 h-4 text-rose-500"
                    ></i>
                    Kamu Punya Hutang
                </h3>
            </div>

            <button
                type="button"
                onclick="openDashboardDebtList()"
                class="
                    shrink-0
                    text-[11px] font-semibold
                    text-blueSystem-500
                    border border-blueSystem-500
                    px-3 py-1.5 rounded-lg
                    hover:bg-blueSystem-50
                    dark:hover:bg-blueSystem-900/30
                    transition-colors
                "
            >
                Lihat Semua
            </button>
        </div>

        <div class="
            px-4 py-4
            bg-slate-50/70 dark:bg-slate-900/45
            border-b border-slate-100 dark:border-slate-800
            flex items-center justify-between gap-4
        ">
            <div class="min-w-0">
                <p class="
                    text-[10px] font-semibold
                    uppercase tracking-wider
                    text-slate-400
                ">
                    Total Sisa Hutang
                </p>

                <p class="
                    mt-1 text-xl sm:text-2xl
                    font-bold text-rose-600
                    dark:text-rose-400
                    whitespace-nowrap
                ">
                    ${formatRupiah(totalRemaining)}
                </p>
            </div>

            <div class="
                shrink-0 w-11 h-11 rounded-xl
                flex items-center justify-center
                bg-rose-50 dark:bg-rose-950/30
                text-rose-600 dark:text-rose-400
            ">
                <i
                    data-lucide="wallet-cards"
                    class="w-5 h-5"
                ></i>
            </div>
        </div>

        <div class="
            divide-y divide-slate-100
            dark:divide-slate-800
        ">
            ${debtRows}
        </div>

        ${activeDebts.length > displayedDebts.length ? `
            <button
                type="button"
                onclick="openDashboardDebtList()"
                class="
                    w-full px-4 py-3
                    text-[11px] font-semibold
                    text-blueSystem-500
                    hover:bg-slate-50
                    dark:hover:bg-slate-900/60
                    transition-colors
                "
            >
                Lihat ${activeDebts.length - displayedDebts.length}
                hutang lainnya
            </button>
        ` : ''}
    `;
}

function renderDashboardDebtInformation() {
    const activeDebts = getDashboardActiveDebts();

    renderDashboardDebtReminder(activeDebts);
    renderDashboardActiveDebts(activeDebts);
}

function renderDashboardPage(selectedMonth) {
    const balances = calculateBalancesUntil(selectedMonth);
    let netWorth = 0, totalBank = 0, totalWallet = 0, totalCash = 0, totalSaving = 0;
    
    userAccounts.forEach(a => {
        const bal = balances[a.name] ?? 0;
        netWorth += bal;
        if (a.type === 'Bank') totalBank += bal;
        else if (a.type === 'E Wallet') totalWallet += bal;
        else if (a.type === 'Cash') totalCash += bal;
        else if (a.type === 'Tabungan') totalSaving += bal;
    });

    document.getElementById('dash-net-worth').innerText = formatRupiah(netWorth);
    document.getElementById('dash-donut-total').innerText = formatRupiah(netWorth);

    let overallIncome = 0, overallExpense = 0;
    const categorySums = {};

    transactions.forEach(t => {
        if (t.date && getLocalMonth(t.date) === selectedMonth && !t.isTransfer) {
            if(isCategoryCalculatedToIncomeExpense(t.category)) {
                overallIncome += (Number(t.debit) || 0);
                overallExpense += (Number(t.credit) || 0);
                
                if (t.category && t.credit > 0) {
                    categorySums[t.category] = (categorySums[t.category] || 0) + Number(t.credit);
                }
            }
        }
    });

    document.getElementById('dash-inc-month').innerText = formatRupiah(overallIncome);
    document.getElementById('dash-exp-month').innerText = formatRupiah(overallExpense);

    renderDashboardDebtInformation();

    const ctx = document.getElementById('chartSaldoDonut');

if (ctx) {
    const isEmpty =
        netWorth === 0 &&
        userAccounts.length === 0;

    const chartLabels = isEmpty
        ? []
        : [
            'Dana di Bank',
            'Dana Tabungan',
            'Dana Cash',
            'Dana E Wallet'
        ];

    const chartData = isEmpty
        ? [1]
        : [
            totalBank,
            totalSaving,
            totalCash,
            totalWallet
        ];

    const chartColors = isEmpty
        ? ['#e2e8f0']
        : [
            '#3b82f6',
            '#10b981',
            '#ef4444',
            '#a855f7'
        ];

    const borderColor =
        document.documentElement.classList.contains('dark')
            ? '#020617'
            : '#ffffff';

    const shouldAnimate =
        dashboardChartAnimationPending &&
        !dashboardChartAnimationPlayed;

    if (shouldAnimate && chartSaldoInstance) {
        chartSaldoInstance.destroy();
        chartSaldoInstance = null;
    }

    if (!chartSaldoInstance) {
        chartSaldoInstance = new Chart(
            ctx.getContext('2d'),
            {
                type: 'doughnut',

                data: {
                    labels: chartLabels,

                    datasets: [{
                        data: chartData,
                        backgroundColor: chartColors,
                        borderWidth: isEmpty ? 0 : 2,
                        borderColor: borderColor,
                        hoverOffset: isEmpty ? 0 : 4
                    }]
                },

                options: {
                    cutout: '75%',
                    responsive: true,
                    maintainAspectRatio: false,

                    animation: shouldAnimate
                        ? {
                            duration: 1000,
                            easing: 'easeOutQuart'
                        }
                        : false,

                    plugins: {
                        legend: {
                            display: false
                        },

                        tooltip: {
                            enabled: !isEmpty
                        }
                    }
                }
            }
        );

        if (shouldAnimate) {
            dashboardChartAnimationPlayed = true;
            dashboardChartAnimationPending = false;
        }
    } else {
        const dataset =
            chartSaldoInstance.data.datasets[0];

        chartSaldoInstance.data.labels =
            chartLabels;

        dataset.data =
            chartData;

        dataset.backgroundColor =
            chartColors;

        dataset.borderWidth =
            isEmpty ? 0 : 2;

        dataset.borderColor =
            borderColor;

        dataset.hoverOffset =
            isEmpty ? 0 : 4;

        chartSaldoInstance.options.plugins.tooltip.enabled =
            !isEmpty;

        chartSaldoInstance.update('none');
    }
}

    const legendData = [
        { label: 'Dana di Bank', amount: totalBank, color: 'bg-blue-500' },
        { label: 'Dana Tabungan', amount: totalSaving, color: 'bg-emerald-500' },
        { label: 'Dana Cash', amount: totalCash, color: 'bg-rose-500' },
        { label: 'Dana E Wallet', amount: totalWallet, color: 'bg-purple-500' }
    ];

    if (userAccounts.length === 0) {
        document.getElementById('dashSaldoLegend').innerHTML = emptyStateHTML;
    } else {
        document.getElementById('dashSaldoLegend').innerHTML = legendData.map(item => {
            const pct = netWorth > 0 ? ((item.amount / netWorth) * 100).toFixed(1) : 0;
            return `
                <div class="flex items-center justify-between py-2.5">
                    <div class="flex items-center gap-2">
                        <span class="w-2.5 h-2.5 rounded-full ${item.color}"></span>
                        <p class="text-[11px] font-semibold text-slate-700 dark:text-slate-300">${item.label}</p>
                    </div>
                    <div class="flex items-center gap-4 text-[11px]">
                        <span class="font-medium text-slate-900 dark:text-white">${formatRupiah(item.amount)}</span>
                        <span class="text-slate-400 w-8 text-right">${pct}%</span>
                    </div>
                </div>`;
        }).join('');
    }

    const categories = Object.keys(categorySums).sort((a,b) => categorySums[b] - categorySums[a]);
    const catContainer = document.getElementById('dashCategoriesContainer');
    
    if (categories.length === 0) {
        catContainer.innerHTML = emptyStateHTML;
    } else {
        catContainer.innerHTML = categories.map(cat => {
            const amt = categorySums[cat];
            const pct = overallExpense > 0 ? Math.round((amt / overallExpense) * 100) : 0;
            return `
                <div class="space-y-1.5 py-2 shrink-0">
                    <div class="flex justify-between text-[11px]">
                        <span class="font-medium text-slate-600 dark:text-slate-300">${escapeHtml(cat)}</span>
                        <span class="font-bold text-slate-900 dark:text-white">${formatRupiah(amt, true)} <span class="text-[10px] text-slate-400 font-normal">(${pct}%)</span></span>
                    </div>
                    <div class="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div class="bg-blueSystem-500 h-full rounded-full" style="width: ${pct}%"></div>
                    </div>
                </div>`;
        }).join('');
    }

    const recentTx = sortTransactionsNewestFirst(
        transactions
    ).slice(0, 5);

    const recentList = document.getElementById(
        'dashboardRecentList'
    );

    if (recentList) {
        if (recentTx.length === 0) {
            recentList.innerHTML = `
                <div class="px-4 py-8 text-center">
                    <i
                        data-lucide="receipt-text"
                        class="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700"
                    ></i>
                    <p class="mt-2 text-xs text-slate-400">
                        Belum ada transaksi.
                    </p>
                </div>
            `;
        } else {
            recentList.innerHTML = recentTx.map(transaction => {
                let amount = Number(transaction.credit) || 0;
                let amountClass =
                    'text-rose-600 dark:text-rose-400';
                let icon = 'arrow-up-right';
                let iconClass = [
                    'bg-rose-50',
                    'text-rose-600',
                    'dark:bg-rose-950/30',
                    'dark:text-rose-400'
                ].join(' ');
                let displayCategory =
                    transaction.category || '-';
                let displayAccount =
                    transaction.account || '-';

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
                    displayCategory = 'Transfer Dana';
                    displayAccount =
                        `${transaction.account} ➔ ` +
                        `${transaction.targetAccount}`;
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

                const encodedId = encodeActionValue(
                    transaction.id
                );

                const note = normalizeText(
                    transaction.notes
                );

                return `
                    <button
                        type="button"
                        onclick="
                            openTransactionDetailModal(
                                decodeActionValue('${encodedId}')
                            )
                        "
                        class="
                            w-full px-4 py-3.5
                            flex items-center gap-3
                            text-left
                            hover:bg-slate-50
                            dark:hover:bg-slate-900/60
                            transition-colors
                        "
                    >
                        <span class="
                            shrink-0 w-9 h-9 rounded-xl
                            flex items-center justify-center
                            ${iconClass}
                        ">
                            <i
                                data-lucide="${icon}"
                                class="w-4 h-4"
                            ></i>
                        </span>

                        <span class="min-w-0 flex-1">
                            <span class="
                                block text-xs font-semibold
                                text-slate-900 dark:text-white
                                truncate
                            ">
                                ${escapeHtml(transaction.name || '-')}
                            </span>

                            <span class="
                                mt-1 block text-[10px]
                                text-slate-400 truncate
                            ">
                                ${escapeHtml(
                                    formatTanggalIndo(transaction.date)
                                )}
                                <span class="mx-1">•</span>
                                ${escapeHtml(displayCategory)}
                                ${note ? `
                                    <span class="mx-1">•</span>
                                    ${escapeHtml(note)}
                                ` : ''}
                            </span>
                        </span>

                        <span class="shrink-0 text-right" style="max-width: 42%;">
                            <span class="
                                block text-xs font-bold
                                whitespace-nowrap
                                ${amountClass}
                            ">
                                ${formatRupiah(amount, true)}
                            </span>

                            <span class="
                                mt-1 inline-block max-w-full
                                truncate rounded
                                bg-slate-100 dark:bg-slate-800
                                px-1.5 py-0.5
                                text-[9px] font-medium
                                text-slate-500 dark:text-slate-300
                            ">
                                ${escapeHtml(displayAccount)}
                            </span>
                        </span>
                    </button>
                `;
            }).join('');
        }
    }
}

