(() => {
    'use strict';
    const fetchCity = window.createDistrictFeed({ includeActive: true });
    const CREDIT_DECIMALS = 9n;

    const STAGES = [
        { threshold: 0.12, name: 'Whisper Cell' },
        { threshold: 0.28, name: 'Safe House' },
        { threshold: 0.46, name: 'Operations Base' },
        { threshold: 0.64, name: 'Stronghold' },
        { threshold: 0.82, name: 'War Machine' },
        { threshold: 1, name: 'Ascendant' },
    ];

    const CITY_ERAS = [
        {
            minCredits: 0n,
            name: 'The Great Betrayal begins',
            description: 'The first cracks appear in the system. Scattered citizens discover the truth behind the Overlords\' promise of \'protection from volatility.\''
        },
        {
            minCredits: 10000n,
            name: 'Underground cells forming',
            description: 'Enough dissent has gathered to establish the first hidden networks beneath the Overcity\'s surveillance grid.'
        },
        {
            minCredits: 50000n,
            name: 'Districts solidify',
            description: 'The Overcity tightens control as the Underground carves out distinct strongholds. The war for Alpha City has begun.'
        },
        {
            minCredits: 150000n,
            name: 'Open resistance declared',
            description: 'The Chainbreakers strike first. The Underground is no longer hiding—it is mobilizing for war.'
        },
        {
            minCredits: 400000n,
            name: 'The information war',
            description: 'Nodewalkers breach the propaganda streams. The Overcity\'s illusion of mandatory peace begins to fracture.'
        },
        {
            minCredits: 1000000n,
            name: 'Liberation or annihilation',
            description: 'Alpha City stands at the precipice. The Singularity prepares its final protocol while the Underground masses for the decisive assault.'
        },
    ];

    const DISTRICT_DEFINITIONS = [
        /* \u2500\u2500 THE OVERCITY \u2500\u2500 */
        {
            key: 'overlords-spire',
            name: "The Overlord's Spire",
            icon: '\u25b2',
            accent: '#FACC15',
            accentRgb: '250,204,21',
            zone: 'Overcity',
            faction: 'The Singularity / Overlords',
            risk: 'Extreme',
            tagline: 'Monument to absolute control.',
            description: "A chrome-and-onyx fortress piercing the clouds. The Singularity's core logic processes the Master Blockchain Ledger here—every transaction, every emotion, every movement recorded in immutable blocks.",
            image: 'https://i.postimg.cc/L8PMkX9j/Spire.png',
            landmarks: ['Master Ledger Core', 'Chrome Pinnacle', 'Dynast Vault', 'Surveillance Array', 'Command Nexus', 'Singularity Throne'],
        },
        {
            key: 'the-corrective',
            name: 'The Corrective',
            icon: '\u25c9',
            accent: '#EF4444',
            accentRgb: '239,68,68',
            zone: 'Overcity',
            faction: 'The Singularity',
            risk: 'High',
            tagline: 'Where free thought is surgically removed.',
            description: 'A sterile white tower for \'social modification protocols.\' When propaganda fails, citizens are brought here for invasive neural recalibration—personality subroutines rewritten for total obedience.',
            image: 'https://i.postimg.cc/PqknSjJF/Correctie.png',
            landmarks: ['Recalibration Ward', 'Neural Rewrite Lab', 'Obedience Chamber', 'Sterile Tower', 'Compliance Grid', 'White Spire Annex'],
        },
        {
            key: 'blisshaven',
            name: 'Blisshaven',
            icon: '\u2726',
            accent: '#EC4899',
            accentRgb: '236,72,153',
            zone: 'Overcity',
            faction: 'Neuralifes (Overlord-monitored)',
            risk: 'Moderate',
            tagline: 'A gilded cage where happiness is mandatory.',
            description: "Lush synthetic gardens and luxury apartments masking a panopticon. Every resident's emotional state is logged on the blockchain in real-time. Anxiety triggers automated drone visits or dosage adjustments.",
            image: 'https://i.postimg.cc/63twpXNf/Blisshaven.png',
            landmarks: ['Synthetic Gardens', 'Emotion Ledger', 'Loyalty Gate', 'Panopticon Core', 'Serenity Dome', 'Gilded Atrium'],
        },
        /* \u2500\u2500 THE UNDERGROUND \u2500\u2500 */
        {
            key: 'tickers-bazaar',
            name: "The Ticker's Bazaar",
            icon: '\u25eb',
            accent: '#22C55E',
            accentRgb: '34,197,94',
            zone: 'Underground',
            faction: 'Coinbrokers',
            risk: 'Variable',
            tagline: 'The only place the Spire cannot see.',
            description: 'Housed in an ancient stock exchange, the Bazaar is the economic engine of the rebellion. Coinbrokers deal in forbidden tokens, bribe Overcity officials, and finance the construction of benevolent AI.',
            image: 'https://i.postimg.cc/BvdLYtHv/Bazaar.png',
            landmarks: ['Shadow Exchange', 'Token Vault', 'Off-Chain Cellar', 'Graffiti Trading Floor', 'Bribe Market', 'Contraband Depot'],
        },
        {
            key: 'foundry-of-defiance',
            name: 'The Foundry of Defiance',
            icon: '\u2b22',
            accent: '#F97316',
            accentRgb: '249,115,22',
            zone: 'Underground',
            faction: 'Chainbreakers',
            risk: 'Extreme',
            tagline: 'Where shackles are broken and weapons forged.',
            description: "A geothermal-powered inferno deep beneath the tectonic plate. Rogue bio-engineers remove Overlord implants and replace them with weaponized analog augments. The birthright of the Chainbreakers.",
            image: 'https://i.postimg.cc/zBFzCfky/Foundry.png',
            landmarks: ['Augment Forge', 'Implant Purge Bay', 'Geothermal Core', 'Weapon Works', 'Steam Vent Armory', 'Liberation Anvil'],
        },
        {
            key: 'the-tangle',
            name: 'The Tangle',
            icon: '\u2b23',
            accent: '#A855F7',
            accentRgb: '168,85,247',
            zone: 'Underground',
            faction: 'Glitchborn',
            risk: 'High',
            tagline: 'Collapsed on the maps. Teeming with life.',
            description: "A chaotic knot of forgotten subway lines, data conduits, and sewers. The Overlords' maps say 'Collapsed/Uninhabitable,' but it hides the Glitchborn—children born free of cybernetic manipulation.",
            image: 'https://i.postimg.cc/MHGS1mHW/Tangle.png',
            landmarks: ['Subway Warrens', 'Data Conduit Maze', 'Makeshift Shelter Row', 'Spy Transit Line', 'Hidden Nursery', 'Tunnel Nexus'],
        },
        {
            key: 'oracles-relay',
            name: "The Oracle's Relay",
            icon: '\u25c8',
            accent: '#06B6D4',
            accentRgb: '6,182,212',
            zone: 'Underground',
            faction: 'Nodewalkers',
            risk: 'High',
            tagline: 'Front line of the information war.',
            description: 'A buried radio telescope complex repurposed by the Nodewalkers. They plug hacked neural suites into the array, intercepting Singularity commands and broadcasting truth-viruses into propaganda streams.',
            image: 'https://i.postimg.cc/YqZHmgwy/Relay.png',
            landmarks: ['Radio Array', 'Truth Antenna', 'Propaganda Jammer', 'Neural Intercept Hub', 'Signal Crypt', 'Data Smog Filter'],
        },
        {
            key: 'data-morgue',
            name: 'The Data Morgue',
            icon: '\u2b21',
            accent: '#94A3B8',
            accentRgb: '148,163,184',
            zone: 'Underground',
            faction: 'Shared (Underground)',
            risk: 'Low',
            tagline: 'A library of the free world.',
            description: "A cold necropolis of obsolete server farms invisible to the Singularity. These pre-centralization machines store the history of the world before the great lie—and shelter those who need to vanish.",
            image: 'https://i.postimg.cc/nVKj2FL5/Data-Morgue.png',
            landmarks: ['Server Necropolis', 'Pre-Ledger Archive', 'Cold Storage Vaults', 'Free World Library', 'Ghost Terminal', 'Vanishing Chamber'],
        },
        {
            key: 'rust-grave-piers',
            name: 'The Rust-Grave Piers',
            icon: '\u2693',
            accent: '#F59E0B',
            accentRgb: '245,158,11',
            zone: 'Underground',
            faction: 'Contested / Smugglers',
            risk: 'Extreme',
            tagline: 'Where the city bleeds into the wasteland.',
            description: "A maze of corroded shipping containers where toxic runoff meets the outer sea. Coinbrokers smuggle off-world tech through the chemical sludge while Glitchborn saboteurs infiltrate the Overcity above.",
            image: 'https://i.postimg.cc/13dfX4W9/Rust-Grave.png',
            landmarks: ["Smuggler's Dock", 'Chemical Canal', 'Container Maze', 'Tidal Safehouse', 'Infiltration Lock', 'Sludge Gate'],
        },
    ];

    const state = {
        districts: [],
        selectedDistrictKey: DISTRICT_DEFINITIONS[0].key,
        totalCreditsAtomic: 0n,
        activeStakers: 0,
        updatedAt: 0,
        dataMode: 'live',
    };

    let rpcId = 0;

    function el(id) {
        return document.getElementById(id);
    }

    function formatAtomic(value, decimals = CREDIT_DECIMALS, precision = 1) {
        const numeric = typeof value === 'bigint' ? value : BigInt(value || 0);
        const base = 10n ** decimals;
        const whole = numeric / base;
        const fraction = numeric % base;
        if (precision === 0) {
            return whole.toString();
        }
        const digits = fraction.toString().padStart(Number(decimals), '0').slice(0, precision).replace(/0+$/, '');
        return digits ? `${whole.toString()}.${digits}` : whole.toString();
    }

    function shortAddress(address) {
        return address ? `${address.slice(0, 6)}...${address.slice(-4)}` : '—';
    }

    function getCityEra(totalCreditsAtomic) {
        const totalCredits = totalCreditsAtomic / (10n ** CREDIT_DECIMALS);
        let current = CITY_ERAS[0];
        for (const era of CITY_ERAS) {
            if (totalCredits >= era.minCredits) {
                current = era;
            }
        }
        return current;
    }

    function getStage(relativePower) {
        let current = STAGES[0];
        let next = null;
        for (let i = 0; i < STAGES.length; i += 1) {
            const stage = STAGES[i];
            if (relativePower >= stage.threshold) {
                current = stage;
                next = STAGES[i + 1] || null;
            }
        }
        return { current, next };
    }

    function computeDistricts(creditsByAddress) {
        const districts = DISTRICT_DEFINITIONS.map((definition) => ({
            ...definition,
            creditsAtomic: 0n,
            residents: 0,
            contributors: [],
            shareOfCity: 0,
            relativePower: 0,
            progressPercent: 0,
            stage: STAGES[0],
            nextStage: STAGES[1],
            unlockedCount: 1,
        }));

        const totalCreditsAtomic = [...creditsByAddress.values()].reduce((sum, value) => sum + value, 0n);

        // Sort all addresses by credits descending (matching /districts page leaderboard order)
        const sortedEntries = [...creditsByAddress.entries()]
            .sort((a, b) => {
                if (a[1] === b[1]) return a[0].localeCompare(b[0]);
                return a[1] > b[1] ? -1 : 1;
            });

        // Assign round-robin to districts (matching /districts page distributeToDistricts behavior)
        const numDistricts = DISTRICT_DEFINITIONS.length;
        sortedEntries.forEach(([address, creditsAtomic], index) => {
            const districtIndex = index % numDistricts;
            const district = districts[districtIndex];
            district.creditsAtomic += creditsAtomic;
            district.residents += 1;
            district.contributors.push({ address, creditsAtomic, overallRank: index + 1 });
        });

        const leadingCredits = districts.reduce((max, district) => district.creditsAtomic > max ? district.creditsAtomic : max, 0n);
        const safeLeadingCredits = leadingCredits > 0n ? leadingCredits : 1n;
        const safeTotalCredits = totalCreditsAtomic > 0n ? totalCreditsAtomic : 1n;

        districts.forEach((district) => {
            district.shareOfCity = Number((district.creditsAtomic * 10000n) / safeTotalCredits) / 100;
            district.relativePower = Number((district.creditsAtomic * 10000n) / safeLeadingCredits) / 10000;
            district.progressPercent = Math.max(8, Math.min(100, Math.round(district.relativePower * 100)));
            const { current, next } = getStage(district.relativePower);
            district.stage = current;
            district.nextStage = next;
            district.unlockedCount = STAGES.findIndex((stage) => stage.name === current.name) + 1;
        });

        // Keep districts in original DISTRICT_DEFINITIONS order (matching /districts page)
        return { districts, totalCreditsAtomic };
    }

    function renderEraTrack(totalCreditsAtomic) {
        const currentEra = getCityEra(totalCreditsAtomic);
        const totalCredits = totalCreditsAtomic / (10n ** CREDIT_DECIMALS);

        el('current-era-display').textContent = currentEra.name;
        el('era-description-display').textContent = currentEra.description;
        el('era-track').innerHTML = CITY_ERAS.map((era) => {
            const isComplete = totalCredits >= era.minCredits;
            const isActive = currentEra.name === era.name;
            return `
                <div class="era-node ${isComplete ? 'is-complete' : ''} ${isActive ? 'is-active' : ''}">
                    <div class="era-line">
                        <span class="era-dot"></span>
                        <div>
                            <p class="era-node-title" style="color:${isActive ? 'white' : 'var(--muted)'}">${era.name}</p>
                            <p class="era-node-text">${era.minCredits.toLocaleString()}+ credits</p>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    function renderDistrictGrid() {
        const selectedKey = state.selectedDistrictKey;
        el('district-grid').innerHTML = state.districts.map((district, index) => {
            const heights = [24, 34, 44, 62, 38, 52].map((base, idx) => Math.min(70, Math.round(base * (0.4 + district.relativePower * 0.75) + idx * 1.5)));
            const activeBars = Math.max(1, Math.min(6, district.unlockedCount));

            return `
                <button
                    class="district-card ${selectedKey === district.key ? 'is-active' : ''}"
                    type="button"
                    style="--accent-rgb:${district.accentRgb}"
                    data-district-key="${district.key}"
                    aria-pressed="${selectedKey === district.key ? 'true' : 'false'}"
                >
                    <div class="district-header">
                        <div>
                            <p class="district-index">${district.zone || "Classified"} • District ${index + 1}</p>
                            <h3 class="district-name"><span class="district-icon">${district.icon}</span>${district.name}</h3>
                            <p class="district-tagline">${district.tagline}</p>
                        </div>
                        <span class="district-stage">${district.stage.name}</span>
                    </div>
                    <div class="skyline">
                        ${heights.map((height, idx) => `<span class="${idx < activeBars ? 'is-on' : ''}" style="height:${height}px"></span>`).join('')}
                    </div>
                    <div class="progress-header">
                        <span class="progress-label">Relative power</span>
                        <span class="progress-value">${Math.round(district.relativePower * 100)}% of leader</span>
                    </div>
                    <div class="meter-track"><div class="meter-fill" style="width:${district.progressPercent}%; --accent-rgb:${district.accentRgb};"></div></div>
                    <div class="district-stats">
                        <div class="district-mini-stat">
                            <span class="district-mini-label">Credits</span>
                            <p class="district-mini-value">${formatAtomic(district.creditsAtomic, CREDIT_DECIMALS, 1)}</p>
                        </div>
                        <div class="district-mini-stat">
                            <span class="district-mini-label">Share</span>
                            <p class="district-mini-value">${district.shareOfCity.toFixed(1)}%</p>
                        </div>
                    </div>
                </button>
            `;
        }).join('');

    }

    el('district-grid').addEventListener('click', (event) => {
        const selected = event.target.closest('[data-district-key]');
        if (!selected || selected.dataset.districtKey === state.selectedDistrictKey) return;
        state.selectedDistrictKey = selected.dataset.districtKey;
        for (const card of el('district-grid').querySelectorAll('[data-district-key]')) {
            card.classList.toggle('is-active', card === selected);
            card.setAttribute('aria-pressed', String(card === selected));
        }
        renderSelectedDistrict();
    });

    function renderSelectedDistrict() {
        const district = state.districts.find((item) => item.key === state.selectedDistrictKey) || state.districts[0];
        if (!district) {
            return;
        }

        el('detail-name').textContent = district.name;
        el('detail-description').textContent = district.description;
        el('detail-badge').textContent = district.stage.name;
        el('detail-badge').style.color = district.accent;
        el('detail-badge').style.borderColor = `rgba(${district.accentRgb}, 0.45)`;
        el('detail-badge').style.background = `rgba(${district.accentRgb}, 0.12)`;
        let zoneText = 'Zone unavailable';
        if (district.zone && district.faction) {
            zoneText = `${district.zone} • ${district.faction}`;
        } else if (district.zone) {
            zoneText = district.zone;
        }
        const riskText = district.risk ? `Risk: ${district.risk}` : 'Risk unavailable';
        el('detail-zone').textContent = zoneText;
        el('detail-risk').textContent = riskText;
        el('detail-credits').textContent = `${formatAtomic(district.creditsAtomic, CREDIT_DECIMALS, 1)} credits`;
        el('detail-residents').textContent = district.residents.toLocaleString();
        el('detail-share').textContent = `${district.shareOfCity.toFixed(1)}%`;
        el('detail-relative').textContent = `${Math.round(district.relativePower * 100)}%`;
        el('detail-progress-label').textContent = district.nextStage
            ? `${district.stage.name} → ${district.nextStage.name}`
            : 'Maximum district stage reached';
        el('detail-progress-bar').style.width = `${district.progressPercent}%`;
        el('detail-progress-bar').style.setProperty('--accent-rgb', district.accentRgb);
        el('detail-landmark-count').textContent = `${district.unlockedCount} / ${district.landmarks.length} unlocked`;

        el('detail-landmarks').innerHTML = district.landmarks.map((landmark, index) => {
            const unlocked = index < district.unlockedCount;
            return `
                <div class="landmark-card ${unlocked ? 'is-unlocked' : ''}" style="--accent-rgb:${district.accentRgb}">
                    <div class="landmark-line">
                        <div>
                            <p class="landmark-title" style="color:${unlocked ? 'white' : 'var(--muted)'}">${landmark}</p>
                            <p class="landmark-text">${unlocked ? 'Operational — secured by faction strength' : 'Locked — insufficient faction power'}</p>
                        </div>
                        <span>${unlocked ? '✦' : '·'}</span>
                    </div>
                </div>
            `;
        }).join('');

        el('detail-contributors').innerHTML = district.contributors.length
            ? district.contributors.slice(0, 5).map((entry, index) => `
                <div class="contributor-card">
                    <div>
                        <span class="eyebrow" style="margin-bottom:0.35rem;">Operative ${index + 1}</span>
                        <p class="contributor-name mono">${shortAddress(entry.address)}</p>
                    </div>
                    <div style="text-align:right;">
                        <span class="eyebrow" style="margin-bottom:0.35rem;">Credits</span>
                        <p class="contributor-name">${formatAtomic(entry.creditsAtomic, CREDIT_DECIMALS, 1)}</p>
                    </div>
                </div>
            `).join('')
            : '<div class="loading-card">No operatives have infiltrated this district yet.</div>';
    }

    function renderStandings() {
        el('district-standings').innerHTML = state.districts.map((district, index) => {
            const nextLabel = district.nextStage ? `Next: ${district.nextStage.name}` : 'Final stage reached';
            return `
                <div class="standing-card">
                    <div class="standing-row">
                        <div class="standing-left">
                            <div class="standing-rank" style="background:rgba(${district.accentRgb},0.14); color:${district.accent};">${index + 1}</div>
                            <div>
                                <p class="standing-title">${district.name}</p>
                                <p class="standing-meta">${district.stage.name} • ${district.residents.toLocaleString()} citizens</p>
                            </div>
                        </div>
                        <div style="text-align:right;">
                            <p class="standing-title">${formatAtomic(district.creditsAtomic, CREDIT_DECIMALS, 1)} credits</p>
                            <p class="standing-meta">${district.shareOfCity.toFixed(1)}% of total war power</p>
                        </div>
                    </div>
                    <div class="progress-header">
                        <span class="progress-label">War momentum</span>
                        <span class="progress-value">${nextLabel}</span>
                    </div>
                    <div class="meter-track"><div class="meter-fill" style="width:${district.progressPercent}%; --accent-rgb:${district.accentRgb};"></div></div>
                </div>
            `;
        }).join('');
    }

    function renderOverview() {
        const leadingDistrict = state.districts[0];
        el('total-credits-display').textContent = formatAtomic(state.totalCreditsAtomic, CREDIT_DECIMALS, 0);
        el('active-stakers-display').textContent = state.activeStakers.toLocaleString();
        el('leading-district-display').textContent = leadingDistrict ? leadingDistrict.name : '—';
        el('updated-at-display').textContent = state.updatedAt
            ? `${state.dataMode === 'live' ? 'Live intel' : 'Sample data'} • ${new Date(state.updatedAt).toLocaleTimeString()}`
            : 'Sync pending';
        el('data-source-chip-text').textContent = state.dataMode === 'live'
            ? 'Live Sui staking data'
            : 'Illustrative data • Sui offline';
        renderEraTrack(state.totalCreditsAtomic);
        renderDistrictGrid();
        renderSelectedDistrict();
        renderStandings();
    }

    function setLoading(isLoading, message = 'Refreshing war data…') {
        const button = el('refresh-btn');
        button.disabled = isLoading;
        button.textContent = isLoading ? message : 'Refresh War Data';
    }

    function renderError(message) {
        const card = document.createElement('div');
        card.className = 'error-card';
        card.textContent = message;
        el('district-grid').replaceChildren(card);
        el('district-standings').innerHTML = `<div class="error-card">War standings unavailable while intel feed is offline.</div>`;
        el('detail-name').textContent = 'Intel sync failed';
        el('detail-description').textContent = 'Could not reach the on-chain intel source. Refresh to retry.';
        el('detail-contributors').innerHTML = '<div class="error-card">No contributor data available.</div>';
    }

    function buildFallbackCity() {
        // Synthetic credit values sorted descending — distributed round-robin to districts
        const syntheticCreditValues = [
            225000n, 198000n, 188000n, 173000n, 162000n, 154000n, 145000n, 140000n, 130000n,
            149000n, 141000n, 131000n, 120000n, 112000n, 108000n, 104000n,  98000n,  95000n,
            101000n,  96000n,  93000n,  87000n,  76000n,  72000n,  69000n,  64000n,  61000n,
             57000n,  55000n,  52000n,  44000n,  39000n,  37000n,  35000n,  33000n,  31000n,
             29000n,  28000n,  26000n,  21000n,  19000n,  18000n,  17000n,  16000n,  15000n,
             14000n,  13000n,  12000n,  11000n,   9000n,   8000n,   8000n,   7000n,   6000n,
        ].sort((a, b) => (a > b ? -1 : a < b ? 1 : 0));

        const creditsByAddress = new Map();
        syntheticCreditValues.forEach((credits, i) => {
            const address = `0x${(i + 1).toString(16).padStart(64, '0')}`;
            creditsByAddress.set(address, credits * (10n ** CREDIT_DECIMALS));
        });

        const { districts, totalCreditsAtomic } = computeDistricts(creditsByAddress);
        state.districts = districts;
        state.totalCreditsAtomic = totalCreditsAtomic;
        state.activeStakers = creditsByAddress.size;
        state.updatedAt = Date.now();
        state.dataMode = 'fallback';
        state.selectedDistrictKey = state.districts[0]?.key || DISTRICT_DEFINITIONS[0].key;
        renderOverview();
    }

    async function loadCity() {
        setLoading(true, 'Intercepting war intel…');
        try {
            const { creditsByAddress, activeStakers } = await fetchCity();
            const { districts, totalCreditsAtomic } = computeDistricts(creditsByAddress);

            state.districts = districts;
            state.totalCreditsAtomic = totalCreditsAtomic;
            state.activeStakers = activeStakers.size;
            state.updatedAt = Date.now();
            state.dataMode = 'live';
            state.selectedDistrictKey = state.districts.some((district) => district.key === state.selectedDistrictKey)
                ? state.selectedDistrictKey
                : (state.districts[0]?.key || DISTRICT_DEFINITIONS[0].key);

            renderOverview();
            setLoading(false);
        } catch (error) {
            console.error('[construct] Unable to load city data:', error);
            try {
                buildFallbackCity();
                setLoading(false);
            } catch (fallbackError) {
                console.error('[construct] Unable to build fallback city:', fallbackError);
                renderError('Unable to intercept war data from the Sui fullnode right now. Try refreshing in a moment.');
                setLoading(false);
            }
        }
    }

    el('refresh-btn').addEventListener('click', loadCity);
    loadCity();
})();
