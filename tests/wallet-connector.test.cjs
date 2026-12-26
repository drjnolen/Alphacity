'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.resolve(__dirname, '..', 'shared', 'wallet-connector.js'), 'utf8');

test('shared wallet connector exposes provider, account, and disconnect options', () => {
    assert.match(source, /Switch Account/);
    assert.match(source, /Switch Wallet Provider/);
    assert.match(source, /Disconnect/);
});

test('shared wallet connector signs through modern, sign-only, and legacy Sui wallet features', () => {
    assert.match(source, /sui:signAndExecuteTransaction/);
    assert.match(source, /sui:signTransaction/);
    assert.match(source, /sui:signAndExecuteTransactionBlock/);
    assert.match(source, /signAndExecuteTransaction,/);
    assert.match(source, /selectedAccount\s*=\s*availableAccounts\.find/);
    assert.match(source, /sui:signPersonalMessage/);
    assert.match(source, /sui:signMessage/);
    assert.match(source, /signPersonalMessage,/);
    assert.match(source, /supportsPersonalMessage/);
    assert.doesNotMatch(source, /standard:signMessage/);
});

test('sensitive flows can require explicit wallet choice without changing the shared session', () => {
    assert.match(source, /const persistSession = options\.persistSession !== false/);
    assert.match(source, /const autoReconnect = options\.autoReconnect !== false && persistSession/);
    assert.match(source, /const alwaysPrompt = options\.alwaysPrompt === true/);
    assert.match(source, /wallets\.length === 1 && !alwaysPrompt/);
    assert.match(source, /if \(persistSession && persist\)/);
});

test('wallet telemetry uses fixed provider categories', () => {
    assert.match(source, /function telemetryWalletProvider/);
    assert.match(source, /provider: telemetryWalletProvider\(nextAdapter\.name\)/);
    assert.doesNotMatch(source, /provider: nextAdapter\.name/);
});

test('Phantom is presented once while its Sui-specific provider remains available', () => {
    assert.match(source, /legacyAdapter\(root\.phantom\.sui, 'Phantom'\)/);
    assert.match(source, /canonicalWalletName/);
    assert.doesNotMatch(source, /Phantom \(Sui\)/);
});

test('Slush manual switching forces the wallet-native selector while initial connect stays clean', () => {
    assert.match(source, /forceFreshConnect = walletKey\(name\)\.includes\('slush'\)/);
    assert.match(source, /if \(!silent && forceFresh && forceFreshConnect && disconnectFeature\?\.disconnect\)/);
    assert.match(source, /if \(currentAdapter\.forceFreshConnect\)/);
    assert.match(source, /await currentAdapter\.connect\(\{ silent: false, forceFresh: true \}\)/);
});

test('shared sessions retry late wallet registration and react within the current page', () => {
    assert.match(source, /registryListeners/);
    assert.match(source, /alphacity-wallet-change/);
    assert.match(source, /const delays = \[0, 600, 1500, 3500, 7000\]/);
    assert.match(source, /window\.addEventListener\('storage', handleStorage\)/);
});

function createConnectorHarness({ initialStorage = {}, mobile = false, href = 'https://alphacity.tech/staking/' } = {}) {
    const listeners = new Map();
    const storageMap = new Map(Object.entries(initialStorage));
    const localStorage = {
        getItem: (key) => (storageMap.has(key) ? storageMap.get(key) : null),
        setItem: (key, value) => { storageMap.set(key, String(value)); },
        removeItem: (key) => { storageMap.delete(key); },
    };
    const makeNode = (tag) => ({
        tagName: String(tag).toUpperCase(),
        children: [],
        attributes: {},
        classList: {
            add() {},
            remove() {},
            toggle() {},
        },
        dataset: {},
        style: {},
        inert: false,
        disabled: false,
        textContent: '',
        setAttribute(k, v) { this.attributes[k] = String(v); },
        getAttribute(k) { return this.attributes[k] ?? null; },
        removeAttribute(k) { delete this.attributes[k]; },
        append(...items) { this.children.push(...items); },
        replaceChildren(...items) { this.children = [...items]; },
        addEventListener(type, fn) {
            if (!this._handlers) this._handlers = new Map();
            const list = this._handlers.get(type) || [];
            list.push(fn);
            this._handlers.set(type, list);
        },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        remove() {},
        focus() {},
    });
    const button = makeNode('button');
    const head = makeNode('head');
    const body = makeNode('body');
    const document = {
        documentElement: { dataset: {} },
        head,
        body,
        activeElement: null,
        getElementById: () => null,
        querySelector: (selector) => (selector === '#connect-wallet-btn' ? button : null),
        createElement: (tag) => makeNode(tag),
        createElementNS: (_ns, tag) => makeNode(tag),
    };
    class CustomEventShim {
        constructor(type, init = {}) {
            this.type = type;
            this.detail = init.detail;
        }
    }
    const windowObj = {
        document,
        localStorage,
        location: { href },
        navigator: { userAgent: mobile ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile' : 'Mozilla/5.0 Chrome/130' },
        matchMedia: () => ({ matches: mobile }),
        CustomEvent: CustomEventShim,
        HTMLElement: Object,
        console,
        setTimeout,
        clearTimeout,
        addEventListener(type, fn) {
            const list = listeners.get(type) || [];
            list.push(fn);
            listeners.set(type, list);
        },
        removeEventListener(type, fn) {
            const list = listeners.get(type) || [];
            listeners.set(type, list.filter((item) => item !== fn));
        },
        dispatchEvent(event) {
            const list = listeners.get(event.type) || [];
            list.forEach((fn) => fn(event));
            return true;
        },
    };
    windowObj.window = windowObj;
    vm.runInNewContext(source, windowObj, { filename: 'shared/wallet-connector.js' });

    function registerStandardWallet(wallet) {
        let unregister = () => {};
        windowObj.dispatchEvent(new CustomEventShim('wallet-standard:register-wallet', {
            detail(api) {
                unregister = api.register(wallet);
            },
        }));
        return unregister;
    }

    return { windowObj, button, storageMap, registerStandardWallet };
}

test('Slush initial manual connect does not disconnect first and does not double-prompt on rejection', async () => {
    const { windowObj, button, registerStandardWallet } = createConnectorHarness();
    let disconnectCalls = 0;
    let connectCalls = 0;
    let shouldReject = true;
    const slush = {
        id: 'com.mystenlabs.suiwallet',
        name: 'Slush',
        chains: ['sui:mainnet'],
        accounts: [],
        features: {
            'standard:connect': {
                async connect() {
                    connectCalls += 1;
                    if (shouldReject) throw new Error('User rejected the request');
                    slush.accounts = [{ address: '0xa11', chains: ['sui:mainnet'] }];
                    return { accounts: slush.accounts };
                },
            },
            'standard:disconnect': {
                async disconnect() {
                    disconnectCalls += 1;
                    slush.accounts = [];
                },
            },
        },
    };
    registerStandardWallet(slush);
    const connector = windowObj.AlphaCityWalletConnector.create({ button });

    await assert.rejects(() => connector.connect(), /User rejected/);
    assert.equal(connectCalls, 1, 'must not retry connect after user rejection');
    assert.equal(disconnectCalls, 0, 'initial connect must not revoke Slush authorization first');

    shouldReject = false;
    const session = await connector.connect();
    assert.equal(session.address, '0xa11');
    assert.equal(connectCalls, 2);
    assert.equal(disconnectCalls, 0);

    await connector.switchAccount();
    assert.equal(disconnectCalls, 1, 'explicit Switch Account on Slush forces fresh connect');
    assert.equal(connectCalls, 3);
    connector.destroy();
});

test('silent auto-reconnect uses pre-populated wallet.accounts and matches legacy Sui Wallet sessions to Slush', async () => {
    const authorizedAddr = '0x' + 'aa'.repeat(32);
    const { windowObj, button, registerStandardWallet } = createConnectorHarness({
        initialStorage: {
            alphacity_wallet: JSON.stringify({ walletName: 'Sui Wallet', address: authorizedAddr }),
        },
    });
    let connectCalls = 0;
    const slush = {
        id: 'com.mystenlabs.suiwallet',
        name: 'Slush',
        chains: ['sui:mainnet'],
        accounts: [{ address: authorizedAddr, chains: ['sui:mainnet'] }],
        features: {
            'standard:connect': {
                async connect() {
                    connectCalls += 1;
                    throw new Error('silent connect should not be required when wallet.accounts is populated');
                },
            },
        },
    };
    registerStandardWallet(slush);
    const seen = [];
    const connector = windowObj.AlphaCityWalletConnector.create({
        button,
        onChange: (session) => { if (session) seen.push(session); },
    });
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(connectCalls, 0);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].walletName, 'Slush');
    assert.equal(seen[0].address, authorizedAddr);
    assert.equal(connector.getConnection().wallet, slush);
    connector.destroy();
});

test('native Slush extension overrides Slush web wallet and chain-only change events do not disconnect', async () => {
    const { windowObj, button, registerStandardWallet } = createConnectorHarness();
    let webConnects = 0;
    let nativeConnects = 0;
    let changeHandler = null;

    const slushWeb = {
        id: 'com.mystenlabs.suiwallet.web',
        name: 'Slush',
        chains: ['sui:mainnet'],
        accounts: [],
        features: {
            'standard:connect': {
                async connect() {
                    webConnects += 1;
                    return { accounts: [{ address: '0xc11', chains: ['sui:mainnet'] }] };
                },
            },
        },
    };
    const slushExtension = {
        id: 'com.mystenlabs.suiwallet',
        name: 'Slush',
        chains: ['sui:mainnet'],
        accounts: [],
        features: {
            'standard:connect': {
                async connect() {
                    nativeConnects += 1;
                    slushExtension.accounts = [{ address: '0xb11', chains: ['sui:mainnet'] }];
                    return { accounts: slushExtension.accounts };
                },
            },
            'standard:events': {
                on(event, fn) {
                    if (event === 'change') changeHandler = fn;
                    return () => {};
                },
            },
        },
    };
    registerStandardWallet(slushWeb);
    registerStandardWallet(slushExtension);

    const connector = windowObj.AlphaCityWalletConnector.create({ button });
    const session = await connector.connect();
    assert.equal(session.address, '0xb11');
    assert.equal(nativeConnects, 1);
    assert.equal(webConnects, 0);

    // Emit a chain-only change event with empty accounts while wallet.accounts is still active
    changeHandler({ chains: ['sui:mainnet'], accounts: [] });
    assert.equal(connector.getSession()?.address, '0xb11');

    // Emit an actual account switch
    slushExtension.accounts = [{ address: '0xb22', chains: ['sui:mainnet'] }];
    changeHandler({ accounts: slushExtension.accounts });
    assert.equal(connector.getSession()?.address, '0xb22');
    connector.destroy();
});

test('connector signs and executes via sui:signTransaction when sui:signAndExecuteTransaction is absent', async () => {
    const { windowObj, button, registerStandardWallet } = createConnectorHarness();
    let executedPayload = null;
    windowObj.AlphaCitySui = {
        async executeSignedTransaction(payload) {
            executedPayload = payload;
            return { digest: 'two-step-digest', effectsBcs: 'ZWZmZWN0' };
        },
    };
    let reported = null;
    const signOnlyWallet = {
        name: 'SignOnlySui',
        chains: ['sui:mainnet'],
        accounts: [],
        features: {
            'standard:connect': {
                async connect() {
                    signOnlyWallet.accounts = [{ address: '0xd11', chains: ['sui:mainnet'] }];
                    return { accounts: signOnlyWallet.accounts };
                },
            },
            'sui:signTransaction': {
                async signTransaction({ transaction, account, chain }) {
                    assert.equal(transaction, 'mock-tx');
                    assert.equal(account.address, '0xd11');
                    assert.equal(chain, 'sui:mainnet');
                    return { bytes: 'AQID', signature: 'c2ln' };
                },
            },
            'sui:reportTransactionEffects': {
                async reportTransactionEffects(input) { reported = input; },
            },
        },
    };
    registerStandardWallet(signOnlyWallet);
    const connector = windowObj.AlphaCityWalletConnector.create({ button });
    await connector.connect();
    const result = await connector.signAndExecuteTransaction('mock-tx');
    assert.equal(result.digest, 'two-step-digest');
    assert.equal(executedPayload.bytes, 'AQID');
    assert.equal(executedPayload.signature, 'c2ln');
    assert.equal(reported.effects, 'ZWZmZWN0');
    connector.destroy();
});

test('legacy Sui Wallet and standard Slush normalize into one slot so native Slush always wins', async () => {
    const standardAddr = '0x' + 'bb'.repeat(32);
    const legacyAddr = '0x' + 'cc'.repeat(32);
    const { windowObj, button, registerStandardWallet } = createConnectorHarness({
        initialStorage: {
            alphacity_wallet: JSON.stringify({ walletName: 'Slush', address: standardAddr }),
        },
    });
    let legacyConnects = 0;
    let standardConnects = 0;
    windowObj.suiWallet = {
        async connect() {
            legacyConnects += 1;
            return { accounts: [{ address: legacyAddr }] };
        },
    };
    const standardSlush = {
        id: 'com.mystenlabs.suiwallet',
        name: 'Slush',
        chains: ['sui:mainnet'],
        accounts: [{ address: standardAddr, chains: ['sui:mainnet'] }],
        features: {
            'standard:connect': {
                async connect() {
                    standardConnects += 1;
                    return { accounts: standardSlush.accounts };
                },
            },
        },
    };
    registerStandardWallet(standardSlush);

    const connector = windowObj.AlphaCityWalletConnector.create({ button });
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.equal(connector.getSession()?.address, standardAddr);
    assert.equal(connector.getConnection()?.wallet, standardSlush);
    assert.equal(legacyConnects, 0);

    await connector.disconnect();
    const manual = await connector.connect();
    assert.equal(manual.address, standardAddr);
    assert.equal(standardConnects, 1);
    assert.equal(legacyConnects, 0);
    connector.destroy();
});

test('a pending silent connection cannot restore an account after a cross-tab change', async () => {
    const session = address => ({ walletName: 'Slush', address });
    const { windowObj, button, registerStandardWallet } = createConnectorHarness({
        initialStorage: { alphacity_wallet: JSON.stringify(session('0x111')) },
    });
    const started = Promise.withResolvers();
    const pending = Promise.withResolvers();
    const reconnected = Promise.withResolvers();
    let calls = 0;
    registerStandardWallet({
        id: 'com.mystenlabs.suiwallet', name: 'Slush', chains: ['sui:mainnet'], accounts: [],
        features: { 'standard:connect': {
            async connect() {
                if (calls++ === 0) {
                    started.resolve();
                    return pending.promise;
                }
                return { accounts: [{ address: '0x222', chains: ['sui:mainnet'] }] };
            },
        } },
    });
    const connector = windowObj.AlphaCityWalletConnector.create({
        button, onChange: next => { if (next) reconnected.resolve(next.address); },
    });
    try {
        await started.promise;
        windowObj.dispatchEvent({ type: 'storage', key: 'alphacity_wallet', newValue: JSON.stringify(session('0x222')) });
        await new Promise(resolve => setTimeout(resolve, 10));
        pending.resolve({ accounts: [{ address: '0x111', chains: ['sui:mainnet'] }] });
        assert.equal(await reconnected.promise, '0x222');
    } finally {
        connector.destroy();
    }
});

test('explicit on-chain failures do not resolve as successful wallet actions', async () => {
    const { windowObj, button, registerStandardWallet } = createConnectorHarness();
    const account = { address: '0xff', chains: ['sui:mainnet'] };
    windowObj.AlphaCitySui = { getTransactionReceipt: result => result };
    registerStandardWallet({
        id: 'com.mystenlabs.suiwallet', name: 'Slush', chains: ['sui:mainnet'], accounts: [account],
        features: {
            'standard:connect': { connect: async () => ({ accounts: [account] }) },
            'sui:signAndExecuteTransaction': {
                signAndExecuteTransaction: async () => ({ status: 'failure', error: 'Execution failed' }),
            },
        },
    });
    const connector = windowObj.AlphaCityWalletConnector.create({ button });
    await connector.connect();
    await assert.rejects(connector.signAndExecuteTransaction({}), /Execution failed/);
    connector.destroy();
});
