
(function initializeARAHAuthModule() {
    const startupLoaderShownAt = performance.now();
    const startupLoaderMinimumMs = 1000;

    const config = window.ARAH_SUPABASE_CONFIG;
    const supabaseLibrary = window.supabase;

    if (!config || !config.url || !config.publishableKey) {
        console.error('Konfigurasi ARAH tidak ditemukan.');
        return;
    }

    if (!supabaseLibrary || typeof supabaseLibrary.createClient !== 'function') {
        console.error('Library data ARAH gagal dimuat.');
        return;
    }

    const client = supabaseLibrary.createClient(
        config.url,
        config.publishableKey,
        {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true
            }
        }
    );

    window.arahSupabase = client;

    let currentSession = null;
    let currentMode = 'login';
    let pendingVaultPassword = '';
    let authenticatedResolve = null;
    let authenticatedPromise = new Promise(resolve => {
        authenticatedResolve = resolve;
    });

    let vaultPasswordWaiters = [];

    function getElement(id) {
        return document.getElementById(id);
    }

    function cleanAuthCallbackUrl() {
        const url =
            new URL(window.location.href);

        const authParams = [
            'code',
            'access_token',
            'refresh_token',
            'expires_in',
            'expires_at',
            'token_type',
            'type',
            'token',
            'token_hash',
            'error',
            'error_code',
            'error_description'
        ];

        let changed = false;

        authParams.forEach(param => {
            if (url.searchParams.has(param)) {
                url.searchParams.delete(param);
                changed = true;
            }
        });

        if (
            url.hash &&
            (
                url.hash.includes(
                    'access_token='
                ) ||
                url.hash.includes(
                    'refresh_token='
                ) ||
                url.hash.includes(
                    'error='
                )
            )
        ) {
            url.hash = '';
            changed = true;
        }

        if (!changed) {
            return;
        }

        window.history.replaceState(
            {},
            document.title,
            `${url.pathname}${url.search}${url.hash}`
        );
    }

    function setButtonBusy(button, busy, busyLabel, idleLabel) {
        if (!button) return;
        button.disabled = Boolean(busy);
        button.classList.toggle('opacity-60', Boolean(busy));
        button.classList.toggle('cursor-not-allowed', Boolean(busy));
        button.textContent = busy ? busyLabel : idleLabel;
    }

    function showMessage(message, type = 'error') {
        const element = getElement('authMessage');
        if (!element) return;

        if ((currentMode === 'login' || currentMode === 'register') && type !== 'error') {
            element.classList.add('hidden');
            element.textContent = '';
            return;
        }

        if (!message) {
            element.classList.add('hidden');
            element.textContent = '';
            return;
        }

        element.className = 'mb-4 rounded-xl border px-3 py-2.5 text-[11px] leading-relaxed';

        if (type === 'success') {
            element.classList.add(
                'border-emerald-200',
                'bg-emerald-50',
                'text-emerald-700',
                'dark:border-emerald-900/50',
                'dark:bg-emerald-950/30',
                'dark:text-emerald-300'
            );
        } else if (type === 'info') {
            element.classList.add(
                'border-blue-200',
                'bg-blue-50',
                'text-blue-700',
                'dark:border-blue-900/50',
                'dark:bg-blue-950/30',
                'dark:text-blue-300'
            );
        } else {
            element.classList.add(
                'border-rose-200',
                'bg-rose-50',
                'text-rose-700',
                'dark:border-rose-900/50',
                'dark:bg-rose-950/30',
                'dark:text-rose-300'
            );
        }

        element.textContent = message;
        element.classList.remove('hidden');
    }

    function cleanAuthUiMessage(value) {
        return String(value || '')
            .replace(/supabase/gi, 'ARAH')
            .trim();
    }

    function friendlyAuthError(error) {
        const rawMessage = cleanAuthUiMessage(error?.message);
        const message = rawMessage.toLowerCase();

        if (message.includes('invalid login credentials')) {
            return 'Email atau password tidak cocok.';
        }

        if (message.includes('email not confirmed')) {
            return 'Email belum dikonfirmasi. Buka email verifikasi dari ARAH terlebih dahulu.';
        }

        if (message.includes('user already registered')) {
            return 'Email ini sudah terdaftar. Silakan masuk menggunakan akun tersebut.';
        }

        if (message.includes('password')) {
            return rawMessage || 'Password belum memenuhi ketentuan keamanan.';
        }

        if (message.includes('rate limit')) {
            return 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.';
        }

        return rawMessage || 'Terjadi masalah saat menghubungkan akun ARAH.';
    }

    function updateAccountUI(session = currentSession) {
        const user = session?.user || null;
        const email = user?.email || '-';
        const name =
            user?.user_metadata?.full_name ||
            user?.user_metadata?.name ||
            (email !== '-' ? email.split('@')[0] : 'Pengguna ARAH');

        const emailElement = getElement('authUserEmail');
        const nameElement = getElement('authUserName');

        if (emailElement) emailElement.textContent = email;
        if (nameElement) nameElement.textContent = name;
    }


        function hideStartupLoader() {
        const loader =
            getElement('startupLoader');

        if (
            !loader ||
            loader.dataset.closed === '1'
        ) {
            return;
        }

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

        const elapsed =
            performance.now() -
            startupLoaderShownAt;

        const remaining =
            Math.max(
                0,
                startupLoaderMinimumMs -
                elapsed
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

    function showStartupLoader() {
    const loader =
        getElement('startupLoader');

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

    loader.dataset.closed = '0';

    loader.classList.remove(
        'hidden',
        'startup-loader-leave'
    );
}

    function showGate() {
        const gate = getElement('authGate');
        if (gate) gate.classList.remove('hidden');
    }

    function hideGate() {
        const gate = getElement('authGate');
        if (gate) gate.classList.add('hidden');
    }

    function resolveAuthenticated(session) {
        if (!session) return;
        currentSession = session;
        updateAccountUI(session);
        hideGate();

        if (authenticatedResolve) {
            authenticatedResolve(session);
            authenticatedResolve = null;
        }
    }

    function showMode(mode) {
        currentMode = ['login', 'register', 'forgot'].includes(mode) ? mode : 'login';

        const loginForm = getElement('authLoginForm');
        const registerForm = getElement('authRegisterForm');
        const forgotForm = getElement('authForgotForm');
        const tabs = getElement('authTabs');
        const loginTab = getElement('authTabLogin');
        const registerTab = getElement('authTabRegister');

        loginForm?.classList.toggle('hidden', currentMode !== 'login');
        registerForm?.classList.toggle('hidden', currentMode !== 'register');
        forgotForm?.classList.toggle('hidden', currentMode !== 'forgot');
        tabs?.classList.toggle('hidden', currentMode === 'forgot');

        const activeClasses = ['auth-tab-selected'];
        const inactiveClasses = ['auth-tab-idle'];

        [loginTab, registerTab].forEach(tab => {
            if (!tab) return;
            tab.classList.remove(...activeClasses, ...inactiveClasses);
        });

        if (currentMode === 'login') {
            loginTab?.classList.add(...activeClasses);
            registerTab?.classList.add(...inactiveClasses);
        } else if (currentMode === 'register') {
            registerTab?.classList.add(...activeClasses);
            loginTab?.classList.add(...inactiveClasses);
        }

        if (currentMode === 'forgot') {
            const loginEmail = String(getElement('authLoginEmail')?.value || '').trim();
            const forgotEmail = getElement('authForgotEmail');
            if (forgotEmail && loginEmail && !forgotEmail.value) forgotEmail.value = loginEmail;
            window.setTimeout(() => forgotEmail?.focus(), 30);
        }

        showMessage('');
    }

    function resolveVaultPasswordWaiters(password) {
        const cleanPassword =
            String(password || '');

        if (
            !cleanPassword ||
            !vaultPasswordWaiters.length
        ) {
            return;
        }

        const waiters =
            vaultPasswordWaiters;

        vaultPasswordWaiters = [];

        showStartupLoader();

        waiters.forEach(resolve => {
            try {
                resolve(cleanPassword);
            } catch (_) {}
        });
    }

    async function waitForVaultPassword(message = 'Masukkan password untuk membuka data ARAH.') {
        if (pendingVaultPassword) {
        return pendingVaultPassword;
}

        showGate();
        showMode('login');

        hideStartupLoader();

        const emailInput = getElement('authLoginEmail');
        const passwordInput = getElement('authLoginPassword');
        const sessionEmail = currentSession?.user?.email || '';

        if (emailInput && sessionEmail) {
            emailInput.value = sessionEmail;
            emailInput.readOnly = true;
        }

        if (passwordInput) {
            passwordInput.value = '';
            window.setTimeout(() => passwordInput.focus(), 50);
        }

        showMessage('');

        return new Promise(resolve => {
            vaultPasswordWaiters.push(resolve);
        });
    }

    async function signIn(email, password) {
        const cleanPassword = String(password || '');
        const cleanEmail = String(email || '').trim();

        pendingVaultPassword = cleanPassword;

        const { data, error } = await client.auth.signInWithPassword({
            email: cleanEmail,
            password: cleanPassword
        });

        if (error) {
            pendingVaultPassword = '';
            throw error;
        }

        if (!data?.session) {
            pendingVaultPassword = '';
            throw new Error('Session login tidak terbentuk.');
        }

        const emailInput = getElement('authLoginEmail');
        if (emailInput) emailInput.readOnly = false;

        resolveVaultPasswordWaiters(cleanPassword);
        resolveAuthenticated(data.session);
        return data.session;
    }

    async function signUp(name, email, password) {
        const currentPath = window.location.pathname || '/index.html';
        const emailRedirectTo = `${window.location.origin}${currentPath}`;

        const { data, error } = await client.auth.signUp({
            email: String(email || '').trim(),
            password: String(password || ''),
            options: {
                emailRedirectTo,
                data: {
                    full_name: String(name || '').trim()
                }
            }
        });

        if (error) throw error;

        if (data?.session) {
            pendingVaultPassword = String(password || '');
            resolveAuthenticated(data.session);
            return { requiresEmailConfirmation: false };
        }

        return { requiresEmailConfirmation: true };
    }

    async function requestPasswordReset(email) {
        const cleanEmail = String(email || '').trim();
        if (!cleanEmail) throw new Error('Masukkan email akun ARAH.');

        const redirectTo = new URL('./recover.html', window.location.href).href;
        const { error } = await client.auth.resetPasswordForEmail(cleanEmail, { redirectTo });
        if (error) throw error;
    }

    async function signOut() {
        let signOutError = null;

        try {

            const { error } =
                await client.auth.signOut({
                    scope: 'local'
                });

            signOutError = error || null;
        } catch (error) {
            signOutError = error;
        }

        currentSession = null;
        pendingVaultPassword = '';
        vaultPasswordWaiters = [];

        const emailInput =
            getElement('authLoginEmail');

        if (emailInput) {
            emailInput.readOnly = false;
        }

        getElement('licenseGate')
            ?.classList.add('hidden');

        updateAccountUI(null);

        showMode('login');
        showGate();
        hideStartupLoader();

        if (
            signOutError &&
            !String(
                signOutError?.message || ''
            )
                .toLowerCase()
                .includes(
                    'auth session missing'
                )
        ) {
            console.warn(
                'Logout ARAH selesai secara lokal, tetapi Supabase mengembalikan peringatan:',
                signOutError
            );
        }

        window.location.replace(
            `${window.location.origin}${window.location.pathname}`
        );
    }

    async function requireSession() {
        if (currentSession) return currentSession;
        showGate();
        return authenticatedPromise;
    }

    async function init() {
        showMode('login');
        showGate();

        const loginForm = getElement('authLoginForm');
        const registerForm = getElement('authRegisterForm');
        const forgotForm = getElement('authForgotForm');

        loginForm?.addEventListener('submit', async event => {
            event.preventDefault();
            showMessage('');

            const button = getElement('authLoginButton');
            setButtonBusy(button, true, 'Memproses...', 'Masuk');

            try {
                await signIn(
                    getElement('authLoginEmail')?.value,
                    getElement('authLoginPassword')?.value
                );
            } catch (error) {
                console.error('Login ARAH gagal:', error);
                showMessage(friendlyAuthError(error));
            } finally {
                setButtonBusy(button, false, 'Memproses...', 'Masuk');
            }
        });

        registerForm?.addEventListener('submit', async event => {
            event.preventDefault();
            showMessage('');

            const name = getElement('authRegisterName')?.value || '';
            const email = getElement('authRegisterEmail')?.value || '';
            const password = getElement('authRegisterPassword')?.value || '';
            const passwordConfirm = getElement('authRegisterPasswordConfirm')?.value || '';

            if (password.length < 8) {
                showMessage('Gunakan password minimal 8 karakter.');
                return;
            }

            if (password !== passwordConfirm) {
                showMessage('Konfirmasi password belum sama.');
                return;
            }

            const button = getElement('authRegisterButton');
            setButtonBusy(button, true, 'Membuat akun...', 'Buat Akun');

            try {
                const result = await signUp(name, email, password);

                if (result.requiresEmailConfirmation) {
                    showMode('login');
                    const loginEmail = getElement('authLoginEmail');
                    if (loginEmail) loginEmail.value = email.trim();
                    showMessage(
                        'Akun berhasil dibuat. Cek email verifikasi dari ARAH, klik tautannya, lalu masuk menggunakan email dan password tadi.',
                        'success'
                    );
                }
            } catch (error) {
                console.error('Pendaftaran ARAH gagal:', error);
                showMessage(friendlyAuthError(error));
            } finally {
                setButtonBusy(button, false, 'Membuat akun...', 'Buat Akun');
            }
        });

        forgotForm?.addEventListener('submit', async event => {
            event.preventDefault();
            showMessage('');

            const button = getElement('authForgotButton');
            setButtonBusy(button, true, 'Mengirim...', 'Kirim Link Reset');

            try {
                await requestPasswordReset(getElement('authForgotEmail')?.value);
                showMessage(
                    'Jika email tersebut terdaftar di ARAH, link untuk membuat password baru akan dikirim. Cek inbox dan folder spam.',
                    'success'
                );
            } catch (error) {
                console.error('Permintaan reset password ARAH gagal:', error);
                showMessage(friendlyAuthError(error));
            } finally {
                setButtonBusy(button, false, 'Mengirim...', 'Kirim Link Reset');
            }
        });

        const {
    data,
    error
} = await client.auth.getSession();

if (error) {
    console.error(
        'Gagal membaca sesi ARAH:',
        error
    );

    showMessage(
        friendlyAuthError(error)
    );
}

cleanAuthCallbackUrl();

let verifiedSession =
    data?.session || null;

if (verifiedSession) {
    try {
        const {
            data: userData,
            error: userError
        } =
            await client.auth.getUser();

        if (
            userError ||
            !userData?.user
        ) {
            const errorMessage =
                String(
                    userError?.message || ''
                ).toLowerCase();

            const authSessionMissing =
                errorMessage.includes(
                    'auth session missing'
                ) ||
                Number(userError?.status) === 401 ||
                Number(userError?.status) === 403;

            if (authSessionMissing) {
                console.warn(
                    'Session lokal ARAH sudah tidak valid. Kembali ke halaman login.'
                );

                verifiedSession = null;
                currentSession = null;
                pendingVaultPassword = '';
                vaultPasswordWaiters = [];

                try {
                    await client.auth.signOut({
                        scope: 'local'
                    });
                } catch (_) {}
            } else {

                console.warn(
                    'Validasi session ARAH belum dapat dilakukan:',
                    userError
                );
            }
        }
    } catch (validationError) {
        console.warn(
            'Validasi session ARAH belum dapat dilakukan:',
            validationError
        );
    }
}

if (verifiedSession) {
    resolveAuthenticated(
        verifiedSession
    );
} else {
    showMode('login');
    showGate();
    hideStartupLoader();
}

        client.auth.onAuthStateChange(
            (event, session) => {
            currentSession = session || null;

            if (session) {
                resolveAuthenticated(session);
                return;
            }

            if (event === 'SIGNED_OUT') {
                currentSession = null;
                pendingVaultPassword = '';
                vaultPasswordWaiters = [];

                const emailInput =
                    getElement('authLoginEmail');

                if (emailInput) {
                    emailInput.readOnly = false;
                }

                getElement('licenseGate')
                    ?.classList.add('hidden');

                updateAccountUI(null);

                showMode('login');
                showGate();
                hideStartupLoader();
            }
        });
    }

    window.ARAHAuth = {
        client,
        init,
        requireSession,
        showMode,
        signOut,
        getSession: () => currentSession,
        getUser: () => currentSession?.user || null,

        getVaultPassword: () => pendingVaultPassword,

        waitForVaultPassword,

        clearVaultPassword: () => {
            pendingVaultPassword = '';
        }
    };

    window.ARAHAuth.ready = init();
})();
