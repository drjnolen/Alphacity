(function (root) {
    'use strict';

    const CANONICAL_KEY = 'alphacity_wallet';
    const SUI_CHAIN = 'sui:mainnet';
    const SLUSH_WEB_WALLET_ID = 'com.mystenlabs.suiwallet.web';
    const standardWallets = new Set();
    const registryListeners = new Set();
    let standardReady = false;
    let standardApi = null;
    let dialogCounter = 0;

    function track(eventName, properties) {
        try { root.AlphaCityTelemetry?.track(eventName, properties); } catch (_) {}
    }

    function normalizeName(value) {
        return String(value || '').toLowerCase().replace(/\s+/g, ' ').trim();
    }

    function canonicalWalletName(value) {
        const name = String(value || '').replace(/\s+/g, ' ').trim();
        return /^phantom\s*\(\s*sui\s*\)$/i.test(name) ? 'Phantom' : name;
    }

    function walletKey(value) {
        return normalizeName(canonicalWalletName(value));
    }

    function isSlushFamily(value) {
        const key = walletKey(value);
        return key.includes('slush') || key === 'sui wallet';
    }

    function matchesPreferredWallet(candidateName, preferredName) {
        const candidateKey = walletKey(candidateName);
        const preferredKey = walletKey(preferredName);
        if (!candidateKey || !preferredKey) return false;
        if (candidateKey === preferredKey) return true;
        return isSlushFamily(candidateKey) && isSlushFamily(preferredKey);
    }

    function telemetryWalletProvider(value) {
        const key = walletKey(value);
        for (const provider of ['slush', 'phantom', 'suiet', 'nightly', 'martian']) {
            if (key.includes(provider)) return provider;
        }
        if (key.includes('sui wallet')) return 'sui_wallet';
        return 'other';
    }

    function shortAddress(value) {
        const address = String(value || '');
        return address ? `${address.slice(0, 6)}...${address.slice(-4)}` : '';
    }

    function isMobileContext() {
        try {
            const ua = typeof navigator !== 'undefined' ? String(navigator.userAgent || '') : '';
            if (/android|iphone|ipad|ipod|mobile/i.test(ua)) return true;
            return Boolean(typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches);
        } catch (_) {
            return false;
        }
    }

    function isValidSuiAddress(value) {
        return typeof value === 'string' && /^0x[0-9a-f]{1,64}$/i.test(value.trim());
    }

    function slushDeepLinkUrl() {
        try {
            const href = typeof window !== 'undefined' ? String(window.location?.href || '') : '';
            if (!href) return '';
            const parsed = new URL(href);
            const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
            if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocal)) return '';
            return `https://my.slush.app/browse/${parsed.href}`;
        } catch (_) {
            return '';
        }
    }

    function accountAddresses(accounts) {
        return [...new Set((accounts || []).map((account) => (
            typeof account === 'string' ? account : account?.address
        )).filter(Boolean))];
    }

    function suiAccountAddresses(accounts) {
        return accountAddresses((accounts || []).filter((account) => (
            typeof account === 'string' || !account?.chains?.length || account.chains.includes(SUI_CHAIN)
        )));
    }

    function readSession() {
        try {
            const parsed = JSON.parse(localStorage.getItem(CANONICAL_KEY) || 'null');
            if (!parsed?.walletName || !isValidSuiAddress(parsed?.address)) return null;
            return { walletName: canonicalWalletName(parsed.walletName), address: parsed.address.trim() };
        } catch (_) {
            return null;
        }
    }

    function writeSession(walletName, address) {
        if (!walletName || !isValidSuiAddress(address)) return;
        const nextSession = { walletName: canonicalWalletName(walletName), address: address.trim() };
        try { localStorage.setItem(CANONICAL_KEY, JSON.stringify(nextSession)); } catch (_) {}
        try { window.dispatchEvent(new CustomEvent('alphacity-wallet-change', { detail: nextSession })); } catch (_) {}
    }

    function clearSession() {
        try { localStorage.removeItem(CANONICAL_KEY); } catch (_) {}
        try { window.dispatchEvent(new CustomEvent('alphacity-wallet-change', { detail: null })); } catch (_) {}
    }

    function notifyRegistryListeners() {
        registryListeners.forEach((listener) => {
            try { listener(); } catch (_) {}
        });
    }

    function pingWalletStandard() {
        if (!standardApi || typeof window === 'undefined') return;
        try {
            window.dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: standardApi }));
        } catch (_) {}
    }

    function setupWalletStandard() {
        if (standardReady || typeof window === 'undefined') return;
        standardReady = true;
        const register = (...wallets) => {
            wallets.filter(Boolean).forEach((wallet) => standardWallets.add(wallet));
            notifyRegistryListeners();
            return () => wallets.forEach((wallet) => {
                standardWallets.delete(wallet);
                notifyRegistryListeners();
            });
        };
        standardApi = Object.freeze({ register });
        window.addEventListener('wallet-standard:register-wallet', (event) => {
            try { event.detail(standardApi); } catch (_) {}
        });
        pingWalletStandard();
    }

    function legacyAdapter(provider, name, options = {}) {
        let selectedAddress = null;
        const supportsAccountSwitch = options.supportsAccountSwitch !== false;
        const forceFreshConnect = options.forceFreshConnect === true;
        return {
            name: canonicalWalletName(name),
            source: 'legacy',
            isWebWallet: false,
            priority: 2,
            supportsAccountSwitch,
            supportsPersonalMessage: Boolean(provider.signPersonalMessage || provider.signMessage),
            forceFreshConnect,
            getConnection() {
                return selectedAddress ? {
                    wallet: provider,
                    account: selectedAddress,
                    address: selectedAddress,
                    walletName: canonicalWalletName(name),
                    source: 'legacy',
                    isWebWallet: false,
                } : null;
            },
            async connect({ silent, preferredAddress, forceFresh = false } = {}) {
                selectedAddress = preferredAddress || selectedAddress;
                let result = null;
                if (!silent && forceFresh && forceFreshConnect) {
                    try { if (provider.disconnect) await provider.disconnect(); } catch (_) {}
                    try { if (provider.requestPermissions) await provider.requestPermissions(); } catch (_) {}
                }
                if (provider.connect) {
                    result = await provider.connect(selectedAddress ? {
                        onlyIfTrusted: Boolean(silent),
                        account: selectedAddress,
                    } : { onlyIfTrusted: Boolean(silent) });
                } else if (!silent && provider.requestPermissions) {
                    await provider.requestPermissions();
                }
                const addresses = accountAddresses(
                    result?.accounts || provider.accounts || (provider.getAccounts ? await provider.getAccounts() : []),
                );
                selectedAddress = result?.address || provider.account?.address || (
                    selectedAddress && addresses.includes(selectedAddress) ? selectedAddress : addresses[0]
                );
                if (!selectedAddress && provider.requestAccount && !silent) {
                    const account = await provider.requestAccount();
                    selectedAddress = typeof account === 'string' ? account : account?.address;
                }
                if (!selectedAddress) throw new Error(`${name} did not return a Sui account.`);
                return selectedAddress;
            },
            async getAccounts() {
                if (provider.getAccounts) {
                    const addresses = accountAddresses(await provider.getAccounts());
                    if (addresses.length) return addresses;
                }
                const addresses = accountAddresses(provider.accounts || []);
                return addresses.length ? addresses : (selectedAddress ? [selectedAddress] : []);
            },
            async selectAccount(address) {
                if (!supportsAccountSwitch) throw new Error(`${name} requires account switching inside the wallet.`);
                selectedAddress = address;
                if (provider.switchAccount) await provider.switchAccount(address);
                else if (provider.selectAccount) await provider.selectAccount(address);
                else if (provider.connect) {
                    try { await provider.connect({ account: address, onlyIfTrusted: false }); } catch (_) {}
                }
            },
            async signAndExecuteTransaction(transaction) {
                if (provider.signAndExecuteTransaction) {
                    return provider.signAndExecuteTransaction({ transaction });
                }
                if (provider.signTransaction && root.AlphaCitySui?.executeSignedTransaction) {
                    const signed = await provider.signTransaction({ transaction });
                    return root.AlphaCitySui.executeSignedTransaction({
                        bytes: signed.bytes,
                        signature: signed.signature,
                    });
                }
                if (provider.signAndExecuteTransactionBlock) {
                    return provider.signAndExecuteTransactionBlock({
                        transactionBlock: transaction,
                        options: { showEffects: true, showEvents: true, showObjectChanges: true },
                    });
                }
                throw new Error(`${name} cannot sign Sui transactions.`);
            },
            async signPersonalMessage(message) {
                const input = {
                    message,
                    account: selectedAddress,
                    address: selectedAddress,
                };
                if (provider.signPersonalMessage) return provider.signPersonalMessage(input);
                if (provider.signMessage) return provider.signMessage(input);
                throw new Error(`${name} cannot sign Sui personal messages.`);
            },
            subscribe(callback) {
                if (typeof provider.on !== 'function') return () => {};
                const disposers = [];
                const handleChange = (payload) => {
                    const values = payload?.accounts || (payload?.account ? [payload.account] : payload);
                    callback(accountAddresses(Array.isArray(values) ? values : [values]));
                };
                ['accountsChanged', 'accountChanged'].forEach((eventName) => {
                    try {
                        const returned = provider.on(eventName, handleChange);
                        if (typeof returned === 'function') disposers.push(returned);
                        else if (typeof provider.off === 'function') disposers.push(() => provider.off(eventName, handleChange));
                        else if (typeof provider.removeListener === 'function') disposers.push(() => provider.removeListener(eventName, handleChange));
                    } catch (_) {}
                });
                return () => disposers.forEach((dispose) => { try { dispose(); } catch (_) {} });
            },
            async disconnect() {
                if (provider.disconnect) await provider.disconnect();
                selectedAddress = null;
            },
        };
    }

    function standardAdapter(wallet) {
        const connectFeature = wallet.features?.['standard:connect'];
        const disconnectFeature = wallet.features?.['standard:disconnect'];
        const modernSignFeature = wallet.features?.['sui:signAndExecuteTransaction'];
        const modernSignOnlyFeature = wallet.features?.['sui:signTransaction'];
        const legacySignFeature = wallet.features?.['sui:signAndExecuteTransactionBlock'];
        const legacySignOnlyFeature = wallet.features?.['sui:signTransactionBlock'];
        const reportEffectsFeature = wallet.features?.['sui:reportTransactionEffects'];
        const personalMessageFeature = wallet.features?.['sui:signPersonalMessage'];
        const legacyMessageFeature = wallet.features?.['sui:signMessage'];
        const name = canonicalWalletName(wallet.name);
        const isWebWallet = wallet.id === SLUSH_WEB_WALLET_ID;
        const forceFreshConnect = walletKey(name).includes('slush');
        let connectedAccounts = [];
        let selectedAccount = null;

        function eligibleAccounts(candidates) {
            return (candidates || []).filter((account) => (
                account?.address && (!account?.chains?.length || account.chains.includes(SUI_CHAIN))
            ));
        }

        function resolveAccount(preferredAddress) {
            const available = eligibleAccounts([...connectedAccounts, ...(wallet.accounts || [])]);
            return available.find((account) => account.address === preferredAddress)
                || available.find((account) => account.address === selectedAccount?.address)
                || available[0]
                || null;
        }

        return {
            name,
            source: 'standard',
            isWebWallet,
            priority: isWebWallet ? 1 : 3,
            supportsAccountSwitch: true,
            supportsPersonalMessage: Boolean(
                personalMessageFeature?.signPersonalMessage || legacyMessageFeature?.signMessage
            ),
            forceFreshConnect,
            getConnection() {
                const account = resolveAccount(selectedAccount?.address);
                return account ? {
                    wallet,
                    account,
                    address: account.address,
                    walletName: name,
                    source: 'standard',
                    isWebWallet,
                } : null;
            },
            async connect({ silent, preferredAddress, forceFresh = false } = {}) {
                // Per Sui Wallet Standard persistent authorization, wallets
                // auto-populate wallet.accounts on load; check them first on
                // silent reconnect instead of relying solely on deprecated { silent: true }.
                if (silent) {
                    const existing = eligibleAccounts(wallet.accounts || []);
                    if (existing.length) {
                        connectedAccounts = existing;
                        selectedAccount = existing.find((account) => account.address === preferredAddress) || existing[0];
                        return selectedAccount.address;
                    }
                    const result = await connectFeature.connect({ silent: true });
                    connectedAccounts = result?.accounts || wallet.accounts || [];
                    const availableAccounts = eligibleAccounts([...connectedAccounts, ...(wallet.accounts || [])]);
                    selectedAccount = availableAccounts.find((account) => account.address === preferredAddress)
                        || availableAccounts[0];
                    if (!selectedAccount?.address) throw new Error(`${name} returned no Sui account.`);
                    return selectedAccount.address;
                }

                // Only disconnect first when explicitly switching accounts so initial
                // manual connects preserve user activation (for Slush web popups) and
                // avoid disconnect-then-connect races in Slush extension / mobile WebViews.
                if (!silent && forceFresh && forceFreshConnect && disconnectFeature?.disconnect) {
                    try { await disconnectFeature.disconnect(); } catch (_) {}
                }

                let result;
                try {
                    result = await connectFeature.connect();
                } catch (error) {
                    if (error instanceof TypeError) {
                        result = await connectFeature.connect({});
                    } else {
                        throw error;
                    }
                }
                connectedAccounts = result?.accounts || wallet.accounts || [];
                const availableAccounts = eligibleAccounts([...connectedAccounts, ...(wallet.accounts || [])]);
                selectedAccount = availableAccounts.find((account) => account.address === preferredAddress)
                    || availableAccounts[0];
                if (!selectedAccount?.address) throw new Error(`${name} returned no Sui account.`);
                return selectedAccount.address;
            },
            async getAccounts() {
                return suiAccountAddresses([...connectedAccounts, ...(wallet.accounts || [])]);
            },
            async selectAccount(address) {
                selectedAccount = eligibleAccounts([...connectedAccounts, ...(wallet.accounts || [])])
                    .find((account) => account.address === address) || selectedAccount;
            },
            async signAndExecuteTransaction(transaction) {
                const account = resolveAccount(selectedAccount?.address);
                if (!account) throw new Error(`${name} returned no Sui account.`);
                if (modernSignFeature?.signAndExecuteTransaction) {
                    return modernSignFeature.signAndExecuteTransaction({ transaction, account, chain: SUI_CHAIN });
                }
                if (modernSignOnlyFeature?.signTransaction && root.AlphaCitySui?.executeSignedTransaction) {
                    const signed = await modernSignOnlyFeature.signTransaction({ transaction, account, chain: SUI_CHAIN });
                    const executed = await root.AlphaCitySui.executeSignedTransaction({
                        bytes: signed.bytes,
                        signature: signed.signature,
                    });
                    if (executed?.effectsBcs && typeof reportEffectsFeature?.reportTransactionEffects === 'function') {
                        try {
                            await reportEffectsFeature.reportTransactionEffects({
                                effects: executed.effectsBcs,
                                account,
                                chain: SUI_CHAIN,
                            });
                        } catch (_) {}
                    }
                    return executed;
                }
                if (legacySignFeature?.signAndExecuteTransactionBlock) {
                    return legacySignFeature.signAndExecuteTransactionBlock({
                        transactionBlock: transaction,
                        account,
                        chain: SUI_CHAIN,
                        options: { showEffects: true, showEvents: true, showObjectChanges: true },
                    });
                }
                if (legacySignOnlyFeature?.signTransactionBlock && root.AlphaCitySui?.executeSignedTransaction) {
                    const signed = await legacySignOnlyFeature.signTransactionBlock({
                        transactionBlock: transaction,
                        account,
                        chain: SUI_CHAIN,
                    });
                    return root.AlphaCitySui.executeSignedTransaction({
                        bytes: signed.transactionBlockBytes || signed.bytes,
                        signature: signed.signature,
                    });
                }
                throw new Error(`${name} cannot sign Sui transactions.`);
            },
            async signPersonalMessage(message) {
                const account = resolveAccount(selectedAccount?.address);
                if (!account) throw new Error(`${name} returned no Sui account.`);
                if (personalMessageFeature?.signPersonalMessage) {
                    return personalMessageFeature.signPersonalMessage({ message, account });
                }
                if (legacyMessageFeature?.signMessage) {
                    return legacyMessageFeature.signMessage({ message, account });
                }
                throw new Error(`${name} cannot sign Sui personal messages.`);
            },
            subscribe(callback) {
                const eventsFeature = wallet.features?.['standard:events'];
                if (typeof eventsFeature?.on !== 'function') return () => {};
                const unsubscribe = eventsFeature.on('change', (properties = {}) => {
                    const { accounts, chains, features } = properties || {};
                    if (!Array.isArray(accounts)) {
                        if (wallet.accounts?.length) connectedAccounts = wallet.accounts;
                        return;
                    }
                    if (!accounts.length && (chains?.length || features) && wallet.accounts?.length) {
                        return;
                    }
                    connectedAccounts = accounts;
                    const availableAccounts = eligibleAccounts(connectedAccounts);
                    selectedAccount = availableAccounts.find((account) => account.address === selectedAccount?.address)
                        || availableAccounts[0]
                        || null;
                    callback(suiAccountAddresses(connectedAccounts));
                });
                return typeof unsubscribe === 'function' ? unsubscribe : () => {};
            },
            async disconnect() {
                if (disconnectFeature?.disconnect) await disconnectFeature.disconnect();
                connectedAccounts = [];
                selectedAccount = null;
            },
        };
    }

    function dedupeWalletKey(value) {
        return isSlushFamily(value) ? 'slush' : walletKey(value);
    }

    function discoverWallets() {
        setupWalletStandard();
        const adapters = [];
        const positions = new Map();
        const add = (adapter) => {
            const key = dedupeWalletKey(adapter.name);
            const index = positions.get(key);
            if (index == null) {
                positions.set(key, adapters.length);
                adapters.push(adapter);
                return;
            }
            if ((adapter.priority || 0) > (adapters[index].priority || 0)) {
                adapters[index] = adapter;
            }
        };

        if (root.suiet) add(legacyAdapter(root.suiet, 'Suiet'));
        if (root.slush?.sui) add(legacyAdapter(root.slush.sui, 'Slush', {
            supportsAccountSwitch: false,
            forceFreshConnect: true,
        }));
        if (root.suiWallet) add(legacyAdapter(root.suiWallet, 'Sui Wallet', {
            supportsAccountSwitch: false,
            forceFreshConnect: true,
        }));
        if (root.phantom?.sui) add(legacyAdapter(root.phantom.sui, 'Phantom'));
        if (root.nightly?.sui || root.nightly) {
            add(legacyAdapter(root.nightly?.sui || root.nightly, 'Nightly'));
        }
        if (root.martian?.sui || root.martian) {
            add(legacyAdapter(root.martian?.sui || root.martian, 'Martian'));
        }
        standardWallets.forEach((wallet) => {
            const canConnect = Boolean(wallet.features?.['standard:connect']);
            const chains = wallet.chains || [];
            if (canConnect && (!chains.length || chains.includes(SUI_CHAIN))) add(standardAdapter(wallet));
        });
        return adapters;
    }

    function createElement(tag, className, text) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (text != null) element.textContent = text;
        return element;
    }

    function ensureStyles() {
        if (document.documentElement?.dataset.walletConnectorStyles === 'external') return;
        if (document.getElementById('ac-wallet-styles')) return;
        const style = document.createElement('style');
        style.id = 'ac-wallet-styles';
        style.textContent = `
            .ac-wallet-overlay{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:1rem;background:rgba(0,0,0,.72);backdrop-filter:blur(4px)}
            .ac-wallet-dialog{width:100%;max-width:28rem;border:1px solid #374151;border-radius:1rem;background:#1f2937;padding:1.25rem;box-shadow:0 24px 70px rgba(0,0,0,.45);font-family:Inter,ui-sans-serif,system-ui,sans-serif}
            .ac-wallet-dialog-title{margin:0;color:#fff;font-size:1.125rem;font-weight:700}
            .ac-wallet-dialog-copy{margin:.25rem 0 1rem;color:#9ca3af;font-size:.875rem;line-height:1.5}
            .ac-wallet-choice-list{display:grid;gap:.5rem}
            .ac-wallet-choice,.ac-wallet-cancel{width:100%;border:1px solid #4b5563;border-radius:.65rem;background:transparent;padding:.75rem 1rem;color:#fff;text-align:left;transition:border-color .18s,background .18s,color .18s;display:flex;align-items:center;justify-content:space-between;gap:.5rem;text-decoration:none;box-sizing:border-box}
            .ac-wallet-choice:hover,.ac-wallet-choice:focus-visible{border-color:#3b82f6;background:rgba(59,130,246,.08)}
            .ac-wallet-choice-meta{color:#9ca3af;font-size:.75rem;font-weight:500}
            .ac-wallet-cancel{margin-top:1rem;color:#9ca3af;justify-content:center;text-align:center}
            .ac-wallet-cancel:hover,.ac-wallet-cancel:focus-visible{border-color:#6b7280;color:#fff}
            .ac-wallet-choice:focus-visible,.ac-wallet-cancel:focus-visible{outline:2px solid #60a5fa;outline-offset:2px}
            .ac-wallet-dot{width:.5rem;height:.5rem;flex:0 0 auto;border-radius:999px;background:#22c55e}
            @media (prefers-reduced-motion:reduce){.ac-wallet-choice,.ac-wallet-cancel{transition:none}}
        `;
        document.head.append(style);
    }

    function walletIcon() {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'h-5 w-5');
        svg.setAttribute('viewBox', '0 0 20 20');
        svg.setAttribute('fill', 'currentColor');
        svg.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('fill-rule', 'evenodd');
        path.setAttribute('clip-rule', 'evenodd');
        path.setAttribute('d', 'M18 8a6 6 0 01-7.743 5.743L10 14l-1 1-1 1H6v2H2v-4l4.257-4.257A6 6 0 1118 8zm-6-4a1 1 0 100 2 2 2 0 010-2z');
        svg.append(path);
        return svg;
    }

    function choose({ title, description, options, cancelLabel = 'Cancel' }) {
        return new Promise((resolve) => {
            ensureStyles();
            const previousFocus = document.activeElement;
            const overlay = createElement('div', 'ac-wallet-overlay');
            const card = createElement('section', 'ac-wallet-dialog');
            dialogCounter += 1;
            const dialogId = `ac-wallet-dialog-${dialogCounter}`;
            const descriptionId = `${dialogId}-description`;
            card.setAttribute('role', 'dialog');
            card.setAttribute('aria-modal', 'true');
            card.setAttribute('aria-labelledby', dialogId);
            card.setAttribute('aria-describedby', descriptionId);
            const heading = createElement('h2', 'ac-wallet-dialog-title', title);
            heading.id = dialogId;
            const copy = createElement('p', 'ac-wallet-dialog-copy', description);
            copy.id = descriptionId;
            card.append(heading, copy);
            const list = createElement('div', 'ac-wallet-choice-list');
            let background = [];
            const finish = (value) => {
                background.forEach(({ element, inert, ariaHidden }) => {
                    element.inert = inert;
                    if (ariaHidden == null) element.removeAttribute('aria-hidden');
                    else element.setAttribute('aria-hidden', ariaHidden);
                });
                overlay.remove();
                if (previousFocus instanceof HTMLElement) previousFocus.focus();
                resolve(value || null);
            };
            options.forEach((option) => {
                if (option.href) {
                    const link = createElement('a', 'ac-wallet-choice');
                    link.href = option.href;
                    link.rel = 'noopener noreferrer';
                    if (option.newTab) link.target = '_blank';
                    link.append(createElement('span', '', option.label));
                    if (option.meta) link.append(createElement('span', 'ac-wallet-choice-meta', option.meta));
                    link.addEventListener('click', () => finish(null));
                    list.append(link);
                    return;
                }
                const button = createElement('button', 'ac-wallet-choice');
                button.type = 'button';
                button.append(createElement('span', '', option.label));
                if (option.meta) button.append(createElement('span', 'ac-wallet-choice-meta', option.meta));
                button.addEventListener('click', () => finish(option.value));
                list.append(button);
            });
            const cancel = createElement('button', 'ac-wallet-cancel', cancelLabel);
            cancel.type = 'button';
            cancel.addEventListener('click', () => finish(null));
            card.append(list, cancel);
            overlay.append(card);
            overlay.addEventListener('click', (event) => { if (event.target === overlay) finish(null); });
            overlay.addEventListener('keydown', (event) => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    finish(null);
                    return;
                }
                if (event.key !== 'Tab') return;
                const focusable = [...card.querySelectorAll('button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])')];
                if (!focusable.length) return;
                const first = focusable[0];
                const last = focusable[focusable.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                }
            });
            document.body.append(overlay);
            background = [...document.body.children]
                .filter((element) => element !== overlay)
                .map((element) => ({ element, inert: element.inert, ariaHidden: element.getAttribute('aria-hidden') }));
            background.forEach(({ element }) => {
                element.inert = true;
                element.setAttribute('aria-hidden', 'true');
            });
            card.querySelector('button, a[href]')?.focus();
        });
    }

    function createConnector(options = {}) {
        ensureStyles();
        const button = typeof options.button === 'string' ? document.querySelector(options.button) : options.button;
        if (!button) throw new Error('Wallet connector button was not found.');
        const onChange = typeof options.onChange === 'function' ? options.onChange : () => {};
        const persistSession = options.persistSession !== false;
        const autoReconnect = options.autoReconnect !== false && persistSession;
        const alwaysPrompt = options.alwaysPrompt === true;
        const requirePersonalMessage = options.requirePersonalMessage === true;
        const connectLabel = String(options.connectLabel || 'Connect Wallet');
        let adapter = null;
        let address = '';
        let walletName = '';
        let busy = false;
        let unsubscribe = null;
        let reconnectSession = null;
        let reconnectTimer = null;
        let reconnectAttempt = 0;
        let destroyed = false;
        let accountSwitchInProgress = false;

        function session() {
            return address && walletName ? { walletName, address } : null;
        }

        function getConnection() {
            if (!adapter || !address) return null;
            if (typeof adapter.getConnection === 'function') {
                const active = adapter.getConnection();
                if (active) return active;
            }
            return {
                wallet: null,
                account: address,
                address,
                walletName,
                source: adapter.source || 'unknown',
                isWebWallet: Boolean(adapter.isWebWallet),
            };
        }

        function render() {
            button.replaceChildren();
            if (address) {
                button.classList.remove('bg-brand-primary');
                button.classList.remove('bg-green-600', 'hover:bg-green-500');
                button.classList.add('bg-dark-card', 'border', 'border-gray-700');
                button.append(createElement('span', 'ac-wallet-dot'));
                button.append(createElement('span', '', shortAddress(address)));
                button.setAttribute('aria-label', `Wallet options for ${address}`);
            } else {
                button.classList.add('bg-brand-primary');
                button.classList.remove('bg-dark-card', 'border', 'border-gray-700', 'bg-green-600', 'hover:bg-green-500');
                button.append(walletIcon());
                button.append(createElement('span', '', busy ? 'Connecting...' : connectLabel));
                button.setAttribute('aria-label', busy ? 'Connecting wallet' : connectLabel);
            }
            button.disabled = busy;
        }

        function update(nextAdapter, nextAddress, notify = true, persist = true) {
            const adapterChanged = adapter !== (nextAdapter || null);
            if (adapterChanged && unsubscribe) {
                try { unsubscribe(); } catch (_) {}
                unsubscribe = null;
            }
            adapter = nextAdapter || null;
            address = nextAddress || '';
            walletName = adapter?.name || '';
            if (adapterChanged && adapter?.subscribe) {
                try { unsubscribe = adapter.subscribe(handleAccountsChanged); } catch (_) { unsubscribe = null; }
            }
            if (persistSession && persist) {
                if (address && walletName) writeSession(walletName, address);
                else clearSession();
            }
            render();
            if (notify) onChange(session());
        }

        function handleAccountsChanged(accounts) {
            if (!adapter || busy || accountSwitchInProgress) return;
            const addresses = accountAddresses(accounts).filter(isValidSuiAddress);
            if (!addresses.length) {
                update(null, '');
                return;
            }
            const nextAddress = addresses.includes(address) ? address : addresses[0];
            if (nextAddress !== address) update(adapter, nextAddress);
        }

        async function selectProvider(preferredName, automatic = false) {
            let wallets = discoverWallets();
            if (requirePersonalMessage) {
                wallets = wallets.filter((wallet) => wallet.supportsPersonalMessage);
            }
            if (!wallets.length) {
                pingWalletStandard();
                await new Promise((resolve) => setTimeout(resolve, 600));
                wallets = discoverWallets();
                if (requirePersonalMessage) {
                    wallets = wallets.filter((wallet) => wallet.supportsPersonalMessage);
                }
            }
            if (!wallets.length) {
                throw new Error('No Sui wallet detected. Install the Slush browser extension, open this page inside the Slush mobile app, or use a Wallet Standard compatible Sui wallet.');
            }
            const preferred = wallets.find((wallet) => matchesPreferredWallet(wallet.name, preferredName));
            if (preferred) return preferred;
            if (automatic && preferredName) throw new Error(`${preferredName} is not available for automatic reconnection.`);
            const deepLink = isMobileContext() ? slushDeepLinkUrl() : '';
            const hasNativeWallet = wallets.some((wallet) => !wallet.isWebWallet);
            const showMobileSlushLink = Boolean(deepLink && !hasNativeWallet);
            if (wallets.length === 1 && !alwaysPrompt && !showMobileSlushLink) return wallets[0];
            const choiceOptions = wallets.map((wallet) => ({
                label: wallet.name,
                meta: wallet.isWebWallet ? 'Web App' : '',
                value: wallet,
            }));
            if (showMobileSlushLink) {
                choiceOptions.push({
                    label: 'Open in Slush App',
                    meta: 'Mobile App',
                    href: deepLink,
                });
            }
            return choose({
                title: 'Select Wallet',
                description: showMobileSlushLink
                    ? 'Connect with Slush Web App here, or open this page inside the Slush mobile app.'
                    : 'Choose which wallet to connect.',
                options: choiceOptions,
            });
        }

        async function connect({ automatic = false, preferredSession = null, switchingFrom = null } = {}) {
            if (busy) return session();
            busy = true;
            render();
            try {
                if (!automatic) track('wallet_connect', { status: 'started' });
                const nextAdapter = await selectProvider(preferredSession?.walletName, automatic);
                if (!nextAdapter) return session();
                const sameProviderSwitch = Boolean(
                    switchingFrom && walletKey(switchingFrom.name) === walletKey(nextAdapter.name)
                );
                const nextAddress = await nextAdapter.connect({
                    silent: automatic,
                    preferredAddress: preferredSession?.address,
                    forceFresh: sameProviderSwitch,
                });
                const accounts = await nextAdapter.getAccounts();
                let chosenAddress = nextAddress;
                if (!automatic && accounts.length > 1) {
                    chosenAddress = await choose({
                        title: 'Choose Account',
                        description: `Select the account to connect from ${nextAdapter.name}.`,
                        options: accounts.map((account) => ({
                            label: account === nextAddress ? `${shortAddress(account)} (Current)` : shortAddress(account),
                            value: account,
                        })),
                    }) || nextAddress;
                    await nextAdapter.selectAccount(chosenAddress);
                }
                if (destroyed || (automatic && preferredSession !== reconnectSession)) return session();
                if (!isValidSuiAddress(chosenAddress)) throw new Error('Wallet returned an invalid Sui address.');
                update(nextAdapter, chosenAddress);
                const switchedProvider = switchingFrom &&
                    walletKey(switchingFrom.name) !== walletKey(nextAdapter.name);
                if (switchedProvider && switchingFrom?.disconnect) {
                    try { await switchingFrom.disconnect(); } catch (_) {}
                }
                track('wallet_connect', {
                    status: automatic ? 'reconnected' : 'connected',
                    provider: telemetryWalletProvider(nextAdapter.name),
                });
                return session();
            } catch (error) {
                if (!automatic) {
                    track('wallet_connect', {
                        status: 'error',
                        provider: telemetryWalletProvider(preferredSession?.walletName),
                    });
                    root.AlphaCityTelemetry?.error('wallet_connect', error);
                }
                throw error;
            } finally {
                busy = false;
                render();
                // A new cross-tab session may have arrived while the previous
                // provider was still resolving. Resume only that new request.
                if (!destroyed && !address && reconnectSession && reconnectSession !== preferredSession && !reconnectTimer) {
                    scheduleReconnect(reconnectSession);
                }
            }
        }

        async function disconnect() {
            const disconnectedProvider = walletName;
            try { if (adapter?.disconnect) await adapter.disconnect(); } catch (_) {}
            update(null, '');
            track('wallet_connect', {
                status: 'disconnected',
                provider: telemetryWalletProvider(disconnectedProvider),
            });
        }

        async function switchAccount() {
            if (!adapter || adapter.supportsAccountSwitch === false) {
                await choose({
                    title: 'Switch Account in Wallet',
                    description: 'Switch the active account inside your wallet, then use Switch Wallet Provider to reconnect.',
                    options: [],
                    cancelLabel: 'OK',
                });
                return;
            }
            const currentAdapter = adapter;
            const accounts = await currentAdapter.getAccounts();
            let availableAccounts = accounts;
            if (availableAccounts.length <= 1 && currentAdapter.connect) {
                const previousAddress = address;
                let reconnectedAddress = '';
                accountSwitchInProgress = true;
                try {
                    reconnectedAddress = await currentAdapter.connect({ silent: false, forceFresh: true });
                    availableAccounts = await currentAdapter.getAccounts();
                } finally {
                    accountSwitchInProgress = false;
                }
                if (reconnectedAddress && reconnectedAddress !== previousAddress) {
                    update(currentAdapter, reconnectedAddress);
                    return;
                }
                if (currentAdapter.forceFreshConnect) {
                    if (reconnectedAddress) update(currentAdapter, reconnectedAddress);
                    return;
                }
            }
            if (availableAccounts.length <= 1) {
                await choose({
                    title: 'No Alternate Accounts',
                    description: 'Add or enable another account inside your wallet, then try again.',
                    options: [],
                    cancelLabel: 'OK',
                });
                return;
            }
            const nextAddress = await choose({
                title: 'Switch Account',
                description: `Select an account from ${adapter.name}.`,
                options: availableAccounts.map((account) => ({
                    label: account === address ? `${shortAddress(account)} (Current)` : shortAddress(account),
                    value: account,
                })),
            });
            if (!nextAddress || nextAddress === address) return;
            await currentAdapter.selectAccount(nextAddress);
            update(currentAdapter, nextAddress);
        }

        async function walletOptions() {
            const choices = [];
            if (adapter && adapter.supportsAccountSwitch !== false) choices.push({ label: 'Switch Account', value: 'account' });
            choices.push({ label: 'Switch Wallet Provider', value: 'provider' });
            choices.push({ label: 'Disconnect', value: 'disconnect' });
            const action = await choose({
                title: 'Wallet Options',
                description: `${shortAddress(address)} connected via ${walletName || 'wallet'}.`,
                options: choices,
            });
            if (action === 'account') await switchAccount();
            if (action === 'provider') {
                await connect({ switchingFrom: adapter });
            }
            if (action === 'disconnect') await disconnect();
        }

        async function signAndExecuteTransaction(transaction) {
            if (!adapter || !address) throw new Error('Connect a wallet first.');
            if (typeof adapter.signAndExecuteTransaction !== 'function') {
                throw new Error(`${walletName || 'This wallet'} cannot sign Sui transactions.`);
            }
            track('transaction_sign', { status: 'requested' });
            try {
                const result = await adapter.signAndExecuteTransaction(transaction);
                const receipt = root.AlphaCitySui?.getTransactionReceipt?.(result);
                if (receipt?.status === 'failure') {
                    throw Object.assign(new Error(receipt.error || 'The transaction failed on chain.'), { receipt });
                }
                track('transaction_sign', { status: 'succeeded' });
                return result;
            } catch (error) {
                track('transaction_sign', { status: 'error' });
                root.AlphaCityTelemetry?.error('transaction_sign', error);
                throw error;
            }
        }

        async function signPersonalMessage(message) {
            if (!adapter || !address) throw new Error('Connect a wallet first.');
            if (typeof adapter.signPersonalMessage !== 'function') {
                throw new Error(`${walletName || 'This wallet'} cannot sign Sui personal messages.`);
            }
            return adapter.signPersonalMessage(message);
        }

        function clearReconnectTimer() {
            if (reconnectTimer) clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }

        function scheduleReconnect(nextSession, reset = false) {
            if (!nextSession?.walletName || !nextSession?.address || destroyed) return;
            if (reset || !reconnectSession ||
                walletKey(reconnectSession.walletName) !== walletKey(nextSession.walletName) ||
                reconnectSession.address !== nextSession.address) {
                reconnectAttempt = 0;
            }
            reconnectSession = {
                walletName: canonicalWalletName(nextSession.walletName),
                address: nextSession.address,
            };
            clearReconnectTimer();
            const delays = [0, 600, 1500, 3500, 7000];
            const delay = delays[Math.min(reconnectAttempt, delays.length - 1)];
            reconnectTimer = setTimeout(async () => {
                reconnectTimer = null;
                if (destroyed || address || busy || !reconnectSession) return;
                const pending = reconnectSession;
                try {
                    await connect({ automatic: true, preferredSession: pending });
                    if (pending !== reconnectSession) return;
                    reconnectSession = null;
                    reconnectAttempt = 0;
                } catch (_) {
                    if (pending !== reconnectSession) return;
                    reconnectAttempt += 1;
                    if (reconnectAttempt < delays.length) scheduleReconnect(reconnectSession);
                }
            }, delay);
        }

        function handleExternalSession(nextSession) {
            if (!nextSession) {
                clearReconnectTimer();
                reconnectSession = null;
                if (address || adapter) update(null, '', true, false);
                return;
            }
            if (matchesPreferredWallet(walletName, nextSession.walletName) && nextSession.address === address) return;
            if (address || adapter) update(null, '', true, false);
            scheduleReconnect(nextSession, true);
        }

        function handleStorage(event) {
            if (event.key !== CANONICAL_KEY && event.key !== null) return;
            let nextSession = null;
            try {
                const parsed = JSON.parse(event.newValue || 'null');
                if (parsed?.walletName && isValidSuiAddress(parsed?.address)) {
                    nextSession = {
                        walletName: canonicalWalletName(parsed.walletName),
                        address: parsed.address.trim(),
                    };
                }
            } catch (_) {}
            handleExternalSession(nextSession);
        }

        function handleSessionEvent(event) {
            handleExternalSession(event.detail || null);
        }

        function handleButtonClick() {
            track('wallet_dialog', { action: address ? 'options' : 'connect' });
            const action = address ? walletOptions() : connect();
            action.catch((error) => {
                console.error('[wallet-connector]', error);
                const deepLink = slushDeepLinkUrl();
                const errorOptions = deepLink ? [{
                    label: 'Open in Slush App',
                    meta: 'my.slush.app',
                    href: deepLink,
                    newTab: !isMobileContext(),
                }] : [];
                choose({
                    title: 'Wallet Connection Failed',
                    description: error.message || 'The wallet could not be connected.',
                    options: errorOptions,
                    cancelLabel: 'OK',
                });
            });
        }
        button.addEventListener('click', handleButtonClick);

        if (autoReconnect) {
            window.addEventListener('storage', handleStorage);
            window.addEventListener('alphacity-wallet-change', handleSessionEvent);
        }
        const handleRegistryChange = () => {
            if (!address && reconnectSession) scheduleReconnect(reconnectSession);
        };
        if (autoReconnect) registryListeners.add(handleRegistryChange);

        const persisted = autoReconnect ? readSession() : null;
        if (persisted) {
            render();
            onChange(null);
            scheduleReconnect(persisted, true);
        } else {
            render();
            onChange(null);
        }

        return Object.freeze({
            connect,
            disconnect,
            switchAccount,
            walletOptions,
            signAndExecuteTransaction,
            signPersonalMessage,
            getSession: session,
            getConnection,
            destroy() {
                destroyed = true;
                button.removeEventListener?.('click', handleButtonClick);
                clearReconnectTimer();
                if (autoReconnect) {
                    window.removeEventListener('storage', handleStorage);
                    window.removeEventListener('alphacity-wallet-change', handleSessionEvent);
                    registryListeners.delete(handleRegistryChange);
                }
                if (unsubscribe) {
                    try { unsubscribe(); } catch (_) {}
                    unsubscribe = null;
                }
            },
        });
    }

    setupWalletStandard();

    root.AlphaCityWalletConnector = Object.freeze({
        create: createConnector,
        shortAddress,
        canonicalWalletName,
        slushDeepLinkUrl,
    });
})(typeof window !== 'undefined' ? window : globalThis);
