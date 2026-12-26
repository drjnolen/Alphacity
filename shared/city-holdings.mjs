const CITY_TYPE = '0x308fa16c7aead43e3a49a4ff2e76205ba2a12697234f4fe80a2da66515284060::city::CITY';
const STAKE_TYPE = '0x008856d5d6d60a088f6153dbe6f7697d19f81d1d0403695c9e9fbaecdc8b29a9::city_staking::UserStake<' + CITY_TYPE + '>';

async function stakedBalance(rpc, address) {
    const seen = new Set();
    let cursor = null;
    let staked = 0n;
    do {
        const page = await rpc('suix_getOwnedObjects', [
            address,
            { filter: { StructType: STAKE_TYPE }, options: { showContent: true } },
            cursor, 50,
        ]);
        for (const row of page.data) {
            const fields = row?.data?.content?.fields;
            staked += BigInt(fields?.staked_amount ?? fields?.principal?.fields?.value ?? 0);
        }
        if (!page.hasNextPage) break;
        cursor = page.nextCursor;
        if (!cursor || seen.has(cursor)) throw new Error('Invalid staking page cursor.');
        seen.add(cursor);
    } while (cursor);
    return staked;
}

export async function cityHoldings(rpc, address) {
    if (typeof address !== 'string' || !/^0x[0-9a-f]{1,64}$/i.test(address)) {
        throw new Error('Invalid Sui address.');
    }
    const [balance, staked] = await Promise.all([
        rpc('suix_getBalance', [address, CITY_TYPE]),
        stakedBalance(rpc, address),
    ]);
    const liquid = BigInt(balance.totalBalance);
    return { liquid, staked, total: liquid + staked };
}
