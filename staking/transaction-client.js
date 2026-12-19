(function () {
    'use strict';

    async function reportEffects(wallet, effects, account, chain) {
        const reporter = wallet?.features?.['sui:reportTransactionEffects'];
        if (!effects || typeof reporter?.reportTransactionEffects !== 'function') return;
        try {
            await reporter.reportTransactionEffects({ effects, account, chain });
        } catch (_) {}
    }

    async function signAndExecute({ transaction, prepared: prebuilt = null, wallet, account, chain = 'sui:mainnet' }) {
        const prepared = prebuilt || await window.AlphaCitySui.prepareTransaction(transaction);
        const features = wallet?.features;
        const modernExecute = features ? features['sui:signAndExecuteTransaction'] : wallet;
        const modernSign = features ? features['sui:signTransaction'] : wallet;
        const legacyExecute = features ? features['sui:signAndExecuteTransactionBlock'] : wallet;
        const legacySign = features ? features['sui:signTransactionBlock'] : wallet;
        let result;
        // Select the advertised API once. Never retry an execution after a
        // rejection or transport error: it may already have been submitted.
        if (modernExecute?.signAndExecuteTransaction) {
            result = await modernExecute.signAndExecuteTransaction({
                transaction: prepared.transaction, account, chain,
            });
        } else if (modernSign?.signTransaction) {
            if (!window.AlphaCitySui?.executeSignedTransaction) {
                throw new Error('Sui client cannot execute signed transactions.');
            }
            const signed = await modernSign.signTransaction({
                transaction: prepared.transaction, account, chain,
            });
            result = await window.AlphaCitySui.executeSignedTransaction({
                bytes: signed.bytes,
                signature: signed.signature,
            });
            await reportEffects(wallet, result?.effectsBcs, account, chain);
        } else if (legacyExecute?.signAndExecuteTransactionBlock) {
            result = await legacyExecute.signAndExecuteTransactionBlock({
                transactionBlock: prepared.bytes, account, chain,
                options: { showEffects: true },
            });
        } else if (legacySign?.signTransactionBlock) {
            if (!window.AlphaCitySui?.executeSignedTransaction) {
                throw new Error('Sui client cannot execute signed transactions.');
            }
            const signed = await legacySign.signTransactionBlock({
                transactionBlock: prepared.bytes, account, chain,
            });
            result = await window.AlphaCitySui.executeSignedTransaction({
                bytes: signed.transactionBlockBytes || signed.bytes,
                signature: signed.signature,
            });
        } else {
            throw new Error('This wallet does not support signing Sui transactions.');
        }
        return Array.isArray(result) ? result[0] : result;
    }

    window.AlphaCityStakingTransactions = { signAndExecute };
})();
