function renderSettingsPage() {
    const accountList = document.getElementById('setupAccountsCardList');

    if (accountList) {
        if (userAccounts.length === 0) {
            accountList.innerHTML = `
                <div class="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-5 py-10 text-center shadow-sm">
                    <div class="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-900 dark:text-slate-500">
                        <i data-lucide="wallet-cards" class="h-5 w-5"></i>
                    </div>
                    <p class="mt-3 text-sm font-semibold text-slate-900 dark:text-white">Belum ada akun keuangan</p>
                    <p class="mt-1 text-[11px] text-slate-400">Tambahkan rekening, cash, e-wallet, atau akun lainnya.</p>
                </div>
            `;
        } else {
            const accountGroups = [];
            const accountGroupMap = new Map();

            userAccounts.forEach((account, index) => {
                const type = normalizeText(account.type) || 'Lainnya';

                if (!accountGroupMap.has(type)) {
                    const group = {
                        type,
                        items: [],
                    };

                    accountGroupMap.set(type, group);
                    accountGroups.push(group);
                }

                accountGroupMap.get(type).items.push({
                    account,
                    index,
                });
            });

            const formatAccountGroupTitle = type => {
                if (type === 'E Wallet') return 'E-Wallet';
                return type;
            };

            accountList.innerHTML = accountGroups
                .map(
                    group => `
                <section>
                    <h3 class="px-1 pb-2 pt-1 text-xs font-bold text-slate-500 dark:text-slate-400">
                        ${escapeHtml(formatAccountGroupTitle(group.type))}
                    </h3>

                    <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-sm overflow-hidden">
                        <div class="divide-y divide-slate-200 dark:divide-slate-800">
                            ${group.items
                                .map(
                                    ({ account, index }) => `
                                <article
                                    class="draggable-row group w-full py-3.5 px-3 md:px-4 flex items-center gap-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900"
                                    draggable="true"
                                    ondragstart="handleDragStart(event, ${index})"
                                    ondragover="handleDragOver(event)"
                                    ondragleave="handleDragLeave(event)"
                                    ondrop="handleDrop(event, ${index})"
                                >
                                    <span
                                        class="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center bg-blueSystem-50 text-blueSystem-500 dark:bg-blueSystem-900/30 dark:text-blue-400 cursor-grab active:cursor-grabbing"
                                        title="Tarik untuk mengurutkan"
                                    >
                                        <i data-lucide="wallet-cards" class="w-4 h-4"></i>
                                    </span>

                                    <div class="min-w-0 flex-1">
                                        <p class="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                            ${escapeHtml(account.name)}
                                        </p>
                                    </div>

                                    <div class="flex shrink-0 items-center gap-1">
                                        <button
                                            type="button"
                                            onclick="editAccount(decodeActionValue('${encodeActionValue(account.name)}'))"
                                            aria-label="Edit ${escapeHtml(account.name)}"
                                            class="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-blueSystem-50 hover:text-blueSystem-500 dark:hover:bg-blueSystem-900/30"
                                        >
                                            <i data-lucide="edit-2" class="h-3.5 w-3.5"></i>
                                        </button>

                                        <button
                                            type="button"
                                            onclick="openDeleteConfirm(decodeActionValue('${encodeActionValue(account.name)}'), 'account')"
                                            aria-label="Hapus ${escapeHtml(account.name)}"
                                            class="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                                        >
                                            <i data-lucide="trash-2" class="h-3.5 w-3.5"></i>
                                        </button>
                                    </div>
                                </article>
                            `
                                )
                                .join('')}
                        </div>
                    </div>
                </section>
            `
                )
                .join('');
        }
    }

    const categoryList = document.getElementById('setupCategoriesCardList');

    if (categoryList) {
        const categoryGroups = [
            {
                title: 'Uang Masuk',
                items: userCategories.income,
                deleteType: 'category_in',
                icon: 'arrow-down-left',
                iconClass:
                    'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400',
            },
            {
                title: 'Uang Keluar',
                items: userCategories.expense,
                deleteType: 'category_out',
                icon: 'arrow-up-right',
                iconClass: 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400',
            },
            {
                title: 'Netral',
                items: userCategories.neutral,
                deleteType: 'category_neutral',
                icon: 'minus',
                iconClass: 'bg-slate-100 text-slate-500 dark:bg-slate-900 dark:text-slate-300',
            },
        ].filter(group => group.items.length > 0);

        if (categoryGroups.length === 0) {
            categoryList.innerHTML = `
                <div class="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-5 py-10 text-center shadow-sm">
                    <div class="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-900 dark:text-slate-500">
                        <i data-lucide="tags" class="h-5 w-5"></i>
                    </div>
                    <p class="mt-3 text-sm font-semibold text-slate-900 dark:text-white">Belum ada kategori</p>
                    <p class="mt-1 text-[11px] text-slate-400">Tambahkan kategori untuk mengelompokkan transaksi.</p>
                </div>
            `;
        } else {
            categoryList.innerHTML = categoryGroups
                .map(
                    group => `
                <section>
                    <h3 class="px-1 pb-2 pt-1 text-xs font-bold text-slate-500 dark:text-slate-400">
                        ${escapeHtml(group.title)}
                    </h3>

                    <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shadow-sm overflow-hidden">
                        <div class="divide-y divide-slate-200 dark:divide-slate-800">
                            ${group.items
                                .map(
                                    category => `
                                <article class="group w-full py-3.5 px-3 md:px-4 flex items-center gap-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-900">
                                    <span class="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center ${group.iconClass}">
                                        <i data-lucide="${group.icon}" class="w-4 h-4"></i>
                                    </span>

                                    <div class="min-w-0 flex-1">
                                        <p class="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                            ${escapeHtml(category)}
                                        </p>
                                    </div>

                                    <button
                                        type="button"
                                        onclick="openDeleteConfirm(decodeActionValue('${encodeActionValue(category)}'), '${group.deleteType}')"
                                        aria-label="Hapus ${escapeHtml(category)}"
                                        class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                                    >
                                        <i data-lucide="trash-2" class="h-3.5 w-3.5"></i>
                                    </button>
                                </article>
                            `
                                )
                                .join('')}
                        </div>
                    </div>
                </section>
            `
                )
                .join('');
        }
    }

    if (window.lucide) {
        lucide.createIcons();
    }
}

let dragSourceIndex = null;
function handleDragStart(e, index) {
    dragSourceIndex = index;
    e.dataTransfer.effectAllowed = 'move';
}
function handleDragOver(e) {
    e.preventDefault();
    e.currentTarget.classList.add('drag-over');
}
function handleDragLeave(e) {
    e.currentTarget.classList.remove('drag-over');
}
function handleDrop(e, targetIndex) {
    e.preventDefault();
    e.currentTarget.classList.remove('drag-over');

    if (dragSourceIndex === null || dragSourceIndex === targetIndex) {
        dragSourceIndex = null;
        return;
    }

    const sourceAccount = userAccounts[dragSourceIndex];
    const targetAccount = userAccounts[targetIndex];

    if (sourceAccount?.type !== targetAccount?.type) {
        dragSourceIndex = null;
        return;
    }

    const movedItem = userAccounts.splice(dragSourceIndex, 1)[0];
    userAccounts.splice(targetIndex, 0, movedItem);
    dragSourceIndex = null;
    commitDataChange();
}

function openSettingsModal(type) {
    if (type === 'account') {
        document.getElementById('setupAccTitle').innerHTML =
            `<i data-lucide="wallet" class="text-blueSystem-500 w-4 h-4"></i> Tambah Akun`;
        document.getElementById('setup-acc-edit-id').value = '';
        document.getElementById('setup-acc-name').value = '';
        document.getElementById('setup-acc-balance').value = '';

        const initialDateInput = document.getElementById('setup-acc-initial-date');

        if (initialDateInput) {
            // New accounts start from today; the date can be changed.
            setDateControlValue(initialDateInput, new Date().toLocaleDateString('en-CA'));
        }

        document.getElementById('setupAccountModal').classList.remove('hidden');
        document.getElementById('setupAccountModal').style.display = 'flex';
    } else {
        document.getElementById('setupCatTitle').innerHTML =
            `<i data-lucide="tag" class="text-blueSystem-500 w-4 h-4"></i> Tambah Kategori`;
        document.getElementById('setup-cat-name').value = '';
        document.getElementById('setupCategoryModal').classList.remove('hidden');
        document.getElementById('setupCategoryModal').style.display = 'flex';
    }
    lucide.createIcons();
}

function closeSettingsModal(type) {
    if (type === 'account') {
        const m = document.getElementById('setupAccountModal');
        m.classList.add('hidden');
        m.style.display = '';
    } else {
        const m = document.getElementById('setupCategoryModal');
        m.classList.add('hidden');
        m.style.display = '';
    }
}

function saveAccount(e) {
    e.preventDefault();

    const editId = normalizeText(document.getElementById('setup-acc-edit-id').value);

    const name = normalizeText(document.getElementById('setup-acc-name').value);

    const type = normalizeText(document.getElementById('setup-acc-type').value);

    const initBal = parseSignedAmount(document.getElementById('setup-acc-balance').value);

    const initialDateInput = document.getElementById('setup-acc-initial-date');

    const existingAccount = editId ? userAccounts.find(account => account.name === editId) : null;

    const initialDate = initialDateInput
        ? normalizeDateValue(initialDateInput.value)
        : normalizeDateValue(existingAccount?.initialDate);

    if (!name) {
        alert('Nama akun wajib diisi.');
        return;
    }

    // Older accounts may have no date (their balance counts every transaction); new ones need one.
    if (!editId && !initialDate) {
        alert('Tanggal saldo acuan wajib diisi.');
        return;
    }

    const duplicate = userAccounts.some(
        a =>
            a.name.toLocaleLowerCase('id-ID') === name.toLocaleLowerCase('id-ID') &&
            a.name !== editId
    );

    if (duplicate) {
        alert('Nama akun ini sudah terdaftar.');
        return;
    }

    if (editId) {
        const index = userAccounts.findIndex(a => a.name === editId);

        if (index === -1) {
            alert('Akun yang diedit tidak ditemukan.');
            return;
        }

        userAccounts[index] = {
            name,
            type,
            initial: initBal,
            initialDate,
        };

        transactions = transactions.map(t => ({
            ...t,
            account: t.account === editId ? name : t.account,
            targetAccount: t.targetAccount === editId ? name : t.targetAccount,
        }));
        void renameSubscriptionAccount(editId, name);
    } else {
        userAccounts.push({
            name,
            type,
            initial: initBal,
            initialDate,
        });
    }

    closeSettingsModal('account');
    commitDataChange();
}

function editAccount(name) {
    const acc = userAccounts.find(a => a.name === name);

    if (!acc) return;

    document.getElementById('setupAccTitle').innerHTML =
        `<i data-lucide="edit-2" class="text-blueSystem-500 w-4 h-4"></i> Edit Akun Keuangan`;
    document.getElementById('setup-acc-edit-id').value = acc.name;
    document.getElementById('setup-acc-name').value = acc.name;
    document.getElementById('setup-acc-type').value = acc.type;
    document.getElementById('setup-acc-balance').value = formatAmountForInput(acc.initial);

    const initialDateInput = document.getElementById('setup-acc-initial-date');

    if (initialDateInput) {
        setDateControlValue(initialDateInput, acc.initialDate || '');
    }

    document.getElementById('setupAccountModal').classList.remove('hidden');
    document.getElementById('setupAccountModal').style.display = 'flex';
    lucide.createIcons();
}

function saveCategory(e) {
    e.preventDefault();
    const name = normalizeText(document.getElementById('setup-cat-name').value);
    const type = document.getElementById('setup-cat-type').value;

    if (!name) {
        alert('Nama kategori wajib diisi.');
        return;
    }

    const allCategories = [
        ...userCategories.income,
        ...userCategories.expense,
        ...userCategories.neutral,
    ];
    if (
        allCategories.some(
            category => category.toLocaleLowerCase('id-ID') === name.toLocaleLowerCase('id-ID')
        )
    ) {
        alert('Kategori ini sudah terdaftar.');
        return;
    }

    if (!['income', 'expense', 'neutral'].includes(type)) {
        alert('Tipe kategori tidak valid.');
        return;
    }

    userCategories[type].push(name);
    closeSettingsModal('category');
    commitDataChange();
}
