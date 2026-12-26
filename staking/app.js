(function (root) {
    'use strict';

    const CITY_COIN_TYPE = '0x308fa16c7aead43e3a49a4ff2e76205ba2a12697234f4fe80a2da66515284060::city::CITY';
    const STAKING_PACKAGE_ID = '0x008856d5d6d60a088f6153dbe6f7697d19f81d1d0403695c9e9fbaecdc8b29a9';
    const STAKING_PACKAGES = [STAKING_PACKAGE_ID];
    const STAKING_POOL_ID = '0x21e7c10a8681d1db998f06863f14348d9a3634a182013bbf5e3866951bfe7721';
    const CLOCK_ID = '0x0000000000000000000000000000000000000000000000000000000000000006';
    const SUI_CHAIN = 'sui:mainnet';
    const EXPLORER_TX_URL = 'https://suiscan.xyz/mainnet/tx/';

    const CREDIT_SCALE = 1_000_000_000n;
    const ACCRUAL_PRECISION = 1_000_000_000_000_000n;
    const MILLISECONDS_PER_HOUR = 3_600_000n;
    const EMISSION_MULTIPLIER = 10n;
    const BASIS_POINTS = 10_000n;
    const PROTOCOL_REFRESH_MS = 60_000;
    const USER_REFRESH_MS = 10_000;
    const UI_TICK_MS = 1_000;

    const RANKS = [
        { min: 0n, max: 3_000n, current: 'Citizen', next: 'Revolutionary', nextMin: 3_001n },
        { min: 3_001n, max: 10_000n, current: 'Revolutionary', next: 'Faction Hero', nextMin: 10_001n },
        { min: 10_001n, max: 30_000n, current: 'Faction Hero', next: 'Faction Leader', nextMin: 30_001n },
        { min: 30_001n, max: 100_000n, current: 'Faction Leader', next: 'District Baron', nextMin: 100_001n },
        { min: 100_001n, max: 300_000n, current: 'District Baron', next: 'Warlord', nextMin: 300_001n },
        { min: 300_001n, max: 1_000_000n, current: 'Warlord', next: 'Sovereign', nextMin: 1_000_001n },
        { min: 1_000_001n, max: 3_000_000n, current: 'Sovereign', next: 'Ascendant', nextMin: 3_000_001n },
        { min: 3_000_001n, max: 9_000_000n, current: 'Ascendant', next: 'God', nextMin: 9_000_001n },
    ];

    const state = {
        connector: null,
        connected: false,
        walletAddress: '',
        watchedAddress: '',
        cityCoinDecimals: 9,
        metadataLoaded: false,
        walletBalanceAtomic: 0n,
        selectedLockDays: 7,
        userStakes: [],
        refreshTimer: null,
        uiTicker: null,
        protocolStatsTimer: null,
        refreshNonce: 0,
        tokenActionTab: 'stake',
        protocolSnapshot: null,
        protocolStats: {
            tvlAtomic: 0n,
            activeStakers: 0,
            leaderboard: [],
            updatedAt: 0,
            error: '',
        },
        pendingRetry: null,
        transactionPending: false,
        positionKey: null,
    };

    function $(id) {
        return typeof document !== 'undefined' ? document.getElementById(id) : null;
    }

    function escapeHtml(value) {
        return String(value ?? '')
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;')
            .replaceAll('"', '&quot;')
            .replaceAll("'", '&#039;');
    }

    function normalizeSuiAddress(value) {
        const raw = String(value || '').trim();
        const match = raw.match(/^0x([0-9a-f]{1,64})$/i);
        if (!match) return '';
        return `0x${match[1].toLowerCase().padStart(64, '0')}`;
    }

    function shortAddress(value) {
        const address = String(value || '');
        return address ? `${address.slice(0, 6)}...${address.slice(-4)}` : '';
    }

    function formatUnits(atomic, decimals = state.cityCoinDecimals, maxFractionDigits = 4) {
        const amount = BigInt(atomic ?? 0n);
        const negative = amount < 0n;
        const abs = negative ? -amount : amount;
        const scale = 10n ** BigInt(decimals);
        const whole = abs / scale;
        const remainder = abs % scale;
        const prefix = negative ? '-' : '';
        if (maxFractionDigits === 0) return `${prefix}${whole.toString()}`;
        const fraction = remainder
            .toString()
            .padStart(decimals, '0')
            .slice(0, maxFractionDigits)
            .replace(/0+$/, '');
        return fraction ? `${prefix}${whole.toString()}.${fraction}` : `${prefix}${whole.toString()}`;
    }

    function parseUnits(value, decimals = state.cityCoinDecimals) {
        const normalized = String(value ?? '').trim();
        if (!normalized) return 0n;
        if (!/^\d*(\.\d*)?$/.test(normalized)) throw new Error('Invalid number format.');
        const [wholePart, fractionPart = ''] = normalized.split('.');
        const whole = wholePart || '0';
        if (fractionPart.length > decimals) throw new Error(`CITY supports at most ${decimals} decimal places.`);
        const fraction = fractionPart.padEnd(decimals, '0');
        return BigInt(whole) * (10n ** BigInt(decimals)) + BigInt(fraction || '0');
    }

    function formatCountdown(remainingMs) {
        if (remainingMs <= 0) return 'Ready to unstake';
        const totalSeconds = Math.floor(remainingMs / 1000);
        const days = Math.floor(totalSeconds / 86_400);
        const hours = Math.floor((totalSeconds % 86_400) / 3_600);
        const minutes = Math.floor((totalSeconds % 3_600) / 60);
        return `${days}d ${hours}h ${minutes}m`;
    }

    function activeAddress() {
        return state.connected ? state.walletAddress : state.watchedAddress;
    }

    function isReadOnlyTracking() {
        return !state.connected && Boolean(state.watchedAddress);
    }

    function activeStakes(stakes = state.userStakes) {
        return (stakes || []).filter((stake) => stake.stakedAmountAtomic > 0n);
    }

    function unlockedStakes(nowMs = Date.now(), stakes = state.userStakes) {
        return activeStakes(stakes).filter((stake) => nowMs >= stake.lockEndMs);
    }

    function sumStaked(stakes) {
        return (stakes || []).reduce((sum, stake) => sum + stake.stakedAmountAtomic, 0n);
    }

    function sumClaimed(stakes = state.userStakes) {
        return (stakes || []).reduce((sum, stake) => sum + (stake.claimedCreditsAtomic || 0n), 0n);
    }

    function getTitle(claimedCreditsAtomic) {
        const whole = BigInt(claimedCreditsAtomic ?? 0n) / CREDIT_SCALE;
        for (const tier of RANKS) {
            if (whole >= tier.min && whole <= tier.max) return tier.current;
        }
        return 'God';
    }

    function getNextRank(claimedCreditsAtomic) {
        const whole = BigInt(claimedCreditsAtomic ?? 0n) / CREDIT_SCALE;
        for (const tier of RANKS) {
            if (whole >= tier.min && whole <= tier.max) {
                const remaining = tier.nextMin > whole ? tier.nextMin - whole : 0n;
                return `${tier.next} (${remaining.toString()} credits)`;
            }
        }
        return 'Max Rank Achieved';
    }

    function calculateAccruedCredits(stake, elapsedMs) {
        const duration = BigInt(elapsedMs ?? 0n);
        if (!stake || duration <= 0n || stake.stakedAmountAtomic <= 0n) return 0n;
        return stake.stakedAmountAtomic
            * duration
            * BigInt(stake.multiplierBps)
            * EMISSION_MULTIPLIER
            * CREDIT_SCALE
            / (MILLISECONDS_PER_HOUR * ACCRUAL_PRECISION * BASIS_POINTS);
    }

    function calculateCurrentUnclaimed(stake, nowMs = Date.now()) {
        if (!stake) return 0n;
        if (stake.stakedAmountAtomic === 0n) return stake.unclaimedCreditsAtomic;
        const accrualEndMs = Math.min(nowMs, stake.lockEndMs);
        if (accrualEndMs <= stake.lastAccrualMs) return stake.unclaimedCreditsAtomic;
        return stake.unclaimedCreditsAtomic + calculateAccruedCredits(stake, BigInt(accrualEndMs - stake.lastAccrualMs));
    }

    function parseStakeObject(object) {
        const data = object?.data || object || {};
        const fields = data.content?.fields || data.fields;
        if (!fields) return null;
        const type = data.type || '';
        const packageId = type.includes('::') ? type.split('::')[0] : STAKING_PACKAGE_ID;
        const principalValue = fields?.principal?.fields?.value ?? fields?.principal?.value;
        return {
            objectId: data.objectId || fields.id?.id || fields.id || '',
            packageId,
            stakedAmountAtomic: BigInt(fields.staked_amount ?? principalValue ?? '0'),
            lockDays: Number(fields.lock_days ?? 0),
            multiplierBps: Number(fields.multiplier_bps ?? 0),
            lockStartMs: Number(fields.lock_start_ms ?? 0),
            lockEndMs: Number(fields.lock_end_ms ?? 0),
            lastAccrualMs: Number(fields.last_accrual_ms ?? 0),
            unclaimedCreditsAtomic: BigInt(fields.unclaimed_credits ?? '0'),
            claimedCreditsAtomic: BigInt(fields.claimed_credits ?? '0'),
        };
    }

    function parseSnapshotStake(stake) {
        if (!stake) return null;
        const lockDays = stake.lockDays != null
            ? Number(stake.lockDays)
            : (stake.multiplierBps >= 20_000 ? 90 : stake.multiplierBps >= 15_000 ? 30 : 7);
        return {
            objectId: stake.objectId || '',
            packageId: STAKING_PACKAGE_ID,
            stakedAmountAtomic: BigInt(stake.stakedAmountAtomic ?? 0n),
            lockDays,
            multiplierBps: Number(stake.multiplierBps ?? 0),
            lockStartMs: Number(stake.lockStartMs ?? 0),
            lockEndMs: Number(stake.lockEndMs ?? 0),
            lastAccrualMs: Number(stake.lastAccrualMs ?? 0),
            unclaimedCreditsAtomic: BigInt(stake.unclaimedCreditsAtomic ?? 0n),
            claimedCreditsAtomic: BigInt(stake.claimedCreditsAtomic ?? 0n),
        };
    }

    function setStatus(message, kind = 'info', options = {}) {
        const banner = $('staking-status');
        if (!banner) return;
        if (!message) {
            banner.classList.add('hidden');
            banner.replaceChildren();
            return;
        }
        const palettes = {
            info: 'border-blue-500/35 bg-blue-500/10 text-blue-200',
            success: 'border-green-500/35 bg-green-500/10 text-green-200',
            warning: 'border-yellow-400/35 bg-yellow-400/10 text-yellow-200',
            error: 'border-red-500/35 bg-red-500/10 text-red-200',
        };
        banner.className = `mb-6 rounded-xl border px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-3 ${palettes[kind] || palettes.info}`;
        banner.replaceChildren();

        const copy = document.createElement('span');
        copy.textContent = message;
        banner.append(copy);

        const actions = document.createElement('div');
        actions.className = 'flex items-center gap-3 shrink-0';

        if (options.txDigest) {
            const link = document.createElement('a');
            link.href = `${EXPLORER_TX_URL}${encodeURIComponent(options.txDigest)}`;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.className = 'underline font-semibold hover:text-white';
            link.textContent = 'View on Suiscan';
            actions.append(link);
        }

        if (typeof options.onRetry === 'function') {
            const retryButton = document.createElement('button');
            retryButton.type = 'button';
            retryButton.className = 'rounded-lg border border-current/40 px-3 py-1 text-xs font-semibold hover:bg-white/10 transition-colors';
            retryButton.textContent = options.retryLabel || 'Retry';
            retryButton.addEventListener('click', options.onRetry);
            actions.append(retryButton);
        }

        if (options.dismissible !== false) {
            const dismiss = document.createElement('button');
            dismiss.type = 'button';
            dismiss.className = 'text-xs opacity-75 hover:opacity-100';
            dismiss.setAttribute('aria-label', 'Dismiss notice');
            dismiss.textContent = 'Dismiss';
            dismiss.addEventListener('click', () => setStatus(''));
            actions.append(dismiss);
        }

        if (actions.childNodes.length) banner.append(actions);
        banner.classList.remove('hidden');
    }

    function updateStakeButton() {
        const button = $('stake-btn');
        const input = $('stake-input');
        if (!button || !input) return;

        let amount;
        try {
            amount = parseUnits(input.value || '0');
        } catch (error) {
            button.textContent = error.message;
            button.disabled = true;
            return;
        }

        if (!state.connected) {
            button.textContent = 'Connect Wallet to Stake';
            button.disabled = true;
        } else if (amount === 0n) {
            button.textContent = 'Enter Amount';
            button.disabled = true;
        } else if (amount > state.walletBalanceAtomic) {
            button.textContent = 'Insufficient Balance';
            button.disabled = true;
        } else {
            button.textContent = 'Stake Now';
            button.disabled = false;
        }

        button.classList.toggle('bg-brand-primary', !button.disabled);
        button.classList.toggle('text-white', !button.disabled);
        button.classList.toggle('hover:bg-brand-primary-hover', !button.disabled);
        button.classList.toggle('cursor-not-allowed', button.disabled);
        button.classList.toggle('bg-gray-700', button.disabled);
        button.classList.toggle('text-gray-400', button.disabled);
    }

    function updateTokenTabs() {
        const stakeTab = $('token-tab-stake');
        const unstakeTab = $('token-tab-unstake');
        const stakeControls = $('stake-controls');
        const unstakeControls = $('unstake-controls');
        if (!stakeTab || !unstakeTab || !stakeControls || !unstakeControls) return;

        const isStake = state.tokenActionTab === 'stake';
        stakeControls.classList.toggle('hidden', !isStake);
        unstakeControls.classList.toggle('hidden', isStake);

        stakeTab.classList.toggle('text-brand-primary', isStake);
        stakeTab.classList.toggle('border-b-2', isStake);
        stakeTab.classList.toggle('border-brand-primary', isStake);
        stakeTab.classList.toggle('bg-dark-bg/50', isStake);
        stakeTab.classList.toggle('text-dark-text-secondary', !isStake);

        unstakeTab.classList.toggle('text-brand-primary', !isStake);
        unstakeTab.classList.toggle('border-b-2', !isStake);
        unstakeTab.classList.toggle('border-brand-primary', !isStake);
        unstakeTab.classList.toggle('bg-dark-bg/50', !isStake);
        unstakeTab.classList.toggle('text-dark-text-secondary', isStake);
    }

    function updateLockSelection() {
        const active = activeStakes();
        const total = sumStaked(active);
        const avgLockDays = total > 0n
            ? Number(active.reduce((sum, stake) => sum + stake.stakedAmountAtomic * BigInt(stake.lockDays), 0n) / total)
            : state.selectedLockDays;
        const avgDisplay = $('avg-lock-display');
        if (avgDisplay) avgDisplay.textContent = `${avgLockDays} Days`;

        if (typeof document === 'undefined') return;
        document.querySelectorAll('.lock-option').forEach((option) => {
            const selected = Number(option.dataset.days) === state.selectedLockDays;
            option.classList.toggle('border-brand-primary', selected);
            option.classList.toggle('text-white', selected);
            option.classList.toggle('shadow-[0_0_15px_rgba(59,130,246,0.15)]', selected);
            option.classList.toggle('border-gray-700', !selected);
            option.classList.toggle('text-dark-text-secondary', !selected);
            option.disabled = false;
            option.classList.remove('opacity-60');
            const caption = option.querySelector('.text-xs');
            if (caption) caption.classList.toggle('text-brand-primary', selected);
        });
    }

    function updateUnstakeSection() {
        const button = $('unstake-btn');
        const unlockAtDisplay = $('unlock-at-display');
        const amountDisplay = $('unstake-amount-display');
        const countdownDisplay = $('unlock-countdown-display');
        const list = $('unstake-positions-list');
        if (!button || !unlockAtDisplay || !amountDisplay || !countdownDisplay) return;

        const address = activeAddress();
        const active = activeStakes();
        if (!address || active.length === 0) {
            button.disabled = true;
            button.textContent = state.connected ? 'Unstake (No Active Stake)' : 'Connect Wallet to Unstake';
            unlockAtDisplay.textContent = 'No active lock';
            amountDisplay.textContent = '0.00 CITY';
            countdownDisplay.textContent = 'No active lock';
            if (list && state.positionKey !== '') {
                state.positionKey = '';
                list.innerHTML = '<p class="text-xs text-gray-500">No stake positions.</p>';
            }
            button.classList.remove('bg-brand-primary', 'text-white');
            button.classList.add('cursor-not-allowed', 'bg-gray-700', 'text-gray-400');
            return;
        }

        const nowMs = Date.now();
        const sorted = [...active].sort((a, b) => a.lockEndMs - b.lockEndMs);
        const unlocked = sorted.filter((stake) => nowMs >= stake.lockEndMs);
        const locked = sorted.filter((stake) => nowMs < stake.lockEndMs);
        const unlockedTotal = sumStaked(unlocked);
        const totalStaked = sumStaked(sorted);
        const canTransact = state.connected;

        amountDisplay.textContent = `${formatUnits(totalStaked)} CITY`;
        if (unlockedTotal > 0n) {
            button.disabled = !canTransact;
            button.textContent = canTransact
                ? `Unstake ${formatUnits(unlockedTotal, state.cityCoinDecimals, state.cityCoinDecimals)} CITY`
                : `Connect Wallet to Unstake (${formatUnits(unlockedTotal)} CITY ready)`;
            if (locked.length === 0) {
                unlockAtDisplay.textContent = 'All stakes unlocked';
                countdownDisplay.textContent = 'Ready to unstake';
            } else {
                const nextUnlock = Math.min(...locked.map((stake) => stake.lockEndMs));
                unlockAtDisplay.textContent = `Next unlock at ${new Date(nextUnlock).toLocaleString()}`;
                countdownDisplay.textContent = formatCountdown(nextUnlock - nowMs);
            }
        } else {
            const nextUnlock = Math.min(...locked.map((stake) => stake.lockEndMs));
            button.disabled = true;
            button.textContent = 'Unstake (Lock Active)';
            unlockAtDisplay.textContent = `Next unlock at ${new Date(nextUnlock).toLocaleString()}`;
            countdownDisplay.textContent = formatCountdown(nextUnlock - nowMs);
        }

        button.classList.toggle('bg-brand-primary', !button.disabled);
        button.classList.toggle('text-white', !button.disabled);
        button.classList.toggle('cursor-not-allowed', button.disabled);
        button.classList.toggle('bg-gray-700', button.disabled);
        button.classList.toggle('text-gray-400', button.disabled);

        if (list) {
            // Keep a position button attached while its confirmation dialog is open.
            const positionKey = JSON.stringify([address, canTransact, sorted.map(stake => [
                stake.objectId, String(stake.stakedAmountAtomic), stake.lockDays, stake.lockEndMs,
                nowMs >= stake.lockEndMs,
            ])]);
            if (positionKey === state.positionKey) {
                list.querySelectorAll('[data-countdown]').forEach(el => {
                    const next = formatCountdown(Number(el.dataset.countdown) - nowMs);
                    if (el.textContent !== next) el.textContent = next;
                });
                return;
            }
            state.positionKey = positionKey;
            list.innerHTML = sorted.map((stake, index) => {
                const isUnlocked = nowMs >= stake.lockEndMs;
                const unlockDate = new Date(stake.lockEndMs).toLocaleString();
                const statusLabel = isUnlocked ? 'Unlocked' : formatCountdown(stake.lockEndMs - nowMs);
                const buttonEnabled = isUnlocked && canTransact;
                const buttonLabel = isUnlocked ? (canTransact ? 'Unstake' : 'Unlocked') : 'Locked';
                return `
                    <div class="rounded-lg border border-gray-700 bg-dark-bg/60 p-3">
                        <div class="flex items-start justify-between gap-3">
                            <div>
                                <p class="text-sm font-semibold text-white">${escapeHtml(formatUnits(stake.stakedAmountAtomic, state.cityCoinDecimals, state.cityCoinDecimals))} CITY</p>
                                <p class="text-xs text-dark-text-secondary">Position #${index + 1} • ${escapeHtml(stake.lockDays)}d lock</p>
                                <p class="text-xs text-dark-text-secondary mt-1">Unlocks: ${escapeHtml(unlockDate)}</p>
                                <p ${isUnlocked ? '' : `data-countdown="${stake.lockEndMs}"`} class="text-xs ${isUnlocked ? 'text-green-400' : 'text-yellow-400'} mt-1">${escapeHtml(statusLabel)}</p>
                            </div>
                            <button
                                type="button"
                                class="unstake-position-btn shrink-0 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${buttonEnabled ? 'bg-brand-primary text-white hover:bg-brand-primary-hover' : 'bg-gray-700 text-gray-400 cursor-not-allowed'}"
                                data-object-id="${escapeHtml(stake.objectId)}"
                                ${buttonEnabled ? '' : 'disabled'}
                            >
                                ${buttonLabel}
                            </button>
                        </div>
                    </div>
                `;
            }).join('');
        }
    }

    function updateProtocolStats() {
        const tvlDisplay = $('tvl-display');
        const updatedDisplay = $('stats-updated-display');
        const leaderboard = $('credits-leaderboard-list');
        if (!tvlDisplay || !updatedDisplay || !leaderboard) return;

        tvlDisplay.textContent = `${formatUnits(state.protocolStats.tvlAtomic)} CITY`;
        if (state.protocolStats.error && state.protocolStats.updatedAt === 0) {
            updatedDisplay.textContent = 'Stats unavailable';
            leaderboard.innerHTML = '<p class="text-sm text-yellow-300">Unable to load leaderboard right now. Refreshing automatically.</p>';
            return;
        }
        updatedDisplay.textContent = state.protocolStats.updatedAt > 0
            ? `Updated ${new Date(state.protocolStats.updatedAt).toLocaleTimeString()}`
            : 'Live on-chain';

        if (!state.protocolStats.leaderboard.length) {
            leaderboard.innerHTML = state.protocolStats.updatedAt > 0
                ? '<p class="text-sm text-dark-text-secondary">No claimed credits yet.</p>'
                : '<p class="text-sm text-dark-text-secondary">Loading leaderboard...</p>';
            return;
        }

        leaderboard.innerHTML = state.protocolStats.leaderboard.map((entry, index) => `
            <div class="flex items-center justify-between rounded-lg bg-dark-bg/70 border border-gray-800 px-3 py-2">
                <div class="flex items-center gap-2 min-w-0">
                    <span class="text-xs text-dark-text-secondary w-5">${index + 1}</span>
                    <span class="text-sm text-white font-mono truncate">${escapeHtml(shortAddress(entry.address))}</span>
                </div>
                <span class="text-sm text-brand-secondary font-semibold">${escapeHtml(formatUnits(entry.creditsAtomic, 9, 2))}</span>
            </div>
        `).join('');
    }

    function updateClaimSection() {
        const button = $('claim-btn');
        const creditsDisplay = $('citizen-credits-display');
        if (!button || !creditsDisplay) return;

        const address = activeAddress();
        const totalPending = address
            ? (state.userStakes || []).reduce((sum, stake) => sum + calculateCurrentUnclaimed(stake), 0n)
            : 0n;
        creditsDisplay.textContent = formatUnits(totalPending);

        if (!state.connected) {
            button.textContent = isReadOnlyTracking() ? 'Connect Wallet to Claim' : 'Connect Wallet';
            button.disabled = true;
        } else if (totalPending === 0n) {
            button.textContent = 'No Rewards Yet';
            button.disabled = true;
        } else {
            button.textContent = 'Claim Rewards';
            button.disabled = false;
        }

        button.classList.toggle('opacity-50', button.disabled);
        button.classList.toggle('cursor-not-allowed', button.disabled);
    }

    function updatePositionSummary() {
        const walletBalance = $('wallet-balance');
        const stakedDisplay = $('staked-display');
        const stakedNftDisplay = $('staked-nft-display');
        const claimedDisplay = $('claimed-credits-display');
        const titleDisplay = $('title-display');
        const nextRankDisplay = $('next-rank-display');
        const rewardRateDisplay = $('reward-rate-display');
        const watchBanner = $('watch-mode-banner');
        const watchAddressLabel = $('watch-mode-address');
        const address = activeAddress();

        if (watchBanner) {
            const readOnly = isReadOnlyTracking();
            watchBanner.classList.toggle('hidden', !readOnly);
            if (readOnly && watchAddressLabel) {
                watchAddressLabel.textContent = shortAddress(state.watchedAddress);
            }
        }

        if (!address) {
            if (walletBalance) walletBalance.textContent = 'Connect Wallet';
            if (stakedDisplay) stakedDisplay.textContent = '0.00 CITY';
            if (stakedNftDisplay) stakedNftDisplay.textContent = '0';
            if (claimedDisplay) claimedDisplay.textContent = '0.00';
            if (titleDisplay) titleDisplay.textContent = 'Citizen';
            if (nextRankDisplay) nextRankDisplay.textContent = 'Revolutionary (3001 credits)';
            if (rewardRateDisplay) rewardRateDisplay.textContent = '0.00 / hr';
            return;
        }

        const active = activeStakes();
        const totalClaimed = sumClaimed();
        if (walletBalance) walletBalance.textContent = `${formatUnits(state.walletBalanceAtomic)} CITY`;
        if (stakedNftDisplay) stakedNftDisplay.textContent = '0';
        if (claimedDisplay) claimedDisplay.textContent = formatUnits(totalClaimed);
        if (titleDisplay) titleDisplay.textContent = getTitle(totalClaimed);
        if (nextRankDisplay) nextRankDisplay.textContent = getNextRank(totalClaimed);

        if (active.length === 0) {
            if (stakedDisplay) stakedDisplay.textContent = '0.00 CITY';
            if (rewardRateDisplay) rewardRateDisplay.textContent = '0.00 / hr';
            return;
        }

        if (stakedDisplay) stakedDisplay.textContent = `${formatUnits(sumStaked(active))} CITY`;
        const hourlyRate = active.reduce((sum, stake) => sum + calculateAccruedCredits(stake, MILLISECONDS_PER_HOUR), 0n);
        if (rewardRateDisplay) rewardRateDisplay.textContent = `+${formatUnits(hourlyRate)} / hr`;
    }

    function renderAll() {
        const input = $('stake-input');
        const slider = $('stake-slider');
        if (input) input.disabled = !state.connected;
        if (slider) slider.disabled = !state.connected;
        updateProtocolStats();
        updateTokenTabs();
        updatePositionSummary();
        updateLockSelection();
        updateClaimSection();
        updateStakeButton();
        updateUnstakeSection();
    }

    async function loadCityMetadata() {
        if (state.metadataLoaded || !root.AlphaCitySui?.rpc) return;
        try {
            const metadata = await root.AlphaCitySui.rpc('suix_getCoinMetadata', [CITY_COIN_TYPE]);
            if (Number.isInteger(metadata?.decimals) && metadata.decimals >= 0 && metadata.decimals <= 18) {
                state.cityCoinDecimals = metadata.decimals;
            }
            state.metadataLoaded = true;
        } catch (error) {
            console.warn('Unable to fetch CITY metadata, defaulting to 9 decimals.', error);
        }
    }

    async function fetchWalletBalance(owner) {
        if (!owner || !root.AlphaCitySui?.rpc) return 0n;
        const result = await root.AlphaCitySui.rpc('suix_getBalance', [owner, CITY_COIN_TYPE]);
        return BigInt(result?.totalBalance || '0');
    }

    async function fetchUserStakes(owner, rpc = root.AlphaCitySui?.rpc) {
        if (!owner || typeof rpc !== 'function') return [];
        const allStakes = [];
        const seenIds = new Set();

        for (const packageId of STAKING_PACKAGES) {
            const structType = `${packageId}::city_staking::UserStake<${CITY_COIN_TYPE}>`;
            let cursor = null;
            const seenCursors = new Set();

            for (;;) {
                const page = await rpc('suix_getOwnedObjects', [
                    owner,
                    {
                        filter: { StructType: structType },
                        options: { showType: true, showContent: true },
                    },
                    cursor,
                    50,
                ]);
                for (const item of page?.data || []) {
                    const parsed = parseStakeObject(item);
                    if (!parsed) continue;
                    const key = parsed.objectId || `${packageId}:${allStakes.length}`;
                    if (seenIds.has(key)) continue;
                    seenIds.add(key);
                    allStakes.push(parsed);
                }
                if (!page?.hasNextPage) break;
                if (!page.nextCursor || seenCursors.has(page.nextCursor)) break;
                seenCursors.add(page.nextCursor);
                cursor = page.nextCursor;
            }
        }

        return allStakes.sort((left, right) => (
            left.stakedAmountAtomic === right.stakedAmountAtomic
                ? 0
                : (left.stakedAmountAtomic > right.stakedAmountAtomic ? -1 : 1)
        ));
    }

    function stakesFromProtocolSnapshot(owner) {
        const canonical = normalizeSuiAddress(owner);
        if (!canonical || !state.protocolSnapshot?.positions?.length) return null;
        return state.protocolSnapshot.positions
            .filter((stake) => normalizeSuiAddress(stake.address) === canonical)
            .map(parseSnapshotStake)
            .filter(Boolean)
            .sort((left, right) => (
                left.stakedAmountAtomic === right.stakedAmountAtomic
                    ? 0
                    : (left.stakedAmountAtomic > right.stakedAmountAtomic ? -1 : 1)
            ));
    }

    async function refreshUserData() {
        const address = activeAddress();
        if (!address) {
            state.walletBalanceAtomic = 0n;
            state.userStakes = [];
            renderAll();
            return;
        }

        const requestNonce = ++state.refreshNonce;
        await loadCityMetadata();
        if (requestNonce !== state.refreshNonce || activeAddress() !== address) return;

        const [balanceResult, stakesResult] = await Promise.allSettled([
            fetchWalletBalance(address),
            fetchUserStakes(address),
        ]);
        if (requestNonce !== state.refreshNonce || activeAddress() !== address) return;

        let hadFailure = false;
        if (balanceResult.status === 'fulfilled') {
            state.walletBalanceAtomic = balanceResult.value;
        } else {
            hadFailure = true;
            console.warn('Unable to fetch CITY wallet balance.', balanceResult.reason);
        }

        if (stakesResult.status === 'fulfilled') {
            state.userStakes = stakesResult.value;
        } else {
            const snapshotFallback = stakesFromProtocolSnapshot(address);
            if (snapshotFallback) {
                state.userStakes = snapshotFallback;
            } else {
                hadFailure = true;
            }
            console.warn('Unable to fetch owned UserStake positions.', stakesResult.reason);
        }

        renderAll();
        if (hadFailure) {
            setStatus(
                'Some on-chain staking data could not be refreshed. Your wallet remains connected.',
                'warning',
                { retryLabel: 'Retry Sync', onRetry: () => refreshUserData() },
            );
        }
    }

    async function refreshProtocolStats() {
        if (!root.AlphaCitySui?.rpc || !root.AlphaCityStakingCredits?.loadSnapshot) return;
        try {
            const snapshot = await root.AlphaCityStakingCredits.loadSnapshot({
                rpc: root.AlphaCitySui.rpc,
                packageIds: STAKING_PACKAGES,
                coinType: CITY_COIN_TYPE,
            });
            state.protocolSnapshot = snapshot;
            state.protocolStats = {
                tvlAtomic: snapshot.tvlAtomic,
                activeStakers: snapshot.activeStakers,
                leaderboard: snapshot.claimedLeaderboard.slice(0, 20).map((entry) => ({
                    address: entry.address,
                    creditsAtomic: entry.claimedCreditsAtomic,
                })),
                updatedAt: Date.now(),
                error: '',
            };
            updateProtocolStats();
        } catch (error) {
            console.warn('Unable to refresh protocol stats.', error);
            state.protocolStats.error = error?.message || 'Unable to load protocol stats.';
            updateProtocolStats();
        }
    }

    function stopTimers() {
        if (state.refreshTimer) {
            clearInterval(state.refreshTimer);
            state.refreshTimer = null;
        }
        if (state.uiTicker) {
            clearInterval(state.uiTicker);
            state.uiTicker = null;
        }
    }

    function startActiveTimers() {
        stopTimers();
        if (!activeAddress()) return;
        state.refreshTimer = setInterval(() => {
            if (!root.document?.hidden && !state.transactionPending) refreshUserData();
        }, USER_REFRESH_MS);
        state.uiTicker = setInterval(() => {
            if (root.document?.hidden || state.transactionPending) return;
            updateClaimSection();
            updateUnstakeSection();
        }, UI_TICK_MS);
    }

    function clearAccountData() {
        state.walletBalanceAtomic = 0n;
        state.userStakes = [];
        const input = $('stake-input');
        const slider = $('stake-slider');
        if (input) input.value = '';
        if (slider) slider.value = 0;
    }

    function handleWalletChange(session) {
        const previousAddress = normalizeSuiAddress(activeAddress());
        state.refreshNonce += 1;
        state.pendingRetry = null;
        if (session?.address) {
            const nextAddress = normalizeSuiAddress(session.address);
            state.connected = true;
            state.walletAddress = session.address;
            state.watchedAddress = '';
            if (previousAddress !== nextAddress) clearAccountData();
            setStatus('');
            renderAll();
            startActiveTimers();
            refreshUserData();
        } else {
            state.connected = false;
            state.walletAddress = '';
            const nextAddress = normalizeSuiAddress(state.watchedAddress);
            if (!state.watchedAddress) {
                clearAccountData();
                stopTimers();
                renderAll();
            } else {
                if (previousAddress !== nextAddress) clearAccountData();
                renderAll();
                startActiveTimers();
                refreshUserData();
            }
        }
    }

    function setWatchedAddress(rawValue) {
        if (state.connected) {
            setStatus('Disconnect your wallet before tracking another address in read-only mode.', 'warning');
            return false;
        }
        const normalized = normalizeSuiAddress(rawValue);
        if (!normalized) {
            setStatus('Enter a valid Sui address starting with 0x (1 to 64 hex characters).', 'error');
            return false;
        }
        const previousAddress = normalizeSuiAddress(activeAddress());
        state.refreshNonce += 1;
        state.pendingRetry = null;
        state.watchedAddress = normalized;
        if (previousAddress !== normalized) clearAccountData();
        setStatus(`Tracking staking progress for ${shortAddress(normalized)} in read-only mode. Connect a wallet to stake, claim, or unstake.`, 'info');
        renderAll();
        startActiveTimers();
        refreshUserData();
        return true;
    }

    function clearWatchedAddress() {
        state.watchedAddress = '';
        const input = $('watch-address-input');
        if (input) input.value = '';
        setStatus('');
        if (!state.connected) {
            state.refreshNonce += 1;
            state.pendingRetry = null;
            clearAccountData();
            stopTimers();
        }
        renderAll();
    }

    function isPopupBlockedError(error) {
        const message = String(error?.message || error || '');
        return /popup|window\.open|blocked/i.test(message);
    }

    async function withTransactionLock(action) {
        if (state.transactionPending) return null;
        state.transactionPending = true;
        try {
            return await action();
        } finally {
            state.transactionPending = false;
        }
    }

    function executeTransaction(options) {
        return withTransactionLock(() => prepareAndSubmit(options));
    }

    async function prepareAndSubmit({ buildTransaction, actionLabel, onSuccess }) {
        state.pendingRetry = null;
        const connection = state.connector?.getConnection?.();
        if (!state.connected || !connection?.wallet) {
            setStatus('Connect your wallet before submitting a transaction.', 'error');
            return null;
        }
        if (!root.AlphaCitySui?.prepareTransaction || !root.AlphaCityStakingTransactions?.signAndExecute) {
            setStatus('Staking transaction services failed to load. Please refresh the page.', 'error');
            return null;
        }

        const expectedAddress = normalizeSuiAddress(connection.address || state.walletAddress);
        if (!expectedAddress || normalizeSuiAddress(state.walletAddress) !== expectedAddress) {
            throw new Error('Wallet changed while preparing this transaction. Please try again.');
        }
        const transaction = buildTransaction();
        const prepared = await root.AlphaCitySui.prepareTransaction(transaction);

        const submitPrepared = async () => {
            const activeConnection = state.connector?.getConnection?.();
            if (
                !state.connected
                || !activeConnection?.wallet
                || activeConnection.wallet !== connection.wallet
                || normalizeSuiAddress(activeConnection.address) !== expectedAddress
            ) {
                state.pendingRetry = null;
                throw new Error('Wallet changed while preparing this transaction. Please try again.');
            }
            const result = await root.AlphaCityStakingTransactions.signAndExecute({
                transaction,
                prepared,
                wallet: activeConnection.wallet,
                account: activeConnection.account,
                chain: SUI_CHAIN,
            });
            state.pendingRetry = null;
            const receipt = root.AlphaCitySui.getTransactionReceipt(result);
            if (receipt.status === 'failure') throw new Error(receipt.error || 'Transaction failed on-chain.');
            if (normalizeSuiAddress(state.walletAddress) !== expectedAddress) return result;
            if (receipt.status === 'success') {
                if (typeof onSuccess === 'function') onSuccess(result);
                setStatus(`${actionLabel} submitted successfully.`, 'success', { txDigest: receipt.digest });
            } else {
                setStatus(`${actionLabel} submitted. Check your wallet for confirmation before retrying.`, 'info', { txDigest: receipt.digest });
            }
            await refreshUserData();
            refreshProtocolStats();
            setTimeout(() => {
                refreshUserData();
                refreshProtocolStats();
            }, 3_000);
            return result;
        };

        try {
            return await submitPrepared();
        } catch (error) {
            if (isPopupBlockedError(error)) {
                state.pendingRetry = submitPrepared;
                setStatus(
                    'Your browser blocked the wallet popup. Tap Retry in Wallet to open your wallet directly.',
                    'warning',
                    {
                        retryLabel: 'Retry in Wallet',
                        onRetry: () => {
                            const retry = state.pendingRetry;
                            if (!retry) return;
                            state.pendingRetry = null;
                            withTransactionLock(retry).catch((retryError) => {
                                console.error(retryError);
                                setStatus(`${actionLabel} failed: ${retryError?.message || 'Unknown error'}`, 'error');
                            });
                        },
                    },
                );
                return null;
            }
            throw error;
        }
    }

    async function handleStake() {
        if (!state.connected) return;
        const button = $('stake-btn');
        const input = $('stake-input');
        const slider = $('stake-slider');
        let amount;
        try {
            amount = parseUnits(input?.value || '');
            if (amount <= 0n) throw new Error('Enter a non-zero amount.');
            if (amount > state.walletBalanceAtomic) throw new Error('Insufficient wallet balance.');
        } catch (error) {
            setStatus(error.message, 'error');
            return;
        }

        if (button) {
            button.textContent = 'Building Transaction...';
            button.disabled = true;
        }

        try {
            const result = await executeTransaction({
                actionLabel: 'Stake',
                buildTransaction: () => root.AlphaCitySui.createStakeTransaction({
                    sender: state.walletAddress,
                    coinType: CITY_COIN_TYPE,
                    packageId: STAKING_PACKAGE_ID,
                    poolId: STAKING_POOL_ID,
                    clockId: CLOCK_ID,
                    amount,
                    lockDays: state.selectedLockDays,
                }),
                onSuccess: () => {
                    if (input) input.value = '';
                    if (slider) slider.value = 0;
                    if (button) button.textContent = 'Stake Successful';
                },
            });
            if (!result && button) button.textContent = 'Stake Now';
        } catch (error) {
            console.error(error);
            setStatus(`Stake failed: ${error?.message || 'Transaction was not completed.'}`, 'error');
            if (button) button.textContent = 'Stake Failed';
        }
        setTimeout(() => updateStakeButton(), 1_200);
    }

    async function handleClaim() {
        if (!state.connected) return;
        const claimable = (state.userStakes || []).filter((stake) => calculateCurrentUnclaimed(stake) > 0n);
        if (!claimable.length) return;
        const button = $('claim-btn');
        if (button) {
            button.textContent = 'Claiming...';
            button.disabled = true;
        }

        try {
            await executeTransaction({
                actionLabel: 'Reward claim',
                buildTransaction: () => root.AlphaCitySui.createClaimTransaction({
                    sender: state.walletAddress,
                    coinType: CITY_COIN_TYPE,
                    packageId: STAKING_PACKAGE_ID,
                    poolId: STAKING_POOL_ID,
                    clockId: CLOCK_ID,
                    stakeObjectIds: claimable.map((stake) => stake.objectId),
                }),
            });
        } catch (error) {
            console.error(error);
            setStatus(`Claim failed: ${error?.message || 'Transaction was not completed.'}`, 'error');
        } finally {
            if (button) button.textContent = 'Claim Rewards';
            updateClaimSection();
        }
    }

    async function handleUnstakeAll() {
        const active = activeStakes();
        if (!state.connected || active.length === 0) return;
        const button = $('unstake-btn');
        state.tokenActionTab = 'unstake';
        if (button) {
            button.textContent = 'Unstaking...';
            button.disabled = true;
        }

        try {
            const unlocked = unlockedStakes();
            if (!unlocked.length) throw new Error('Stake is still locked.');
            await executeTransaction({
                actionLabel: 'Unstake',
                buildTransaction: () => root.AlphaCitySui.createUnstakeTransaction({
                    sender: state.walletAddress,
                    coinType: CITY_COIN_TYPE,
                    packageId: STAKING_PACKAGE_ID,
                    poolId: STAKING_POOL_ID,
                    clockId: CLOCK_ID,
                    stakeObjectIds: unlocked.map((stake) => stake.objectId),
                }),
            });
        } catch (error) {
            console.error(error);
            setStatus(`Unstake failed: ${error?.message || 'Transaction was not completed.'}`, 'error');
        } finally {
            updateUnstakeSection();
        }
    }

    async function handleUnstakePosition(objectId, triggerButton) {
        const stake = activeStakes().find((entry) => entry.objectId === objectId);
        if (!state.connected || !stake) return;
        if (Date.now() < stake.lockEndMs) {
            setStatus('This stake is still locked.', 'warning');
            return;
        }
        const previousLabel = triggerButton?.textContent || 'Unstake';
        if (triggerButton) {
            triggerButton.textContent = 'Unstaking...';
            triggerButton.disabled = true;
        }

        try {
            await executeTransaction({
                actionLabel: 'Unstake',
                buildTransaction: () => root.AlphaCitySui.createUnstakeTransaction({
                    sender: state.walletAddress,
                    coinType: CITY_COIN_TYPE,
                    packageId: STAKING_PACKAGE_ID,
                    poolId: STAKING_POOL_ID,
                    clockId: CLOCK_ID,
                    stakeObjectIds: [stake.objectId],
                }),
            });
        } catch (error) {
            console.error(error);
            setStatus(`Unstake failed: ${error?.message || 'Transaction was not completed.'}`, 'error');
        } finally {
            if (triggerButton) triggerButton.textContent = previousLabel;
            updateUnstakeSection();
        }
    }

    function selectLockDays(days) {
        state.selectedLockDays = days;
        updateLockSelection();
        updateStakeButton();
    }

    function applyMaxStake() {
        if (!state.connected) return;
        const input = $('stake-input');
        const slider = $('stake-slider');
        if (input) input.value = formatUnits(state.walletBalanceAtomic, state.cityCoinDecimals, state.cityCoinDecimals);
        if (slider) slider.value = 100;
        updateLockSelection();
        updateStakeButton();
    }

    function applyStakeSlider(event) {
        if (!state.connected) return;
        const percent = Number(event?.target?.value || 0);
        const atomic = state.walletBalanceAtomic * BigInt(percent) / 100n;
        const input = $('stake-input');
        if (input) input.value = formatUnits(atomic, state.cityCoinDecimals, state.cityCoinDecimals);
        updateLockSelection();
        updateStakeButton();
    }

    function handleStakeInput() {
        updateLockSelection();
        updateStakeButton();
    }

    function bindTabs() {
        const switchToken = $('switch-token');
        const switchNft = $('switch-nft');
        const tokenView = $('token-view');
        const nftView = $('nft-view');
        const stakeTab = $('token-tab-stake');
        const unstakeTab = $('token-tab-unstake');

        switchToken?.addEventListener('click', () => {
            tokenView?.classList.remove('hidden');
            nftView?.classList.add('hidden');
            switchToken.classList.add('bg-brand-primary', 'text-white', 'shadow-lg');
            switchToken.classList.remove('text-dark-text-secondary');
            switchNft?.classList.remove('bg-brand-primary', 'text-white', 'shadow-lg');
            switchNft?.classList.add('text-dark-text-secondary');
        });

        switchNft?.addEventListener('click', () => {
            tokenView?.classList.add('hidden');
            nftView?.classList.remove('hidden');
            switchNft.classList.add('bg-brand-primary', 'text-white', 'shadow-lg');
            switchNft.classList.remove('text-dark-text-secondary');
            switchToken?.classList.remove('bg-brand-primary', 'text-white', 'shadow-lg');
            switchToken?.classList.add('text-dark-text-secondary');
            const nftGrid = $('nft-grid');
            if (nftGrid) {
                nftGrid.innerHTML = '<div class="col-span-full text-center py-12 text-dark-text-secondary">NFT staking is not enabled in this release.</div>';
            }
        });

        stakeTab?.addEventListener('click', () => {
            state.tokenActionTab = 'stake';
            updateTokenTabs();
        });

        unstakeTab?.addEventListener('click', () => {
            state.tokenActionTab = 'unstake';
            updateTokenTabs();
        });
    }

    function bindControls() {
        $('stake-btn')?.addEventListener('click', handleStake);
        $('claim-btn')?.addEventListener('click', handleClaim);
        $('unstake-btn')?.addEventListener('click', handleUnstakeAll);
        $('btn-max')?.addEventListener('click', applyMaxStake);
        $('stake-slider')?.addEventListener('input', applyStakeSlider);
        $('stake-input')?.addEventListener('input', handleStakeInput);

        $('unstake-positions-list')?.addEventListener('click', async (event) => {
            const button = event.target?.closest?.('.unstake-position-btn');
            if (!button || button.disabled) return;
            const { objectId } = button.dataset;
            if (objectId) await handleUnstakePosition(objectId, button);
        });

        document.querySelectorAll('.lock-option').forEach((option) => {
            option.addEventListener('click', () => selectLockDays(Number(option.dataset.days)));
        });

        $('watch-address-form')?.addEventListener('submit', (event) => {
            event.preventDefault();
            const input = $('watch-address-input');
            setWatchedAddress(input?.value || '');
        });

        $('clear-watch-address-btn')?.addEventListener('click', () => {
            clearWatchedAddress();
        });
    }

    function initFromUrl() {
        try {
            const params = new URLSearchParams(root.location?.search || '');
            const requestedAddress = params.get('address') || '';
            if (!requestedAddress) return;
            const normalized = normalizeSuiAddress(requestedAddress);
            if (!normalized) return;
            const input = $('watch-address-input');
            if (input) input.value = normalized;
            if (!state.connected) {
                state.watchedAddress = normalized;
                startActiveTimers();
                refreshUserData();
            }
        } catch (_) {}
    }

    function boot() {
        if (typeof document === 'undefined' || !$('connect-wallet-btn')) return;
        bindTabs();
        bindControls();
        renderAll();

        if (root.AlphaCityWalletConnector?.create) {
            state.connector = root.AlphaCityWalletConnector.create({
                button: '#connect-wallet-btn',
                onChange: handleWalletChange,
            });
        } else {
            setStatus('Wallet connector failed to load. Refresh the page to retry.', 'error');
        }

        initFromUrl();
        refreshProtocolStats();
        state.protocolStatsTimer = setInterval(() => {
            if (!document.hidden) refreshProtocolStats();
        }, PROTOCOL_REFRESH_MS);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) return;
            if (activeAddress() && !state.transactionPending) refreshUserData();
            if (Date.now() - state.protocolStats.updatedAt >= PROTOCOL_REFRESH_MS) refreshProtocolStats();
        });
    }

    root.AlphaCityStakingApp = Object.freeze({
        state,
        formatUnits,
        parseUnits,
        normalizeSuiAddress,
        getTitle,
        getNextRank,
        calculateAccruedCredits,
        calculateCurrentUnclaimed,
        parseStakeObject,
        fetchUserStakes,
        applyMaxStake,
        applyStakeSlider,
        setWatchedAddress,
        clearWatchedAddress,
        handleWalletChange,
        executeTransaction,
        boot,
    });

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', boot);
        } else {
            boot();
        }
    }
})(typeof window !== 'undefined' ? window : globalThis);
