(function () {
    'use strict';

    /* ── Constants ────────────────────────────────────────────── */

    const fetchCity = window.createDistrictFeed();
    const COIN_DECIMALS = 9;
    const REFRESH_INTERVAL_MS = 60000;

    const DISTRICTS = [
        { name: "The Overlord's Spire",    accent: 'yellow', image: 'https://i.postimg.cc/L8PMkX9j/Spire.png'      },
        { name: 'The Corrective',          accent: 'red',    image: 'https://i.postimg.cc/PqknSjJF/Correctie.png'  },
        { name: 'Blisshaven',              accent: 'pink',   image: 'https://i.postimg.cc/63twpXNf/Blisshaven.png' },
        { name: "The Ticker's Bazaar",     accent: 'green',  image: 'https://i.postimg.cc/BvdLYtHv/Bazaar.png'     },
        { name: 'The Foundry of Defiance', accent: 'orange', image: 'https://i.postimg.cc/zBFzCfky/Foundry.png'    },
        { name: 'The Tangle',              accent: 'purple', image: 'https://i.postimg.cc/MHGS1mHW/Tangle.png'     },
        { name: "The Oracle's Relay",      accent: 'cyan',   image: 'https://i.postimg.cc/YqZHmgwy/Relay.png'      },
        { name: 'The Data Morgue',         accent: 'gray',   image: 'https://i.postimg.cc/nVKj2FL5/Data-Morgue.png'},
        { name: 'The Rust-Grave Piers',    accent: 'amber',  image: 'https://i.postimg.cc/13dfX4W9/Rust-Grave.png' },
    ];

    /* Tailwind colour classes per accent */
    const ACCENT_MAP = {
        yellow: { border: 'border-yellow-500/30', bg: 'from-yellow-500/10', text: 'text-yellow-400', badge: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/30' },
        red:    { border: 'border-red-500/30',    bg: 'from-red-500/10',    text: 'text-red-400',    badge: 'bg-red-500/10 text-red-400 border-red-500/30'       },
        pink:   { border: 'border-pink-500/30',   bg: 'from-pink-500/10',   text: 'text-pink-400',   badge: 'bg-pink-500/10 text-pink-400 border-pink-500/30'   },
        green:  { border: 'border-green-500/30',  bg: 'from-green-500/10',  text: 'text-green-400',  badge: 'bg-green-500/10 text-green-400 border-green-500/30' },
        orange: { border: 'border-orange-500/30', bg: 'from-orange-500/10', text: 'text-orange-400', badge: 'bg-orange-500/10 text-orange-400 border-orange-500/30' },
        purple: { border: 'border-purple-500/30', bg: 'from-purple-500/10', text: 'text-purple-400', badge: 'bg-purple-500/10 text-purple-400 border-purple-500/30' },
        cyan:   { border: 'border-cyan-500/30',   bg: 'from-cyan-500/10',   text: 'text-cyan-400',   badge: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30'   },
        gray:   { border: 'border-gray-500/30',   bg: 'from-gray-500/10',   text: 'text-gray-400',   badge: 'bg-gray-500/10 text-gray-400 border-gray-500/30'   },
        amber:  { border: 'border-amber-500/30',  bg: 'from-amber-500/10',  text: 'text-amber-400',  badge: 'bg-amber-500/10 text-amber-400 border-amber-500/30' },
    };

    /* ── Helpers ──────────────────────────────────────────────── */

    function shortenAddress(addr) {
        return addr ? addr.slice(0, 6) + '...' + addr.slice(-4) : '';
    }

    function formatCredits(atomicBigInt, decimals = COIN_DECIMALS, precision = 2) {
        const divisor = 10n ** BigInt(decimals);
        const whole = atomicBigInt / divisor;
        const frac  = atomicBigInt % divisor;
        if (precision === 0) return whole.toString();
        const fracStr = frac.toString().padStart(decimals, '0').slice(0, precision).replace(/0+$/, '');
        return fracStr ? whole.toString() + '.' + fracStr : whole.toString();
    }

    async function fetchLeaderboard() {
        const { creditsByAddress: walletCredits } = await fetchCity();

        /* Sort descending by credits, tiebreak by address */
        const sorted = [...walletCredits.entries()]
            .map(function (e) { return { address: e[0], creditsAtomic: e[1] }; })
            .sort(function (a, b) {
                if (a.creditsAtomic === b.creditsAtomic) return a.address.localeCompare(b.address);
                return a.creditsAtomic > b.creditsAtomic ? -1 : 1;
            });

        return sorted;
    }

    /* ── Distribute leaders round-robin across districts ─────── */

    function distributeToDistricts(leaderboard) {
        const numDistricts = DISTRICTS.length;
        const districts = DISTRICTS.map(function (d) {
            return { name: d.name, accent: d.accent, image: d.image, members: [] };
        });

        leaderboard.forEach(function (entry, index) {
            const districtIndex = index % numDistricts;
            districts[districtIndex].members.push({
                address: entry.address,
                creditsAtomic: entry.creditsAtomic,
                overallRank: index + 1,
            });
        });

        return districts;
    }

    /* ── Render ───────────────────────────────────────────────── */

    function renderDistricts(districts) {
        const grid = document.getElementById('districts-grid');
        if (!grid) return;

        grid.innerHTML = districts.map(function (district, dIdx) {
            const colors = ACCENT_MAP[district.accent] || ACCENT_MAP.gray;
            const champion = district.members[0];

            let membersHtml = '';
            if (district.members.length === 0) {
                membersHtml = '<p class="text-sm text-dark-text-secondary text-center py-4">No champions yet</p>';
            } else {
                membersHtml = district.members.map(function (m, mIdx) {
                    const isChampion = mIdx === 0;
                    const rowClass = isChampion ? 'champion-badge' : 'bg-dark-bg/70 border border-gray-800';
                    const rankLabel = isChampion ? '★' : '#' + (mIdx + 1);
                    const nameClass = isChampion ? 'text-white font-semibold' : 'text-white';
                    return '<div class="flex items-center justify-between rounded-lg px-3 py-2 ' + rowClass + '">'
                        + '<div class="flex items-center gap-2 min-w-0">'
                        +   '<span class="text-xs ' + colors.text + ' w-5 flex-shrink-0">' + rankLabel + '</span>'
                        +   '<span class="text-sm ' + nameClass + ' font-mono truncate">' + shortenAddress(m.address) + '</span>'
                        +   '<span class="text-[10px] text-dark-text-secondary flex-shrink-0">#' + m.overallRank + ' overall</span>'
                        + '</div>'
                        + '<span class="text-sm text-brand-secondary font-semibold flex-shrink-0 ml-2">' + formatCredits(m.creditsAtomic) + '</span>'
                        + '</div>';
                }).join('');
            }

            return '<div class="district-card glass-panel rounded-2xl overflow-hidden ' + colors.border + '">'
                /* District image */
                + '<div class="relative h-32 overflow-hidden bg-gradient-to-br ' + colors.bg + ' to-transparent">'
                +   '<img src="' + district.image + '" alt="' + district.name + '" loading="lazy" decoding="async" class="w-full h-full object-cover" />'
                +   '<span class="absolute top-3 right-3 text-[10px] px-2 py-0.5 rounded border font-bold uppercase tracking-wide ' + colors.badge + '">District ' + (dIdx + 1) + '</span>'
                + '</div>'
                /* District header */
                + '<div class="p-5">'
                +   '<div class="flex items-center justify-between mb-4">'
                +     '<h2 class="text-lg font-bold ' + colors.text + '">' + district.name + '</h2>'
                +     (champion
                    ? '<span class="text-[10px] text-dark-text-secondary">' + district.members.length + ' champion' + (district.members.length !== 1 ? 's' : '') + '</span>'
                    : '')
                +   '</div>'
                /* Members list */
                +   '<div class="space-y-2 max-h-60 overflow-y-auto pr-1">'
                +     membersHtml
                +   '</div>'
                + '</div>'
                + '</div>';
        }).join('');
    }

    /* ── Skeleton loading state ──────────────────────────────── */

    function renderSkeleton() {
        const grid = document.getElementById('districts-grid');
        if (!grid) return;
        grid.innerHTML = DISTRICTS.map(function (d, i) {
            const colors = ACCENT_MAP[d.accent] || ACCENT_MAP.gray;
            return '<div class="district-card glass-panel rounded-2xl overflow-hidden ' + colors.border + '">'
                + '<div class="relative h-32 overflow-hidden bg-gradient-to-br ' + colors.bg + ' to-transparent">'
                +   '<img src="' + d.image + '" alt="' + d.name + '" loading="lazy" decoding="async" class="w-full h-full object-cover" />'
                + '</div>'
                + '<div class="p-5">'
                +   '<h2 class="text-lg font-bold ' + colors.text + ' mb-4">' + d.name + '</h2>'
                +   '<div class="space-y-2">'
                +     '<div class="h-8 bg-dark-bg/50 rounded-lg animate-pulse"></div>'
                +     '<div class="h-8 bg-dark-bg/50 rounded-lg animate-pulse opacity-60"></div>'
                +     '<div class="h-8 bg-dark-bg/50 rounded-lg animate-pulse opacity-30"></div>'
                +   '</div>'
                + '</div>'
                + '</div>';
        }).join('');
    }

    /* ── Init ─────────────────────────────────────────────────── */

    let loading = false;
    let timer;
    let refreshAt = 0;
    function scheduleRefresh() {
        clearTimeout(timer);
        if (loading || document.hidden) return;
        timer = setTimeout(refresh, Math.max(0, refreshAt - Date.now()));
    }

    async function refresh() {
        if (loading || document.hidden) return;
        loading = true;
        const status = document.getElementById('status-display');
        try {
            const leaderboard = await fetchLeaderboard();
            renderDistricts(distributeToDistricts(leaderboard));
            status.textContent = 'Updated ' + new Date().toLocaleTimeString() + ' · Live on-chain';
        } catch (err) {
            console.warn('Failed to load district data:', err);
            status.textContent = 'Error loading data — retrying...';
        } finally {
            loading = false;
            refreshAt = Date.now() + REFRESH_INTERVAL_MS;
            scheduleRefresh();
        }
    }

    const grid = document.getElementById('districts-grid');
    grid.addEventListener('error', event => {
        if (event.target.tagName === 'IMG') event.target.hidden = true;
    }, true);
    const year = document.getElementById('current-year');
    if (year) year.textContent = new Date().getFullYear();
    renderSkeleton();
    document.addEventListener('visibilitychange', scheduleRefresh);
    scheduleRefresh();
})();
