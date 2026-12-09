function toggleObscure() {
    isBalanceObscured = !isBalanceObscured;
    localStorage.setItem('isBalanceObscured', isBalanceObscured);
    updateObscureUI();
    renderDashboard();

    requestAnimationFrame(
    updateFloatingTransactionButton
);
}

function updateObscureUI() {
    const iconBtn = document.getElementById('obscureIconBtn');

    if (!iconBtn) return;

    const label = isBalanceObscured
        ? 'Tampilkan saldo'
        : 'Sembunyikan saldo';

    iconBtn.setAttribute(
        'data-lucide',
        isBalanceObscured ? 'eye-off' : 'eye'
    );

    const button = iconBtn.closest('button');

    if (button) {
        button.setAttribute('aria-label', label);
        button.setAttribute('title', label);
    }

    lucide.createIcons();
}

function toggleDarkMode() {
    const isDark = document.documentElement.classList.toggle('dark');
    localStorage.setItem('theme', isDark ? 'dark' : 'light');
    if (activePage === 'reports') renderReportsPage();
    if (activePage === 'dashboard') renderDashboard();
}

function switchPage(pageId) {
    activePage = pageId;

    document.querySelectorAll('.page-content').forEach(element => {
        element.classList.add('hidden');
    });

    const targetPage = document.getElementById('page-' + pageId);
    if (!targetPage) {
        console.error(`Halaman "${pageId}" tidak ditemukan.`);
        return;
    }

    targetPage.classList.remove('hidden');

    document.querySelectorAll('.user-desktop-nav-button').forEach(button => {
        button.classList.remove('is-active');
        button.removeAttribute('aria-current');
    });

    const navPageId = pageId.startsWith('settings-')
        ? 'settings'
        : pageId;

    const activeDesktopButton = document.getElementById('nav-' + navPageId);
    if (activeDesktopButton) {
        activeDesktopButton.classList.add('is-active');
        activeDesktopButton.setAttribute('aria-current', 'page');
    }

    document.querySelectorAll(
        '#bottomMobileNav .bottom-nav-item'
    ).forEach(button => {
        button.classList.remove('is-active');
    });

    const bottomPageId =
        pageId === 'loans'
            ? 'dashboard'
            : pageId.startsWith('settings-')
                ? 'settings'
                : pageId;

    const activeBottomButton = document.getElementById(
        'nav-bottom-' + bottomPageId
    );

    if (activeBottomButton) {
        activeBottomButton.classList.add('is-active');
    }

    renderDashboard();

    requestAnimationFrame(updateFloatingTransactionButton);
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

function getCurrentYearMonth() {
    const now = new Date();

    return `${now.getFullYear()}-${String(
        now.getMonth() + 1
    ).padStart(2, '0')}`;
}

function formatTransactionMonthLabel(
    monthValue
) {
    const match =
        String(monthValue || '')
            .match(/^(\d{4})-(\d{2})$/);

    if (!match) return monthValue;

    const date = new Date(
        Number(match[1]),
        Number(match[2]) - 1,
        1
    );

    return date.toLocaleDateString(
        'id-ID',
        {
            month: 'long',
            year: 'numeric'
        }
    );
}

function populateTransactionMonthFilter() {
    const desktopSelect = document.getElementById('txMonthFilter');
    const mobileSelect = document.getElementById('txMonthFilterMobile');

    if (!desktopSelect && !mobileSelect) return;

    const storedValue =
        localStorage.getItem(
            'arahTransactionMonthFilter'
        );

    const previousValue =
        storedValue !== null
            ? storedValue
            : (
                desktopSelect?.value ||
                mobileSelect?.value ||
                getCurrentYearMonth()
            );

    const availableMonths = new Set([
        getCurrentYearMonth()
    ]);

    transactions.forEach(transaction => {
        const transactionMonth = getLocalMonth(transaction.date);
        if (transactionMonth) {
            availableMonths.add(transactionMonth);
        }
    });

    const sortedMonths = [...availableMonths]
        .sort((a, b) => b.localeCompare(a));

    const optionsHtml = `
        <option value="">Semua Tanggal</option>
        ${sortedMonths
            .map(month => `
                <option value="${month}">
                    ${escapeHtml(formatTransactionMonthLabel(month))}
                </option>
            `)
            .join('')}
    `;

    [desktopSelect, mobileSelect].forEach(select => {
        if (!select) return;
        select.innerHTML = optionsHtml;

        const valueExists =
            previousValue === '' ||
            sortedMonths.includes(previousValue);

        select.value = valueExists
            ? previousValue
            : getCurrentYearMonth();
    });
}

function populateFormDropdowns() {
    userAccounts = normalizeAccounts(userAccounts);
    userCategories = normalizeCategories(userCategories);

    const accountSelect =
        document.getElementById('form-account');

    const targetAccountSelect =
        document.getElementById('form-target-account');

    const filterAccountSelect =
        document.getElementById('txFilterAccount');

    const filterCategorySelect =
        document.getElementById('txFilterCategory');

    const mobileFilterAccountSelect =
        document.getElementById('txFilterAccountMobile');

    const mobileFilterCategorySelect =
        document.getElementById('txFilterCategoryMobile');

    
    const selectedAccount =
        accountSelect?.value || '';

    const selectedTargetAccount =
        targetAccountSelect?.value || '';

    const selectedFilterAccount =
        filterAccountSelect?.value || '';

    const selectedFilterCategory =
        mobileFilterCategorySelect?.value ||
        filterCategorySelect?.value || '';

    const selectedMobileFilterAccount =
        mobileFilterAccountSelect?.value ||
        filterAccountSelect?.value || '';

    const accountHtml = userAccounts.length > 0
        ? userAccounts
            .map(account => `
                <option value="${escapeHtml(account.name)}">
                    ${escapeHtml(account.name)}
                </option>
            `)
            .join('')
        : `
            <option value="">
                -- Buat Akun Dulu --
            </option>
        `;

    if (accountSelect) {
        accountSelect.innerHTML = accountHtml;
    }

    if (targetAccountSelect) {
        targetAccountSelect.innerHTML = accountHtml;
    }

    const accountFilterHtml = `
        <option value="">Semua Akun</option>
        ${accountHtml}
    `;

    if (filterAccountSelect) {
        filterAccountSelect.innerHTML = accountFilterHtml;
    }

    if (mobileFilterAccountSelect) {
        mobileFilterAccountSelect.innerHTML = accountFilterHtml;
    }

    const allCategories = [
        ...userCategories.income,
        ...userCategories.expense,
        ...userCategories.neutral
    ];

    const uniqueCategories =
        [...new Set(allCategories)];

    const categoryFilterHtml = `
        <option value="">Semua Kategori</option>
        ${uniqueCategories
            .map(category => `
                <option value="${escapeHtml(category)}">
                    ${escapeHtml(category)}
                </option>
            `)
            .join('')}
    `;

    if (filterCategorySelect) {
        filterCategorySelect.innerHTML = categoryFilterHtml;
    }

    if (mobileFilterCategorySelect) {
        mobileFilterCategorySelect.innerHTML = categoryFilterHtml;
    }

    
    const restoreValue = (
        selectElement,
        previousValue
    ) => {
        if (!selectElement) return;

        const valueStillExists =
            Array.from(selectElement.options)
                .some(option =>
                    option.value === previousValue
                );

        if (valueStillExists) {
            selectElement.value = previousValue;
        }
    };

    restoreValue(
        accountSelect,
        selectedAccount
    );

    restoreValue(
        targetAccountSelect,
        selectedTargetAccount
    );

    restoreValue(
        filterAccountSelect,
        selectedFilterAccount
    );

    restoreValue(
        filterCategorySelect,
        selectedFilterCategory
    );

    restoreValue(
        mobileFilterAccountSelect,
        selectedMobileFilterAccount
    );

    restoreValue(
        mobileFilterCategorySelect,
        selectedFilterCategory
    );

    populateTransactionMonthFilter();
}

function updateCategoryDropdown(selectedValue = '') {
    const catSelect = document.getElementById('form-category');
    const typeSelect = document.getElementById('form-type');
    if (!catSelect || !typeSelect) return;

    const type = typeSelect.value;
    let availableCategories = [];
    if (type === 'Credit') {
        availableCategories = [...userCategories.expense, ...userCategories.neutral];
    } else if (type === 'Debit') {
        availableCategories = [...userCategories.income, ...userCategories.neutral];
    }

    catSelect.innerHTML = '<option value="" disabled>Pilih Kategori...</option>' +
        [...new Set(availableCategories)].map(cat =>
            `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`
        ).join('');

    if (selectedValue && availableCategories.includes(selectedValue)) {
        catSelect.value = selectedValue;
    } else if (availableCategories.length > 0) {
        catSelect.value = availableCategories[0];
    } else {
        catSelect.value = '';
    }
}

function formatRupiah(amount, forceShow = false) {
    if (!forceShow && isBalanceObscured) return "Rp •••••••";
    if (amount === 0 || isNaN(amount)) return "Rp 0,00";
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 2 }).format(amount);
}

function formatInputNominal(input) {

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
        maximumFractionDigits: 0
    }).format(Number(integerPart));

    input.value = decimalPart === null
        ? formattedInteger
        : `${formattedInteger},${decimalPart}`;
}

