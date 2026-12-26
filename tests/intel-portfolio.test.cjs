const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '../intel/index.html'), 'utf8');
const controller = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function dashboard() {
    const nodes = new Map();
    function getElementById(id) {
        if (!nodes.has(id)) nodes.set(id, {
            addEventListener() {}, className: '', classList: { add() {}, remove() {} },
        });
        return nodes.get(id);
    }
    const context = vm.createContext({
        AbortController, document: { readyState: 'loading', getElementById, querySelectorAll: () => [], addEventListener() {} },
        window: {}, console,
    });
    vm.runInContext(controller.replace('__OPENAI_PROXY_URL__', 'https://proxy.example'), context);
    const city = vm.runInContext('CITY_TYPE', context);
    context.rpc = async method => method === 'suix_getAllBalances' ? [{ coinType: city, totalBalance: '1000000000000000' }] : null;
    context.fetchMarketPulse = async () => ({ usd: 2 });
    context.fetchTokenPrices = async () => ({});
    return { context, city, getElementById, read: statement => vm.runInContext(statement, context) };
}

test('late wallet loads and AI responses cannot replace a new wallet or appear after disconnect', async () => {
    const { context, getElementById, read } = dashboard();
    const pending = Promise.withResolvers();
    const rpc = context.rpc;
    context.rpc = (method, params) => method === 'suix_getAllBalances' && params[0] === 'a' ? pending.promise : rpc(method);
    const first = context.handleSharedWalletChange({ address: 'a' });
    await context.handleSharedWalletChange({ address: 'b' });
    pending.resolve([]);
    await first;
    assert.equal(read('portfolioData.address'), 'b');
    assert.equal(context.checkCityAccess(), true);
    const started = Promise.withResolvers();
    const analysis = Promise.withResolvers();
    context.callOpenAI = (data, signal) => { started.resolve(signal); return analysis.promise; };
    const task = context.runAnalysis();
    const signal = await started.promise;
    await context.handleSharedWalletChange(null);
    assert.equal(signal.aborted, true);
    analysis.resolve({ portfolio: 'outdated' });
    await task;
    assert.equal(read('portfolioData'), null);
    assert.equal(getElementById('analyze-btn').disabled, true);
    assert.equal(getElementById('ai-analysis-content').innerHTML, undefined);
});

test('analysis rechecks CITY eligibility on refreshed holdings before sending data', async () => {
    const { context } = dashboard();
    await context.handleSharedWalletChange({ address: 'a' });
    context.rpc = async method => method === 'suix_getAllBalances' ? [] : null;
    let calls = 0;
    context.callOpenAI = async () => { calls++; };
    await context.runAnalysis();
    assert.equal(context.checkCityAccess(), false);
    assert.equal(calls, 0);
});

test('priced holdings use the USD threshold, unpriced tokens use the count threshold and summaries omit addresses', () => {
    const { context } = dashboard();
    const holdings = context.trackedHoldings([
        { coinType: 'paid', totalBalance: '1000000000' },
        { coinType: 'dust', totalBalance: '1000000000000' },
        { coinType: 'unknown', totalBalance: '101000000000' },
    ], 2, { paid: 9, dust: 0.0001 });
    assert.deepEqual(Array.from(holdings, h => h.balance.coinType), ['paid', 'unknown']);
    const summary = context.buildPortfolioSummary({ address: 'private-address', holdings });
    assert.match(summary, /^TOKEN BALANCES:\n- paid: 1 \(\$9.00\)/);
    assert.doesNotMatch(summary, /private-address/);
});
