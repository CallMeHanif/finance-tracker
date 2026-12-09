let inlineAddTransactionButtonVisible = true;

function updateFloatingTransactionButton() {
    const floatingButton = document.getElementById(
        'floatingAddTransactionBtn'
    );

    if (!floatingButton) return;

    const isDesktop = window.matchMedia(
        '(min-width: 1024px)'
    ).matches;

    const shouldShow =
        activePage === 'transactions' &&
        isDesktop &&
        !inlineAddTransactionButtonVisible;

    if (shouldShow) {
        floatingButton.classList.remove(
            'opacity-0',
            'translate-y-3',
            'scale-95',
            'pointer-events-none'
        );

        floatingButton.classList.add(
            'opacity-100',
            'translate-y-0',
            'scale-100',
            'pointer-events-auto'
        );

        floatingButton.setAttribute(
            'aria-hidden',
            'false'
        );

        floatingButton.tabIndex = 0;
    } else {
        floatingButton.classList.remove(
            'opacity-100',
            'translate-y-0',
            'scale-100',
            'pointer-events-auto'
        );

        floatingButton.classList.add(
            'opacity-0',
            'translate-y-3',
            'scale-95',
            'pointer-events-none'
        );

        floatingButton.setAttribute(
            'aria-hidden',
            'true'
        );

        floatingButton.tabIndex = -1;
    }
}

function initializeFloatingTransactionButton() {
    const inlineButton =
        document.getElementById(
            'inlineAddTransactionBtn'
        );

    if (!inlineButton) return;

    if (!('IntersectionObserver' in window)) {
        return;
    }

    const observer = new IntersectionObserver(
        entries => {
            const entry = entries[0];

            inlineAddTransactionButtonVisible =
                entry.isIntersecting;

            updateFloatingTransactionButton();
        },
        {
            root: null,
            threshold: 0.15
        }
    );

    observer.observe(inlineButton);

    window.addEventListener(
        'resize',
        updateFloatingTransactionButton
    );
}


document.addEventListener('click', event => {
    const messageItem = event.target.closest('[data-user-message-id]');
    if (messageItem) {
        markUserMessageRead(messageItem.dataset.userMessageId);
        return;
    }

    const panel = document.getElementById('userMessagePanel');
    const button = document.getElementById('userMessageButton');

    if (
        panel &&
        button &&
        !panel.classList.contains('hidden') &&
        !panel.contains(event.target) &&
        !button.contains(event.target)
    ) {
        toggleUserMessagePanel(false);
    }
});

document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;

    const modal = document.getElementById(
        'transactionDetailModal'
    );

    if (
        modal &&
        !modal.classList.contains('hidden')
    ) {
        closeTransactionDetailModal();
    }
});
