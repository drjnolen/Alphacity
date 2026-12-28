(function (root) {
    'use strict';

    const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
    const limit = 99;

    function shopOrigin(url) {
        if (typeof url !== 'string' || !/^https:\/\/[a-z0-9][a-z0-9-]*\.fourthwall\.com\/?$/i.test(url)) {
            throw new Error('Use the HTTPS shop root on your Fourthwall subdomain.');
        }
        return new URL(url).origin;
    }

    function options(products) {
        return products.flatMap(p => (p.sizes || ['one']).map(size => ({
            key: p.id + ':' + size, product: p, size,
        })));
    }

    function validate(shop, products) {
        const seen = new Set();
        const origin = shopOrigin(shop?.origin);
        for (const { key, product } of options(products)) {
            const variant = shop.variants?.[key];
            if (typeof variant?.id !== 'string' || !uuid.test(variant.id) ||
                seen.has(variant.id.toLowerCase()) || variant.cents !== product.price * 100) {
                throw new Error('Check the variant and USD price for ' + key);
            }
            seen.add(variant.id.toLowerCase());
        }
        return origin;
    }

    // Stored bags contain only local option keys and counts. Never trust stored prices or URLs.
    function readBag(value, products) {
        const bag = {};
        for (const { key } of options(products)) {
            const qty = value?.[key];
            if (Number.isInteger(qty) && qty > 0 && qty <= limit) bag[key] = qty;
        }
        return bag;
    }

    function checkout(shop, products, bag) {
        const origin = validate(shop, products);
        const lines = Object.entries(readBag(bag, products));
        if (!lines.length || lines.length !== Object.keys(bag).length) throw new Error('Review your bag.');
        const url = new URL('/cart/checkout', origin);
        url.searchParams.set('products', lines.map(([key, qty]) => shop.variants[key].id + ':' + qty).join(','));
        url.searchParams.set('currency', 'USD');
        return url.href;
    }

    const api = { shopOrigin, validate, checkout, options, readBag, limit };
    if (typeof module !== 'undefined') module.exports = api;
    else root.AlphaCityFourthwall = api;
})(globalThis);
