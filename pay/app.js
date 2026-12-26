window.addEventListener('DOMContentLoaded', () => {
    'use strict';

    const Core = window.AlphaCityPaylinkCore;
    const Client = window.AlphaCityPaylinkClient;
    const Config = window.AlphaCityPaylinkConfig;
    const WalletConnector = window.AlphaCityWalletConnector;
    if (!Core || !Client || !Config || !WalletConnector) {
        document.body.textContent = 'Paylink failed to initialize. Refresh the page and try again.';
        return;
    }

    const dom = Object.fromEntries([
        'invoice-form', 'receiver-input', 'reset-receiver-btn', 'receiver-match', 'receiver-error',
        'alternate-confirm-row', 'alternate-confirm', 'token-select', 'amount-input', 'amount-symbol',
        'amount-error', 'custom-token-row', 'custom-token-input', 'verify-token-btn', 'custom-token-status',
        'label-input', 'label-count', 'label-error', 'message-input', 'message-count', 'message-error',
        'review-receiver', 'review-amount', 'create-btn', 'preview-empty', 'preview-created',
        'preview-status-badge', 'qr-canvas', 'created-amount', 'created-label', 'created-message',
        'created-nonce', 'created-url', 'copy-link-btn', 'copy-uri-btn', 'download-qr-btn', 'open-slush-btn',
        'history-search', 'history-empty', 'history-list', 'refresh-all-btn', 'export-btn', 'count-pending',
        'count-paid', 'count-archived', 'connect-wallet-btn', 'toast',
    ].map((id) => [id, document.getElementById(id)]));

    let creatorAddress = null;
    let storageKey = null;
    let invoices = [];
    let selectedInvoiceId = null;
    let activeToken = Config.tokenPresets[0];
    let customToken = null;
    let activeFilter = 'active';
    let refreshTimer = null;
    let polling = false;
    let tokenCheck = 0;
    let invoicesStore = null;
    try { invoicesStore = window.localStorage; } catch (_) {}
    const refreshing = new Set();

    function showToast(message, tone) {
        const el = dom.toast;
        el.textContent = message;
        el.className = 'toast fixed bottom-5 left-1/2 z-50 w-[min(92vw,440px)] -translate-x-1/2 rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur';
        if (tone === 'error') el.classList.add('border-red-400/30', 'bg-red-950/95', 'text-red-100');
        else if (tone === 'success') el.classList.add('border-emerald-400/30', 'bg-emerald-950/95', 'text-emerald-100');
        else el.classList.add('border-slate-700', 'bg-slate-950/95', 'text-slate-200');
        requestAnimationFrame(() => el.classList.add('show'));
        clearTimeout(showToast.timer);
        showToast.timer = setTimeout(() => el.classList.remove('show'), 3200);
    }

    function setError(element, message) {
        if (!element) return;
        element.textContent = message || '';
        element.classList.toggle('hidden', !message);
    }

    function populateTokens() {
        dom['token-select'].replaceChildren();
        Config.tokenPresets.forEach((token, index) => {
            const option = document.createElement('option');
            option.value = String(index);
            option.textContent = `${token.symbol} · ${token.name}`;
            dom['token-select'].append(option);
        });
        const custom = document.createElement('option');
        custom.value = 'custom';
        custom.textContent = 'Custom Sui coin type…';
        dom['token-select'].append(custom);
    }

    function currentToken() {
        return dom['token-select'].value === 'custom' ? customToken : activeToken;
    }

    function draftValidation(renderErrors) {
        const token = currentToken();
        const result = Core.validateInvoiceDraft({
            receiverAddress: dom['receiver-input'].value,
            coinType: token?.coinType || '',
            symbol: token?.symbol || '',
            decimals: token?.decimals,
            amountDisplay: dom['amount-input'].value,
            label: dom['label-input'].value,
            message: dom['message-input'].value,
        });
        let receiverDiffers = false;
        if (result.value) receiverDiffers = result.value.receiverAddress !== creatorAddress;
        else {
            try { receiverDiffers = Core.canonicalizeAddress(dom['receiver-input'].value) !== creatorAddress; }
            catch (_) {}
        }
        dom['alternate-confirm-row'].classList.toggle('hidden', !receiverDiffers);
        dom['receiver-match'].textContent = receiverDiffers ? 'Different destination' : 'Connected wallet';
        dom['receiver-match'].className = receiverDiffers ? 'text-amber-300' : 'text-emerald-400';
        const receiverConfirmed = !receiverDiffers || dom['alternate-confirm'].checked;
        const customReady = dom['token-select'].value !== 'custom' || Boolean(customToken);
        dom['create-btn'].disabled = !creatorAddress || !invoicesStore || !result.valid || !receiverConfirmed || !customReady;

        if (renderErrors) {
            setError(dom['receiver-error'], result.errors.receiverAddress);
            setError(dom['amount-error'], result.errors.amountDisplay);
            setError(dom['label-error'], result.errors.label);
            setError(dom['message-error'], result.errors.message);
        }
        dom['review-receiver'].textContent = result.value?.receiverAddress || '—';
        dom['review-amount'].textContent = result.value ? `${result.value.amountDisplay} ${result.value.symbol}` : '—';
        return { ...result, receiverDiffers, receiverConfirmed, customReady };
    }

    function updateCounters() {
        dom['label-count'].textContent = `${Array.from(dom['label-input'].value).length} / 64`;
        dom['message-count'].textContent = `${Array.from(dom['message-input'].value).length} / 180`;
    }

    function updateTokenUi() {
        const isCustom = dom['token-select'].value === 'custom';
        if (!isCustom) activeToken = Config.tokenPresets[Number(dom['token-select'].value)] || Config.tokenPresets[0];
        dom['custom-token-row'].classList.toggle('hidden', !isCustom);
        const token = currentToken();
        dom['amount-symbol'].textContent = token?.symbol || 'TOKEN';
        draftValidation(false);
    }

    function persistInvoices(next = invoices) {
        Core.saveInvoices(invoicesStore, storageKey, next, Config.maxStoredInvoices);
    }

    function upgradePaylinkUrls(items) {
        let changed = false;
        const upgraded = [];
        const seen = new Set();
        for (const invoice of items) {
            if (invoice.creatorAddress !== creatorAddress || invoice.network !== Config.network ||
                invoice.registryId !== Config.registryId || seen.has(invoice.id)) continue;
            try {
                // Always derive links from the displayed record, never a cached destination.
                const paymentUri = Client.createPaymentUri(invoice);
                const slushUrl = Client.createSlushUniversalUrl(paymentUri, Config.slushPaymentBaseUrl);
                const payerUrl = Client.createPayerRequestUrl({ paymentUri }, Config.payerRequestBaseUrl);
                if (paymentUri !== invoice.paymentUri || slushUrl !== invoice.slushUrl ||
                    payerUrl !== invoice.payerUrl || payerUrl !== invoice.universalUrl) changed = true;
                upgraded.push({ ...invoice, paymentUri, slushUrl, payerUrl, universalUrl: payerUrl });
                seen.add(invoice.id);
            } catch (_) { /* Damaged records are counted and reported below. */ }
        }
        return { invoices: upgraded, changed, skipped: items.length - upgraded.length };
    }

    function formatDate(value) {
        if (!value) return '—';
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return '—';
        return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
    }

    function statusLabel(invoice) {
        if (invoice.archivedAt) return 'Archived';
        return invoice.paymentStatus === 'paid' ? 'Paid' : 'Pending';
    }

    function makeButton(label, action, id, extraClass) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `mini-btn ${extraClass || ''}`;
        button.dataset.action = action;
        button.dataset.id = id;
        button.textContent = label;
        return button;
    }

    function invoiceMatches(invoice, query) {
        if (!query) return true;
        const haystack = [invoice.label, invoice.message, invoice.receiverAddress, invoice.nonce, invoice.transactionDigest, invoice.symbol].join(' ').toLowerCase();
        return haystack.includes(query);
    }

    function filterInvoice(invoice) {
        if (activeFilter === 'all') return true;
        if (activeFilter === 'archived') return Boolean(invoice.archivedAt);
        if (activeFilter === 'paid') return !invoice.archivedAt && invoice.paymentStatus === 'paid';
        return !invoice.archivedAt;
    }

    function renderCounts() {
        dom['count-pending'].textContent = String(invoices.filter((item) => !item.archivedAt && item.paymentStatus === 'pending').length);
        dom['count-paid'].textContent = String(invoices.filter((item) => !item.archivedAt && item.paymentStatus === 'paid').length);
        dom['count-archived'].textContent = String(invoices.filter((item) => item.archivedAt).length);
    }

    function renderHistory() {
        renderCounts();
        const query = dom['history-search'].value.trim().toLowerCase();
        const visible = invoices.filter(filterInvoice).filter((invoice) => invoiceMatches(invoice, query));
        dom['history-list'].replaceChildren();
        dom['history-empty'].classList.toggle('hidden', visible.length > 0);
        dom['history-list'].classList.toggle('hidden', visible.length === 0);
        if (!visible.length) {
            dom['history-empty'].querySelector('div').textContent = invoices.length ? 'No invoices match this view' : 'No invoices yet';
            return;
        }

        visible.forEach((invoice) => {
            const card = document.createElement('article');
            card.className = 'history-card rounded-xl border border-slate-700/70 bg-[#091626]/75 p-4';

            const top = document.createElement('div');
            top.className = 'flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between';
            const left = document.createElement('div');
            left.className = 'min-w-0';
            const status = document.createElement('span');
            const statusClass = invoice.archivedAt ? 'status-archived' : invoice.paymentStatus === 'paid' ? 'status-paid' : 'status-pending';
            status.className = `inline-flex items-center gap-2 rounded-md border px-2 py-1 text-[9px] font-extrabold uppercase tracking-wider ${statusClass}`;
            const dot = document.createElement('span');
            dot.className = `status-dot ${invoice.archivedAt ? 'bg-slate-400' : invoice.paymentStatus === 'paid' ? 'bg-emerald-400' : 'bg-amber-300'}`;
            status.append(dot, document.createTextNode(statusLabel(invoice)));
            const title = document.createElement('h3');
            title.className = 'mt-2 truncate text-sm font-extrabold text-white';
            title.textContent = invoice.label;
            const meta = document.createElement('p');
            meta.className = 'mt-1 font-mono text-[10px] text-slate-500';
            meta.textContent = `${Core.shortAddress(invoice.receiverAddress)} · ${formatDate(invoice.createdAt)}`;
            left.append(status, title, meta);

            const amount = document.createElement('div');
            amount.className = 'shrink-0 sm:text-right';
            const amountMain = document.createElement('div');
            amountMain.className = 'font-mono text-lg font-medium text-white';
            amountMain.textContent = `${invoice.amountDisplay} ${invoice.symbol}`;
            const nonce = document.createElement('div');
            nonce.className = 'mt-1 font-mono text-[9px] text-slate-600';
            nonce.textContent = invoice.nonce;
            amount.append(amountMain, nonce);
            top.append(left, amount);

            const bottom = document.createElement('div');
            bottom.className = 'mt-4 flex flex-col gap-3 border-t border-slate-800 pt-3 sm:flex-row sm:items-center sm:justify-between';
            const evidence = document.createElement('div');
            evidence.className = 'min-w-0 text-[10px] text-slate-500';
            if (invoice.paymentStatus === 'paid' && invoice.transactionDigest) {
                const link = document.createElement('a');
                link.href = `${Config.explorerTransactionBaseUrl}${encodeURIComponent(invoice.transactionDigest)}`;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.className = 'font-mono text-emerald-300 hover:text-emerald-200';
                link.textContent = `Receipt ${Core.shortAddress(invoice.transactionDigest, 9, 6)} ↗`;
                evidence.append(link, document.createTextNode(` · detected ${formatDate(invoice.detectedAt)}`));
            } else if (invoice.lastError) {
                evidence.className += ' text-amber-300/80';
                evidence.textContent = `Status temporarily unavailable · ${formatDate(invoice.lastCheckedAt)}`;
            } else {
                evidence.textContent = invoice.lastCheckedAt ? `Last checked ${formatDate(invoice.lastCheckedAt)}` : 'Not checked yet';
            }

            const actions = document.createElement('div');
            actions.className = 'flex flex-wrap gap-2';
            actions.append(makeButton('View', 'view', invoice.id));
            if (!invoice.archivedAt && invoice.paymentStatus === 'pending') {
                const refresh = makeButton(refreshing.has(invoice.id) ? 'Checking…' : 'Refresh', 'refresh', invoice.id);
                refresh.disabled = refreshing.has(invoice.id);
                actions.append(refresh);
            }
            actions.append(makeButton('Duplicate', 'duplicate', invoice.id));
            actions.append(makeButton(invoice.archivedAt ? 'Restore' : 'Archive', invoice.archivedAt ? 'restore' : 'archive', invoice.id));
            bottom.append(evidence, actions);
            card.append(top, bottom);
            dom['history-list'].append(card);
        });
    }

    async function showInvoice(invoice) {
        if (!invoice) return;
        selectedInvoiceId = invoice.id;
        dom['preview-empty'].classList.add('hidden');
        dom['preview-created'].classList.remove('hidden');
        dom['preview-created'].classList.add('flex');
        dom['preview-status-badge'].textContent = statusLabel(invoice);
        dom['preview-status-badge'].className = `rounded-lg border px-2.5 py-1.5 text-[9px] font-extrabold uppercase tracking-wider ${invoice.archivedAt ? 'status-archived' : invoice.paymentStatus === 'paid' ? 'status-paid' : 'status-pending'}`;
        dom['created-amount'].textContent = `${invoice.amountDisplay} ${invoice.symbol}`;
        dom['created-label'].textContent = invoice.label;
        dom['created-message'].textContent = invoice.message || '';
        dom['created-message'].classList.toggle('hidden', !invoice.message);
        dom['created-nonce'].textContent = invoice.nonce;
        dom['created-url'].textContent = invoice.payerUrl || invoice.universalUrl;
        dom['open-slush-btn'].href = invoice.slushUrl;
        dom['download-qr-btn'].disabled = true;
        dom['qr-canvas'].width = 0;
        try {
            await Client.renderQr(dom['qr-canvas'], invoice.payerUrl || invoice.universalUrl, { width: 320 });
            if (selectedInvoiceId === invoice.id) dom['download-qr-btn'].disabled = false;
        } catch (error) {
            showToast(`Link created, but QR rendering failed: ${error.message}`, 'error');
        }
    }

    async function copyText(value, successMessage) {
        try {
            if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
            else {
                const textarea = document.createElement('textarea');
                textarea.value = value;
                textarea.style.position = 'fixed';
                textarea.style.opacity = '0';
                document.body.append(textarea);
                textarea.select();
                if (!document.execCommand('copy')) throw new Error('Copy was blocked');
                textarea.remove();
            }
            showToast(successMessage, 'success');
        } catch (_) { showToast('Copy failed. Select and copy the link manually.', 'error'); }
    }

    async function createInvoice(event) {
        event.preventDefault();
        const check = draftValidation(true);
        if (!creatorAddress || !invoicesStore || !check.valid || !check.receiverConfirmed || !check.customReady) {
            showToast('Review the highlighted fields before creating the Paylink.', 'error');
            return;
        }
        if (invoices.length >= Config.maxStoredInvoices) {
            showToast(`Local history is limited to ${Config.maxStoredInvoices} invoices. Export and archive older records first.`, 'error');
            return;
        }
        const button = dom['create-btn'];
        const original = button.textContent;
        button.disabled = true;
        button.replaceChildren(Object.assign(document.createElement('span'), { className: 'spinner' }), document.createTextNode('Creating…'));
        try {
            const nonce = crypto.randomUUID();
            const base = {
                ...check.value,
                id: nonce,
                nonce,
                creatorAddress,
                network: Config.network,
                registryId: Config.registryId,
                registryName: Config.registryName,
            };
            const paymentUri = Client.createPaymentUri(base);
            const slushUrl = Client.createSlushUniversalUrl(paymentUri, Config.slushPaymentBaseUrl);
            const payerUrl = Client.createPayerRequestUrl({ ...base, paymentUri }, Config.payerRequestBaseUrl);
            const invoice = Core.createInvoiceRecord({ ...base, paymentUri, slushUrl, payerUrl, universalUrl: payerUrl });
            persistInvoices([invoice, ...invoices]);
            invoices.unshift(invoice);
            renderHistory();
            await showInvoice(invoice);
            dom['amount-input'].value = '';
            dom['label-input'].value = '';
            dom['message-input'].value = '';
            updateCounters();
            draftValidation(false);
            showToast('Paylink created and saved in this browser.', 'success');
        } catch (error) {
            showToast(error.message || 'Unable to create Paylink.', 'error');
        } finally {
            button.textContent = original.trim() || 'Create Paylink';
            draftValidation(false);
        }
    }

    async function verifyCustomToken() {
        const check = ++tokenCheck;
        const button = dom['verify-token-btn'];
        customToken = null;
        updateTokenUi();
        button.disabled = true;
        button.textContent = 'Checking…';
        dom['custom-token-status'].textContent = 'Loading onchain metadata…';
        dom['custom-token-status'].className = 'mt-2 text-xs text-blue-300';
        try {
            const canonical = Core.canonicalizeCoinType(dom['custom-token-input'].value);
            const metadata = await Client.getCoinMetadata(canonical);
            if (check !== tokenCheck) return;
            if (!metadata.symbol) throw new Error('Token metadata has no symbol.');
            customToken = metadata;
            dom['custom-token-status'].textContent = `${metadata.name} · ${metadata.symbol} · ${metadata.decimals} decimals`;
            dom['custom-token-status'].className = 'mt-2 text-xs text-emerald-300';
            updateTokenUi();
        } catch (error) {
            if (check !== tokenCheck) return;
            dom['custom-token-status'].textContent = error.message || 'Token could not be verified.';
            dom['custom-token-status'].className = 'mt-2 text-xs text-red-400';
        } finally {
            button.disabled = false;
            button.textContent = 'Verify token';
            draftValidation(false);
        }
    }

    async function refreshInvoice(id, quiet, batch = false) {
        const history = invoices;
        const item = history.find(invoice => invoice.id === id);
        if (!item || item.paymentStatus === 'paid' || refreshing.has(id)) return;
        refreshing.add(id);
        if (!batch) renderHistory();
        try {
            let update;
            try {
                const record = await Client.getPaymentRecord(item);
                update = record ? { markPaid: true, transactionDigest: record.transactionDigest } : { error: null };
            } catch (error) {
                update = { error: error.message || 'Status temporarily unavailable' };
            }
            // The user can switch wallets, prepend a new invoice or archive this one mid-read.
            if (history !== invoices) return;
            const index = history.findIndex(invoice => invoice.id === id);
            if (index < 0) return;
            history[index] = Core.transitionInvoiceStatus(history[index], { checked: true, ...update });
            if (!batch) persistInvoices();
            if (!quiet) {
                if (update.error) showToast('Status temporarily unavailable. Existing status was preserved.', 'error');
                else if (update.markPaid) showToast('Payment confirmed onchain.', 'success');
                else showToast('No matching payment record yet.');
            }
            if (selectedInvoiceId === id && update.markPaid) await showInvoice(history[index]);
        } catch (error) {
            showToast(error.message || 'Unable to save status.', 'error');
        } finally {
            if (history === invoices) {
                refreshing.delete(id);
                if (!batch) renderHistory();
            }
        }
    }

    async function refreshPending(quiet) {
        if (polling || !creatorAddress || !navigator.onLine || document.hidden) return;
        const history = invoices;
        const pending = history.filter(item => !item.archivedAt && item.paymentStatus === 'pending');
        // Rotate automatic checks through older invoices, even with more than a batch pending.
        pending.sort((a, b) => (a.lastCheckedAt || '').localeCompare(b.lastCheckedAt || ''));
        const queue = quiet ? pending.slice(0, Config.maxAutomaticChecks) : pending;
        if (!queue.length) {
            if (!quiet) showToast('There are no active pending invoices.');
            return;
        }
        polling = true;
        dom['refresh-all-btn'].disabled = true;
        dom['refresh-all-btn'].textContent = 'Checking…';
        async function worker() {
            while (queue.length && history === invoices && !document.hidden) {
                await refreshInvoice(queue.shift().id, true, true);
            }
        }
        try {
            await Promise.all(Array.from({ length: Math.min(Config.maxConcurrentChecks, queue.length) }, worker));
            if (history === invoices) persistInvoices();
        } catch (error) {
            if (history === invoices) showToast(error.message || 'Unable to save payment status.', 'error');
        } finally {
            if (history === invoices) {
                polling = false;
                dom['refresh-all-btn'].disabled = false;
                dom['refresh-all-btn'].textContent = 'Refresh pending';
                renderHistory();
            }
        }
    }

    function duplicateInvoice(invoice) {
        tokenCheck++;
        const presetIndex = Config.tokenPresets.findIndex((token) => Core.canonicalizeCoinType(token.coinType) === invoice.coinType);
        if (presetIndex >= 0) {
            dom['token-select'].value = String(presetIndex);
            activeToken = Config.tokenPresets[presetIndex];
        } else {
            dom['token-select'].value = 'custom';
            customToken = { coinType: invoice.coinType, symbol: invoice.symbol, decimals: invoice.decimals, name: invoice.symbol };
            dom['custom-token-input'].value = invoice.coinType;
            dom['custom-token-status'].textContent = `${invoice.symbol} · ${invoice.decimals} decimals (from saved invoice)`;
            dom['custom-token-status'].className = 'mt-2 text-xs text-emerald-300';
        }
        dom['receiver-input'].value = invoice.receiverAddress;
        dom['amount-input'].value = invoice.amountDisplay;
        dom['label-input'].value = invoice.label;
        dom['message-input'].value = invoice.message;
        dom['alternate-confirm'].checked = false;
        updateTokenUi();
        updateCounters();
        draftValidation(false);
        document.getElementById('invoice-form').scrollIntoView({ behavior: 'smooth', block: 'start' });
        showToast('Invoice copied into a new draft. Creating it will generate a new nonce.');
    }

    function archiveInvoice(id, restore) {
        const index = invoices.findIndex((item) => item.id === id);
        if (index < 0) return;
        invoices[index] = Core.transitionInvoiceStatus(invoices[index], restore ? { restore: true } : { archive: true });
        persistInvoices();
        renderHistory();
        if (selectedInvoiceId === id) showInvoice(invoices[index]);
        showToast(restore ? 'Invoice restored.' : 'Invoice archived locally. The shared link remains usable.');
    }

    function exportCsv() {
        if (!invoices.length) { showToast('There are no invoices to export.'); return; }
        const csv = Core.buildCsv(invoices);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `alpha-city-paylink-${Core.safeFilenamePart(Core.shortAddress(creatorAddress, 8, 6))}-${new Date().toISOString().slice(0, 10)}.csv`;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 0);
        showToast('Invoice history exported.', 'success');
    }

    function bindEvents() {
        dom['invoice-form'].addEventListener('submit', createInvoice);
        const fieldErrorTargets = {
            'receiver-input': ['receiver-error', 'receiverAddress'],
            'amount-input': ['amount-error', 'amountDisplay'],
            'label-input': ['label-error', 'label'],
            'message-input': ['message-error', 'message'],
        };
        ['receiver-input', 'amount-input', 'label-input', 'message-input'].forEach((id) => {
            dom[id].addEventListener('input', () => {
                if (id === 'receiver-input') dom['alternate-confirm'].checked = false;
                updateCounters();
                const result = draftValidation(false);
                const [targetId, errorKey] = fieldErrorTargets[id];
                setError(dom[targetId], result.errors[errorKey]);
            });
            dom[id].addEventListener('blur', () => draftValidation(true));
        });
        dom['alternate-confirm'].addEventListener('change', () => draftValidation(false));
        function clearTokenCheck() {
            tokenCheck++;
            customToken = null;
            dom['custom-token-status'].textContent = 'Metadata must resolve before creating a link.';
            dom['custom-token-status'].className = 'mt-2 text-xs text-slate-500';
            updateTokenUi();
        }
        dom['token-select'].addEventListener('change', clearTokenCheck);
        dom['custom-token-input'].addEventListener('input', clearTokenCheck);
        dom['verify-token-btn'].addEventListener('click', verifyCustomToken);
        dom['reset-receiver-btn'].addEventListener('click', () => {
            dom['receiver-input'].value = creatorAddress;
            dom['alternate-confirm'].checked = false;
            draftValidation(false);
        });
        dom['copy-link-btn'].addEventListener('click', () => {
            const invoice = invoices.find((item) => item.id === selectedInvoiceId);
            if (invoice) copyText(invoice.universalUrl, 'Paylink copied.');
        });
        dom['copy-uri-btn'].addEventListener('click', () => {
            const invoice = invoices.find((item) => item.id === selectedInvoiceId);
            if (invoice) copyText(invoice.paymentUri, 'sui:pay URI copied.');
        });
        dom['download-qr-btn'].addEventListener('click', () => {
            const invoice = invoices.find((item) => item.id === selectedInvoiceId);
            if (!invoice) return;
            try { Client.downloadQr(dom['qr-canvas'], `${Core.safeFilenamePart(invoice.label)}-${invoice.nonce.slice(0, 8)}.png`); }
            catch (error) { showToast(error.message, 'error'); }
        });
        dom['history-search'].addEventListener('input', renderHistory);
        document.querySelectorAll('.history-filter').forEach((button) => button.addEventListener('click', () => {
            activeFilter = button.dataset.filter;
            document.querySelectorAll('.history-filter').forEach((item) => {
                const active = item === button;
                item.classList.toggle('bg-blue-500/20', active);
                item.classList.toggle('text-white', active);
                item.classList.toggle('text-slate-500', !active);
            });
            renderHistory();
        }));
        dom['history-list'].addEventListener('click', async (event) => {
            const button = event.target.closest('button[data-action]');
            if (!button) return;
            const invoice = invoices.find((item) => item.id === button.dataset.id);
            if (!invoice) return;
            if (button.dataset.action === 'view') { await showInvoice(invoice); document.getElementById('preview-heading').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
            if (button.dataset.action === 'refresh') await refreshInvoice(invoice.id, false);
            if (button.dataset.action === 'duplicate') duplicateInvoice(invoice);
            if (button.dataset.action === 'archive') archiveInvoice(invoice.id, false);
            if (button.dataset.action === 'restore') archiveInvoice(invoice.id, true);
        });
        dom['refresh-all-btn'].addEventListener('click', () => refreshPending(false));
        dom['export-btn'].addEventListener('click', exportCsv);
        window.addEventListener('online', () => refreshPending(true));
        document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshPending(true); });
    }

    function loadWalletSession(session) {
        const address = session?.address ? Core.canonicalizeAddress(session.address) : null;
        if (address === creatorAddress) return;
        clearTimeout(refreshTimer);
        tokenCheck++;
        creatorAddress = address;
        storageKey = address ? Core.createStorageKey(Config.network, address) : null;
        selectedInvoiceId = null;
        refreshing.clear();
        polling = false;
        dom['refresh-all-btn'].disabled = !address;
        dom['refresh-all-btn'].textContent = 'Refresh pending';
        dom['invoice-form'].reset();
        dom['receiver-input'].value = address || '';
        dom['alternate-confirm'].checked = false;
        dom['history-search'].value = '';
        dom['preview-empty'].classList.remove('hidden');
        dom['preview-created'].classList.add('hidden');
        dom['preview-created'].classList.remove('flex');
        dom['open-slush-btn'].removeAttribute('href');
        dom['qr-canvas'].width = 0;
        invoices = [];
        if (address && invoicesStore) {
            const loaded = Core.loadInvoices(invoicesStore, storageKey);
            const upgraded = upgradePaylinkUrls(loaded.invoices);
            invoices = upgraded.invoices;
            const skipped = loaded.corruptCount + upgraded.skipped;
            if (skipped) showToast(`${skipped} invalid local invoice record(s) were skipped. Export your remaining history.`, 'error');
            else if (upgraded.changed) {
                try { persistInvoices(); } catch (_) { showToast('Unable to save updated Paylink URLs.', 'error'); }
            }
            if (invoices[0]) showInvoice(invoices[0]);
            refreshTimer = setTimeout(() => refreshPending(true), 1500);
        } else if (address) {
            showToast('Enable browser storage to save Paylinks.', 'error');
        }
        updateTokenUi();
        updateCounters();
        renderHistory();
    }

    function initialize() {
        populateTokens();
        Client.initialize({
            dataLayer: window.AlphaCitySui,
            network: Config.network,
            registryId: Config.registryId,
            registryName: Config.registryName,
            paymentKitPackageId: Config.paymentKitPackageId,
            slushPaymentBaseUrl: Config.slushPaymentBaseUrl,
            payerRequestBaseUrl: Config.payerRequestBaseUrl,
        });
        bindEvents();
        WalletConnector.create({
            button: dom['connect-wallet-btn'],
            onChange: loadWalletSession,
        });
        setInterval(() => refreshPending(true), Config.pollIntervalMs);
    }

    try { initialize(); }
    catch (error) {
        console.error('[paylink] initialization failed', error);
        showToast(error.message || 'Paylink failed to initialize.', 'error');
    }
}, { once: true });
