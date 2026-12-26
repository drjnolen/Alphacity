(() => {
    'use strict';
    const GATE_MAX_CITY        = 1000000;


    // Elements
    const connectBtn  = document.getElementById('connect-wallet-btn');
    const ctaConnectBtn = document.getElementById('cta-connect-btn');

    const viewDisconnected = document.getElementById('view-disconnected');
    const viewLocked       = document.getElementById('view-locked');
    const viewUnlocked     = document.getElementById('view-unlocked');
    const redirectBanner   = document.getElementById('redirect-banner');
    const errorBanner      = document.getElementById('error-banner');
    const errorBannerText  = document.getElementById('error-banner-text');

    const lockedAddress = document.getElementById('locked-address-text');
    const lockedLiquid  = document.getElementById('locked-liquid');
    const lockedStaked  = document.getElementById('locked-staked');
    const lockedTotal   = document.getElementById('locked-total');
    const progressText  = document.getElementById('progress-text');
    const progressBar   = document.getElementById('progress-bar');
    const lockedRemaining = document.getElementById('locked-remaining-text');

    // URL Params
    const urlParams = new URLSearchParams(window.location.search);
    const redirectPath = safeInternalRedirect(urlParams.get('redirect'));
    let redirectTimer = null;

    function safeInternalRedirect(value) {
        if (!value) return '';
        try {
            const target = new URL(value, window.location.origin);
            if (target.origin !== window.location.origin || !['/intel/', '/pay/', '/airdrop/'].includes(target.pathname)) return '';
            return target.pathname;
        } catch (_) {
            return '';
        }
    }

    function shortAddr(address) {
        return (!address || address.length < 11)
            ? address
            : address.slice(0, 6) + '...' + address.slice(-4);
    }

    // Define the state updater function
    function updateGateUI(data) {
        if (data.connected) errorBanner.classList.add('hidden');
        if (!data.connected) {
            // Show disconnected view
            viewDisconnected.classList.remove('hidden');
            viewLocked.classList.add('hidden');
            viewUnlocked.classList.add('hidden');
            redirectBanner.classList.add('hidden');
            clearTimeout(redirectTimer);
            redirectTimer = null;

            return;
        }


        if (data.isAllowed) {
            // Show unlocked view
            viewDisconnected.classList.add('hidden');
            viewLocked.classList.add('hidden');
            viewUnlocked.classList.remove('hidden');

            if (redirectPath) {
                redirectBanner.classList.remove('hidden');
                clearTimeout(redirectTimer);
                redirectTimer = setTimeout(() => {
                    window.location.href = redirectPath;
                }, 1500);
            }
        } else {
            // Show locked view
            viewDisconnected.classList.add('hidden');
            viewLocked.classList.remove('hidden');
            viewUnlocked.classList.add('hidden');
            redirectBanner.classList.add('hidden');
            clearTimeout(redirectTimer);
            redirectTimer = null;

            // Fill balances
            lockedAddress.textContent = shortAddr(data.address);

            const liquidAmt = Number(BigInt(data.liquid)) / (10 ** 9);
            const stakedAmt = Number(BigInt(data.staked)) / (10 ** 9);
            const totalAmt = liquidAmt + stakedAmt;

            lockedLiquid.textContent = liquidAmt.toLocaleString(undefined, { maximumFractionDigits: 2 }) + ' CITY';
            lockedStaked.textContent = stakedAmt.toLocaleString(undefined, { maximumFractionDigits: 2 }) + ' CITY';
            lockedTotal.textContent = totalAmt.toLocaleString(undefined, { maximumFractionDigits: 2 }) + ' CITY';

            const pct = Math.min(100, Math.floor((totalAmt / GATE_MAX_CITY) * 100));
            progressText.textContent = `${pct}%`;
            progressBar.style.width = `${pct}%`;

            const remaining = Math.max(0, GATE_MAX_CITY - totalAmt);
            lockedRemaining.textContent = remaining.toLocaleString(undefined, { maximumFractionDigits: 2 });
        }
    }

    // Listen for updates from tools-gate.js script
    window.addEventListener('alphacity-gate-update', (e) => {
        updateGateUI(e.detail);
    });

    // Check if tools-gate.js already resolved the state before this script ran
    if (window.alphacityGate) {
        updateGateUI(window.alphacityGate);
    }

    const walletConnector = window.AlphaCityWalletConnector.create({
        button: connectBtn,
    });

    ctaConnectBtn.addEventListener('click', () => {
        walletConnector.connect().catch(error => {
            errorBannerText.textContent = error?.message || 'Wallet connection failed.';
            errorBanner.classList.remove('hidden');
        });
    });

    document.getElementById('refresh-balance-btn').addEventListener('click', () => {
        try { sessionStorage.removeItem('alphacity_gate_verified_at'); } catch (_) {}
        window.location.reload();
    });

    // Close error banner click event
    document.getElementById('error-banner-close').addEventListener('click', () => {
        errorBanner.classList.add('hidden');
    });

    function showGateError() {
        errorBannerText.textContent = 'Unable to check CITY balances. Check your connection and try again.';
        errorBanner.classList.remove('hidden');
    }

    window.addEventListener('alphacity-gate-error', showGateError);
    if (window.alphacityGate?.error || (urlParams.get('reason') === 'rpc_error' && !window.alphacityGate?.connected)) {
        showGateError();
    }
})();
