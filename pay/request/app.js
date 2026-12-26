window.addEventListener('DOMContentLoaded', () => {
    'use strict';

    const RequestClient = window.AlphaCityPaylinkRequest;
    const Config = window.AlphaCityPaylinkConfig;
    const dom = Object.fromEntries([
        'request-content', 'request-error', 'request-error-copy', 'request-title', 'request-memo',
        'request-amount', 'request-receiver-short', 'request-receiver', 'request-token',
        'request-coin-type', 'request-nonce', 'request-status', 'request-status-icon',
        'request-status-title', 'request-status-copy', 'paid-transaction', 'continue-slush',
        'continue-spinner', 'continue-label', 'retry-verification',
    ].map((id) => [id, document.getElementById(id)]));
    let request = null;
    let slushUrl = '';
    let checking = false;

    function shortAddress(address) {
        return `${address.slice(0, 6)}...${address.slice(-4)}`;
    }

    function formatAmount(atomic, decimals) {
        const raw = atomic.toString().padStart(decimals + 1, '0');
        if (!decimals) return raw;
        const whole = raw.slice(0, -decimals);
        const fraction = raw.slice(-decimals).replace(/0+$/, '');
        return fraction ? `${whole}.${fraction}` : whole;
    }

    function setContinue({ enabled, loading, label }) {
        dom['continue-slush'].disabled = !enabled;
        dom['continue-spinner'].classList.toggle('hidden', !loading);
        dom['continue-label'].textContent = label;
    }

    function setStatus(tone, title, copy, digest = null) {
        dom['request-status'].className = `status-${tone} mt-5 rounded-xl border px-4 py-3 text-sm leading-5`;
        dom['request-status-icon'].className = tone === 'checking' ? 'spinner mt-0.5 shrink-0' : 'mt-0.5 shrink-0 font-bold';
        dom['request-status-icon'].textContent = tone === 'checking' ? '' : tone === 'ready' ? '✓' : tone === 'paid' ? '●' : '!';
        dom['request-status-title'].textContent = title;
        dom['request-status-copy'].textContent = copy;
        dom['paid-transaction'].classList.toggle('hidden', !digest);
        if (digest) dom['paid-transaction'].href = `${Config.explorerTransactionBaseUrl}${encodeURIComponent(digest)}`;
    }

    function showInvalid(error) {
        console.error('[paylink-request]', error);
        dom['request-content'].classList.add('hidden');
        dom['request-error-copy'].textContent = error?.message || 'This link is incomplete or malformed. Ask the sender to create a new Paylink.';
        dom['request-error'].classList.remove('hidden');
    }

    function showVerifiedMetadata(metadata) {
        const amount = formatAmount(request.amountAtomic, metadata.decimals);
        dom['request-amount'].textContent = `${amount} ${metadata.symbol}`;
        dom['request-token'].textContent = metadata.name === metadata.symbol
            ? metadata.symbol
            : `${metadata.name} (${metadata.symbol})`;
        if (!metadata.trustedPreset) dom['request-token'].textContent += ' · Custom token';
    }

    async function verify({ navigate = false } = {}) {
        if (checking) return;
        checking = true;
        dom['retry-verification'].classList.add('hidden');
        setStatus('checking', navigate ? 'Rechecking before Slush' : 'Verifying payment status', 'Checking trusted token metadata and confirming this invoice has not already been paid.');
        setContinue({ enabled: false, loading: true, label: navigate ? 'Rechecking…' : 'Verifying request…' });
        try {
            const review = await RequestClient.reviewPaymentRequest(request, Config);
            showVerifiedMetadata(review.metadata);
            if (review.paid) {
                setStatus('paid', 'This invoice is already paid', 'The registry already contains a matching payment record. Slush will not be opened again.', review.transactionDigest);
                setContinue({ enabled: false, loading: false, label: 'Already paid' });
                return;
            }
            const readyCopy = review.metadata.trustedPreset
                ? 'Token metadata matches the trusted Alpha City preset and no matching payment record exists yet.'
                : 'Metadata is confirmed for this custom coin type and no matching payment record exists. Verify the full coin type before continuing.';
            setStatus('ready', 'Verified and unpaid', readyCopy);
            setContinue({ enabled: true, loading: false, label: 'Continue in Slush' });
            if (navigate) window.location.assign(slushUrl);
        } catch (error) {
            console.error('[paylink-request-verification]', error);
            setStatus('error', 'Verification unavailable', 'Alpha City could not safely confirm token metadata and payment status. No wallet will be opened.');
            setContinue({ enabled: false, loading: false, label: 'Verification required' });
            dom['retry-verification'].classList.remove('hidden');
        } finally {
            checking = false;
        }
    }

    try {
        if (!RequestClient || !Config) throw new Error('Payment verification failed to load. Please refresh and try again.');
        request = RequestClient.parsePaymentRequest(window.location.search, Config);
        slushUrl = RequestClient.createSlushUrl(request.paymentUri, Config.slushPaymentBaseUrl);
        dom['request-title'].textContent = request.label || 'Payment request';
        dom['request-receiver-short'].textContent = shortAddress(request.receiverAddress);
        dom['request-receiver'].textContent = request.receiverAddress;
        dom['request-coin-type'].textContent = request.coinType;
        dom['request-nonce'].textContent = `Request ${request.nonce}`;
        if (request.message) {
            dom['request-memo'].textContent = request.message;
            dom['request-memo'].classList.remove('hidden');
        }
        document.title = `${request.label || 'Payment Request'} · Alpha City`;
        dom['request-content'].classList.remove('hidden');
        dom['continue-slush'].addEventListener('click', () => verify({ navigate: true }));
        dom['retry-verification'].addEventListener('click', () => verify());
        verify();
    } catch (error) {
        showInvalid(error);
    }
}, { once: true });
