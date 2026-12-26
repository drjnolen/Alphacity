(function () {
    'use strict';

    const GATE_THRESHOLD = 1000000n * (10n ** 9n); // 1M CITY (9 decimals)

    function track(eventName, properties) {
        try { window.AlphaCityTelemetry?.track(eventName, properties); } catch (_) {}
    }

    const isToolsPage = window.location.pathname.includes('/tools');
    const isAnalyzeLocalPreview = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname) &&
        window.location.pathname.startsWith('/intel') &&
        new URLSearchParams(window.location.search).get('preview') === '1';

    // Local-only preview keeps the production gate intact while allowing visual QA.
    if (isAnalyzeLocalPreview) {
        document.getElementById('tools-gate-style')?.remove();
        return;
    }

    let styleEl = document.getElementById('tools-gate-style');
    let currentAddress;
    let generation = 0;
    let expiresAt = 0;

    function hideTool() {
        if (isToolsPage || styleEl) return;
        styleEl = document.createElement('style');
        styleEl.id = 'tools-gate-style';
        styleEl.textContent = 'body { display: none !important; }';
        document.head.appendChild(styleEl);
    }

    function readCache(address) {
        try {
            const cachedThreshold = sessionStorage.getItem('alphacity_gate_threshold');
            const liquid = sessionStorage.getItem('alphacity_gate_liquid');
            const staked = sessionStorage.getItem('alphacity_gate_staked');
            const verified = Number(sessionStorage.getItem('alphacity_gate_verified_at'));
            const age = Date.now() - verified;
            if (sessionStorage.getItem('alphacity_gate_address') === address &&
                cachedThreshold === GATE_THRESHOLD.toString() && age >= 0 && age < 300000 &&
                /^\d{1,30}$/.test(liquid) && /^\d{1,30}$/.test(staked)) {
                return { liquid: BigInt(liquid), staked: BigInt(staked), verified };
            }
        } catch (_) { /* Verification can run without session storage. */ }
        return null;
    }

    function writeCache(address, liquid, staked, verified) {
        try {
            sessionStorage.removeItem('alphacity_gate_verified_at');
            sessionStorage.setItem('alphacity_gate_address', address);
            sessionStorage.setItem('alphacity_gate_status', liquid + staked >= GATE_THRESHOLD ? 'unlocked' : 'locked');
            sessionStorage.setItem('alphacity_gate_liquid', liquid.toString());
            sessionStorage.setItem('alphacity_gate_staked', staked.toString());
            sessionStorage.setItem('alphacity_gate_threshold', GATE_THRESHOLD.toString());
            sessionStorage.setItem('alphacity_gate_verified_at', String(verified));
        } catch (_) { /* Storage is optional. */ }
    }

    function publish(detail) {
        window.alphacityGate = detail;
        if (isToolsPage) window.dispatchEvent(new CustomEvent('alphacity-gate-update', { detail }));
    }

    function redirect(reason) {
        window.location.replace('/tools/?redirect=' + encodeURIComponent(window.location.pathname) + '&reason=' + reason);
    }

    async function verifyAccess(address, request) {
        try {
            const cached = readCache(address);
            const { liquid, staked } = cached || await window.AlphaCitySui.getCityHoldings(address);
            if (request !== generation) return;
            const verified = cached?.verified ?? Date.now();
            expiresAt = verified + 300000;
            if (!cached) writeCache(address, liquid, staked, verified);
            const total = liquid + staked;
            const isAllowed = total >= GATE_THRESHOLD;
            track('gate_check', { result: isAllowed ? 'unlocked' : 'locked', source: cached ? 'cache' : 'rpc' });
            publish({
                connected: true, address, isAllowed, fromRpc: !cached,
                liquid: String(liquid), staked: String(staked), total: String(total),
            });
            if (isAllowed) {
                styleEl?.remove();
                styleEl = null;
            } else if (!isToolsPage) {
                hideTool();
                redirect('locked');
            }
        } catch (error) {
            if (request !== generation) return;
            expiresAt = Date.now() + 30000;
            track('gate_check', { result: 'error', source: 'rpc' });
            window.AlphaCityTelemetry?.error('gate_check', error);
            hideTool();
            publish({ connected: false, error: true });
            if (isToolsPage) window.dispatchEvent(new CustomEvent('alphacity-gate-error'));
            else redirect('rpc_error');
        }
    }

    function checkWalletSession(event) {
        let session;
        if (event?.type === 'alphacity-wallet-change') {
            session = event.detail;
        } else {
            try { session = JSON.parse(localStorage.getItem('alphacity_wallet')); }
            catch (_) { session = null; }
        }
        const address = session?.walletName && typeof session.address === 'string' &&
            /^0x[0-9a-f]{1,64}$/i.test(session.address) ? session.address : null;
        if (address === currentAddress && (!expiresAt || Date.now() < expiresAt)) return;
        if (address !== currentAddress) {
            hideTool();
            publish({ connected: false, checking: Boolean(address) });
        }
        currentAddress = address;
        expiresAt = 0;
        generation++;
        if (address) {
            verifyAccess(address, generation).finally(scheduleWalletCheck);
        } else {
            track('gate_check', { result: 'no_wallet', source: 'session' });
            try {
                for (const key of ['verified_at', 'address', 'status', 'liquid', 'staked', 'threshold']) {
                    sessionStorage.removeItem('alphacity_gate_' + key);
                }
            } catch (_) {}
            if (!isToolsPage) redirect('no_wallet');
        }
    }

    // Wallet events handle account changes. Recheck balances only when the
    // five-minute cache expires, or on return to a visible or restored tab.
    let timer;
    function scheduleWalletCheck() {
        clearTimeout(timer);
        if (document.hidden || !expiresAt) return;
        timer = setTimeout(checkWalletSession, Math.max(0, expiresAt - Date.now()));
    }
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) checkWalletSession();
        scheduleWalletCheck();
    });
    window.addEventListener('pageshow', event => {
        if (event.persisted) checkWalletSession();
    });
    window.addEventListener('storage', event => {
        if (event.key === 'alphacity_wallet' || event.key === null) checkWalletSession();
    });
    window.addEventListener('alphacity-wallet-change', checkWalletSession);
    checkWalletSession();
})();
