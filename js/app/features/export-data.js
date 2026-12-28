// Download Data: the user's own transactions as CSV (opens in Excel, can be imported again) or PDF.
// The file is made on the device; nothing is sent anywhere.
let exportFormat = 'pdf';

function openExportModal() {
    const years = [...new Set(transactions.map(item => item.date.slice(0, 4)))].filter(Boolean);
    const months = [...new Set(transactions.map(item => getMonthFromDate(item.date)))].filter(
        Boolean
    );
    const newestFirst = (a, b) => b.localeCompare(a);

    document.getElementById('exportPeriod').innerHTML = [
        ['', 'Semua waktu'],
        ...years.sort(newestFirst).map(year => [year, `Tahun ${year}`]),
        ...months.sort(newestFirst).map(month => [month, formatMonthLabel(month)]),
    ]
        .map(([value, label]) => `<option value="${value}">${label}</option>`)
        .join('');
    setExportFormat(exportFormat);

    const modal = document.getElementById('exportModal');
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
}

function closeExportModal() {
    const modal = document.getElementById('exportModal');
    modal.classList.add('hidden');
    modal.style.display = '';
}

function setExportFormat(format) {
    exportFormat = format;
    document
        .querySelectorAll('#exportModal [data-format]')
        .forEach(button => button.setAttribute('aria-pressed', button.dataset.format === format));
}

async function downloadData() {
    const period = document.getElementById('exportPeriod').value;
    const list = sortTransactionsNewestFirst(
        transactions.filter(item => item.date.startsWith(period))
    );
    if (!list.length) {
        alert('Belum ada transaksi untuk diunduh.');
        return;
    }

    const isPdf = exportFormat === 'pdf';
    const content = isPdf ? buildExportPdf(list, period) : buildExportCsv(list);
    const file = new File(
        [content],
        `ARAH-transaksi-${period || 'semua'}.${isPdf ? 'pdf' : 'csv'}`,
        { type: isPdf ? 'application/pdf' : 'text/csv' }
    );

    // An installed iPhone app cannot download a file, but it can hand it to "Simpan ke File".
    if (window.navigator.standalone === true && navigator.canShare?.({ files: [file] })) {
        try {
            await navigator.share({ files: [file] });
        } catch (error) {
            if (error?.name === 'AbortError') return;
            alert('File belum bisa disimpan. Coba lagi.');
            return;
        }
    } else {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file);
        link.download = file.name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    }
    closeExportModal();
}

// ---------- CSV ----------
// Semicolons and decimal commas: what Excel expects with Indonesian settings.
function buildExportCsv(list) {
    const cell = value => {
        let text = String(value ?? '');
        // Keeps a spreadsheet from running a name such as "=1+1" as a formula.
        if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
        return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    const money = value => (Number(value) ? String(Number(value)).replace('.', ',') : '');
    const rows = [
        [
            'Tanggal',
            'Nama',
            'Uang Keluar',
            'Uang Masuk',
            'Kategori',
            'Akun',
            'Akun Tujuan',
            'Catatan',
        ],
        ...list.map(item => [
            item.date,
            item.name,
            money(item.credit),
            money(item.debit),
            item.category,
            item.account,
            item.targetAccount,
            item.notes,
        ]),
    ];
    return `\ufeff${rows.map(row => row.map(cell).join(';')).join('\r\n')}\r\n`;
}

// ---------- PDF ----------
// A small PDF writer (A4, Helvetica), so ARAH needs no extra library and it also works offline.
function createPdfWriter() {
    const pages = [];
    const measure = document.createElement('canvas').getContext('2d');
    const width = (text, size, bold) => {
        measure.font = `${bold ? 'bold ' : ''}100px Helvetica, Arial, sans-serif`;
        return (measure.measureText(text).width * size) / 100;
    };
    // The built-in PDF fonts only know Latin letters: drop emoji, simplify dashes and quotes.
    const clean = text =>
        String(text ?? '')
            .replace(/[\u2010-\u2015]/g, '-')
            .replace(/[\u2018\u2019]/g, "'")
            .replace(/[\u201c\u201d]/g, '"')
            .replace(/\s+/g, ' ')
            .replace(/[^\x20-\x7e\xa1-\xff]/g, '')
            .trim();
    const fit = (text, size, bold, max) => {
        let value = clean(text);
        if (width(value, size, bold) <= max) return value;
        while (value && width(`${value}...`, size, bold) > max) value = value.slice(0, -1);
        return `${value.trim()}...`;
    };

    return {
        addPage: () => pages.push([]),
        pageCount: () => pages.length,
        text(value, x, y, options = {}) {
            const { size = 9, bold, color = [15, 23, 42], right, max = 999, page } = options;
            const shown = fit(value, size, bold, max);
            const left = right ? x - width(shown, size, bold) : x;
            const rgb = color.map(part => (part / 255).toFixed(3)).join(' ');
            pages[page ?? pages.length - 1].push(
                `BT ${rgb} rg /${bold ? 'F2' : 'F1'} ${size} Tf ${left.toFixed(2)} ${(842 - y).toFixed(2)} Td (${shown.replace(/[\\()]/g, '\\$&')}) Tj ET`
            );
        },
        box(x, y, w, h, color) {
            const rgb = color.map(part => (part / 255).toFixed(3)).join(' ');
            pages[pages.length - 1].push(
                `${rgb} rg ${x} ${(842 - y - h).toFixed(2)} ${w} ${h} re f`
            );
        },
        build() {
            const objects = ['<< /Type /Catalog /Pages 2 0 R >>'];
            const kids = pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ');
            objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
            ['Helvetica', 'Helvetica-Bold'].forEach(font =>
                objects.push(
                    `<< /Type /Font /Subtype /Type1 /BaseFont /${font} /Encoding /WinAnsiEncoding >>`
                )
            );
            pages.forEach((commands, i) => {
                const stream = commands.join('\n');
                objects.push(
                    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
                    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
                );
            });

            let output = '%PDF-1.4\n';
            const offsets = objects.map((object, i) => {
                const offset = output.length;
                output += `${i + 1} 0 obj\n${object}\nendobj\n`;
                return offset;
            });
            const start = output.length;
            output += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
            output += offsets
                .map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`)
                .join('');
            output += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
            return Uint8Array.from(output, char => char.charCodeAt(0));
        },
    };
}

function buildExportPdf(list, period) {
    const pdf = createPdfWriter();
    const grey = [100, 116, 139];
    const blue = [0, 86, 163];
    const green = [4, 120, 87];
    const red = [225, 29, 72];
    const line = [226, 232, 240];
    const money = value => formatRupiah(value, true).replace(/\u00a0/g, ' ');
    const label = !period
        ? 'Semua waktu'
        : period.length === 4
          ? `Tahun ${period}`
          : formatMonthLabel(period);

    let income = 0;
    let expense = 0;
    list.forEach(item => {
        if (item.isTransfer || !isIncomeOrExpenseCategory(item.category)) return;
        income += Number(item.debit) || 0;
        expense += Number(item.credit) || 0;
    });

    pdf.addPage();
    pdf.text('ARAH', 40, 58, { size: 22, bold: true, color: blue });
    pdf.text('Laporan Transaksi', 40, 78, { size: 11, bold: true });
    pdf.text(label, 555, 58, { size: 11, bold: true, right: true });
    pdf.text(`Dibuat ${formatDate(getToday())}`, 555, 76, { size: 9, color: grey, right: true });

    [
        ['Pendapatan', income, green],
        ['Pengeluaran', expense, red],
        ['Selisih', income - expense, blue],
    ].forEach(([title, value, color], i) => {
        const x = 40 + i * 175;
        pdf.box(x, 98, 165, 48, [248, 250, 252]);
        pdf.text(title, x + 12, 116, { color: grey });
        pdf.text(money(value), x + 12, 134, { size: 12, bold: true, color, max: 145 });
    });

    let y = 174;
    const newPageIfNeeded = (height, onNewPage) => {
        if (y + height <= 795) return;
        pdf.addPage();
        y = 50;
        onNewPage?.();
    };

    // calculateBalancesUntil works per month, so a year means its December.
    const balances = calculateBalancesUntil(
        !period ? null : period.length === 4 ? `${period}-12` : period
    );
    pdf.text(period ? 'Saldo akhir periode' : 'Saldo akun', 40, y, { size: 11, bold: true });
    y += 18;
    Object.entries(balances).forEach(([name, value]) => {
        newPageIfNeeded(16);
        pdf.text(name, 40, y, { max: 300 });
        pdf.text(money(value), 555, y, { bold: true, right: true });
        pdf.box(40, y + 5, 515, 0.5, line);
        y += 16;
    });

    const tableHead = () => {
        pdf.box(40, y - 12, 515, 18, blue);
        const white = { size: 8, bold: true, color: [255, 255, 255] };
        pdf.text('Tanggal', 46, y, white);
        pdf.text('Nama', 108, y, white);
        pdf.text('Kategori', 268, y, white);
        pdf.text('Akun', 362, y, white);
        pdf.text('Nominal', 549, y, { ...white, right: true });
        y += 20;
    };
    y += 16;
    newPageIfNeeded(60);
    pdf.text(`Transaksi (${list.length})`, 40, y, { size: 11, bold: true });
    y += 22;
    tableHead();
    list.forEach(item => {
        newPageIfNeeded(17, tableHead);
        const isIncome = !item.isTransfer && Number(item.debit) > 0;
        const amount = Number(isIncome ? item.debit : item.credit) || 0;
        const small = { size: 8 };
        pdf.text(formatDate(item.date), 46, y, { ...small, color: grey });
        pdf.text(item.name, 108, y, { ...small, max: 152 });
        pdf.text(item.isTransfer ? 'Transfer' : item.category, 268, y, { ...small, max: 86 });
        pdf.text(
            item.isTransfer ? `${item.account} > ${item.targetAccount}` : item.account,
            362,
            y,
            { ...small, max: 84 }
        );
        pdf.text(`${item.isTransfer ? '' : isIncome ? '+' : '-'}${money(amount)}`, 549, y, {
            ...small,
            bold: true,
            right: true,
            color: item.isTransfer ? grey : isIncome ? green : red,
        });
        pdf.box(40, y + 5, 515, 0.5, line);
        y += 17;
    });

    for (let page = 0; page < pdf.pageCount(); page += 1) {
        const options = { size: 8, color: grey, page };
        pdf.text('arah.hanifalkhairi.com', 40, 818, options);
        pdf.text(`Halaman ${page + 1} dari ${pdf.pageCount()}`, 555, 818, {
            ...options,
            right: true,
        });
    }
    return pdf.build();
}
