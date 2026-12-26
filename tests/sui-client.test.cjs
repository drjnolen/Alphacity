const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

global.window = global;
const bundle = fs.readFileSync(path.join(__dirname, '..', 'shared', 'sui-client.js'), 'utf8');
vm.runInThisContext(bundle, { filename: 'shared/sui-client.js' });

const { createSuiDataLayer, legacyMoveJson, legacyObject } = AlphaCitySuiBundle;

function mockLayer(
    graphqlResponder = () => ({ data: {} }),
    moveFunctionResponder = async () => ({
        function: {
            visibility: 'public',
            isEntry: false,
            typeParameters: [],
            parameters: [],
            returns: [],
        },
    }),
) {
    const grpcClient = {
        async getBalance() {
            return { balance: { coinType: '0x2::sui::SUI', balance: '42', coinBalance: '40', addressBalance: '2' } };
        },
        async listBalances() {
            return { balances: [{ coinType: '0x2::sui::SUI', balance: '42', coinBalance: '40', addressBalance: '2' }], hasNextPage: false, cursor: null };
        },
        async listCoins() {
            return { objects: [{ objectId: '0x1', version: '7', digest: 'digest', type: '0x2::coin::Coin<0x2::sui::SUI>', balance: '42' }], hasNextPage: false, cursor: null };
        },
        async listOwnedObjects() {
            return {
                objects: [{
                    objectId: '0xstake', version: '9', digest: 'digest',
                    type: '0x0000000000000000000000000000000000000000000000000000000000000abc::staking::Stake', owner: { AddressOwner: '0xowner' },
                    json: { staked_amount: '100', principal: { value: '100' } },
                    display: { output: { name: 'Stake' }, errors: null },
                }],
                hasNextPage: false, cursor: null,
            };
        },
        async getObject({ objectId }) {
            return { object: { objectId, version: '1', digest: 'd', type: '0xabc::m::T', owner: { AddressOwner: '0xowner' }, json: { value: '1' }, display: null } };
        },
        async getObjects({ objectIds }) {
            return { objects: objectIds.map(objectId => ({ objectId, version: '1', digest: 'd', type: '0xabc::m::T', owner: { AddressOwner: '0xowner' }, json: { value: '1' }, display: null })) };
        },
        async getCoinMetadata() {
            return { coinMetadata: { id: '0xmeta', decimals: 9, name: 'Sui', symbol: 'SUI', description: '', iconUrl: '' } };
        },
        async getReferenceGasPrice() {
            return { referenceGasPrice: '100' };
        },
        async simulateTransaction({ transaction }) {
            assert.deepEqual([...transaction], [1, 2, 3]);
            return {
                $kind: 'Transaction',
                Transaction: {
                    epoch: '9',
                    effects: {
                        status: { success: true, error: null },
                        gasUsed: {
                            computationCost: '1000', storageCost: '200', storageRebate: '50', nonRefundableStorageFee: '5',
                        },
                        transactionDigest: 'dry-run-digest',
                        dependencies: ['dependency'],
                    },
                },
            };
        },
        core: {
            async getProtocolConfig() {
                return {
                    protocolConfig: {
                        protocolVersion: '128',
                        featureFlags: { enableEffectsV2: true },
                        attributes: {
                            max_tx_gas: '50000000000000',
                            max_gas_payment_objects: '256',
                            max_tx_size_bytes: '131072',
                            max_pure_argument_size: '16384',
                        },
                    },
                };
            },
        },
        stateService: {
            async getCoinInfo() { return { response: { treasury: { totalSupply: 1000n } } }; },
        },
    };
    return createSuiDataLayer({
        grpcClient,
        graphqlUrls: ['mock'],
        graphqlClients: [{ query: graphqlResponder, getMoveFunction: moveFunctionResponder }],
    });
}

test('wallet and chain receipts distinguish submission, final success and failure', () => {
    const { getTransactionReceipt } = mockLayer();
    assert.equal(getTransactionReceipt, AlphaCitySuiBundle.getTransactionReceipt);
    assert.deepEqual(getTransactionReceipt({ digest: 'a', effects: 'encoded' }), { digest: 'a', status: 'unknown', error: '' });
    assert.deepEqual(getTransactionReceipt(null), { digest: '', status: 'unknown', error: '' });
    assert.deepEqual(getTransactionReceipt({ Transaction: { digest: 'b', effects: { status: { success: true } } } }),
        { digest: 'b', status: 'success', error: '' });
    assert.deepEqual(getTransactionReceipt({ certificate: { transactionDigest: 'c' }, effects: { status: { status: 'failure', error: 'denied' } } }),
        { digest: 'c', status: 'failure', error: 'denied' });
    assert.deepEqual(getTransactionReceipt({ FailedTransaction: { digest: 'd', status: { success: false, error: { message: 'invalid' } } } }),
        { digest: 'd', status: 'failure', error: 'invalid' });
    assert.equal(getTransactionReceipt({ effects: { status: { success: false } } }).status, 'failure');
    assert.equal(getTransactionReceipt({ effects: { status: 'SUCCESS' } }).status, 'success');
});

test('Move JSON exposes both modern and legacy nested field access', () => {
    const result = legacyMoveJson({ principal: { value: '100' } });
    assert.equal(result.principal.value, '100');
    assert.equal(result.fields.principal.fields.value, '100');
});

test('gRPC balance and object responses retain JSON-RPC shapes', async () => {
    const layer = mockLayer();
    const balance = await layer.rpc('suix_getBalance', ['0xowner', '0x2::sui::SUI']);
    assert.equal(balance.totalBalance, '42');

    const objects = await layer.rpc('suix_getOwnedObjects', [
        '0xowner',
        { filter: { StructType: '0xabc::staking::Stake' }, options: { showContent: true, showDisplay: true } },
        null,
        50,
    ]);
    assert.equal(objects.data[0].data.content.fields.staked_amount, '100');
    assert.equal(objects.data[0].data.content.fields.principal.fields.value, '100');
    assert.equal(objects.data[0].data.display.data.name, 'Stake');
});

test('GraphQL transaction history retains balanceChanges and status shapes', async () => {
    const layer = mockLayer(async ({ query, variables }) => {
        assert.match(query, /QueryTransactions/);
        assert.equal(variables.limit, 50);
        return {
            data: {
                transactions: {
                    pageInfo: { hasPreviousPage: false, startCursor: null },
                    nodes: [{
                        digest: 'tx', sender: { address: '0xowner' },
                        effects: {
                            status: 'SUCCESS', timestamp: '2026-07-11T00:00:00Z',
                            balanceChanges: { nodes: [{ amount: '-10', coinType: { repr: '0x2::sui::SUI' }, owner: { address: '0xowner' } }] },
                        },
                    }],
                },
            },
        };
    });
    const page = await layer.rpc('suix_queryTransactionBlocks', [{ filter: { FromAddress: '0xowner' } }, null, 100, true]);
    assert.equal(page.data[0].effects.status.status, 'success');
    assert.equal(page.data[0].balanceChanges[0].owner.AddressOwner, '0xowner');
    assert.equal(page.data[0].balanceChanges[0].amount, '-10');
});

test('legacy object helper reports missing objects without throwing', () => {
    assert.equal(legacyObject(new Error('missing')).error.message, 'missing');
});

test('staking transaction builder methods retain legacy JSON-RPC response shapes', async () => {
    const layer = mockLayer(undefined, async ({ packageId, moduleName, name }) => {
        assert.equal(packageId, '0x0abc');
        assert.equal(moduleName, 'city_staking');
        assert.equal(name, 'claim_credits');
        return {
            function: {
                visibility: 'public',
                isEntry: false,
                typeParameters: [{ isPhantom: false, constraints: ['key'] }],
                parameters: [
                    {
                        reference: 'immutable',
                        body: {
                            $kind: 'datatype',
                            datatype: { typeName: '0x0abc::city_staking::StakingPool', typeParameters: [] },
                        },
                    },
                    {
                        reference: 'mutable',
                        body: {
                            $kind: 'datatype',
                            datatype: {
                                typeName: '0x0abc::city_staking::UserStake',
                                typeParameters: [{ $kind: 'typeParameter', index: 0 }],
                            },
                        },
                    },
                    {
                        reference: 'immutable',
                        body: {
                            $kind: 'datatype',
                            datatype: {
                                typeName: '0x0000000000000000000000000000000000000000000000000000000000000002::clock::Clock',
                                typeParameters: [],
                            },
                        },
                    },
                    {
                        reference: 'immutable',
                        body: {
                            $kind: 'datatype',
                            datatype: {
                                typeName: '0x0000000000000000000000000000000000000000000000000000000000000002::tx_context::TxContext',
                                typeParameters: [],
                            },
                        },
                    },
                ],
                returns: [],
            },
        };
    });
    assert.equal(await layer.rpc('suix_getReferenceGasPrice'), '100');

    const protocol = await layer.rpc('sui_getProtocolConfig');
    assert.equal(protocol.protocolVersion, '128');
    assert.equal(protocol.attributes.max_tx_gas.u64, '50000000000000');
    assert.equal(protocol.attributes.max_tx_size_bytes.u64, '131072');

    const dryRun = await layer.rpc('sui_dryRunTransactionBlock', ['AQID']);
    assert.equal(dryRun.effects.status.status, 'success');
    assert.equal(dryRun.effects.gasUsed.computationCost, '1000');
    assert.equal(dryRun.effects.gasUsed.storageRebate, '50');

    const moveFunction = await layer.rpc('sui_getNormalizedMoveFunction', [
        '0x0abc',
        'city_staking',
        'claim_credits',
    ]);
    assert.equal(moveFunction.visibility, 'Public');
    assert.deepEqual(moveFunction.typeParameters, [{ abilities: ['Key'] }]);
    assert.equal(moveFunction.parameters[0].Reference.Struct.name, 'StakingPool');
    assert.equal(moveFunction.parameters[0].Reference.Struct.address, '0xabc');
    assert.equal(moveFunction.parameters[1].MutableReference.Struct.typeArguments[0].TypeParameter, 0);
    assert.equal(moveFunction.parameters[2].Reference.Struct.name, 'Clock');

    const txContext = moveFunction.parameters[3].Reference.Struct;
    assert.equal(txContext.address, '0x2');
    assert.equal(txContext.module, 'tx_context');
    assert.equal(txContext.name, 'TxContext');
    assert.equal(moveFunction.parameters.slice(0, -1).length, 3);
});

test('getBalance, getOwnedObjects, and getCoinMetadata fall back to GraphQL when gRPC fails', async () => {
    const failingGrpc = {
        async getBalance() { throw new Error('gRPC blocked'); },
        async listOwnedObjects() { throw new Error('gRPC blocked'); },
        async getCoinMetadata() { throw new Error('gRPC blocked'); },
    };
    const queries = [];
    const layer = createSuiDataLayer({
        grpcClient: failingGrpc,
        graphqlUrls: ['mock'],
        graphqlClients: [{
            async query({ query, variables }) {
                queries.push({ query, variables });
                if (query.includes('GetBalance')) {
                    return { data: { address: { balance: { totalBalance: '999', coinBalance: '900', addressBalance: '99' } } } };
                }
                if (query.includes('QueryObjects')) {
                    return {
                        data: {
                            objects: {
                                pageInfo: { hasNextPage: false, endCursor: null },
                                nodes: [{
                                    address: '0xstake1',
                                    version: '3',
                                    digest: 'd1',
                                    owner: { __typename: 'AddressOwner', address: { address: '0xowner' } },
                                    asMoveObject: {
                                        contents: {
                                            type: { repr: '0x0000000000000000000000000000000000000000000000000000000000000abc::city_staking::UserStake<0x2::sui::SUI>' },
                                            json: { staked_amount: '500', claimed_credits: '10' },
                                        },
                                    },
                                }],
                            },
                        },
                    };
                }
                if (query.includes('GetCoinMetadata')) {
                    return { data: { coinMetadata: { decimals: 9, name: 'Alpha City', symbol: 'CITY', description: '', iconUrl: '' } } };
                }
                return { data: {} };
            },
        }],
    });

    const balance = await layer.rpc('suix_getBalance', ['0xowner', '0x2::sui::SUI']);
    assert.equal(balance.totalBalance, '999');
    assert.equal(balance.addressBalance, '99');

    const owned = await layer.rpc('suix_getOwnedObjects', [
        '0xowner',
        { filter: { StructType: '0xabc::city_staking::UserStake<0x2::sui::SUI>' }, options: { showType: true, showContent: true } },
    ]);
    assert.equal(owned.data.length, 1);
    assert.equal(owned.data[0].data.objectId, '0xstake1');
    assert.equal(owned.data[0].data.content.fields.staked_amount, '500');

    const meta = await layer.rpc('suix_getCoinMetadata', ['0x2::sui::SUI']);
    assert.equal(meta.decimals, 9);
    assert.equal(meta.symbol, 'CITY');
    assert.equal(queries.length, 3);
});

test('bridgeStandardWallet announces wallets to both existing and late app-ready listeners and cleans up', () => {
    const { bridgeStandardWallet } = AlphaCitySuiBundle;
    const listeners = new Map();
    const target = {
        addEventListener(type, fn) {
            const list = listeners.get(type) || [];
            list.push(fn);
            listeners.set(type, list);
        },
        removeEventListener(type, fn) {
            listeners.set(type, (listeners.get(type) || []).filter(item => item !== fn));
        },
        dispatchEvent(event) {
            (listeners.get(event.type) || []).forEach(fn => fn(event));
            return true;
        },
    };
    const seen = new Set();
    const api = {
        register(wallet) {
            seen.add(wallet);
            return () => seen.delete(wallet);
        },
    };
    target.addEventListener('wallet-standard:register-wallet', (event) => event.detail(api));
    const fakeWallet = { id: 'com.mystenlabs.suiwallet.web', name: 'Slush' };
    const dispose = bridgeStandardWallet(fakeWallet, target);
    assert.equal(seen.has(fakeWallet), true);

    const lateSeen = new Set();
    target.dispatchEvent(new CustomEvent('wallet-standard:app-ready', {
        detail: {
            register(wallet) {
                lateSeen.add(wallet);
                return () => lateSeen.delete(wallet);
            },
        },
    }));
    assert.equal(lateSeen.has(fakeWallet), true);

    dispose();
    assert.equal(seen.has(fakeWallet), false);
    assert.equal(lateSeen.has(fakeWallet), false);
});

