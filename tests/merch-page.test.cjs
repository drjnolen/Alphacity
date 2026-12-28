'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');
const { products } = require('../merch/catalog.js');
const fw = require('../merch/fourthwall.js');
const { mapShop } = require('../scripts/merch-shop.cjs');

const read = name => fs.readFileSync(path.resolve(__dirname, '../merch', name), 'utf8');
const html = read('index.html');
const origin = 'https://fixture.fourthwall.com';

function offers() {
    return products.map(p => ({
        handle: p.name.toLowerCase().replaceAll(' ', '-'),
        available: true,
        id: randomUUID(),
        variants: (p.sizes || ['One size']).map(size => ({
            id: randomUUID(), title: 'Black, ' + size,
            price: { cents: p.price * 100, currency_iso: 'USD' },
        })),
    }));
}

test('shared wallet stays optional and independent of checkout', () => {
    const order = ['wallet-sync.js', 'wallet-connector.js', 'catalog.js', 'fourthwall.js', 'shop.js', 'merch.js'];
    for (const [index, file] of order.entries()) {
        assert.ok(html.indexOf(file) > (index ? html.indexOf(order[index - 1]) : -1));
    }
    assert.match(read('merch.js'), /AlphaCityWalletConnector\.create/);
    assert.match(html, /id="connect-wallet-btn"/);
    assert.doesNotMatch(read('fourthwall.js'), /wallet/i);
});

test('six priced products have responsive local images, accessible dialogs and valid metadata', () => {
    assert.deepEqual(Object.fromEntries(products.map(p => [p.id, p.price])),
        { tee: 32, hoodie: 54, wrap: 22, mug: 18, mat: 32, stickers: 11 });
    for (const product of products) {
        for (const size of [480, 1000]) {
            const image = fs.readFileSync(path.resolve(__dirname, '../merch/images', product.id + '-' + size + '.webp'));
            assert.equal(image.toString('ascii', 8, 12), 'WEBP');
        }
    }
    assert.ok(html.includes('<link rel="canonical" href="https://alphacity.tech/merch/">'));
    assert.ok(html.includes('https://alphacity.tech/merch/og.png'));
    assert.equal(html.match(/<dialog [^>]*aria-labelledby=/g).length, 2);
    assert.match(read('merch.css'), /prefers-reduced-motion:\s*reduce/);
    const image = fs.readFileSync(path.join(__dirname, '../merch/og.png'));
    assert.equal(image.readUInt32BE(0), 0x89504e47);
    assert.ok(image.readUInt32BE(16) / image.readUInt32BE(20) > 1.8);
});

test('unconfigured checkout fails closed and production config must match the entire catalog', () => {
    const context = { window: {} };
    vm.runInNewContext(read('shop.js'), context);
    const shop = context.window.AlphaCityShop;
    if (shop === null) {
        const home = 'https://alphacity.tech/';
        for (const [, href] of read('../index.html').matchAll(/\bhref\s*=\s*["']([^"']+)["']/gi)) {
            const link = new URL(href, home);
            if (link.origin === new URL(home).origin) {
                assert.doesNotMatch(link.pathname, /^\/merch(?:\/|$)/i, 'Keep preview merch off the homepage');
            }
        }
    } else fw.validate(shop, products);
    assert.throws(() => fw.checkout(null, products, { 'mug:one': 1 }));
    for (const value of ['http://bad.fourthwall.com', 'https://bad.fourthwall.com.evil.org',
        origin + '/products', 'https://user:pass@test.fourthwall.com', origin + '?redirect=1']) {
        assert.throws(() => fw.shopOrigin(value));
    }
});

test('import maps by handle and size, not product UUIDs or ordering', () => {
    const data = offers();
    const xl = data[1].variants[3].id;
    const mug = data[3].variants[0].id;
    data[1].variants.reverse();
    const shop = mapShop(origin + '/', data.reverse());
    const cart = new URL(fw.checkout(shop, products, { 'hoodie:XL': 2, 'mug:one': 1 }));
    assert.equal(cart.origin + cart.pathname, origin + '/cart/checkout');
    assert.equal(cart.searchParams.get('products'), xl + ':2,' + mug + ':1');
    assert.equal(cart.searchParams.get('currency'), 'USD');
    assert.equal(cart.searchParams.size, 2);
});

test('reject incomplete, ambiguous, unavailable and mispriced imports', () => {
    for (const change of [
        row => { row.available = false; },
        row => { row.variants.pop(); },
        row => { row.variants[1].id = row.variants[0].id; },
        row => { row.variants[1].title = 'Black, S'; },
        row => { row.variants[1].title = 'Pink, M'; },
        row => { row.variants[1].available = false; },
        row => { row.variants[0].price.cents++; },
        row => { row.variants[0].price.currency_iso = 'CAD'; },
        row => { row.variants[0].id = 'invalid'; },
    ]) {
        const data = offers();
        change(data[0]);
        assert.throws(() => mapShop(origin, data));
    }
    assert.throws(() => mapShop(origin, offers().slice(1)));
});

test('stored bags discard unknown keys, fractional and unsafe quantities', () => {
    const shop = mapShop(origin, offers());
    assert.deepEqual(fw.readBag({ 'tee:S': 1, 'tee:XS': 2, price: -1, 'wrap:one': '2' }, products), { 'tee:S': 1 });
    for (const qty of [0, -1, 1.5, '1', 100, Infinity]) {
        assert.throws(() => fw.checkout(shop, products, { 'tee:M': qty }));
    }
    assert.throws(() => fw.checkout(shop, products, {}));
    assert.throws(() => fw.checkout(shop, products, { 'tee:M': 2, 'bad:key': 1 }));
    shop.variants['tee:M'].cents++;
    assert.throws(() => fw.checkout(shop, products, { 'tee:M': 2 }));
});
