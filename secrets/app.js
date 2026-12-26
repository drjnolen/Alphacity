(() => {
    'use strict';
    const MIN_CITY_TOTAL = 5_000_000n * 10n ** 9n;
    const INSUFFICIENT_HOLDINGS_MESSAGE = 'Wallet verified, but holdings are below five million CITY.';

    let activeAddress = null;
    let walletConnector = null;
    let isBusy = false;
    let rpcRequestId = 0;

    const lockedState = document.getElementById('locked-state');
    const verifiedState = document.getElementById('verified-state');
    const connectWalletBtn = document.getElementById('connect-wallet-btn');
    const lockedMessage = document.getElementById('locked-message');
    const lockedDetail = document.getElementById('locked-detail');
    const verifyTrigger = document.getElementById('verify-trigger');
    const srStatus = document.getElementById('sr-status');
    const lockedCopy = 'Verify $CITY Holdings';
    const loadingCopy = 'Checking your $CITY holdings...';
    const disconnectedMessage = 'Connect your wallet to verify $CITY holdings and unlock the inner circle.';
    const disconnectedDetail = 'Access requires a verified balance of at least 5 million CITY across liquid and staked holdings.';
    const insufficientMessage = 'This wallet is connected, but it does not meet the 5 million CITY requirement yet.';
    const insufficientDetail = 'Liquid and staked CITY are both counted toward verification. Keep building your balance to unlock access.';

    function setSrStatus(message) {
        srStatus.textContent = message;
    }

    function updateWalletUi() {
        const connected = Boolean(activeAddress && isValidSuiAddress(activeAddress));
        const label = connected ? shortAddress(activeAddress) : 'Connect Wallet';
        connectWalletBtn.setAttribute('aria-label', connected ? `Connected wallet ${label}` : 'Connect wallet');
    }

    function setLockedContent(message = disconnectedMessage, detail = disconnectedDetail) {
        lockedMessage.textContent = message;
        lockedDetail.textContent = detail;
    }

    function setLoadingState(loading) {
        isBusy = loading;
        lockedState.classList.toggle('state--loading', loading);
        lockedState.setAttribute('aria-busy', loading ? 'true' : 'false');
        verifyTrigger.disabled = loading;
        verifyTrigger.textContent = loading ? loadingCopy : lockedCopy;
        connectWalletBtn.disabled = loading;
    }

    function showLockedState(message = disconnectedMessage, detail = disconnectedDetail) {
        setLockedContent(message, detail);
        verifiedState.hidden = true;
        lockedState.hidden = false;
        setLoadingState(false);
        updateWalletUi();
    }

    function showVerifiedState() {
        lockedState.hidden = true;
        verifiedState.hidden = false;
        setSrStatus('Access granted.');
        setLoadingState(false);
        updateWalletUi();
    }

    function isValidSuiAddress(value) {
        return /^0x[0-9a-fA-F]{40,64}$/.test((value || '').trim());
    }

    function shortAddress(value) {
        const address = String(value || '').trim();
        return address.length > 12 ? `${address.slice(0, 6)}...${address.slice(-4)}` : address || 'Select account';
    }

    async function verifyAccess() {
        if (isBusy) return;
        const request = ++rpcRequestId;
        const address = activeAddress;
        setLoadingState(true);
        setSrStatus('Checking CITY holdings.');

        try {
            if (!address) {
                // onChange starts a fresh verification after a successful connection.
                await walletConnector.connect();
                if (request === rpcRequestId) {
                    showLockedState();
                    setSrStatus('Wallet connection cancelled.');
                }
                return;
            }
            const { total } = await window.AlphaCitySui.getCityHoldings(address);
            if (request !== rpcRequestId) return;
            if (total >= MIN_CITY_TOTAL) {
                showVerifiedState();
            } else {
                showLockedState(insufficientMessage, insufficientDetail);
                setSrStatus(INSUFFICIENT_HOLDINGS_MESSAGE);
            }
        } catch (error) {
            if (request !== rpcRequestId) return;
            const message = 'Unable to verify CITY holdings. Please check your wallet connection and try again.';
            showLockedState(message);
            setSrStatus(message);
        }
    }

    function handleSharedWalletChange(session) {
        const next = isValidSuiAddress(session?.address) ? session.address : null;
        if (activeAddress === next) return;
        activeAddress = next;
        rpcRequestId++;
        showLockedState();
        setSrStatus('');
        if (next) verifyAccess();
    }

    verifyTrigger.addEventListener('click', verifyAccess);
    showLockedState();
    walletConnector = window.AlphaCityWalletConnector.create({
        button: connectWalletBtn,
        onChange: handleSharedWalletChange,
    });
})();
