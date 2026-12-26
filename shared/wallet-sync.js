// Migrate older sessions once. All current pages use the shared connector,
// which writes the canonical key and dispatches same-tab change events.
(() => {
    'use strict';
    const key = 'alphacity_wallet';
    const legacy = ['ac_staking', 'ac_secrets', 'ac_analyze', 'ac_sluice'];
    const oldAirdropKey = 'alphacity_airdrop_wallet';

    function valid(session) {
        return typeof session?.walletName === 'string' && session.walletName.trim()
            && typeof session.address === 'string' && /^0x[0-9a-f]{1,64}$/i.test(session.address.trim());
    }

    try {
        if (localStorage.getItem(key) === null) {
            let session;
            for (const prefix of legacy) {
                session = {
                    walletName: localStorage.getItem(prefix + '_provider'),
                    address: localStorage.getItem(prefix + '_account'),
                };
                if (valid(session)) break;
            }
            if (!valid(session)) {
                try { session = JSON.parse(localStorage.getItem(oldAirdropKey)); } catch (_) {}
            }
            if (valid(session)) {
                localStorage.setItem(key, JSON.stringify({
                    walletName: session.walletName.trim(),
                    address: session.address.trim(),
                }));
            }
        }
        // A disconnected wallet must never be restored from a stale legacy key.
        for (const prefix of legacy) {
            localStorage.removeItem(prefix + '_provider');
            localStorage.removeItem(prefix + '_account');
        }
        localStorage.removeItem(oldAirdropKey);
    } catch (_) {
        // Private browsing can disable storage. The connector still works in memory.
    }
})();
