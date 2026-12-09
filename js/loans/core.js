function getTodayLocalDate() {
    const today = new Date();

    return [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, '0'),
        String(today.getDate()).padStart(2, '0')
    ].join('-');
}

function getLoanAllocationAmount(transaction, loanId) {
    const normalizedLoanId = normalizeText(loanId);

    if (!transaction || !normalizedLoanId) {
        return 0;
    }

    return normalizeLoanAllocations(
        transaction.loanAllocations
    ).reduce(
        (total, allocation) => {
            if (allocation.loanId !== normalizedLoanId) {
                return total;
            }

            return total + allocation.amount;
        },
        0
    );
}

function getLoanTransactions(loanId, role = '') {
    const normalizedLoanId = normalizeText(loanId);
    const normalizedRole = normalizeText(role)
        .toLocaleLowerCase('id-ID');

    return transactions.filter(transaction => {
        const legacyLinked =
            normalizeText(transaction.loanId) ===
            normalizedLoanId;

        const legacyRole = normalizeText(
            transaction.loanRole
        ).toLocaleLowerCase('id-ID');

        const allocationAmount = getLoanAllocationAmount(
            transaction,
            normalizedLoanId
        );

        if (!normalizedRole) {
            return legacyLinked || allocationAmount > 0;
        }

        if (normalizedRole === 'principal') {
            return legacyLinked && legacyRole === 'principal';
        }

        if (normalizedRole === 'repayment') {
            return (
                legacyLinked && legacyRole === 'repayment'
            ) || allocationAmount > 0;
        }

        return false;
    });
}

function getLoanRepaymentAmount(loan, transaction) {
    if (!loan || !transaction || transaction.isTransfer) {
        return 0;
    }

    const allocationAmount = getLoanAllocationAmount(
        transaction,
        loan.id
    );

    if (allocationAmount > 0) {
        return allocationAmount;
    }

    if (
        normalizeText(transaction.loanId) !==
        normalizeText(loan.id)
    ) {
        return 0;
    }

    if (
        normalizeText(transaction.loanRole)
            .toLocaleLowerCase('id-ID') !== 'repayment'
    ) {
        return 0;
    }

    if (loan.type === 'Piutang') {
        return Math.max(
            0,
            Number(transaction.debit) || 0
        );
    }

    return Math.max(
        0,
        Number(transaction.credit) || 0
    );
}

function getLoanProgress(loan) {
    const principal = Math.max(0, Number(loan?.principal) || 0);

    const repaymentTransactions = getLoanTransactions(
        loan?.id,
        'repayment'
    );

    const totalRepayment = repaymentTransactions.reduce(
        (total, transaction) => {
            return total + getLoanRepaymentAmount(loan, transaction);
        },
        0
    );

    const paid = Math.min(principal, totalRepayment);
    const remaining = Math.max(0, principal - totalRepayment);
    const overpayment = Math.max(0, totalRepayment - principal);

    let status = 'unpaid';
    let statusLabel = 'Belum Lunas';

    if (principal > 0 && remaining <= 0) {
        status = 'paid';
        statusLabel = 'Lunas';
    } else if (totalRepayment > 0) {
        status = 'partial';
        statusLabel = 'Dicicil';
    }

    return {
        principal,
        totalRepayment,
        paid,
        remaining,
        overpayment,
        status,
        statusLabel,
        repaymentCount: repaymentTransactions.length
    };
}

