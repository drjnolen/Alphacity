(function () {
    'use strict';

    const $ = id => document.getElementById(id);
    const { products } = window.AlphaCityMerchCatalog;
    const fw = window.AlphaCityFourthwall;
    const shop = window.AlphaCityShop;
    const options = fw.options(products);
    const storageKey = 'alphacity.merch.bag.v1';
    const previewNote = 'Preview only. Your bag is saved on this device. Checkout opens when the collection launches.';
    let live = false;
    let saved = true;
    let active = 'all';
    let bag = {};
    let current;
    let selected;
    try { bag = fw.readBag(JSON.parse(localStorage.getItem(storageKey)), products); }
    catch { saved = false; }

    function track(event, properties) {
        try { window.AlphaCityTelemetry?.track(event, properties); } catch {}
    }

    function el(tag, text, className) {
        const node = document.createElement(tag);
        if (text != null) node.textContent = text;
        if (className) node.className = className;
        return node;
    }

    function photo(product, size = 480) {
        return '/merch/images/' + product.id + '-' + size + '.webp';
    }

    function renderGrid() {
        const items = products.filter(p => active === 'all' || p.category === active);
        const sort = $('sort').value;
        if (sort !== 'featured') items.sort((a, b) => (a.price - b.price) * (sort === 'low' ? 1 : -1));
        $('sort-label').textContent = sort === 'featured' ? 'Sort by' : 'Price ' + (sort === 'low' ? '↑' : '↓');
        $('product-count').textContent = '(' + items.length + ')';
        $('product-grid').replaceChildren(...items.map(product => {
            const card = el('button', null, 'card');
            card.dataset.product = product.id;
            card.setAttribute('aria-haspopup', 'dialog');
            const frame = el('span', null, 'frame');
            const image = new Image(480, 480);
            image.alt = '';
            image.loading = 'lazy';
            image.decoding = 'async';
            image.srcset = photo(product) + ' 480w, ' + photo(product, 1000) + ' 1000w';
            image.sizes = '(min-width: 1536px) 475px, (min-width: 1280px) 389px, (min-width: 1024px) 304px, (min-width: 768px) 348px, 46vw';
            image.src = photo(product);
            const plus = el('span', '+', 'plus');
            plus.setAttribute('aria-hidden', 'true');
            frame.append(image, plus);
            card.append(frame, el('strong', product.name), el('span', '$' + product.price, 'price'), el('small', product.finish));
            return card;
        }));
    }

    function showProduct(product) {
        current = product;
        selected = product.sizes ? null : 'one';
        $('zoom').setAttribute('aria-pressed', 'false');
        $('photo').src = photo(product, 1000);
        $('photo').alt = product.name + ' in ' + product.finish;
        $('product-title').textContent = product.name;
        $('price').textContent = '$' + product.price + ' USD · ' + product.finish;
        $('description').textContent = product.description;
        $('detail').textContent = product.detail;
        $('sizes').hidden = !product.sizes;
        $('size-list').replaceChildren(...(product.sizes || []).map(size => {
            const button = el('button', size);
            button.setAttribute('aria-pressed', 'false');
            button.onclick = () => {
                selected = size;
                for (const b of $('size-list').children) b.setAttribute('aria-pressed', b === button);
                updateAdd();
            };
            return button;
        }));
        updateAdd();
        $('product').showModal();
        $('product').scrollTop = 0;
        track('merch_product_click', { product_id: product.id });
    }

    function updateAdd() {
        const full = bag[current.id + ':' + selected] >= fw.limit;
        $('add').disabled = !selected || full;
        $('add').textContent = !selected ? 'Select a size' : full ? 'Bag limit reached' : 'Add to bag · $' + current.price;
        $('add-note').textContent = live ? 'Made to order · Checkout by Fourthwall' : 'Collection preview · Checkout opens soon';
    }

    function change(key, qty) {
        if (qty > fw.limit) return;
        if (qty > 0) bag[key] = qty;
        else delete bag[key];
        try {
            localStorage.setItem(storageKey, JSON.stringify(bag));
            saved = true;
        } catch { saved = false; }
        renderBag();
    }

    function lineItem({ product, key, size }) {
        const qty = bag[key];
        const row = el('div', null, 'item');
        const image = new Image(92, 92);
        image.src = photo(product);
        image.alt = '';
        const info = el('div');
        const label = product.name + (size === 'one' ? '' : ' · ' + size);
        const controls = el('div', null, 'quantity');
        const minus = el('button', '−');
        const plus = el('button', '+');
        const remove = el('button', 'Remove', 'remove');
        controls.append(minus, el('span', qty), plus, remove);
        for (const [button, action, value] of [[minus, 'Decrease', qty - 1], [plus, 'Increase', qty + 1], [remove, 'Remove', 0]]) {
            button.setAttribute('aria-label', action + ' ' + label);
            button.onclick = () => {
                change(key, value);
                const next = $('lines').querySelector('[aria-label="' + action + ' ' + label + '"]');
                if (next && !next.disabled) next.focus();
                else $('continue').focus();
            };
        }
        plus.disabled = qty >= fw.limit;
        info.append(el('strong', label), controls);
        row.append(image, info, el('span', '$' + product.price * qty));
        return row;
    }

    function renderBag() {
        const entries = options.filter(item => bag[item.key]);
        const count = Object.values(bag).reduce((n, qty) => n + qty, 0);
        $('bag-count').textContent = count;
        $('open-bag').setAttribute('aria-label', 'Shopping bag, ' + count + (count === 1 ? ' item' : ' items'));
        $('lines').replaceChildren(...entries.map(lineItem));
        if (!count) $('lines').append(el('p', 'Your bag is empty.'));
        $('totals').hidden = !count;
        $('subtotal').textContent = '$' + entries.reduce((sum, row) => sum + bag[row.key] * row.product.price, 0) + ' USD';
        $('checkout-note').textContent = live ? 'Shipping and tax calculated at Fourthwall checkout.' :
            saved ? previewNote : 'Preview only. Storage is unavailable, so this bag lasts until you leave the page.';
        $('checkout').disabled = !count || !live;
    }

    for (const dialog of document.querySelectorAll('dialog')) {
        dialog.querySelector('.close').onclick = () => dialog.close();
        dialog.onclick = event => {
            if (event.target === dialog) dialog.close();
        };
    }
    for (const button of document.querySelectorAll('[data-filter]')) {
        button.onclick = () => {
            active = button.dataset.filter;
            for (const b of document.querySelectorAll('[data-filter]')) b.setAttribute('aria-pressed', b === button);
            renderGrid();
            track('merch_filter', { category: active });
        };
    }
    $('sort').onchange = renderGrid;
    document.querySelector('main').addEventListener('click', event => {
        const id = event.target.closest('[data-product]')?.dataset.product;
        if (id) showProduct(products.find(p => p.id === id));
    });
    $('zoom').onclick = () => $('zoom').setAttribute('aria-pressed', $('zoom').getAttribute('aria-pressed') !== 'true');
    $('add').onclick = () => {
        if (!selected) return;
        const key = current.id + ':' + selected;
        change(key, (bag[key] || 0) + 1);
        track('merch_add', { product_id: current.id });
        $('product').close();
        $('bag').showModal();
    };
    $('open-bag').onclick = () => $('bag').showModal();
    $('continue').onclick = () => {
        $('bag').close();
        $('collection').scrollIntoView();
        document.querySelector('[data-filter][aria-pressed="true"]').focus({ preventScroll: true });
    };
    window.addEventListener('storage', event => {
        if (event.key !== storageKey && event.key !== null) return;
        try { bag = fw.readBag(JSON.parse(event.newValue), products); } catch { return; }
        renderBag();
        if ($('product').open) updateAdd();
    });
    if (shop) {
        try {
            fw.validate(shop, products);
            live = true;
            $('mode').textContent = 'Made to order · USD';
            $('order-info').textContent = 'Choose a size if needed, add items to your bag and continue to Fourthwall to confirm availability, delivery and payment.';
            $('checkout').textContent = 'Checkout with Fourthwall ↗';
        } catch {
            $('mode').textContent = 'Checkout temporarily unavailable';
        }
    }
    $('checkout').onclick = () => {
        if (!live) return;
        try {
            const url = fw.checkout(shop, products, bag);
            track('merch_checkout', { platform: 'Fourthwall' });
            location.assign(url);
        } catch {
            $('checkout-note').textContent = 'Checkout unavailable. Please refresh and review your bag.';
        }
    };

    function menu(open) {
        $('menu').setAttribute('aria-expanded', open);
        $('nav').classList.toggle('open', open);
    }
    document.addEventListener('click', event => menu(Boolean(event.target.closest('#menu')) && !$('nav').classList.contains('open')));
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && $('nav').classList.contains('open')) {
            menu(false);
            $('menu').focus();
        }
    });
    window.matchMedia('(max-width: 1023px)').addEventListener('change', () => menu(false));
    renderGrid();
    renderBag();
    if (window.AlphaCityWalletConnector) {
        const wallet = window.AlphaCityWalletConnector.create({
            button: $('connect-wallet-btn'),
            onChange: session => track('merch_wallet_state', { connected: Boolean(session?.address) }),
        });
        window.addEventListener('pagehide', event => { if (!event.persisted) wallet?.destroy?.(); });
    }
})();
