'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.resolve(__dirname, '..', name), 'utf8');

test('every homepage artwork has sized, local responsive variants', () => {
    const imgs = read('index.html').match(/<img\s[^>]*>/g);
    assert.equal(imgs.length, 5);
    const urls = new Set();
    for (const img of imgs) {
        assert.match(img, /width="\d+" height="\d+"\s+alt="[^"]+"/);
        const sources = img.match(/srcset="([^"]+)"/)[1].split(', ');
        assert.ok(sources.length >= 2);
        for (const entry of sources) {
            const [src] = entry.split(' ');
            assert.match(src, /^\/assets\/home\/[\w-]+\.webp$/);
            assert.equal(fs.readFileSync(path.join(__dirname, '..', src)).toString('ascii', 8, 12), 'WEBP');
            urls.add(src);
        }
    }
    assert.equal(urls.size, 11);
    assert.match(imgs[4], /loading="lazy"/);
});

test('production script hashes cover only the final configured controllers', async () => {
    const { secureHtml } = await import('../scripts/stage-pages.mjs');
    for (const page of ['intel/index.html', 'predict/index.html']) {
        const configured = read(page).replace('__OPENAI_PROXY_URL__', 'https://data.example');
        const html = secureHtml(configured, page);
        const policy = html.match(/script-src [^;]*/)[0];
        assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval/);
        const code = html.match(/<script>([\s\S]+?)<\/script>/)[1];
        assert.ok(policy.includes("'sha256-" + createHash('sha256').update(code).digest('base64') + "'"));
    }
    assert.throws(() => secureHtml(read('index.html') + '<script>test()</script>', 'index.html'));
});

test('wallet migration runs once and cannot revive a disconnected wallet', () => {
    const values = new Map([['ac_staking_provider', 'Slush'], ['ac_staking_account', '0x123']]);
    const localStorage = {
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
        removeItem: key => values.delete(key),
    };
    const migrate = () => vm.runInNewContext(read('shared/wallet-sync.js'), { localStorage });
    migrate();
    assert.equal(JSON.parse(values.get('alphacity_wallet')).address, '0x123');
    values.delete('alphacity_wallet');
    migrate();
    assert.equal(values.size, 0);
});

test('CITY verification counts every page exactly once and rejects stuck cursors', async () => {
    const { cityHoldings } = await import('../shared/city-holdings.mjs');
    const rpc = async (method, params) => {
        if (method === 'suix_getBalance') return { totalBalance: '100' };
        return {
            data: [{ data: { content: { fields: { staked_amount: '80' } } } }],
            hasNextPage: !params[2], nextCursor: 'next',
        };
    };
    assert.deepEqual(await cityHoldings(rpc, '0x123'), { liquid: 100n, staked: 160n, total: 260n });
    await assert.rejects(cityHoldings((method) => rpc(method, []), '0x123'), /cursor/);
});

test('late balance responses cannot unlock a different account even without session storage', async () => {
    const requests = new Map();
    const handlers = {};
    const window = {
        location: { pathname: '/tools/', hostname: 'example.test' },
        addEventListener: (key, handler) => { handlers[key] = handler; },
        dispatchEvent() {},
        AlphaCitySui: { getCityHoldings: address => new Promise(resolve => requests.set(address, resolve)) },
    };
    vm.runInNewContext(read('shared/tools-gate.js'), {
        window, CustomEvent, clearTimeout, setTimeout: () => {},
        document: { getElementById() {}, addEventListener() {} },
        localStorage: { getItem() { throw Error('Blocked'); } },
    });
    const change = address => handlers['alphacity-wallet-change']({
        type: 'alphacity-wallet-change', detail: { address, walletName: 'Slush' },
    });
    change('0x1');
    change('0x2');
    requests.get('0x2')({ liquid: 1n, staked: 1n });
    requests.get('0x1')({ liquid: 10n ** 18n, staked: 0n });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(window.alphacityGate.address, '0x2');
    assert.equal(window.alphacityGate.isAllowed, false);
});

test('district refresh resumes at the tail, replaces lifetime totals and keeps closed stakes credited', async () => {
    const requests = [];
    const window = { AlphaCitySui: { rpc: async (method, [filter, cursor]) => {
        const name = filter.MoveEventType.split('::').pop();
        requests.push([name, cursor]);
        const parsedJson = { stake_id: 'stake', amount: '5', staker: '0xabc', lifetime_claimed: cursor ? '9' : '4' };
        return { data: [{ parsedJson }], nextCursor: 'tail' };
    } } };
    vm.runInNewContext(read('shared/district-events.js'), { window });
    const feed = window.createDistrictFeed();
    assert.equal((await feed()).creditsByAddress.get('0xabc'), 4n);
    assert.equal((await feed()).creditsByAddress.get('0xabc'), 9n);
    assert.deepEqual(requests.slice(2), [['StakeCreated', 'tail'], ['CreditsClaimed', 'tail']]);
    const snapshot = await window.createDistrictFeed({ includeActive: true })();
    assert.equal(snapshot.activeStakers.size, 0);
    assert.equal(snapshot.creditsByAddress.get('0xabc'), 4n);
});
