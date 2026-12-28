'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');

function listSiteHtmlPages() {
    const out = [];
    function walk(dir) {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (['node_modules', '.git', '_site'].includes(entry.name)) continue;
            if (dir === root && entry.name === 'climb') {
                for (const climbEntry of fs.readdirSync(path.join(root, 'climb'), { withFileTypes: true })) {
                    if (climbEntry.isFile() && climbEntry.name.endsWith('.html')) {
                        out.push(path.join('climb', climbEntry.name));
                    }
                }
                continue;
            }
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(full);
            else if (entry.name.endsWith('.html')) out.push(path.relative(root, full));
        }
    }
    walk(root);
    return out.map(page => page.split(path.sep).join('/')).sort();
}

const allHtmlPages = listSiteHtmlPages();

const strictNoInlineScriptPages = [
    'index.html',
    'airdrop/index.html',
    'asunder/index.html',
    'construct/index.html',
    'districts/index.html',
    'launchpad/index.html',
    'pay/index.html',
    'pay/request/index.html',
    'secrets/index.html',
    'swap/index.html',
    'tools/index.html',
    'venture/index.html',
    'staking/index.html',
    'alchemy/index.html',
    'mint/index.html',
    'mint2/index.html',
    'merch/index.html',
    'launchpad/operator/index.html',
    'sluice/index.html',
    'verify/index.html',
    'climb/index.html',
];

test('no site HTML page loads runtime scripts from third-party JS CDNs', () => {
    assert.ok(allHtmlPages.length >= 20, 'should audit all site HTML pages');
    for (const page of allHtmlPages) {
        const html = read(page);
        assert.doesNotMatch(
            html,
            /cdn\.tailwindcss\.com|esm\.sh|unpkg\.com|cdn\.jsdelivr\.net/i,
            `${page} should not load runtime JS from third-party CDNs`,
        );
    }
});

test('every public site HTML page defines a Content-Security-Policy and referrer policy', () => {
    for (const page of allHtmlPages) {
        const html = read(page);
        assert.match(
            html,
            /<meta\s+name=["']referrer["']\s+content=["'](?:no-referrer|strict-origin-when-cross-origin)["']/i,
            `${page} should declare a safe referrer policy`,
        );
        if (page === 'lpshare/index.html') continue;
        assert.match(
            html,
            /<meta\s+http-equiv=["']Content-Security-Policy["'][^>]*object-src 'none'/i,
            `${page} should declare a CSP with object-src 'none'`,
        );
    }
});

test('script-clean pages enforce script-src without unsafe-inline and contain zero inline scripts', () => {
    for (const page of strictNoInlineScriptPages) {
        const html = read(page);
        const cspMatch = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i);
        assert.ok(cspMatch, `${page} should define a CSP meta tag`);
        const scriptSrcMatch = cspMatch[1].match(/script-src\s+([^;]+)/i);
        assert.ok(scriptSrcMatch, `${page} CSP should define script-src`);
        assert.doesNotMatch(
            scriptSrcMatch[1],
            /'unsafe-inline'|'unsafe-eval'/i,
            `${page} script-src should forbid unsafe-inline and unsafe-eval`,
        );

        const inlineScripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
            .map((match) => match[1].trim())
            .filter(Boolean);
        assert.equal(inlineScripts.length, 0, `${page} should have zero inline scripts`);
    }
});

test('Sluice enables external wallet connector styles and allows Slush Web Wallet API in CSP', () => {
    const html = read('sluice/index.html');
    const css = read('sluice/sluice.css');
    assert.match(html, /data-wallet-connector-styles="external"/);
    assert.match(html, /https:\/\/api\.slush\.app/);
    assert.match(css, /\.ac-wallet-choice-meta\b/);
});

test('swap and airdrop use locally bundled AlphaCitySui.Transaction and revalidate wallet address before signing', () => {
    const swap = read('swap/app.js');
    assert.match(read('swap/index.html'), /src="\/swap\/app\.js" defer/);
    const airdrop = read('airdrop/app.js');
    const suiSource = read('shared/sui-client-source.js');

    assert.match(suiSource, /\bTransaction,/);
    assert.match(swap, /window\.AlphaCitySui\?\.Transaction/);
    assert.match(swap, /Wallet changed while preparing this swap/);
    assert.doesNotMatch(swap, /\.innerHTML\s*=|insertAdjacentHTML/);

    assert.match(airdrop, /window\.AlphaCitySui\?\.Transaction/);
    assert.match(airdrop, /Wallet changed while preparing this airdrop/);
});

test('airdrop NFT grid and CSV preview render safely without innerHTML XSS sinks', () => {
    const airdrop = read('airdrop/app.js');
    assert.doesNotMatch(airdrop, /<img src="\$\{nft\.imageUrl\}"/);
    assert.doesNotMatch(airdrop, /onerror="this\.src=/);
    assert.match(airdrop, /safeNftImageUrl/);
    assert.match(airdrop, /img\.referrerPolicy = 'no-referrer'/);
    assert.match(airdrop, /img\.loading = 'lazy'/);
    assert.doesNotMatch(airdrop, /<span class="truncate">\$\{entry\.address\}<\/span>/);
});

test('intel escapes attribute quotes and avoids inline onclick whale removal', () => {
    const intel = read('intel/index.html');
    assert.match(intel, /function escHtml\(str\)[\s\S]*&quot;[\s\S]*&#39;/);
    assert.doesNotMatch(intel, /onclick="deleteWhaleAddress/);
    assert.match(intel, /data-remove-whale="\$\{escHtml\(w\.address\)\}"/);
    assert.match(intel, /encodeURIComponent\(digest\)/);
});

test('wallet-connector validates Sui addresses, tolerates blocked localStorage, and restricts deep links to HTTPS/localhost', () => {
    const source = read('shared/wallet-connector.js');

    function loadConnectorEnv(href, brokenStorage = false) {
        const store = new Map();
        const storage = brokenStorage
            ? {
                getItem() { throw new Error('SecurityError'); },
                setItem() { throw new Error('SecurityError'); },
                removeItem() { throw new Error('SecurityError'); },
            }
            : {
                getItem(key) { return store.has(key) ? store.get(key) : null; },
                setItem(key, val) { store.set(key, String(val)); },
                removeItem(key) { store.delete(key); },
            };

        const listeners = new Map();
        const button = {
            disabled: false,
            textContent: '',
            classList: { add() {}, remove() {}, toggle() {} },
            replaceChildren() {},
            append() {},
            setAttribute() {},
            removeAttribute() {},
            addEventListener() {},
        };
        const sandbox = {
            URL,
            CustomEvent: class CustomEvent {
                constructor(type, init = {}) {
                    this.type = type;
                    this.detail = init.detail;
                }
            },
            document: {
                documentElement: { dataset: { walletConnectorStyles: 'external' } },
                getElementById: () => null,
                querySelector: () => button,
                head: { append() {} },
                body: { append() {}, children: [] },
                createElement: () => ({ style: {}, classList: { add() {}, remove() {} }, append() {}, addEventListener() {} }),
                createElementNS: () => ({ setAttribute() {}, append() {} }),
            },
            navigator: { userAgent: 'Mozilla/5.0' },
            localStorage: storage,
            setTimeout,
            clearTimeout,
            console,
        };
        sandbox.window = {
            location: { href },
            localStorage: storage,
            addEventListener(type, fn) {
                const list = listeners.get(type) || [];
                list.push(fn);
                listeners.set(type, list);
            },
            removeEventListener() {},
            dispatchEvent() { return true; },
        };
        sandbox.globalThis = sandbox.window;
        vm.runInNewContext(source, sandbox);
        return { connectorApi: sandbox.window.AlphaCityWalletConnector, store, button };
    }

    const httpsEnv = loadConnectorEnv('https://alphacity.tech/staking/');
    assert.equal(
        httpsEnv.connectorApi.slushDeepLinkUrl(),
        'https://my.slush.app/browse/https://alphacity.tech/staking/',
    );

    const localEnv = loadConnectorEnv('http://127.0.0.1:8765/staking/');
    assert.equal(
        localEnv.connectorApi.slushDeepLinkUrl(),
        'https://my.slush.app/browse/http://127.0.0.1:8765/staking/',
    );

    const insecureHttpEnv = loadConnectorEnv('http://example.com/staking/');
    assert.equal(insecureHttpEnv.connectorApi.slushDeepLinkUrl(), '');

    const brokenStorageEnv = loadConnectorEnv('https://alphacity.tech/staking/', true);
    assert.doesNotThrow(() => {
        const instance = brokenStorageEnv.connectorApi.create({ button: brokenStorageEnv.button });
        assert.equal(instance.getSession(), null);
        instance.destroy();
    });

    const invalidSessionEnv = loadConnectorEnv('https://alphacity.tech/staking/');
    invalidSessionEnv.store.set('alphacity_wallet', JSON.stringify({
        walletName: 'Slush',
        address: 'not-a-valid-sui-address"><script>',
    }));
    const instance = invalidSessionEnv.connectorApi.create({ button: invalidSessionEnv.button });
    assert.equal(instance.getSession(), null);
    instance.destroy();
});

test('shared/tailwind.css is compiled and referenced by all migrated site pages', () => {
    const css = read('shared/tailwind.css');
    assert.ok(css.length > 20_000, 'shared/tailwind.css should contain compiled site styles');
    for (const page of [
        'index.html',
        'merch/index.html',
        'staking/index.html',
        'swap/index.html',
        'airdrop/index.html',
        'alchemy/index.html',
        'tools/index.html',
        'districts/index.html',
        'venture/index.html',
    ]) {
        assert.match(read(page), /href="\/shared\/tailwind\.css"/, `${page} should load /shared/tailwind.css`);
    }
});
