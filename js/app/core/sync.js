function scheduleSave({
    immediate = false
} = {}) {
    if (
        isInitialLoading ||
        saveBlocked ||
        !window.ARAHData?.saveWorkspace
    ) {
        return;
    }

    clearTimeout(saveTimer);

    if (immediate) {
        saveTimer = null;
        void persistWorkspace();
        return;
    }

    saveTimer = setTimeout(() => {
        saveTimer = null;
        void persistWorkspace();
    }, SAVE_DELAY);
}

function waitForSaveIdle() {
    return new Promise(resolve => {
        const check = () => {
            if (!saveInFlight) {
                resolve();
                return;
            }

            window.setTimeout(check, 50);
        };

        check();
    });
}

async function persistWorkspace() {
    if (isInitialLoading || !window.ARAHData?.saveWorkspace) return false;

    if (saveInFlight) {
        saveQueued = true;
        return false;
    }

    saveInFlight = true;
    saveQueued = false;

    const mutationVersionAtStart = localMutationVersion;
    const payload = buildWorkspacePayload();

    lastLocalSaveAt = Date.now();

    try {
        const savedData = await window.ARAHData.saveWorkspace(payload);
        const expectedSignature = getWorkspaceSignature(payload);
        const savedSignature = getWorkspaceSignature(savedData);

        if (savedSignature !== expectedSignature) {
            console.warn('Hasil penyimpanan berbeda. Memuat ulang data.');
            await loadWorkspace({ silent: true });
        }

        saveBlocked = false;
        return true;
    } catch (error) {
        console.error('Gagal menyimpan data:', error);
        const message =
            window.ARAHData?.friendlyDataError?.(error) ||
            error?.message ||
            'Perubahan belum tersimpan. Coba lagi.';
        alert(message);
        return false;
    } finally {
        lastLocalSaveAt = Date.now();
        saveInFlight = false;

        const hasNewerChanges =
            saveQueued ||
            mutationVersionAtStart !== localMutationVersion;

        saveQueued = false;

        if (hasNewerChanges) {
            scheduleSave();
        }
    }
}

function applyWorkspaceData(data = {}) {
    userAccounts = normalizeAccounts(data.userAccounts || []);
    userCategories = normalizeCategories(data.userCategories || {});
    transactions = normalizeTransactions(data.transactions || []);
    userLoans = normalizeLoans(data.userLoans || []);
}

async function loadWorkspace({
    silent = false,
    manageLoader = !silent
} = {}) {
    if (
        loadInFlight ||
        !window.ARAHData?.loadWorkspace
    ) {
        return false;
    }

    loadInFlight = true;
    isInitialLoading = true;
    saveBlocked = true;

    let loadedSuccessfully = false;

    if (manageLoader) {
        showLoader();
    }

    try {
        const resData =
            await window.ARAHData
                .loadWorkspace();

        applyWorkspaceData(
            resData
        );

        saveBlocked = false;
        loadedSuccessfully = true;
    } catch (error) {
        console.error(
            'Gagal memuat data:',
            error
        );

        if (!silent) {
            const message =
                window.ARAHData
                    ?.friendlyDataError
                    ?.(error) ||
                error?.message ||
                'Data belum dapat dimuat. Coba lagi.';

            alert(message);
        }
    } finally {
        loadInFlight = false;
        isInitialLoading = false;

        if (manageLoader) {
            hideLoader();
        }

        if (
            !silent &&
            !dashboardChartAnimationPlayed
        ) {
            dashboardChartAnimationPending =
                true;
        }

        populateFormDropdowns();
        renderDashboard();
    }

    return loadedSuccessfully;
}

function scheduleRealtimeRefresh() {
    clearTimeout(realtimeRefreshTimer);

    realtimeRefreshTimer = setTimeout(() => {
        realtimeRefreshTimer = null;

        if (saveInFlight || loadInFlight || document.hidden) {
            scheduleRealtimeRefresh();
            return;
        }

        void loadWorkspace({ silent: true });
    }, 350);
}

async function initializeRealtime() {
    if (!window.ARAHData?.subscribeRealtime) return;

    try {
        await window.ARAHData.subscribeRealtime(() => {
            if (Date.now() - lastLocalSaveAt < 1400) return;
            scheduleRealtimeRefresh();
        });
    } catch (error) {
        console.warn('Sinkronisasi realtime belum aktif:', error);
    }
}

function initializeRefreshFallback() {
    const refreshIfVisible = () => {
        if (
            document.hidden ||
            saveInFlight ||
            loadInFlight
        ) {
            return;
        }

        void loadWorkspace({ silent: true });
    };

    window.addEventListener('focus', refreshIfVisible);

    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
            refreshIfVisible();
        }
    });
}

