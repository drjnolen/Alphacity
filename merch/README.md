# Alpha City Supply · Graphite

The static storefront runs at `/merch/`. Until `merch/shop.js` contains a validated catalog, visitors can try on-site browsing, sizing and a saved bag. Checkout stays disabled. The homepage omits the shop link during preview.

## Publish the listings

Complete Fourthwall onboarding, payout and support settings. Use the public shop's native HTTPS subdomain ending in `.fourthwall.com`. The importer expects that domain to serve the collection directly. A branded domain that redirects the feed needs a separate configuration change.

Create six public listings with the handles below. Prices are per variant in USD before shipping and tax. Use one color per listing. For both tops, offer S, M, L, XL and 2XL at the same retail price. The other four products each need one variant. If the provider's blanks or size premiums change, update the catalog and importer together before launch.

| Listing | URL handle | USD | Blank and design |
|---|---|---:|---|
| Graphite Tee | graphite-tee | 32 | [Comfort Colors 1717](https://products.fourthwall.com/comfort-colors-garment-dyed-heavyweight-t-shirt-dtfx-1), Pepper, small black left chest mark |
| Graphite Hoodie | graphite-hoodie | 54 | [Gildan 18500](https://products.fourthwall.com/gildan-classic-hoodie-dtg?selectedColor=Black), black, small gray center chest mark |
| Graphite Neck Wrap | graphite-neck-wrap | 22 | [Sublicolor 651](https://products.fourthwall.com/all-over-print-neck-gaiter-all-over-print), charcoal chevrons, cyan triangle |
| Graphite Mug | graphite-mug | 18 | [Black glossy mug](https://products.fourthwall.com/black-glossy-mug), 11 oz, gray Alpha mark |
| Last Train Desk Mat | last-train-desk-mat | 32 | [Allcolor SP70018](https://products.fourthwall.com/desk-mat-155-x-315), 31.5 × 15.5 in |
| Crew Sticker Sheet | crew-sticker-sheet | 11 | [Allcolor 5495](https://products.fourthwall.com/kiss-cut-sticker-sheet-with-custom-background-sticker), four characters and a wordmark |

The storefront images are rendered mockups. Use the provider's print templates and separate artwork, including the original `mint2/assets/alpha.svg` mark. Review garment contrast, logo placement, wrap seams, sticker cut lines, and the desk mat's resolution and bleed on samples. The 1672 px scene is only about 53 ppi over the full mat. Prepare a higher-resolution master. Check descriptions, sizing, photos and color against final samples, including whether the tee has the depicted washed finish.

## Connect the shop

From the repository root with Node 22 or newer, substitute the actual public shop URL. No tokens, API credentials or wallet connections are needed.

```sh
node scripts/merch-shop.cjs https://YOUR-SHOP.fourthwall.com
```

The dry run reads Fourthwall's [public collection feed](https://docs.fourthwall.com/shop-apis/shop-feeds) and prints the variants. Check the shop identity, colors, sizes and prices. The importer validates the six handles, variant counts, distinct UUIDs, price, USD currency, size labels and published availability. It cannot verify the printed artwork or determine whether the chosen color is correct.

After review, generate the live configuration, run the checks and inspect the diff.

```sh
node scripts/merch-shop.cjs https://YOUR-SHOP.fourthwall.com --activate
node --test tests/merch-page.test.cjs
git diff -- merch/shop.js
```

The generated file contains public identifiers only. The site creates a [Fourthwall direct checkout link](https://docs.fourthwall.com/shop-apis/cart-checkout-endpoint) with variant UUIDs, quantities and USD. No payment details pass through Alpha City. Prices and available options are a snapshot. Repeat the import whenever listings change. A failed import leaves the previous file intact. Setting `window.AlphaCityShop = null;` in `merch/shop.js` and redeploying restores preview.

Before publishing, open a local build, add different sizes and quantities, and verify the actual Fourthwall checkout domain, products, totals, destinations and support links. Stop before payment unless placing an authorized test order. Include the updated configuration with the Pages deployment. Add a homepage link when ready to announce the shop.

## Verification

Run `node --test tests/*.test.cjs`. After the site build, the existing `node tests/site.browser.cjs` suite with Playwright checks the staged page including the cart. Browser fixtures do not place orders. The Pages staging script includes only the page assets and runtime files, excluding this guide and the import tool.
