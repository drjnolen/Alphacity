'use strict';

// ================================================================
// CONSTANTS
// ================================================================
const SUI_TYPE   = '0x2::sui::SUI';
const CITY_TYPE  = '0x308fa16c7aead43e3a49a4ff2e76205ba2a12697234f4fe80a2da66515284060::city::CITY';

// Bluefin7k aggregator quote API — used only for the DEX price
// comparison table. Transaction building is handled separately by
// the Aftermath router API.
const AGG_QUOTE_URL = 'https://aggregator.api.sui-prod.bluefin.io/v3/quote';
const DEXES = ['cetus', 'aftermath', 'turbos', 'flowx'];
const MAX_U64 = (1n << 64n) - 1n;
const $ = id => document.getElementById(id);
let quoteRequest = null;
let swapping = false;
let walletVersion = 0;
// ================================================================
// STATE
// ================================================================
// Stored as a percentage (e.g., 0.5 means 0.5%). Converted to decimal (÷100) when passed to APIs.
let currentSlippage     = 0.5;
let currentQuote        = null;  // Bluefin7k aggregator quote (used for displayed pricing / gating)
let connectedAddress    = null;
let walletConnector     = null;
let suiBalance          = null;  // BigInt, in MIST
let suiPriceUsd         = null;
let quoteDebounceTimer  = null;  // Debounce timer for auto-quoting on input

document.getElementById('current-year').textContent = new Date().getFullYear();

// ================================================================
// UTILITIES
// ================================================================
function isValidSuiAddress(a) { return /^0x[0-9a-fA-F]{40,64}$/.test((a || '').trim()); }
function parseSui(value) {
    const amount = String(value).trim();
    if (!/^(?:\d{1,20}(?:\.\d{0,9})?|\.\d{1,9})$/.test(amount)) return null;
    const [whole, fraction = ''] = amount.split('.');
    const mist = BigInt(whole || '0') * 1_000_000_000n + BigInt(fraction.padEnd(9, '0'));
    return mist > 0n && mist <= MAX_U64 ? mist : null;
}

function formatAmount(atomic) {
    const fraction = String(atomic % 1_000_000_000n).padStart(9, '0').replace(/0+$/, '');
    return `${atomic / 1_000_000_000n}${fraction ? '.' + fraction : ''}`;
}

/** AbortSignal with timeout — falls back gracefully for older browsers */
function timeoutSignal(ms) {
    if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
    const c = new AbortController();
    setTimeout(() => c.abort(), ms);
    return c.signal;
}

// ================================================================
// SUI RPC
// ================================================================
async function rpc(method, params) {
    if (!window.AlphaCitySui?.rpc) throw new Error('SUI data client failed to load');
    return window.AlphaCitySui.rpc(method, params);
}

async function fetchSuiBalance(address) {
    const r = await rpc('suix_getBalance', [address, SUI_TYPE]);
    return BigInt(r.totalBalance || '0');
}

/** Fetch SUI price from Pyth Network */
async function fetchSuiPrice() {
    try {
        const res = await fetch(
            'https://hermes.pyth.network/v2/updates/price/latest' +
            '?ids[]=0x23d7315113f5b1d3ba7a83604c44b94d79f4fd69af77f804fc7f920a6dc65744',
            { signal: timeoutSignal(8000) }
        );
        const data = await res.json();
        const p = data?.parsed?.[0]?.price;
        if (p) return parseFloat(p.price) * Math.pow(10, p.expo);
    } catch (_) {}
    return null;
}

// ================================================================
// SLIPPAGE SELECTOR
// ================================================================
document.querySelectorAll('.slippage-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.slippage-btn').forEach(b => {
            b.classList.remove('border-brand-primary', 'text-brand-primary', 'bg-brand-primary/10');
            b.classList.add('border-gray-700', 'text-dark-text-secondary');
        });
        btn.classList.add('border-brand-primary', 'text-brand-primary', 'bg-brand-primary/10');
        btn.classList.remove('border-gray-700', 'text-dark-text-secondary');
        currentSlippage = parseFloat(btn.dataset.slippage);
    });
});

// ================================================================
// MAX BUTTON
// ================================================================
document.getElementById('btn-max-sui').addEventListener('click', () => {
    if (suiBalance === null) return;
    // Reserve 0.05 SUI (50,000,000 MIST) for gas fees.
    // A typical PTB swap costs ~0.01–0.02 SUI; 0.05 SUI gives a comfortable buffer.
    const gasReserve = BigInt(50_000_000);
    const usable     = suiBalance > gasReserve ? suiBalance - gasReserve : 0n;
    $('amount-in').value = formatAmount(usable);
    document.getElementById('amount-in').dispatchEvent(new Event('input'));
});

// ================================================================
// AMOUNT INPUT — live USD estimate
// ================================================================
function resetQuote() {
    clearTimeout(quoteDebounceTimer);
    quoteRequest?.abort();
    quoteRequest = null;
    currentQuote = null;
    $('quote-btn').disabled = swapping;
    $('quote-btn').textContent = 'Get Quote';
    $('amount-out-value').textContent = '—';
    $('amount-out-value').className = 'text-2xl font-bold text-gray-600';
    $('route-label').textContent = 'Best available route';
    $('price-impact-label').textContent = '';
    $('dex-comparison-amount').textContent = '';
    resetDexRows('Enter amount');
    updateSwapBtn();
}

function updateUsd() {
    const amount = parseSui($('amount-in').value);
    const value = amount && suiPriceUsd ? Number(amount) / 1e9 * suiPriceUsd : 0;
    $('usd-value-in').textContent = `≈ $${value.toFixed(2)}`;
}

$('amount-in').addEventListener('input', () => {
    if (swapping) return;
    resetQuote();
    hideStatus();
    updateUsd();
    const amount = parseSui($('amount-in').value);
    $('ext-swap-link').href = build7kSwapUrl(amount ? formatAmount(amount) : null);
    if (amount) quoteDebounceTimer = setTimeout(getQuote, 600);
});

// ================================================================
// STATUS BANNER
// ================================================================
function showStatus(msg, type = 'info') {
    const el = document.getElementById('swap-status');
    const base = 'mt-4 p-3 rounded-lg text-sm text-center animate-fade-in ';
    el.className = base + ({
        success: 'bg-green-900/40 border border-green-700 text-green-300',
        error:   'bg-red-900/40 border border-red-700 text-red-300',
    }[type] || 'bg-dark-bg border border-gray-700 text-dark-text-secondary');
    el.textContent = msg;
    el.classList.remove('hidden');
}
function hideStatus() { document.getElementById('swap-status').classList.add('hidden'); }

// ================================================================
// SWAP BUTTON STATE
// ================================================================
function updateSwapBtn() {
    const btn = document.getElementById('swap-btn');
    if (swapping) return;
    const amount = parseSui($('amount-in').value);

    if (!connectedAddress) {
        btn.disabled   = true;
        btn.textContent = 'Connect Wallet to Swap';
        btn.className  = 'w-full py-4 bg-gray-700 text-gray-400 font-bold text-lg rounded-xl cursor-not-allowed transition-all shadow-lg';
    } else if (!amount) {
        btn.disabled   = true;
        btn.textContent = 'Enter an Amount';
        btn.className  = 'w-full py-4 bg-gray-700 text-gray-400 font-bold text-lg rounded-xl cursor-not-allowed transition-all shadow-lg';
    } else if (currentQuote?.amount !== amount) {
        btn.disabled   = true;
        btn.textContent = 'Get Quote First';
        btn.className  = 'w-full py-4 bg-gray-700 text-gray-400 font-bold text-lg rounded-xl cursor-not-allowed transition-all shadow-lg';
    } else {
        btn.disabled   = false;
        btn.textContent = `Swap ${formatAmount(amount)} SUI → CITY`;
        btn.className  = 'w-full py-4 bg-brand-secondary text-gray-900 font-bold text-lg rounded-xl hover:bg-brand-secondary-hover transition-all shadow-lg shadow-yellow-500/20 hover:-translate-y-0.5';
    }
}

// ================================================================
// DEX COMPARISON TABLE
// ================================================================
function setDexRow(id, text, isBest = false) {
    const row     = document.getElementById('row-' + id);
    const quoteEl = document.getElementById('quote-' + id);
    quoteEl.textContent = text;

    const isLoading     = text === 'Querying…';
    const isUnavailable = text === 'Unavailable' || text === 'N/A';

    quoteEl.className = isBest          ? 'text-green-400 font-semibold text-xs' :
                        isLoading       ? 'text-dark-text-secondary text-xs animate-pulse' :
                        isUnavailable   ? 'text-gray-600 text-xs' :
                                          'text-white text-xs';

    if (isBest) {
        row.classList.add('border-green-500/30', 'bg-green-900/10');
        row.classList.remove('border-gray-700/50', 'bg-dark-bg');
    } else {
        row.classList.remove('border-green-500/30', 'bg-green-900/10');
        row.classList.add('border-gray-700/50', 'bg-dark-bg');
    }
}

function resetDexRows(text) {
    DEXES.forEach(id => setDexRow(id, text));
    // 7k row reset (no isBest styling)
    const quoteEl7k = document.getElementById('quote-7k');
    const row7k     = document.getElementById('row-7k');
    quoteEl7k.textContent = text;
    quoteEl7k.className   = text === 'Querying…' ? 'text-dark-text-secondary text-xs animate-pulse' : 'text-dark-text-secondary text-xs';
    row7k.classList.remove('border-green-500/30', 'bg-green-900/10');
}

async function fetchQuote(amount, sources, signal) {
    const params = new URLSearchParams({ from: SUI_TYPE, to: CITY_TYPE, amount: String(amount), sources });
    const response = await fetch(`${AGG_QUOTE_URL}?${params}`, { signal });
    if (!response.ok) throw new Error(`Quote unavailable (HTTP ${response.status})`);
    const data = await response.json();
    const raw = data?.returnAmountWithDecimal ?? data?.returnAmount;
    if ((typeof raw !== 'string' && !Number.isSafeInteger(raw)) || !/^\d{1,20}$/.test(raw)) {
        throw new Error('Invalid quote amount');
    }
    const output = BigInt(raw);
    if (output <= 0n || output > MAX_U64) throw new Error('No route');
    return { amount, output, data };
}

function displayQuote(quote) {
    const { amount, output, data } = quote;
    const formatted = formatAmount(output);
    $('amount-out-value').textContent = formatted;
    $('amount-out-value').className = 'text-2xl font-bold text-brand-secondary';
    $('quote-7k').textContent = `${formatted} CITY ✓`;
    $('quote-7k').className = 'text-brand-secondary font-semibold text-xs';
    const names = (Array.isArray(data.routes) ? data.routes : [])
        .flatMap(route => route?.hops ?? route?.marketInfos ?? [route])
        .map(hop => hop?.pool?.type ?? hop?.amm ?? hop?.provider)
        .filter(name => typeof name === 'string' && name.length && name.length <= 40)
        .map(name => name.charAt(0).toUpperCase() + name.slice(1));
    $('route-label').textContent = names.length ? `7k estimate via ${[...new Set(names)].join(' → ')}` : '7k estimate';
    const marketSp = Number(data.marketSp ?? data.market_sp);
    if (Number.isFinite(marketSp) && marketSp > 0) {
        const pct = Math.max(0, 1 - marketSp * 1e9 * Number(output) / Number(amount)) * 100;
        $('price-impact-label').textContent = `Price impact: ${pct.toFixed(2)}%`;
        $('price-impact-label').className = pct > 2 ? 'text-xs text-red-400' : 'text-xs text-dark-text-secondary';
    }
}

async function getQuote() {
    if (swapping) return;
    resetQuote();
    const amount = parseSui($('amount-in').value);
    if (!amount) {
        showStatus('Enter a positive SUI amount with up to nine decimal places.', 'error');
        return;
    }

    const request = new AbortController();
    quoteRequest = request;
    const timeout = setTimeout(() => request.abort(), 12_000);
    $('amount-out-value').textContent = 'Fetching…';
    $('amount-out-value').className = 'text-2xl font-bold text-dark-text-secondary animate-pulse';
    $('route-label').textContent = 'Querying DEXes…';
    resetDexRows('Querying…');
    $('dex-comparison-amount').textContent = `(for ${formatAmount(amount)} SUI)`;
    showStatus('Fetching best price across DEXes…');
    $('quote-btn').disabled = true;
    $('quote-btn').textContent = 'Fetching…';

    try {
        const [aggregate, ...results] = await Promise.allSettled(
            [DEXES.join(','), ...DEXES].map(source => fetchQuote(amount, source, request.signal))
        );
        if (quoteRequest !== request) return;

        if (aggregate.status === 'fulfilled') {
            displayQuote(aggregate.value);
            currentQuote = aggregate.value;
            hideStatus();
        } else {
            showStatus('Aggregator unavailable — see individual DEX quotes below.', 'error');
            $('amount-out-value').textContent = '—';
            $('amount-out-value').className = 'text-2xl font-bold text-gray-600';
            $('route-label').textContent = 'No aggregate quote';
            setDexRow('7k', 'Unavailable');
        }
        const best = results.reduce((highest, result) =>
            result.value?.output > highest ? result.value.output : highest, 0n);
        results.forEach((result, i) => {
            const amountOut = result.value?.output;
            setDexRow(DEXES[i], amountOut ? `${formatAmount(amountOut)} CITY` : 'Unavailable', amountOut === best);
        });
    } finally {
        clearTimeout(timeout);
        if (quoteRequest === request) {
            quoteRequest = null;
            $('quote-btn').disabled = false;
            $('quote-btn').textContent = 'Refresh Quote';
            updateSwapBtn();
        }
    }
}

document.getElementById('quote-btn').addEventListener('click', getQuote);

// ================================================================
// 7K.AG DEEP LINK  (fallback / alternative swap)
// ================================================================
/** Build a 7k.ag URL pre-filled for a SUI → CITY swap. */
function build7kSwapUrl(amtSui) {
    // 7k.ag uses `from` and `to` query parameters with full coin types.
    let url = 'https://7k.ag/swap'
            + '?from=' + encodeURIComponent(SUI_TYPE)
            + '&to='   + encodeURIComponent(CITY_TYPE);
    if (amtSui && amtSui > 0) url += '&amount=' + encodeURIComponent(String(amtSui));
    return url;
}

// ================================================================
// EXECUTE SWAP — Aftermath REST API
// ================================================================
document.getElementById('swap-btn').addEventListener('click', executeSwap);

// ── Aftermath Finance REST API ──
// Pure REST approach: the server builds the transaction, we just
// deserialize, sign and execute.  No complex SDK loading required.
const AFTERMATH_API = 'https://aftermath.finance/api';

async function buildSwapViaAftermath(amountInMist, walletAddress, slippage) {
    // Step 1 — get optimal trade route
    const routeRes = await fetch(`${AFTERMATH_API}/router/trade-route`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            coinInType:   SUI_TYPE,
            coinOutType:  CITY_TYPE,
            coinInAmount: amountInMist.toString(),
        }),
        signal: timeoutSignal(15000),
    });
    if (!routeRes.ok) throw new Error(`Aftermath route: HTTP ${routeRes.status}`);
    const route = await routeRes.json();

    // Step 2 — build serialized transaction from route
    const txRes = await fetch(`${AFTERMATH_API}/router/transactions/trade`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            walletAddress,
            completeRoute: route,
            slippage:      slippage / 100,
        }),
        signal: timeoutSignal(15000),
    });
    if (!txRes.ok) throw new Error(`Aftermath tx build: HTTP ${txRes.status}`);

    // The Aftermath API response format has changed between versions:
    // it may return a bare base64 string, or wrap it in an object under
    // various keys (tx, txBytes, txKind, transaction, data).  Parse
    // defensively to handle all known shapes.
    const raw = await txRes.text();
    let txBytes;
    try {
        const obj = JSON.parse(raw);
        txBytes = typeof obj === 'string' ? obj
                : obj.tx ?? obj.txBytes ?? obj.txKind ?? obj.transaction ?? obj.data ?? null;
    } catch {
        // Bare base64 string (not JSON-wrapped)
        txBytes = raw;
    }
    if (!txBytes || typeof txBytes !== 'string') {
        throw new Error('Aftermath returned an unexpected transaction format');
    }
    return txBytes;
}

// Check the router's transaction against the reviewed quote using the independent Sui client.
function verifySwapEffects(simulation, address, quote, slippage) {
    const tx = simulation?.Transaction;
    if (!tx?.effects?.status?.success || !Array.isArray(tx.balanceChanges)) {
        throw new Error('Swap simulation failed. Refresh the quote and try again.');
    }
    const gas = tx.effects.gasUsed;
    const gasCost = BigInt(gas.computationCost) + BigInt(gas.storageCost) - BigInt(gas.storageRebate);
    let sui = 0n;
    let city = 0n;
    for (const change of tx.balanceChanges) {
        if (change.address?.toLowerCase() !== address.toLowerCase()) continue;
        const amount = BigInt(change.amount);
        const coinType = change.coinType.replace(/^0x0+2::/, '0x2::');
        if (coinType === SUI_TYPE) sui += amount;
        else if (coinType === CITY_TYPE) city += amount;
        else if (amount < 0n) throw new Error('Unexpected token debit in the proposed swap.');
    }
    const minOut = (quote.output * BigInt(10000 - slippage * 100) + 9999n) / 10000n;
    if (-sui - gasCost !== quote.amount || city < minOut) {
        throw new Error('The simulated trade differs from the quote or exceeds your slippage tolerance. Refresh the quote.');
    }
}

async function prepareSwap(bytes, address, quote, slippage) {
    const Transaction = window.AlphaCitySui?.Transaction;
    if (!Transaction) throw new Error('SUI SDK not loaded — please refresh and try again');
    const tx = Transaction.from(bytes);
    const sender = tx.getData().sender;
    if (sender && sender.toLowerCase() !== address.toLowerCase()) {
        throw new Error('The router returned a transaction for a different address.');
    }
    tx.setSender(address);
    const prepared = await window.AlphaCitySui.prepareTransaction(tx);
    const simulation = await window.AlphaCitySui.grpcClient.simulateTransaction({
        transaction: prepared.bytes,
        include: { effects: true, balanceChanges: true },
        signal: timeoutSignal(15000),
    });
    verifySwapEffects(simulation, address, quote, slippage);
    return prepared.transaction;
}

function setSwapBusy(busy) {
    swapping = busy;
    for (const control of document.querySelectorAll('#amount-in, #quote-btn, #btn-max-sui, .slippage-btn')) {
        control.disabled = busy;
    }
    $('swap-btn').disabled = busy;
    if (!busy) updateSwapBtn();
}

async function executeSwap() {
    const quote = currentQuote;
    if (swapping || !connectedAddress || !quote || parseSui($('amount-in').value) !== quote.amount) return;
    const expectedAddress = connectedAddress;
    const version = walletVersion;
    const slippage = currentSlippage;
    let requestedSignature = false;
    setSwapBusy(true);
    try {
        showStatus('Preparing swap via Aftermath…');
        $('swap-btn').textContent = 'Building transaction…';
        const bytes = await buildSwapViaAftermath(quote.amount, expectedAddress, slippage);
        $('swap-btn').textContent = 'Checking transaction…';
        const tx = await prepareSwap(bytes, expectedAddress, quote, slippage);
        if (walletVersion !== version || walletConnector.getSession()?.address !== expectedAddress) {
            throw new Error('Wallet changed while preparing this swap. Please try again.');
        }
        if (quote !== currentQuote || parseSui($('amount-in').value) !== quote.amount || currentSlippage !== slippage) {
            throw new Error('Swap settings changed. Refresh the quote before continuing.');
        }

        showStatus('Please confirm in your wallet…');
        $('swap-btn').textContent = 'Confirm in wallet…';
        requestedSignature = true;
        const result = await walletConnector.signAndExecuteTransaction(tx);
        const receipt = window.AlphaCitySui.getTransactionReceipt(result);
        if (receipt.status === 'failure') {
            showStatus(receipt.error || 'The swap failed on-chain.', 'error');
        } else if (receipt.status === 'success') {
            showStatus(`Swap successful! ${receipt.digest || ''}`, 'success');
        } else {
            showStatus(`Confirmation pending. Check your wallet before retrying. ${receipt.digest || ''}`);
        }
        if (version === walletVersion) {
            fetchSuiBalance(expectedAddress).then(balance => {
                if (version !== walletVersion) return;
                suiBalance = balance;
                updateBalanceDisplay();
            }).catch(() => {});
        }
    } catch (error) {
        if (error?.receipt?.status === 'failure') {
            showStatus(error.message, 'error');
        } else if (requestedSignature) {
            showStatus(`Swap unconfirmed. Check your wallet before retrying. ${error.message || ''}`, 'error');
        } else {
            showSwapError(error.message || String(error), build7kSwapUrl(formatAmount(quote.amount)));
        }
    } finally {
        resetQuote();
        setSwapBusy(false);
    }
}

/** Display a swap-error banner with a fallback link to 7k.ag */
function showSwapError(message, deepLink) {
    const el = document.getElementById('swap-status');
    el.className = 'mt-4 p-3 rounded-lg text-sm text-center animate-fade-in bg-red-900/40 border border-red-700 text-red-300';
    // Build the banner content safely using DOM methods to avoid XSS
    el.textContent = '';
    el.appendChild(document.createTextNode('Swap failed: ' + String(message || '')));
    el.appendChild(document.createElement('br'));
    const a = document.createElement('a');
    a.href = deepLink;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.className = 'inline-block mt-2 text-brand-secondary underline hover:text-brand-secondary-hover';
    a.textContent = 'Complete this swap on 7k.ag ↗';
    el.appendChild(a);
    el.classList.remove('hidden');
}

// ================================================================
// WALLET CONNECTION
// ================================================================
const connectBtn = document.getElementById('connect-wallet-btn');

function disconnectWallet() {
    connectedAddress = null;
    suiBalance = null;
    document.getElementById('sui-balance').textContent = '—';
    document.getElementById('btn-max-sui').classList.add('hidden');
    updateSwapBtn();
}

async function handleSharedWalletChange(session) {
    const nextAddress = session?.address || null;
    if (nextAddress === connectedAddress) return;
    const version = ++walletVersion;
    disconnectWallet();
    if (!nextAddress) return;
    if (!isValidSuiAddress(nextAddress)) {
        showStatus('Wallet did not provide a valid Sui address.', 'error');
        return;
    }
    connectedAddress = nextAddress;
    updateSwapBtn();
    try {
        const balance = await fetchSuiBalance(nextAddress);
        if (version !== walletVersion) return;
        suiBalance = balance;
        updateBalanceDisplay();
    } catch (error) {
        if (version === walletVersion) showStatus(error?.message || 'Unable to load the wallet balance.', 'error');
    }
}

function updateBalanceDisplay() {
    if (suiBalance !== null) {
        const suiAmt = (Number(suiBalance) / 1e9).toFixed(4);
        document.getElementById('sui-balance').textContent = `${suiAmt} SUI`;
        document.getElementById('btn-max-sui').classList.remove('hidden');
    }
}

// ================================================================
// INIT
// ================================================================
walletConnector = window.AlphaCityWalletConnector.create({
    button: connectBtn,
    onChange: handleSharedWalletChange,
});
fetchSuiPrice().then(p => { suiPriceUsd = p; updateUsd(); });
