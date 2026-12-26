(() => {
    'use strict';
    const packageId = '0x008856d5d6d60a088f6153dbe6f7697d19f81d1d0403695c9e9fbaecdc8b29a9';

    // A claim carries the lifetime total for that stake. Keep the latest
    // value per ID, even after unstaking, so repeat refreshes cannot add it twice.
    window.createDistrictFeed = function createDistrictFeed({ includeActive = false } = {}) {
        const cursors = new Map();
        const owners = new Map();
        const claimed = new Map();
        const active = new Set();
        const closed = new Set();

        async function readEvents(name) {
            let cursor = cursors.get(name) || null;
            const seen = new Set();
            for (;;) {
                const result = await window.AlphaCitySui.rpc('suix_queryEvents', [
                    { MoveEventType: packageId + '::city_staking::' + name }, cursor, 100, false,
                ]);
                for (const event of result.data) {
                    const data = event.parsedJson;
                    if (!data?.stake_id) continue;
                    const id = data.stake_id;
                    if (typeof data.staker === 'string' && /^0x[0-9a-f]{1,64}$/i.test(data.staker)) {
                        owners.set(id, data.staker);
                    }
                    if (name === 'CreditsClaimed') claimed.set(id, BigInt(data.lifetime_claimed ?? 0));
                    if (includeActive && BigInt(data.amount ?? data.added_amount ?? 0) > 0n &&
                        (name === 'StakeCreated' || name === 'StakeIncreased')) active.add(id);
                    if (name === 'Unstaked') closed.add(id);
                }
                if (!result.hasNextPage) {
                    if (result.nextCursor && result.data.length) cursors.set(name, result.nextCursor);
                    return;
                }
                if (!result.nextCursor || result.nextCursor === cursor || seen.has(result.nextCursor)) {
                    throw new Error('Invalid district event cursor.');
                }
                cursor = result.nextCursor;
                seen.add(cursor);
            }
        }

        return async function refresh() {
            const names = ['StakeCreated', 'CreditsClaimed'];
            if (includeActive) names.push('StakeIncreased', 'Unstaked');
            const results = await Promise.allSettled(names.map(readEvents));
            const failure = results.find(result => result.status === 'rejected');
            if (failure) {
                // A service may invalidate a paging cursor between refreshes.
                cursors.clear();
                throw failure.reason;
            }
            const creditsByAddress = new Map();
            for (const [id, total] of claimed) {
                const owner = owners.get(id);
                if (owner) creditsByAddress.set(owner, (creditsByAddress.get(owner) || 0n) + total);
            }
            const activeStakers = new Set();
            for (const id of active) {
                if (!closed.has(id) && owners.has(id)) activeStakers.add(owners.get(id));
            }
            return { creditsByAddress, activeStakers };
        };
    };
})();
