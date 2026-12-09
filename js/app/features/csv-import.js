function openCsvImportPicker(type) {
    if (!arahFeatureFlags.importCsvEnabled) return;

    const inputMap = {
        account: 'accountCsvFileInput',
        category: 'categoryCsvFileInput',
        transaction: 'transactionCsvFileInput'
    };

    const input = document.getElementById(inputMap[type]);
    if (input) input.click();
}

function formatTanggalIndo(stringIso) {
    const value = normalizeDateValue(stringIso);
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return value || '-';
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getLocalMonth(dateStr) {
    const value = normalizeDateValue(dateStr);
    const match = value.match(/^(\d{4})-(\d{2})/);
    return match ? `${match[1]}-${match[2]}` : '';
}

function sortTransactionsNewestFirst(transactionList) {
    return transactionList
        .map((transaction, index) => ({
            transaction,
            index
        }))
        .sort((a, b) => {
            const dateComparison =
                String(b.transaction.date || '')
                    .localeCompare(
                        String(a.transaction.date || '')
                    );

            if (dateComparison !== 0) {
                return dateComparison;
            }

            return b.index - a.index;
        })
        .map(item => item.transaction);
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

const csvImportBindings = [
    ['accountCsvFileInput', processAccountCSV],
    ['categoryCsvFileInput', processCategoryCSV],
    ['transactionCsvFileInput', processTransactionCSV]
];

csvImportBindings.forEach(([inputId, processor]) => {
    const input = document.getElementById(inputId);
    if (!input) return;

    input.addEventListener('change', event => {
        const file = event.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async loadEvent => {
            try {
                await processor(String(loadEvent.target?.result || ''));
            } catch (error) {
                console.error('Import CSV gagal:', error);
                alert(`CSV gagal diimpor. ${error?.message || 'Pastikan format file sudah benar.'}`);
            } finally {
                input.value = '';
            }
        };
        reader.readAsText(file);
    });
});

function getTransactionContentSignature(transaction) {
    return simpleHash(JSON.stringify([
        normalizeDateValue(transaction.date),
        normalizeText(transaction.name).toLocaleLowerCase('id-ID'),
        normalizeMoney(transaction.credit),
        normalizeMoney(transaction.debit),
        normalizeText(transaction.category).toLocaleLowerCase('id-ID'),
        normalizeText(transaction.account).toLocaleLowerCase('id-ID'),
        normalizeText(transaction.targetAccount).toLocaleLowerCase('id-ID'),
        normalizeText(transaction.notes).toLocaleLowerCase('id-ID'),
        Boolean(transaction.isTransfer)
    ]));
}

function detectCSVDelimiter(csvText) {
    const firstLine = csvText
        .split(/\r?\n/)
        .find(line => line.trim() !== '') || '';

    let commaCount = 0;
    let semicolonCount = 0;
    let insideQuotes = false;

    for (let i = 0; i < firstLine.length; i += 1) {
        const char = firstLine[i];

        if (char === '"') {
            if (insideQuotes && firstLine[i + 1] === '"') {
                i += 1;
            } else {
                insideQuotes = !insideQuotes;
            }
        } else if (!insideQuotes) {
            if (char === ',') commaCount += 1;
            if (char === ';') semicolonCount += 1;
        }
    }

    return semicolonCount > commaCount ? ';' : ',';
}

function parseCSVRows(csvText, delimiter) {
    const rows = [];
    let row = [];
    let value = '';
    let insideQuotes = false;

    for (let i = 0; i < csvText.length; i += 1) {
        const char = csvText[i];
        const nextChar = csvText[i + 1];

        if (char === '"') {
            if (insideQuotes && nextChar === '"') {
                value += '"';
                i += 1;
            } else {
                insideQuotes = !insideQuotes;
            }
            continue;
        }

        if (char === delimiter && !insideQuotes) {
            row.push(value.trim());
            value = '';
            continue;
        }

        if ((char === '\n' || char === '\r') && !insideQuotes) {
            if (char === '\r' && nextChar === '\n') i += 1;
            row.push(value.trim());
            if (row.some(cell => cell !== '')) rows.push(row);
            row = [];
            value = '';
            continue;
        }

        value += char;
    }

    row.push(value.trim());
    if (row.some(cell => cell !== '')) rows.push(row);
    return rows;
}

function normalizeCSVHeader(value) {
    return String(value || '')
        .trim()
        .toLowerCase()
        .replace(/^\uFEFF/, '')
        .replace(/[^a-z0-9]/g, '');
}

function parseCSVAmount(value) {
    if (value === null || value === undefined || value === '') return 0;

    let text = String(value)
        .trim()
        .replace(/\s/g, '')
        .replace(/rp/gi, '')
        .replace(/[^\d,.\-]/g, '');

    if (!text || text === '-') return 0;

    const lastComma = text.lastIndexOf(',');
    const lastDot = text.lastIndexOf('.');

    if (lastComma !== -1 && lastDot !== -1) {
        text = lastComma > lastDot
            ? text.replace(/\./g, '').replace(',', '.')
            : text.replace(/,/g, '');
    } else if (lastComma !== -1) {
        const decimals = text.length - lastComma - 1;
        text = decimals === 1 || decimals === 2
            ? text.replace(/\./g, '').replace(',', '.')
            : text.replace(/,/g, '');
    } else if (lastDot !== -1) {
        const parts = text.split('.');
        const decimals = text.length - lastDot - 1;
        if (parts.length > 2 || decimals === 3) text = text.replace(/\./g, '');
    }

    const amount = Number.parseFloat(text);
    return Number.isFinite(amount) ? amount : 0;
}

function parseCSVDate(value) {
    const raw = normalizeText(value);
    if (!raw) return '';

    const iso = raw.match(/^(\d{4})[-\/]([01]?\d)[-\/]([0-3]?\d)/);
    if (iso) {
        return `${iso[1]}-${String(Number(iso[2])).padStart(2, '0')}-${String(Number(iso[3])).padStart(2, '0')}`;
    }

    const indo = raw.match(/^([0-3]?\d)[-\/]([01]?\d)[-\/](\d{4})$/);
    if (indo) {
        return `${indo[3]}-${String(Number(indo[2])).padStart(2, '0')}-${String(Number(indo[1])).padStart(2, '0')}`;
    }

    return normalizeDateValue(raw);
}

function findCSVColumn(headers, aliases) {
    return headers.findIndex(header => aliases.includes(header));
}

function getCSVValue(row, index) {
    if (index === -1 || index === undefined) return '';
    return String(row[index] ?? '').trim();
}

function getCSVRows(csvText) {
    const delimiter = detectCSVDelimiter(csvText);
    const rows = parseCSVRows(csvText, delimiter);
    if (rows.length === 0) throw new Error('File CSV kosong atau tidak dapat dibaca.');
    return rows;
}

async function persistCSVImport(workspaceBeforeImport, successMessage) {
    try {
        commitDataChange({ sync: false, render: true });

        if (!window.ARAHData?.saveWorkspace) {
            throw new Error('Penyimpanan data belum siap.');
        }

        lastLocalSaveAt = Date.now();
        const savedWorkspace = await window.ARAHData.saveWorkspace(buildWorkspacePayload());
        applyWorkspaceData(savedWorkspace);
        populateFormDropdowns();
        renderDashboard();
        openSuccessModal(successMessage);
    } catch (error) {
        applyWorkspaceData(workspaceBeforeImport);
        populateFormDropdowns();
        renderDashboard();
        throw error;
    } finally {
        lastLocalSaveAt = Date.now();
    }
}

async function processAccountCSV(csvText) {
    const workspaceBeforeImport = buildWorkspacePayload();
    const rows = getCSVRows(csvText);
    const headers = rows[0].map(normalizeCSVHeader);
    const hasHeader = headers.some(header => [
        'namaakun', 'akun', 'klasifikasi', 'saldoawal', 'saldoacuan', 'tanggalsaldoawal', 'tanggalsaldoacuan'
    ].includes(header));

    const columns = hasHeader
        ? {
            name: findCSVColumn(headers, ['namaakun', 'akun', 'nama', 'name']),
            type: findCSVColumn(headers, ['klasifikasi', 'tipe', 'type', 'jenis']),
            initial: findCSVColumn(headers, ['saldoawal', 'saldoacuan', 'initial', 'initialbalance', 'anchorbalance']),
            initialDate: findCSVColumn(headers, ['tanggalsaldoawal', 'tanggalsaldoacuan', 'initialdate', 'anchordate'])
        }
        : { name: 0, type: 1, initial: 2, initialDate: 3 };

    const startIndex = hasHeader ? 1 : 0;
    const imported = [];
    let skipped = 0;

    for (let i = startIndex; i < rows.length; i += 1) {
        const row = rows[i];
        const name = getCSVValue(row, columns.name);
        if (!name) {
            skipped += 1;
            continue;
        }

        imported.push({
            name,
            type: getCSVValue(row, columns.type) || 'Cash',
            initial: parseCSVAmount(getCSVValue(row, columns.initial)),
            initialDate: parseCSVDate(getCSVValue(row, columns.initialDate))
        });
    }

    if (imported.length === 0) throw new Error('Tidak ada akun yang valid di dalam file CSV.');

    const accountMap = new Map(
        userAccounts.map(account => [normalizeText(account.name).toLocaleLowerCase('id-ID'), account])
    );

    imported.forEach(account => {
        accountMap.set(account.name.toLocaleLowerCase('id-ID'), account);
    });

    userAccounts = Array.from(accountMap.values());

    let message = `${imported.length} akun berhasil diimpor.`;
    if (skipped > 0) message += ` ${skipped} baris dilewati.`;
    await persistCSVImport(workspaceBeforeImport, message);
}

function normalizeImportedCategoryType(value) {
    const type = normalizeText(value).toLocaleLowerCase('id-ID').replace(/[^a-z]/g, '');
    if (['income', 'masuk', 'uangmasuk', 'pendapatan', 'pemasukan'].includes(type)) return 'income';
    if (['expense', 'keluar', 'uangkeluar', 'pengeluaran'].includes(type)) return 'expense';
    if (['neutral', 'netral'].includes(type)) return 'neutral';
    return '';
}

async function processCategoryCSV(csvText) {
    const workspaceBeforeImport = buildWorkspacePayload();
    const rows = getCSVRows(csvText);
    const headers = rows[0].map(normalizeCSVHeader);
    const hasHeader = headers.some(header => ['namakategori', 'kategori', 'tipe', 'type'].includes(header));

    const columns = hasHeader
        ? {
            name: findCSVColumn(headers, ['namakategori', 'kategori', 'nama', 'name']),
            type: findCSVColumn(headers, ['tipe', 'type', 'jenis'])
        }
        : { name: 0, type: 1 };

    const startIndex = hasHeader ? 1 : 0;
    const imported = [];
    let skipped = 0;

    for (let i = startIndex; i < rows.length; i += 1) {
        const row = rows[i];
        const name = getCSVValue(row, columns.name);
        const type = normalizeImportedCategoryType(getCSVValue(row, columns.type));

        if (!name || !type) {
            skipped += 1;
            continue;
        }

        imported.push({ name, type });
    }

    if (imported.length === 0) throw new Error('Tidak ada kategori yang valid di dalam file CSV.');

    imported.forEach(category => {
        ['income', 'expense', 'neutral'].forEach(type => {
            userCategories[type] = userCategories[type].filter(
                name => name.toLocaleLowerCase('id-ID') !== category.name.toLocaleLowerCase('id-ID')
            );
        });
        userCategories[category.type].push(category.name);
    });

    let message = `${imported.length} kategori berhasil diimpor.`;
    if (skipped > 0) message += ` ${skipped} baris dilewati.`;
    await persistCSVImport(workspaceBeforeImport, message);
}

async function processTransactionCSV(csvText) {
    const workspaceBeforeImport = buildWorkspacePayload();
    const rows = getCSVRows(csvText);
    const headers = rows[0].map(normalizeCSVHeader);
    const hasHeader = headers.some(header => [
        'id', 'tanggal', 'nama', 'credit', 'kredit', 'debit', 'kategori', 'akun', 'targetakun', 'catatan', 'loanid', 'loanrole'
    ].includes(header));

    const columns = hasHeader
        ? {
            id: findCSVColumn(headers, ['id']),
            date: findCSVColumn(headers, ['tanggal', 'date', 'tgl']),
            name: findCSVColumn(headers, ['nama', 'name', 'deskripsi', 'description', 'item']),
            credit: findCSVColumn(headers, ['credit', 'kredit', 'uangkeluar', 'pengeluaran', 'keluar']),
            debit: findCSVColumn(headers, ['debit', 'uangmasuk', 'pendapatan', 'masuk']),
            category: findCSVColumn(headers, ['kategori', 'category']),
            account: findCSVColumn(headers, ['akun', 'account', 'akunasal']),
            targetAccount: findCSVColumn(headers, ['targetakun', 'targetaccount', 'akuntujuan', 'tujuanakun']),
            notes: findCSVColumn(headers, ['catatan', 'notes', 'note', 'keterangan']),
            loanId: findCSVColumn(headers, ['loanid', 'pinjamanid']),
            loanRole: findCSVColumn(headers, ['loanrole', 'peranpinjaman'])
        }
        : {
            id: -1,
            date: 0,
            name: 1,
            credit: 2,
            debit: 3,
            category: 4,
            account: 5,
            targetAccount: 6,
            notes: 7,
            loanId: 8,
            loanRole: 9
        };

    const startIndex = hasHeader ? 1 : 0;
    const existingSignatures = new Set(transactions.map(getTransactionContentSignature));
    const existingIds = new Set(transactions.map(transaction => normalizeText(transaction.id)).filter(Boolean));
    const importedSignatures = new Set();
    const importedTransactions = [];
    const missingAccounts = new Set();
    const missingCategories = new Set();
    const accountNames = new Set(
        userAccounts.map(account => normalizeText(account.name).toLocaleLowerCase('id-ID'))
    );
    const categoryNames = new Set(
        ['income', 'expense', 'neutral'].flatMap(type => userCategories[type])
            .map(name => normalizeText(name).toLocaleLowerCase('id-ID'))
    );
    let skipped = 0;
    let duplicates = 0;

    for (let i = startIndex; i < rows.length; i += 1) {
        const row = rows[i];
        const date = parseCSVDate(getCSVValue(row, columns.date));
        const name = getCSVValue(row, columns.name);
        const credit = parseCSVAmount(getCSVValue(row, columns.credit));
        const debit = parseCSVAmount(getCSVValue(row, columns.debit));
        const category = getCSVValue(row, columns.category);
        const account = getCSVValue(row, columns.account);
        const targetAccount = getCSVValue(row, columns.targetAccount);
        const notes = getCSVValue(row, columns.notes);
        const rawId = getCSVValue(row, columns.id);
        const loanId = getCSVValue(row, columns.loanId);
        const loanRole = getCSVValue(row, columns.loanRole).toLocaleLowerCase('id-ID');

        if (!date || !name || !account || (credit <= 0 && debit <= 0)) {
            skipped += 1;
            continue;
        }

        const isTransfer = Boolean(targetAccount && targetAccount !== account);
        const accountKey = account.toLocaleLowerCase('id-ID');
        const targetKey = targetAccount.toLocaleLowerCase('id-ID');
        const categoryKey = category.toLocaleLowerCase('id-ID');

        if (!accountNames.has(accountKey)) missingAccounts.add(account);
        if (isTransfer && !accountNames.has(targetKey)) missingAccounts.add(targetAccount);
        if (!isTransfer && category && !categoryNames.has(categoryKey)) missingCategories.add(category);

        const candidate = {
            id: rawId || createTransactionId(),
            date,
            name,
            credit,
            debit,
            category: isTransfer ? '' : category,
            account,
            targetAccount: isTransfer ? targetAccount : '',
            notes,
            loanId: loanId || '',
            loanRole: loanId && ['principal', 'repayment'].includes(loanRole) ? loanRole : '',
            isTransfer
        };

        const signature = getTransactionContentSignature(candidate);

        if (existingIds.has(candidate.id) || existingSignatures.has(signature) || importedSignatures.has(signature)) {
            duplicates += 1;
            continue;
        }

        importedSignatures.add(signature);
        importedTransactions.push(candidate);
    }

    if (missingAccounts.size > 0 || missingCategories.size > 0) {
        const issues = [];
        if (missingAccounts.size > 0) issues.push(`akun: ${Array.from(missingAccounts).slice(0, 6).join(', ')}`);
        if (missingCategories.size > 0) issues.push(`kategori: ${Array.from(missingCategories).slice(0, 6).join(', ')}`);
        throw new Error(`Import Akun Keuangan dan Kategori Transaksi terlebih dahulu. Belum ditemukan ${issues.join(' · ')}.`);
    }

    if (importedTransactions.length === 0) {
        throw new Error('Tidak ada transaksi baru yang valid di dalam file CSV.');
    }

    transactions.push(...importedTransactions);

    let message = `${importedTransactions.length} transaksi berhasil diimpor.`;
    if (duplicates > 0) message += ` ${duplicates} duplikat dilewati.`;
    if (skipped > 0) message += ` ${skipped} baris tidak valid dilewati.`;
    await persistCSVImport(workspaceBeforeImport, message);
}

