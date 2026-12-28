'use strict';
// Run after the production build with Playwright and Chrome or Edge.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = 'http://127.0.0.1:8765';
const types = {
    html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json',
    svg: 'image/svg+xml', webp: 'image/webp', png: 'image/png', mp3: 'audio/mpeg', woff2: 'font/woff2', ttf: 'font/ttf',
};

async function smoke() {
    const { stagePages } = await import('../scripts/stage-pages.mjs');
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'ac-browser-'));
    const output = path.join(temp, 'pages');
    let browser;
    try {
        const { pages, files } = await stagePages(output);
        browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });
        const context = await browser.newContext({ serviceWorkers: 'block' });
        const errors = [];
        // Serve only the staged artifact, with no real wallets or external requests.
        await context.route('**/*', async route => {
            const url = new URL(route.request().url());
            if (url.origin !== origin) return route.abort();
            const name = decodeURIComponent(url.pathname.slice(1)) + (url.pathname.endsWith('/') ? 'index.html' : '');
            if (!pages.has(name) && !files.has(name)) {
                errors.push('Missing ' + name);
                return route.fulfill({ status: 404 });
            }
            await route.fulfill({ path: path.join(output, name), contentType: types[name.split('.').pop()] });
        });
        // Exercise gated interfaces with a synthetic balance cache, never a signer.
        await context.addInitScript(() => {
            if (window !== window.top) return;
            const address = '0x' + '1'.repeat(64);
            if (['/pay/', '/airdrop/', '/intel/'].includes(location.pathname)) {
                localStorage.setItem('alphacity_wallet', JSON.stringify({ address, walletName: 'Fixture' }));
                const threshold = '1000000000000000';
                const cache = { address, status: 'unlocked', threshold, liquid: threshold, staked: '0', verified_at: Date.now() };
                for (const [key, value] of Object.entries(cache)) sessionStorage.setItem('alphacity_gate_' + key, value);
            } else localStorage.removeItem('alphacity_wallet');
        });
        const page = await context.newPage();
        page.setDefaultTimeout(6000);
        page.on('pageerror', error => errors.push(page.url() + ': ' + error.message));
        page.on('console', msg => {
            if (/violates .*content security policy|refused to execute/i.test(msg.text())) errors.push(page.url() + ' ' + msg.text().slice(0, 220));
        });
        for (const name of pages.keys()) {
            const route = '/' + name.replace('index.html', '');
            await page.setViewportSize({ width: 1366, height: 900 });
            await page.goto(origin + route, { waitUntil: 'load' });
            await page.waitForTimeout(160);
            if (new URL(page.url()).pathname !== route || !await page.locator('body').isVisible()) {
                errors.push(route + ' hidden or redirected to ' + page.url());
            }
            for (const width of [1366, 390]) {
                await page.setViewportSize({ width, height: 844 });
                const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
                if (overflow > 1) {
                    const offender = await page.evaluate(() => [...document.querySelectorAll('main *')].find(el => el.getBoundingClientRect().right > innerWidth)?.outerHTML.slice(0, 95));
                    errors.push(route + ' overflow at ' + width + ' by ' + overflow + ' ' + offender);
                }
                if (route === '/') {
                    await page.locator('#the-project img').scrollIntoViewIfNeeded();
                    const images = await page.locator('main img').evaluateAll(images => Promise.all(images.map(async image => {
                        await image.decode();
                        return image.currentSrc;
                    })));
                    assert.equal(new Set(images).size, 5);
                    assert.ok(images.every(url => url.startsWith(origin + '/assets/home/')));
                    if (process.env.SITE_SCREENSHOT_DIR) {
                        await page.screenshot({ path: path.join(process.env.SITE_SCREENSHOT_DIR, 'city-' + width + '.png') });
                        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
                        await page.screenshot({ path: path.join(process.env.SITE_SCREENSHOT_DIR, 'home-' + width + '.png') });
                    }
                }
            }
            if (route === '/') {
                await page.locator('#mobile-menu-button').click();
                assert.ok(await page.locator('#mobile-menu').isVisible());
                await page.keyboard.press('Escape');
                assert.ok(await page.locator('#mobile-menu').isHidden());
            }
            if (route === '/secrets/') {
                assert.ok(await page.locator('#locked-state').isVisible());
                assert.ok(await page.locator('#verified-state').isHidden());
            }
            if (route === '/swap/') {
                await page.evaluate(() => {
                    const owner = '0x' + '2'.repeat(64);
                    const quote = { amount: 1000n, output: 2000n };
                    const simulation = { Transaction: {
                        effects: { status: { success: true }, gasUsed: { computationCost: '8', storageCost: '4', storageRebate: '2' } },
                        balanceChanges: [
                            { address: owner, coinType: '0x2::sui::SUI', amount: '-1010' },
                            { address: owner, coinType: CITY_TYPE, amount: '1990' },
                        ],
                    } };
                    verifySwapEffects(simulation, owner, quote, 0.5);
                    const expectRejected = () => {
                        try { verifySwapEffects(simulation, owner, quote, 0.5); }
                        catch { return; }
                        throw Error('An out-of-quote swap passed validation');
                    };
                    simulation.Transaction.balanceChanges[1].amount = '1989';
                    expectRejected();
                    simulation.Transaction.balanceChanges[1].amount = '1990';
                    simulation.Transaction.balanceChanges.push({ address: owner, coinType: '0x3::example::OTHER', amount: '-1' });
                    expectRejected();
                });
            }
            if (route === '/launchpad/operator/') {
                const example = path.join(output, 'launchpad/operator/example');
                await page.locator('#manifest-file').setInputFiles(path.join(example, 'project.json'));
                await page.waitForFunction(() => document.getElementById('slug').value === 'example-collection');
                await page.locator('#metadata-file').setInputFiles(path.join(example, 'metadata.csv'));
                const folder = path.join(temp, 'media');
                await fs.mkdir(folder);
                for (const filename of ['001.png', '002.png', 'hero.png']) {
                    await fs.copyFile(path.join(output, 'merch/og.png'), path.join(folder, filename));
                }
                await page.locator('#media-files').setInputFiles(folder);
                await page.waitForFunction(() => document.getElementById('media-file-label').textContent.includes('3 files'));
                await page.locator('#platform-treasury').fill('0x' + 'b'.repeat(64));
                assert.ok(await page.locator('#export-bundle').isDisabled());
                await page.locator('#media-release-verified').check();
                assert.ok(await page.locator('#export-bundle').isEnabled(), await page.locator('#validation-messages').innerText());
                const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#export-bundle').click()]);
                const bundle = JSON.parse(await fs.readFile(await download.path(), 'utf8'));
                assert.equal(bundle.collection.id, 'example-collection');
            }
            if (route === '/merch/') {
                await page.locator('[data-filter="home"]').click();
                assert.equal(await page.locator('.card').count(), 2);
                await page.selectOption('#sort', 'low');
                assert.equal(await page.locator('.card').first().getAttribute('data-product'), 'mug');
                await page.locator('.feature').click();
                assert.ok(await page.locator('#add').isDisabled());
                await page.getByRole('button', { name: 'XL', exact: true }).click();
                await page.locator('#add').click();
                await page.locator('[aria-label^="Increase"]').click();
                assert.equal(await page.locator('#subtotal').textContent(), '$108 USD');
                if (!await page.evaluate(() => window.AlphaCityShop)) {
                    assert.ok(await page.locator('#checkout').isDisabled());
                }
                await page.reload();
                await page.locator('#open-bag').click();
                assert.equal(await page.locator('#subtotal').textContent(), '$108 USD');
                await page.locator('.remove').click();
                assert.ok(await page.locator('#totals').isHidden());
                await page.keyboard.press('Escape');
            }
            if (route === '/venture/') {
                for (const action of ['doHireHelp', 'menu', 'doDigTreasure', 'menu', 'startGauntlet', 'selectRoute', 'selectFaction', 'confirmFaction', 'useAbility']) {
                    await page.locator('.screen.active [data-action="' + action + '"]').first().click();
                }
                assert.equal(await page.locator('button.ability-btn:enabled').count(), 0);
            }
            console.log('Checked ' + route);
        }
        assert.deepEqual([...new Set(errors)], []);
    } finally {
        await browser?.close();
        await fs.rm(temp, { recursive: true, force: true });
    }
}
smoke().catch(error => { console.error(error); process.exitCode = 1; });
