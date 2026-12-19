const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const context = vm.createContext({
    TextEncoder, TextDecoder, Uint8Array, ArrayBuffer, DataView,
    URL, URLSearchParams, Headers, Request, Response, fetch, atob, btoa,
    console, setTimeout, clearTimeout, setInterval, clearInterval, Event, structuredClone,
});
context.window = context;
vm.runInContext(fs.readFileSync(path.join(root, 'shared/sui-client.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(root, 'staking/transaction-client.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(root, 'staking/app.js'), 'utf8'), context);

const owner = `0x${'1'.repeat(64)}`;
const digest = '11111111111111111111111111111111';
const cityType = `0x${'0'.repeat(61)}abc::city::CITY`;
const maxAmount = 67322201712345n;

function mockClient({ addressBalance = '100000000', coins = [], failure = false } = {}) {
    const client = context.AlphaCitySuiBundle.createSuiDataLayer().grpcClient;
    // Exercise the real gRPC resolver; only the node's simulation and execution responses are mocked.
    client.transactionExecutionService.simulateTransaction = async (request) => {
        assert.equal(request.doGasSelection, true);
        assert.equal(request.transaction.sender, owner);
        for (const input of request.transaction.kind.data.programmableTransaction.inputs) {
            if (input.objectId && !input.kind) {
                if (input.objectId.endsWith('10') || input.objectId.endsWith('6')) {
                    Object.assign(input, { kind: 3, version: 1n, mutable: !input.objectId.endsWith('6') });
                } else {
                    Object.assign(input, { kind: 2, version: 2n, digest });
                }
            }
        }
        if (failure) throw new Error('Stake is locked');
        if (addressBalance === '0' && !coins.length) throw new Error('No valid gas coins found for the transaction.');
        const useBalance = BigInt(addressBalance) >= 2400000n;
        return { response: { transaction: {
            effects: { status: { success: true } },
            transaction: {
                ...request.transaction,
                gasPayment: { owner, budget: 2400000n, price: 1000n,
                    objects: useBalance ? [] : coins.map(coin => ({ ...coin, version: BigInt(coin.version) })) },
                expiration: useBalance ? { kind: 3, minEpoch: 123n, epoch: 124n, chain: digest, nonce: 1 } : { kind: 1 },
            },
        } } };
    };
    client.executeTransaction = async ({ transaction, signatures }) => {
        assert.ok(transaction instanceof Uint8Array && transaction.length > 0);
        assert.ok(Array.isArray(signatures) && signatures.length === 1);
        return {
            $kind: 'Transaction',
            Transaction: {
                digest: 'signed-and-executed',
                effects: {
                    status: { success: true },
                    transactionDigest: 'signed-and-executed',
                    bcs: 'ZWZmZWN0cw==',
                },
            },
        };
    };
    return client;
}

function layer(config) {
    return context.AlphaCitySuiBundle.createSuiDataLayer({ grpcClient: mockClient(config) });
}

function claimOrUnstakeTx(sui, action = 'claim_credits', stakeObjectIds = ['0x11']) {
    const args = { sender: owner, coinType: cityType, packageId: '0xabc', poolId: '0x10', clockId: '0x6', stakeObjectIds };
    return action === 'claim_credits' ? sui.createClaimTransaction(args) : sui.createUnstakeTransaction(args);
}

for (const action of ['claim_credits', 'unstake']) {
    test(`${action} builds from SUI address balance without gas coin objects`, async () => {
        const sui = layer();
        const tx = claimOrUnstakeTx(sui, action);
        const { transaction, bytes } = await sui.prepareTransaction(tx);
        const data = transaction.getData();
        assert.ok(bytes.length > 0);
        assert.equal(data.sender, owner);
        assert.equal(data.commands[0].MoveCall.function, action);
        assert.equal(data.commands[0].MoveCall.arguments.length, 3);
        assert.equal(data.gasData.budget, '2400000');
        assert.equal(data.gasData.payment.length, 0);
        assert.equal(data.expiration.ValidDuring.minEpoch, '123');
        assert.equal(data.expiration.ValidDuring.maxEpoch, '124');
        assert.deepEqual(await transaction.build(), bytes);
    });
}

test('coin-based gas remains supported when the address balance cannot cover the budget', async () => {
    const coin = { objectId: `0x${'2'.repeat(64)}`, version: '7', digest, balance: '100000000' };
    const sui = layer({ addressBalance: '1', coins: [coin] });
    const { transaction } = await sui.prepareTransaction(claimOrUnstakeTx(sui, 'unstake'));
    assert.equal(transaction.getData().gasData.payment[0].objectId, coin.objectId);
    assert.equal(transaction.getData().gasData.payment[0].version, '7');
});

test('bulk claim and unstake builders preserve every position move call', async () => {
    const sui = layer();
    const tx = claimOrUnstakeTx(sui, 'unstake', ['0x11', '0x12']);
    const { transaction } = await sui.prepareTransaction(tx);
    const commands = transaction.getData().commands;
    assert.equal(commands.length, 2);
    assert.equal(commands[0].MoveCall.function, 'unstake');
    assert.equal(commands[1].MoveCall.function, 'unstake');
});

test('missing gas and failed simulations stop before any signing request', async () => {
    for (const config of [{ addressBalance: '0' }, { failure: true }]) {
        const sui = layer(config);
        context.AlphaCitySui = sui;
        let calls = 0;
        await assert.rejects(context.AlphaCityStakingTransactions.signAndExecute({
            transaction: claimOrUnstakeTx(sui), account: { address: owner },
            wallet: { signAndExecuteTransaction: async () => { calls++; } },
        }), /No valid gas coins|Stake is locked/);
        assert.equal(calls, 0);
    }
});

test('modern Slush feature receives a resolved Transaction and the selected account', async () => {
    const sui = layer();
    context.AlphaCitySui = sui;
    const account = { address: owner };
    let calls = 0;
    const result = await context.AlphaCityStakingTransactions.signAndExecute({
        transaction: claimOrUnstakeTx(sui), account,
        wallet: { features: {
            'sui:signAndExecuteTransaction': { async signAndExecuteTransaction(input) {
                calls++;
                assert.equal(input.account, account);
                assert.equal(input.chain, 'sui:mainnet');
                assert.equal(typeof input.transaction.toJSON, 'function');
                assert.equal(JSON.parse(await input.transaction.toJSON()).gasData.payment.length, 0);
                return { digest: 'executed' };
            } },
            'sui:signAndExecuteTransactionBlock': { async signAndExecuteTransactionBlock() { assert.fail('Legacy API selected'); } },
        } },
    });
    assert.equal(result.digest, 'executed');
    assert.equal(calls, 1);
});

test('sui:signTransaction wallets sign and execute via AlphaCitySui and report effects', async () => {
    const sui = layer();
    context.AlphaCitySui = sui;
    const account = { address: owner };
    let reported = null;
    const result = await context.AlphaCityStakingTransactions.signAndExecute({
        transaction: claimOrUnstakeTx(sui), account,
        wallet: { features: {
            'sui:signTransaction': { async signTransaction(input) {
                assert.equal(input.account, account);
                assert.equal(input.chain, 'sui:mainnet');
                return { bytes: Buffer.from([1, 2, 3]).toString('base64'), signature: 'c2ln' };
            } },
            'sui:reportTransactionEffects': { async reportTransactionEffects(input) {
                reported = input;
            } },
        } },
    });
    assert.equal(result.digest, 'signed-and-executed');
    assert.equal(reported.effects, 'ZWZmZWN0cw==');
    assert.equal(reported.account, account);
    assert.equal(reported.chain, 'sui:mainnet');
});

test('pre-prepared transactions execute directly without rebuilding', async () => {
    const sui = layer();
    context.AlphaCitySui = sui;
    const prepared = await sui.prepareTransaction(claimOrUnstakeTx(sui));
    sui.prepareTransaction = async () => { assert.fail('Should not rebuild a pre-prepared transaction'); };
    const result = await context.AlphaCityStakingTransactions.signAndExecute({
        prepared, account: { address: owner },
        wallet: { features: {
            'sui:signAndExecuteTransaction': { async signAndExecuteTransaction(input) {
                assert.equal(input.transaction, prepared.transaction);
                return { digest: 'retry-executed' };
            } },
        } },
    });
    assert.equal(result.digest, 'retry-executed');
});

test('legacy standard and injected wallets receive built bytes', async () => {
    const sui = layer();
    context.AlphaCitySui = sui;
    const api = { async signAndExecuteTransactionBlock(input) {
        assert.ok(input.transactionBlock.length > 0);
        assert.equal(input.options.showEffects, true);
        return [{ digest: 'legacy-executed' }];
    } };
    for (const wallet of [api, { features: { 'sui:signAndExecuteTransactionBlock': api } }]) {
        const result = await context.AlphaCityStakingTransactions.signAndExecute({
            transaction: claimOrUnstakeTx(sui), wallet, account: owner,
        });
        assert.equal(result.digest, 'legacy-executed');
    }
});

test('wallet rejection is propagated without another execution attempt', async () => {
    const sui = layer();
    context.AlphaCitySui = sui;
    let calls = 0;
    await assert.rejects(context.AlphaCityStakingTransactions.signAndExecute({
        transaction: claimOrUnstakeTx(sui), account: owner,
        wallet: {
            async signAndExecuteTransaction() { calls++; throw new Error('User rejected'); },
            async signAndExecuteTransactionBlock() { assert.fail('Retried execution'); },
        },
    }), /User rejected/);
    assert.equal(calls, 1);
});

test('staking page wires transaction-client before staking/app.js and uses shared builders', () => {
    const html = fs.readFileSync(path.join(root, 'staking/index.html'), 'utf8');
    const app = fs.readFileSync(path.join(root, 'staking/app.js'), 'utf8');
    assert.ok(html.indexOf('/staking/transaction-client.js') < html.indexOf('/staking/app.js'));
    assert.match(app, /AlphaCityStakingTransactions\.signAndExecute\(/);
    assert.match(app, /AlphaCitySui\.createStakeTransaction\(/);
    assert.match(app, /AlphaCitySui\.createClaimTransaction\(/);
    assert.match(app, /AlphaCitySui\.createUnstakeTransaction\(/);
});

function cityLayer(addressBalance, pages) {
    const client = mockClient();
    const cursors = [];
    client.core.getBalance = async ({ coinType, owner: sender }) => {
        assert.equal(coinType, cityType);
        assert.equal(sender, owner);
        const coinBalance = pages.flat().reduce((sum, coin) => sum + BigInt(coin.balance), 0n);
        return { balance: { balance: String(coinBalance + addressBalance), coinBalance: String(coinBalance), addressBalance: String(addressBalance) } };
    };
    client.core.listCoins = async ({ cursor, coinType }) => {
        assert.equal(coinType, cityType);
        cursors.push(cursor);
        const index = Number(cursor || 0);
        return { objects: pages[index] || [], hasNextPage: index + 1 < pages.length, cursor: index + 1 < pages.length ? String(index + 1) : null };
    };
    return { layer: context.AlphaCitySuiBundle.createSuiDataLayer({ grpcClient: client }), cursors };
}
function cityCoin(balance, index = 2) {
    return { objectId: `0x${String(index).repeat(64)}`, version: '1', digest, balance: String(balance) };
}
function stakeWith(sui, amount = maxAmount) {
    return sui.createStakeTransaction({ sender: owner, coinType: cityType, packageId: '0xabc', poolId: '0x10', clockId: '0x6', amount, lockDays: 30 });
}

for (const [name, addressBalance, pages] of [
    ['address balance only', maxAmount, [[]]],
    ['mixed CITY holdings', maxAmount - 1000n, [[cityCoin(1000n)]]],
    ['coin objects across pages', 0n, [[cityCoin(1000n)], [cityCoin(maxAmount - 1000n, 3)]]],
]) {
    test(`max stake resolves ${name} through the actual SDK`, async () => {
        const { layer: sui, cursors } = cityLayer(addressBalance, pages);
        const tx = stakeWith(sui);
        const { transaction, bytes } = await sui.prepareTransaction(tx);
        assert.ok(bytes.length > 0);
        const data = transaction.getData();
        const stake = data.commands.find(command => command.MoveCall?.function === 'stake_new').MoveCall;
        assert.equal(stake.function, 'stake_new');
        assert.equal(stake.typeArguments[0], cityType);
        assert.equal(stake.arguments.length, 4);
        const lock = data.inputs[stake.arguments[2].Input].Pure.bytes;
        assert.equal(Buffer.from(lock, 'base64').readBigUInt64LE(), 30n);
        const withdrawals = data.inputs.filter(i => i.FundsWithdrawal);
        if (addressBalance) {
            assert.equal(withdrawals.length, 1);
            assert.equal(BigInt(withdrawals[0].FundsWithdrawal.reservation.MaxAmountU64), addressBalance);
        } else assert.equal(withdrawals.length, 0);
        assert.equal(cursors.length, pages.length);
        assert.ok(tx.getData().commands[0].$Intent);
        assert.equal(tx.getData().commands[0].$Intent.data.balance, maxAmount);
    });
}

test('actual available CITY below the requested amount stops before wallet signing', async () => {
    const { layer: sui } = cityLayer(10n, [[cityCoin(10n)]]);
    context.AlphaCitySui = sui;
    let signs = 0;
    await assert.rejects(context.AlphaCityStakingTransactions.signAndExecute({
        transaction: stakeWith(sui), account: owner,
        wallet: { async signAndExecuteTransaction() { signs++; } },
    }), /Insufficient balance/);
    assert.equal(signs, 0);
});

test('Max and 100% slider preserve all nine CITY decimals in staking/app.js', () => {
    const app = context.AlphaCityStakingApp;
    const oldDocument = context.document;
    const input = { value: '' };
    const slider = { value: 0 };
    context.document = {
        getElementById: (id) => (id === 'stake-input' ? input : id === 'stake-slider' ? slider : null),
        querySelectorAll: () => [],
    };
    app.state.connected = true;
    app.state.walletBalanceAtomic = maxAmount;
    app.state.cityCoinDecimals = 9;
    try {
        app.applyMaxStake();
        assert.equal(input.value, '67322.201712345');
        assert.equal(slider.value, 100);
        assert.equal(app.parseUnits(input.value), maxAmount);
        app.applyStakeSlider({ target: { value: '100' } });
        assert.equal(input.value, '67322.201712345');
    } finally {
        app.state.connected = false;
        context.document = oldDocument;
    }
});

test('fetchUserStakes paginates every owned UserStake page beyond 50 objects', async () => {
    const app = context.AlphaCityStakingApp;
    const calls = [];
    const makeObj = (idx) => ({
        data: {
            objectId: `0x${idx}`,
            type: `0xpkg::city_staking::UserStake<${cityType}>`,
            content: {
                fields: {
                    staked_amount: String(idx * 1000),
                    lock_days: '30',
                    multiplier_bps: '15000',
                    lock_start_ms: '1000',
                    lock_end_ms: '2000',
                    last_accrual_ms: '1000',
                    unclaimed_credits: '500',
                    claimed_credits: '100',
                },
            },
        },
    });
    const rpc = async (method, params) => {
        calls.push({ method, cursor: params[2] });
        if (!params[2]) {
            return {
                data: Array.from({ length: 50 }, (_, i) => makeObj(i + 1)),
                hasNextPage: true,
                nextCursor: 'page-2',
            };
        }
        return {
            data: [makeObj(51), makeObj(52)],
            hasNextPage: false,
            nextCursor: null,
        };
    };
    const stakes = await app.fetchUserStakes(owner, rpc);
    assert.equal(calls.length, 2);
    assert.equal(stakes.length, 52);
    assert.equal(stakes[0].objectId, '0x52');
});

test('normalizeSuiAddress accepts short and full hex addresses and rejects invalid input', () => {
    const app = context.AlphaCityStakingApp;
    assert.equal(app.normalizeSuiAddress('0xabc'), `0x${'0'.repeat(61)}abc`);
    assert.equal(app.normalizeSuiAddress(owner.toUpperCase()), owner);
    assert.equal(app.normalizeSuiAddress('not-an-address'), '');
    assert.equal(app.normalizeSuiAddress('0x'), '');
});

test('switching active wallet or watched address clears stale account data and blocks watch while connected', () => {
    const app = context.AlphaCityStakingApp;
    const oldSui = context.AlphaCitySui;
    const addrA = `0x${'a'.repeat(64)}`;
    const addrB = `0x${'b'.repeat(64)}`;
    const addrC = `0x${'c'.repeat(64)}`;
    // Fail RPCs so any retained data would visibly stay stale.
    context.AlphaCitySui = {
        rpc: async () => { throw new Error('RPC unavailable'); },
    };
    try {
        app.state.connected = true;
        app.state.walletAddress = addrA;
        app.state.watchedAddress = '';
        app.state.walletBalanceAtomic = 5000n;
        app.state.userStakes = [{ objectId: '0xstakeA', stakedAmountAtomic: 9000n }];

        // While connected, tracking another address is rejected and leaves wallet A active.
        assert.equal(app.setWatchedAddress(addrC), false);
        assert.equal(app.state.watchedAddress, '');
        assert.equal(app.state.walletAddress, addrA);

        // Switching connected wallet from A to B clears A's balance and stakes immediately.
        app.handleWalletChange({ walletName: 'Slush', address: addrB });
        assert.equal(app.state.walletAddress, addrB);
        assert.equal(app.state.walletBalanceAtomic, 0n);
        assert.equal(app.state.userStakes.length, 0);

        // Disconnect, populate read-only data for B, then switch read-only tracking to C.
        app.handleWalletChange(null);
        assert.equal(app.setWatchedAddress(addrB), true);
        app.state.walletBalanceAtomic = 7777n;
        app.state.userStakes = [{ objectId: '0xstakeB', stakedAmountAtomic: 8888n }];

        assert.equal(app.setWatchedAddress(addrC), true);
        assert.equal(app.state.watchedAddress, addrC);
        assert.equal(app.state.walletBalanceAtomic, 0n);
        assert.equal(app.state.userStakes.length, 0);
    } finally {
        app.clearWatchedAddress();
        app.handleWalletChange(null);
        context.AlphaCitySui = oldSui;
    }
});

test('executeTransaction aborts before signing if wallet disconnects or switches during prepareTransaction', async () => {
    const app = context.AlphaCityStakingApp;
    const oldSui = context.AlphaCitySui;
    const oldTxClient = context.AlphaCityStakingTransactions;
    const walletA = { id: 'wallet-a' };
    const walletB = { id: 'wallet-b' };
    const addrA = `0x${'a'.repeat(64)}`;
    const addrB = `0x${'b'.repeat(64)}`;

    for (const scenario of ['account-switch', 'wallet-switch', 'disconnect']) {
        let signCalls = 0;
        let currentConnection = { wallet: walletA, account: { address: addrA }, address: addrA };
        app.state.connected = true;
        app.state.walletAddress = addrA;
        app.state.connector = { getConnection: () => currentConnection };

        context.AlphaCitySui = {
            async prepareTransaction(tx) {
                if (scenario === 'account-switch') {
                    currentConnection = { wallet: walletA, account: { address: addrB }, address: addrB };
                    app.state.walletAddress = addrB;
                } else if (scenario === 'wallet-switch') {
                    currentConnection = { wallet: walletB, account: { address: addrA }, address: addrA };
                } else {
                    currentConnection = null;
                    app.state.connected = false;
                    app.state.walletAddress = '';
                }
                return { transaction: tx, bytes: new Uint8Array([1, 2, 3]) };
            },
        };
        context.AlphaCityStakingTransactions = {
            async signAndExecute() {
                signCalls += 1;
                return { digest: 'should-not-happen' };
            },
        };

        await assert.rejects(
            () => app.executeTransaction({
                actionLabel: 'Claim',
                buildTransaction: () => ({ kind: 'mock-tx' }),
            }),
            /Wallet changed while preparing this transaction/,
        );
        assert.equal(signCalls, 0, `must not sign after ${scenario}`);
    }

    app.state.connector = null;
    app.state.connected = false;
    app.state.walletAddress = '';
    context.AlphaCitySui = oldSui;
    context.AlphaCityStakingTransactions = oldTxClient;
});

