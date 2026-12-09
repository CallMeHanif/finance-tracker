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

function showLoader() {
    const loader =
        document.getElementById(
            'startupLoader'
        );

    if (!loader) return;

    const transitionToken =
        String(
            (
                Number(
                    loader.dataset
                        .transitionToken
                ) || 0
            ) + 1
        );

    loader.dataset.transitionToken =
        transitionToken;

    loader.dataset.shownAt =
        String(
            performance.now()
        );

    loader.dataset.closed = '0';

    loader.classList.remove(
        'hidden',
        'startup-loader-leave'
    );
}

function hideLoader() {
    const loader =
        document.getElementById(
            'startupLoader'
        );

    if (!loader) return;

    const transitionToken =
        loader.dataset
            .transitionToken || '';

    const shownAt =
        Number(
            loader.dataset.shownAt
        ) ||
        performance.now();

    const elapsed =
        performance.now() -
        shownAt;

    const remaining =
        Math.max(
            0,
            650 - elapsed
        );

    window.setTimeout(() => {
        if (
            loader.dataset
                .transitionToken !==
            transitionToken
        ) {
            return;
        }

        loader.classList.add(
            'startup-loader-leave'
        );

        window.setTimeout(() => {
            if (
                loader.dataset
                    .transitionToken !==
                transitionToken
            ) {
                return;
            }

            loader.classList.add(
                'hidden'
            );

            loader.dataset.closed =
                '1';

        }, 220);

    }, remaining);
}

function openSuccessModal(message) {
    document.getElementById('successModalMessage').innerText = message;
    document.getElementById('successModal').classList.remove('hidden');
    document.getElementById('successModal').style.display = 'flex';
    lucide.createIcons();
}

function closeSuccessModal() {
    const modal = document.getElementById('successModal');
    modal.classList.add('hidden');
    modal.style.display = '';
}

function openNoAccountModal() {
    document.getElementById('noAccountModal').classList.remove('hidden');
    document.getElementById('noAccountModal').style.display = 'flex';
    lucide.createIcons();
}

function closeNoAccountModal() {
    const modal = document.getElementById('noAccountModal');
    modal.classList.add('hidden');
    modal.style.display = '';
}

function goToSettingsFromModal() {
    closeNoAccountModal();
    switchPage('settings-accounts');
}
