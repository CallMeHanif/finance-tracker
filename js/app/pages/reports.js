function handleReportCategoryFilterChange(value) {
    const selectedValue = value || 'all';

    localStorage.setItem('reportCategoryFilter', selectedValue);

    renderReportsPage();
}

function renderReportsPage() {
    const monthlyTotals = {};
    const monthlyCategories = {};
    const uniqueCategories = new Set();

    transactions.forEach(t => {
        if (!t.date || t.isTransfer) return;
        const month = getMonthFromDate(t.date);
        if (!monthlyTotals[month]) monthlyTotals[month] = { income: 0, expense: 0 };

        if (isIncomeOrExpenseCategory(t.category)) {
            monthlyTotals[month].income += Number(t.debit) || 0;
            monthlyTotals[month].expense += Number(t.credit) || 0;
        }

        if (t.category && t.credit > 0 && isIncomeOrExpenseCategory(t.category)) {
            uniqueCategories.add(t.category);
            if (!monthlyCategories[month]) monthlyCategories[month] = {};
            monthlyCategories[month][t.category] =
                (monthlyCategories[month][t.category] || 0) + Number(t.credit);
        }
    });

    const availableCategories = Array.from(uniqueCategories).sort((a, b) =>
        a.localeCompare(b, 'id-ID')
    );

    const categoryFilter = document.getElementById('reportCategoryFilter');

    let selectedCategory = localStorage.getItem('reportCategoryFilter') || 'all';

    if (selectedCategory !== 'all' && !availableCategories.includes(selectedCategory)) {
        selectedCategory = 'all';

        localStorage.setItem('reportCategoryFilter', 'all');
    }

    if (categoryFilter) {
        categoryFilter.innerHTML =
            `<option value="all">Semua Kategori</option>` +
            availableCategories
                .map(
                    category => `
                    <option value="${escapeHtml(category)}">
                        ${escapeHtml(category)}
                    </option>
                `
                )
                .join('');

        categoryFilter.value = selectedCategory;
    }

    const sortedMonths = Object.keys(monthlyTotals).sort();

    const chartLabels = [];
    const incomeDataset = [];
    const expenseDataset = [];
    const categoryDatasetsInfo = {};
    uniqueCategories.forEach(c => (categoryDatasetsInfo[c] = []));

    sortedMonths.forEach(m => {
        const inc = monthlyTotals[m].income;
        const exp = monthlyTotals[m].expense;
        const net = inc - exp;
        const parts = m.split('-');
        const monthNames = [
            'Jan',
            'Feb',
            'Mar',
            'Apr',
            'Mei',
            'Jun',
            'Jul',
            'Agt',
            'Sep',
            'Okt',
            'Nov',
            'Des',
        ];
        const readableLabel = `${monthNames[parseInt(parts[1]) - 1]} ${parts[0]}`;

        chartLabels.push(readableLabel);
        incomeDataset.push(inc);
        expenseDataset.push(exp);

        uniqueCategories.forEach(c => {
            categoryDatasetsInfo[c].push(
                monthlyCategories[m] && monthlyCategories[m][c] ? monthlyCategories[m][c] : 0
            );
        });
    });

    const isDark = document.documentElement.classList.contains('dark');
    const gridColor = isDark ? '#334155' : '#f1f5f9';
    const textColor = isDark ? '#f8fafc' : '#1e293b';

    if (chartIncExpInstance) chartIncExpInstance.destroy();
    chartIncExpInstance = new Chart(
        document.getElementById('chartIncomeExpense').getContext('2d'),
        {
            type: 'line',
            data: {
                labels: chartLabels,
                datasets: [
                    {
                        label: 'Total Pendapatan',
                        data: incomeDataset,
                        borderColor: '#10b981',
                        backgroundColor: '#10b981',
                        borderWidth: 3,
                        tension: 0.2,
                    },
                    {
                        label: 'Total Pengeluaran',
                        data: expenseDataset,
                        borderColor: '#ef4444',
                        backgroundColor: '#ef4444',
                        borderWidth: 3,
                        tension: 0.2,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        labels: {
                            color: textColor,
                            usePointStyle: true,
                            boxWidth: 6,
                            boxHeight: 6,
                        },
                    },
                },
                scales: { x: { grid: { color: gridColor } }, y: { grid: { color: gridColor } } },
            },
        }
    );

    if (chartCatInstance) {
        chartCatInstance.destroy();
    }

    const catDatasets = [];

    const colors = [
        '#f59e0b',
        '#a855f7',
        '#0056a3',
        '#ec4899',
        '#64748b',
        '#06b6d4',
        '#14b8a6',
        '#f43f5e',
        '#84cc16',
        '#6366f1',
        '#0ea5e9',
        '#d946ef',
    ];

    const displayedCategories =
        selectedCategory === 'all' ? availableCategories : [selectedCategory];

    displayedCategories.forEach(category => {
        const originalCategoryIndex = availableCategories.indexOf(category);

        const color = colors[originalCategoryIndex % colors.length];

        catDatasets.push({
            label: category,
            data: categoryDatasetsInfo[category] || [],
            borderColor: color,
            backgroundColor: color,
            borderWidth: 2.5,
            tension: 0.25,
            pointRadius: 3,
            pointHoverRadius: 6,
            fill: false,
            spanGaps: true,
        });
    });

    chartCatInstance = new Chart(document.getElementById('chartCategoriesTrend').getContext('2d'), {
        type: 'line',

        data: {
            labels: chartLabels,
            datasets: catDatasets,
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            interaction: {
                mode: 'nearest',
                intersect: false,
            },

            plugins: {
                legend: {
                    display: catDatasets.length > 0,

                    labels: {
                        color: textColor,
                        usePointStyle: true,
                        boxWidth: 6,
                        boxHeight: 6,
                    },
                },

                tooltip: {
                    callbacks: {
                        label(context) {
                            return (
                                `${context.dataset.label}: ` + formatRupiah(context.parsed.y, true)
                            );
                        },
                    },
                },
            },

            scales: {
                x: {
                    grid: {
                        color: gridColor,
                    },

                    ticks: {
                        color: textColor,
                    },
                },

                y: {
                    beginAtZero: true,

                    grid: {
                        color: gridColor,
                    },

                    ticks: {
                        color: textColor,

                        callback(value) {
                            return new Intl.NumberFormat('id-ID', {
                                notation: 'compact',
                                maximumFractionDigits: 1,
                            }).format(value);
                        },
                    },
                },
            },
        },
    });
}
