'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../airdrop/app.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '../airdrop/index.html'), 'utf8');
const wallet = '0x' + 'a'.repeat(64);
const recipient = '0x' + 'b'.repeat(64);

function page() {
    const node = () => ({
        value: '', handlers: {}, style: {}, classList: { add() {}, remove() {}, toggle() {} },
        append() {}, appendChild() {}, setAttribute() {}, addEventListener(type, handler) { this.handlers[type] = handler; },
    });
    const ids = new Map([...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => [id, node()]));
    const element = id => {
        assert.ok(ids.has(id), 'Missing element #' + id);
        return ids.get(id);
    };
    let session = null;
    let onChange;
    let delayed;
    const connector = { getSession: () => session };
    const window = {
        AlphaCityWalletConnector: { create(options) { onChange = options.onChange; return connector; } },
        AlphaCitySui: { rpc: async () => ({ totalBalance: '10000000000' }), getTransactionReceipt: result => result },
    };
    const context = vm.createContext({
        document: { getElementById: element, querySelectorAll: () => [], createElement: node },
        window, console, URL, clearTimeout() {}, setTimeout(callback) { delayed = callback; },
    });
    vm.runInContext(source, context);
    const run = code => vm.runInContext(code, context);
    const connect = address => { session = address ? { address } : null; onChange(session); };
    return { run, connect, connector, window, element, flush: () => delayed() };
}

test('CSV import, skip reporting and clearing work in strict mode without rounding transfers', async () => {
    const { connect, element, run } = page();
    connect(wallet);
    run("switchTab('custom')");
    const upload = text => element('custom-csv-input').handlers.change({ target: {
        files: [{ name: 'sample.csv', text: async () => text }],
    } });
    await upload(['wallet,amount', recipient + ',0.25', recipient + ',1.25'].join('\n'));
    assert.match(element('custom-csv-status').textContent, /1 invalid row skipped/);
    assert.equal(element('summary-total').textContent, '0.25 $CITY');
    assert.equal(element('execute-btn').disabled, false);
    await upload(recipient + ',0.1234567891');
    assert.equal(element('execute-btn').disabled, true);
    assert.equal(run("amountStringToAtomic('1.0100', 2)"), 101n);
    assert.equal(run("amountStringToAtomic('1.015', 2)"), 0n);
    assert.equal(run("amountStringToAtomic('18446744073709551616', 0)"), 0n);
    element('custom-csv-clear').handlers.click();
    assert.equal(run('getRecipientCount()'), 0);
});

test('only metadata for the current coin enables an airdrop, including zero-decimal coins', async () => {
    const { connect, run, window, element, flush } = page();
    connect(wallet);
    run("switchTab('custom'); currentTokenType = 'custom'");
    element('custom-addresses-input').value = recipient;
    element('amount-input').value = '1';
    run('renderCustomAddresses()');
    let release;
    const slow = new Promise(resolve => { release = resolve; });
    window.AlphaCitySui.rpc = async (method, [type]) => {
        if (method !== 'suix_getCoinMetadata') return { totalBalance: '10' };
        if (type.endsWith('::FIRST')) return slow;
        if (type.endsWith('::SECOND')) return { decimals: 0 };
        return null;
    };
    const setCoin = type => {
        element('custom-coin-type').value = '0x1::token::' + type;
        run('refreshToken()');
        assert.equal(element('execute-btn').disabled, true);
        return flush();
    };
    const pending = setCoin('FIRST');
    await setCoin('SECOND');
    release({ decimals: 9 });
    await pending;
    assert.equal(run('getSelectedDecimals()'), 0);
    assert.equal(element('execute-btn').disabled, false);
    await setCoin('UNKNOWN');
    assert.equal(run('getSelectedDecimals()'), null);
    assert.equal(element('execute-btn').disabled, true);
});

test('wallet changes reset NFT selections and outstanding scans cannot refill them', async () => {
    const { connect, run, window } = page();
    connect(wallet);
    let finish;
    window.AlphaCitySui.rpc = () => new Promise(resolve => { finish = resolve; });
    const scan = run('loadNftsFromWallet()');
    const resolveScan = finish;
    run("selectedNftIds.add('old')");
    connect(recipient);
    resolveScan({ data: [{ data: { objectId: 'old', type: 'nft', display: { data: { name: 'old' } } } }] });
    await scan;
    assert.equal(run('selectedNftIds.size'), 0);
    assert.equal(run('ownedNfts.length'), 0);
});

test('an unconfirmed batch stops further signing and duplicate execution is suppressed', async () => {
    const { connect, run, connector, window, element } = page();
    connect(wallet);
    run("switchTab('custom'); currentTokenType = 'sui'; customCsvRecipients = Array.from({length:101}, (_, i) => ({ address: '0x' + (i+1).toString(16).padStart(64, '0'), amountText: '0.01' }))");
    window.AlphaCitySui.Transaction = class {
        setSender() {} splitCoins() { return []; } transferObjects() {}
    };
    let calls = 0;
    connector.signAndExecuteTransaction = async () => { calls++; return { digest: 'pending', status: 'unknown' }; };
    window.AlphaCitySui.grpcClient = { async waitForTransaction() { throw new Error('Timed out'); } };
    const sending = run('executeAirdrop()');
    run('updateExecuteBtn()');
    assert.equal(element('execute-btn').disabled, true);
    await run('executeAirdrop()');
    await sending;
    assert.equal(calls, 1);
    assert.match(element('status-box').textContent, /Check transaction pending/);
    assert.equal(element('execution-progress-percent').textContent, '0%');
});
