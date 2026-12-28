(function (root) {
    'use strict';

    const sizes = ['S', 'M', 'L', 'XL', '2XL'];
    const products = [
        {
            id: 'tee', name: 'Graphite Tee', price: 32, category: 'apparel',
            finish: 'Washed charcoal', sizes,
            description: 'A heavyweight, garment-dyed cotton tee with a tonal black Alpha mark at the left chest. The washed finish varies slightly from piece to piece.',
            detail: 'Comfort Colors 1717 · Relaxed fit',
        },
        {
            id: 'hoodie', name: 'Graphite Hoodie', price: 54, category: 'apparel',
            finish: 'Jet black', sizes,
            description: 'Soft fleece, a double-lined hood and a single gunmetal Alpha mark between the drawcords. A roomy front pocket keeps your hands warm.',
            detail: 'Gildan 18500 · Classic fit',
        },
        {
            id: 'wrap', name: 'Graphite Neck Wrap', price: 22, category: 'accessories',
            finish: 'Black / Cyan',
            description: 'Oversized charcoal chevrons wrap around a lightweight stretch knit. A single cyan triangle marks the lower edge. Wear it gathered at the neck or pulled up.',
            detail: 'Polyester and elastane · One size',
        },
        {
            id: 'mug', name: 'Graphite Mug', price: 18, category: 'home',
            finish: 'Gloss black',
            description: 'Glossy black ceramic inside and out, with a small gray Alpha mark. A simple companion for the first coffee of the morning or the last one of the night.',
            detail: '11 fl oz · Hand wash only',
        },
        {
            id: 'mat', name: 'Last Train Desk Mat', price: 32, category: 'home',
            finish: 'City panorama',
            description: 'Follow the last train across the viaduct. The scene stretches from the red-cloaked traveler to the tunnel lights, with room for a keyboard and mouse.',
            detail: '31.5 × 15.5 in · 3 mm neoprene',
        },
        {
            id: 'stickers', name: 'Crew Sticker Sheet', price: 11, category: 'accessories',
            finish: 'Full color',
            description: 'Four character portraits and a bright yellow Alpha City wordmark on one glossy sheet. Peel them individually for a laptop, notebook or case.',
            detail: '5 kiss-cut stickers · Indoor use',
        },
    ];
    const catalog = { products, currency: 'USD', platform: 'Fourthwall' };
    if (typeof module !== 'undefined') module.exports = catalog;
    else root.AlphaCityMerchCatalog = catalog;
})(globalThis);
