let arahFeatureFlags = {
    importCsvEnabled: false
};

function normalizeFeatureBoolean(value) {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'number') return value === 1;
    if (typeof value === 'string') return value.toLowerCase() === 'true';
    return false;
}

function applyFeatureFlags() {
    document.querySelectorAll('[data-feature="import-csv"]').forEach(element => {
        element.classList.toggle('hidden', !arahFeatureFlags.importCsvEnabled);
    });
}

async function loadFeatureFlags() {
    arahFeatureFlags.importCsvEnabled = false;
    applyFeatureFlags();

    const client = window.ARAHAuth?.client;
    if (!client) return;

    try {
        const { data, error } = await client
            .from('app_settings')
            .select('key,value')
            .eq('key', 'import_csv_enabled')
            .maybeSingle();

        if (error) throw error;

        arahFeatureFlags.importCsvEnabled =
            normalizeFeatureBoolean(data?.value);

        applyFeatureFlags();
    } catch (error) {
        console.warn('Pengaturan fitur ARAH belum dapat dimuat:', error);
        arahFeatureFlags.importCsvEnabled = false;
        applyFeatureFlags();
    }
}


let arahLicenseState = {
    commercialModeEnabled: false,
    access: true,
    purchaseUrl: '',
    reason: ''
};

function hideLicenseGate() {
    document.getElementById('licenseGate')?.classList.add('hidden');
}

function showLicenseGate(result = {}) {
    const gate = document.getElementById('licenseGate');
    if (!gate) return;

    const title = document.getElementById('licenseGateTitle');
    const description = document.getElementById('licenseGateDescription');
    const purchaseButton = document.getElementById('licensePurchaseButton');
    const status = document.getElementById('licenseGateStatus');
    const reason = String(result?.reason || 'pending');

        if (reason === 'check_error') {
        if (title) {
            title.textContent =
                'Lisensi Belum Terverifikasi';
        }

        if (description) {
            description.textContent =
                'Status lisensi belum dapat diperiksa. Coba lagi beberapa saat.';
        }
    } else if (reason === 'suspended') {
        if (title) {
            title.textContent =
                'Lisensi Dinonaktifkan';
        }

        if (description) {
            description.textContent =
                'Akses akun ini sedang dinonaktifkan. Hubungi ARAH jika kamu membutuhkan bantuan.';
        }
    } else if (reason === 'inactive') {
        if (title) {
            title.textContent =
                'Lisensi Tidak Aktif';
        }

        if (description) {
            description.textContent =
                'Lisensi akun ini sedang tidak aktif.';
        }
    } else {
        if (title) {
            title.textContent =
                'Aktifkan ARAH';
        }

        if (description) {
            description.textContent =
                'Akun ini belum memiliki lisensi ARAH yang aktif.';
        }
    }

    const purchaseUrl = String(result?.purchaseUrl || '').trim();
    if (purchaseButton) {
        purchaseButton.href = purchaseUrl || '#';
        purchaseButton.classList.toggle(
            'hidden',
            !purchaseUrl ||
            reason === 'suspended' ||
            reason === 'check_error'
        );
    }

    if (status) {
        status.textContent = '';
        status.classList.add('hidden');
    }

    gate.classList.remove('hidden');
    window.lucide?.createIcons?.();
}

function settingBoolean(value) {
    if (value === true || value === 1) return true;
    if (typeof value === 'string') return value.toLowerCase() === 'true';
    return false;
}

async function readCommercialPublicConfig() {
    const client = window.ARAHAuth?.client;
    if (!client) return { enabled: false, purchaseUrl: '' };

    const { data, error } = await client
        .from('app_settings')
        .select('key,value')
        .in('key', ['commercial_mode_enabled', 'purchase_url']);

    if (error) throw error;
    const map = new Map((data || []).map(item => [String(item.key || ''), item.value]));
    return {
        enabled: settingBoolean(map.get('commercial_mode_enabled')),
        purchaseUrl: typeof map.get('purchase_url') === 'string' ? String(map.get('purchase_url') || '') : ''
    };
}

function waitForLicenseRetry(
    delayMs = 300
) {
    return new Promise(resolve => {
        window.setTimeout(
            resolve,
            delayMs
        );
    });
}

async function requestLicenseStatusOnce() {
    const client =
        window.ARAHAuth?.client;

    if (!client) {
        throw new Error(
            'Koneksi akun ARAH belum tersedia.'
        );
    }

    const {
        data: sessionData,
        error: sessionError
    } =
        await client.auth
            .getSession();

    if (sessionError) {
        throw sessionError;
    }

    if (
        !sessionData
            ?.session
            ?.access_token
    ) {
        throw new Error(
            'Sesi ARAH belum siap.'
        );
    }

    const {
        data,
        error
    } =
        await client.functions.invoke(
            'license-api',
            {
                body: {
                    action: 'status'
                }
            }
        );

    if (error) {
        throw error;
    }

    if (!data?.ok) {
        throw new Error(
            data?.error ||
            'Lisensi ARAH tidak dapat diperiksa.'
        );
    }

    return data;
}

async function requestVerifiedLicenseStatus() {
    let deniedResult = null;
    let lastError = null;

    for (
        let attempt = 0;
        attempt < 3;
        attempt += 1
    ) {
        try {
            const result =
                await requestLicenseStatusOnce();

            if (result.access) {
                return result;
            }

            if (deniedResult) {
                return result;
            }

            deniedResult = result;
        } catch (error) {
            lastError = error;
        }

        if (attempt < 2) {
            await waitForLicenseRetry();
        }
    }

    if (deniedResult) {
        const error =
            new Error(
                'Status lisensi belum dapat diverifikasi ulang. Coba lagi beberapa saat.'
            );

        error.cause = lastError;

        throw error;
    }

    throw (
        lastError ||
        new Error(
            'Lisensi ARAH belum dapat diperiksa.'
        )
    );
}

async function checkCommercialAccess({ showChecking = false } = {}) {
    const client = window.ARAHAuth?.client;
    if (!client) return false;

    const recheckButton = document.getElementById('licenseRecheckButton');
    const status = document.getElementById('licenseGateStatus');

    if (showChecking && recheckButton) {
        recheckButton.disabled = true;
        recheckButton.textContent = 'Memeriksa...';
    }

    try {
        const publicConfig = await readCommercialPublicConfig();
        arahLicenseState.purchaseUrl = publicConfig.purchaseUrl;

        if (!publicConfig.enabled) {
            arahLicenseState = { commercialModeEnabled: false, access: true, purchaseUrl: publicConfig.purchaseUrl, reason: '' };
            hideLicenseGate();
            return true;
        }

        const data =
        await requestVerifiedLicenseStatus();

        arahLicenseState = {
            commercialModeEnabled: Boolean(data.commercialModeEnabled),
            access: Boolean(data.access),
            purchaseUrl: String(data.purchaseUrl || publicConfig.purchaseUrl || ''),
            reason: String(data.reason || '')
        };

        if (arahLicenseState.access) {
            hideLicenseGate();
            return true;
        }

        showLicenseGate(data);
        if (showChecking && status) {
            status.textContent = 'Pembayaran belum ditemukan untuk email akun ini.';
            status.classList.remove('hidden');
        }
        return false;
    } catch (error) {
    console.error(
        'Pemeriksaan lisensi ARAH gagal:',
        error
    );

    if (
        !window.ARAHAuth
            ?.getSession?.()
    ) {
        hideLicenseGate();

        document
            .getElementById(
                'authGate'
            )
            ?.classList.remove(
                'hidden'
            );

        window.ARAHAuth
            ?.showMode?.('login');

        return false;
    }

    showLicenseGate({
        reason: 'check_error',
        purchaseUrl:
            arahLicenseState.purchaseUrl
    });

    if (status) {
        status.textContent =
            'Lisensi belum dapat diperiksa. Coba lagi beberapa saat.';

        status.classList.remove(
            'hidden'
        );
    }

    return false;

    } finally {
        if (recheckButton) {
            recheckButton.disabled = false;
            recheckButton.textContent = 'Sudah membeli? Cek lagi';
        }
    }
}

async function handleLicenseRecheck() {
    const allowed = await checkCommercialAccess({ showChecking: true });
    if (allowed) window.location.reload();
}

window.addEventListener(
    'DOMContentLoaded',
    async () => {

    if (
        localStorage.getItem('theme') ===
        'dark'
    ) {
        document.documentElement
            .classList.add('dark');
    }

    if (
        !window.ARAHAuth?.ready ||
        !window.ARAHAuth
            ?.requireSession
    ) {
        console.error(
            'Modul autentikasi ARAH tidak tersedia.'
        );
        return;
    }

    await window.ARAHAuth.ready;
    await window.ARAHAuth
        .requireSession();

    showLoader();

    const commercialAccessAllowed =
        await checkCommercialAccess();

    if (!commercialAccessAllowed) {
        hideLoader();

        window.lucide
            ?.createIcons?.();

        return;
    }

    await loadFeatureFlags();
    await loadUserMessages();

    initializeUserMessageCenter();

    if (
        localStorage.getItem(
            'isBalanceObscured'
        ) === 'true'
    ) {
        isBalanceObscured = true;
    }

    const now = new Date();

    const currentYearMonth =
        `${now.getFullYear()}-${String(
            now.getMonth() + 1
        ).padStart(2, '0')}`;

    document.getElementById(
        'dashboardMonthFilter'
    ).value = currentYearMonth;

    updateObscureUI();
    populateFormDropdowns();
    initializeDateControls();

    const savedTransactionMonth =
        localStorage.getItem(
            'arahTransactionMonthFilter'
        );

    const initialTransactionMonth =
        savedTransactionMonth !== null
            ? savedTransactionMonth
            : currentYearMonth;

    const transactionMonthFilter =
        document.getElementById(
            'txMonthFilter'
        );

    const transactionMonthFilterMobile =
        document.getElementById(
            'txMonthFilterMobile'
        );

    if (transactionMonthFilter) {
        transactionMonthFilter.value =
            initialTransactionMonth;
    }

    if (
        transactionMonthFilterMobile
    ) {
        transactionMonthFilterMobile.value =
            initialTransactionMonth;
    }

    switchPage('dashboard');

    initializeFloatingTransactionButton();

    await loadWorkspace({
        silent: false,
        manageLoader: false
    });

    lucide.createIcons();

    await new Promise(resolve => {
        requestAnimationFrame(() => {
            requestAnimationFrame(
                resolve
            );
        });
    });

    hideLoader();

    await initializeRealtime();
    initializeRefreshFallback();
});


document.getElementById('licenseRecheckButton')?.addEventListener('click', handleLicenseRecheck);

document
    .getElementById(
        'licenseLogoutButton'
    )
    ?.addEventListener(
        'click',
        async () => {
            await window.ARAHAuth
                ?.signOut?.();
        }
    );


