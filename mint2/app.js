(() => {
    'use strict';

    const $ = selector => document.querySelector(selector);
    const all = selector => [...document.querySelectorAll(selector)];
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const factions = [
        {
            id: 'glitchborn', name: 'Glitchborn', side: 'underground', color: '#ff434e',
            district: 'The Tangle',
            lore: 'On the Spire’s maps, these tunnels collapsed years ago. In the dark, a generation grew up without implants. They can cross the entire city without leaving a single entry on the Ledger.',
            icon: 'M5 19 18 3h10L15 19h6L8 35H1l10-12H5l4-4Zm12 6L32 6h7L27 21h7L21 37h-9l10-12Z',
        },
        {
            id: 'nodewalker', name: 'Nodewalkers', side: 'underground', color: '#d3fc44',
            district: 'The Oracle’s Relay',
            lore: 'When the Spire broadcasts an order, the Nodewalkers hear it first. From a buried telescope array, they rewrite identities and slip the truth into a million neural feeds.',
            icon: 'M20 1 35 9v6l-5 3v-6L20 7l-10 5v6l-5-3V9Zm0 10 6 4v7l-4 3v12l-2 2-2-2V25l-4-3v-7ZM5 19l5 3v4l5 3v6L5 29Zm30 0v10l-10 6v-6l5-3v-4Z',
        },
        {
            id: 'coinbroker', name: 'Coinbrokers', side: 'underground', color: '#bf82ff',
            district: 'The Ticker’s Bazaar',
            lore: 'A single forbidden token can buy a guard’s silence. The Coinbrokers move fortunes through an abandoned exchange, financing a rebellion the Overlords can’t trace.',
            icon: 'M20 1 37 11v18L20 39 3 29V11Zm0 5L8 13.5v13L20 34l12-7.5v-13Zm0 4 9 5v10l-9 5-9-5V15Zm0 5-4.5 5 4.5 5 4.5-5Z',
        },
        {
            id: 'chainbreaker', name: 'Chainbreakers', side: 'underground', color: '#ff994e',
            district: 'Foundry of Defiance',
            lore: 'The implant was supposed to kill anyone who tore it out. The Chainbreakers survived. Deep in the Foundry, they forge the broken hardware into weapons for the Underground.',
            icon: 'M17 9 25 1h9l5 5v9L27 27h-7l5-6 9-9V8l-2-2h-4l-7 7-4 1ZM23 31l-8 8H6l-5-5v-9l12-12h7l-5 6-9 9v4l2 2h4l7-7 4-1ZM25 10l-8 10h5l-7 10 13-13h-6ZM5 5l8 2-3 3Zm30 30-8-2 3-3Z',
        },
        {
            id: 'singularity', name: 'Singularity', side: 'overcity', color: '#44efb0',
            district: 'The Corrective',
            lore: 'An AI council reads every thought recorded on the Master Ledger. When a citizen strays from the prescribed path, the Singularity sends them to the Corrective for a new one.',
            icon: 'M1 20 13 8h14l12 12-12 12H13Zm6 0 9 8h8l9-8-9-8h-8Zm7 0 6-6 6 6-6 6ZM12 5l8-4 8 4Zm0 30h16l-8 4Z',
        },
        {
            id: 'neuralife', name: 'Neuralifes', side: 'overcity', color: '#ff537e',
            district: 'Blisshaven',
            lore: 'In Blisshaven, the gardens bloom all year and everyone is happy. Every Neuralife wears an implant that makes sure of it. Lately, a few have started dreaming of the tunnels.',
            icon: 'M18 2h4v25l-2 4-2-4ZM10 7h4v13l-4 4v6l-4-4v-4l4-4Zm16 0h4v11l4 4v4l-4 4v-6l-4-4ZM3 11h4v5l-4 4Zm30 0h4v9l-4-4ZM13 25l7 10 7-10v7l-7 7-7-7Z',
        },
        {
            id: 'overlord', name: 'Overlords', side: 'overcity', color: '#ffcf58',
            district: 'The Overlord’s Spire',
            lore: 'The dynasties promised stability in exchange for control of the city’s wealth. From their vaults above the clouds, the Overlords can freeze a fortune with a word.',
            icon: 'M1 9 12 19l8-16 8 16L39 9l-6 20-13-4-13 4Zm19 5-3 6 3 2 3-2ZM7 32l13-4 13 4-13 6Z',
        },
    ];

    const profile = $('#profile');
    const intro = $('#intro');
    const roster = $('#roster');
    const filters = all('#filters button');
    const pad = n => String(n).padStart(2, '0');
    let visible = factions;
    let current;

    function showProfile(faction) {
        current = faction;
        profile.style.setProperty('--accent', faction.color);
        $('.art img').src = '/mint2/assets/' + faction.id + '.webp';
        $('.art path').setAttribute('d', faction.icon);
        $('#faction-name').textContent = faction.name;
        $('#allegiance').textContent = faction.side;
        $('#district').textContent = faction.district;
        $('#lore').textContent = faction.lore;
        $('#position').textContent = pad(visible.indexOf(faction) + 1) + ' / ' + pad(visible.length);
        if (!profile.open) profile.showModal();
    }

    for (const faction of factions) {
        const card = $('#faction-template').content.firstElementChild.cloneNode(true);
        card.style.setProperty('--accent', faction.color);
        card.dataset.side = faction.side;
        card.querySelector('img').src = '/mint2/assets/' + faction.id + '.webp';
        card.querySelector('.name').textContent = faction.name;
        card.querySelector('path').setAttribute('d', faction.icon);
        card.addEventListener('click', () => showProfile(faction));
        roster.append(card);
    }

    function filter(side) {
        visible = factions.filter(f => side === 'all' || f.side === side);
        for (const item of filters) item.setAttribute('aria-pressed', item.dataset.side === side);
        for (const card of roster.children) card.hidden = side !== 'all' && card.dataset.side !== side;
        roster.classList.toggle('filtered', side !== 'all');
    }

    for (const item of filters) item.addEventListener('click', () => filter(item.dataset.side));

    function step(direction) {
        const i = visible.indexOf(current);
        showProfile(visible[(i + direction + visible.length) % visible.length]);
    }
    $('#previous').addEventListener('click', () => step(-1));
    $('#next').addEventListener('click', () => step(1));
    profile.addEventListener('keydown', e => {
        if (e.key === 'ArrowLeft') step(-1);
        if (e.key === 'ArrowRight') step(1);
    });

    $('#info-button').addEventListener('click', () => $('#info').showModal());
    for (const dialog of all('dialog')) {
        dialog.querySelector('.close').addEventListener('click', () => dialog.close());
        dialog.addEventListener('click', e => {
            if (e.target !== dialog || dialog === intro) return;
            const r = dialog.getBoundingClientRect();
            if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
        });
    }

    // The intro is a story sequence. Its progress never represents a wallet or mint transaction.
    const paths = $('#paths');
    const scan = $('#scan');
    const introTitle = $('#intro-title');
    let sequenceFrame;

    function chapter(signal, title, story) {
        $('#signal').textContent = signal;
        introTitle.textContent = title;
        $('#story').textContent = story;
        introTitle.focus({ preventScroll: true });
    }

    function trace(ms, done) {
        const start = performance.now();
        scan.hidden = false;
        paths.hidden = true;
        const frame = time => {
            if (!intro.open) return;
            const percent = motion.matches ? 100 : Math.min(100, (time - start) / ms * 100);
            scan.style.setProperty('--sweep', percent * 3.6 + 'deg');
            $('#progress').textContent = Math.floor(percent) + '%';
            if (percent < 100) sequenceFrame = requestAnimationFrame(frame);
            else done();
        };
        frame(start);
    }

    function playIntro() {
        if ($('dialog[open], .ac-wallet-overlay')) return;
        intro.dataset.scene = 'city';
        intro.showModal();
        chapter('Incoming transmission', 'Welcome to Alpha City', 'The Singularity records every life on the Ledger. Yours just came online.');
        trace(2800, () => {
            scan.hidden = true;
            paths.hidden = false;
            chapter('Two signals detected', 'Choose a signal', 'A rebel frequency breaks through the city broadcast. Which one will you follow?');
        });
    }

    for (const path of all('#paths button')) {
        path.addEventListener('click', () => {
            const side = path.dataset.side;
            intro.dataset.scene = side;
            if (side === 'underground') {
                chapter('Rebel transmission', 'The Underground', '“We cut your trace at the Relay. Four factions are waiting below the city.”');
            } else {
                chapter('Spire transmission', 'The Overcity', '“The Ledger recognizes you, Citizen. Three factions keep order above the clouds.”');
            }
            trace(3000, () => {
                intro.close();
                filter(side);
                $('#factions-heading').focus({ preventScroll: true });
                $('#factions').scrollIntoView({ behavior: motion.matches ? 'instant' : 'smooth', block: 'center' });
            });
        });
    }
    intro.addEventListener('close', () => cancelAnimationFrame(sequenceFrame));
    $('#play').addEventListener('click', playIntro);

    const walletButton = $('#connect-wallet-btn');
    if (window.AlphaCityWalletConnector) {
        let connected = false;
        window.AlphaCityWalletConnector.create({
            button: walletButton,
            alwaysPrompt: true,
            onChange(session) {
                const firstConnection = !connected && !!session;
                connected = !!session;
                $('#play span').textContent = connected ? 'Replay intro' : 'Play intro';
                if (firstConnection) playIntro();
            },
        });
    } else {
        $('#feedback').textContent = 'Wallet connection unavailable. You can still play the intro.';
    }

    const ambience = $('audio');
    const soundButtons = all('.sound');
    function syncSound() {
        for (const button of soundButtons) {
            button.setAttribute('aria-pressed', !ambience.paused);
            button.querySelector('span').textContent = ambience.paused ? 'Sound off' : 'Sound on';
        }
    }
    ambience.addEventListener('play', syncSound);
    ambience.addEventListener('pause', syncSound);
    for (const button of soundButtons) {
        button.addEventListener('click', async () => {
            if (ambience.paused) {
                try {
                    await ambience.play();
                } catch {
                    syncSound();
                    button.querySelector('span').textContent = 'Audio unavailable';
                }
            } else ambience.pause();
        });
    }

    // Rain lives in screen space. Stop drawing when the skyline is offscreen or obscured.
    const canvas = $('#rain');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const drops = Array.from({ length: 150 }, () => ({
        x: Math.random(), y: Math.random(), depth: .25 + Math.random() * .75,
    }));
    let rainFrame;
    let inView = true;
    let wind = 0;
    let previous = 0;
    function rain(time) {
        const dt = Math.min(40, time - previous);
        previous = time;
        const { width, height } = canvas;
        ctx.clearRect(0, 0, width, height);
        ctx.strokeStyle = '#c5faff';
        for (const d of drops) {
            const length = 19 * d.depth;
            const drift = (.18 + wind) * length;
            d.x = (d.x + 1 - dt * drift / 30 / width) % 1;
            d.y = (d.y + dt * length / 30 / height) % 1;
            ctx.globalAlpha = d.depth * .22;
            ctx.beginPath();
            ctx.moveTo(d.x * width, d.y * height);
            ctx.lineTo(d.x * width - drift, d.y * height + length);
            ctx.stroke();
        }
        rainFrame = requestAnimationFrame(rain);
    }
    function syncRain() {
        cancelAnimationFrame(rainFrame);
        canvas.width = canvas.clientWidth;
        canvas.height = canvas.clientHeight;
        if (inView && !document.hidden && !motion.matches && !$('dialog[open]') && canvas.width && canvas.height) {
            rainFrame = requestAnimationFrame(rain);
        }
    }
    $('.hero').addEventListener('pointermove', e => { wind = .36 * (.5 - e.clientX / innerWidth); });
    window.addEventListener('resize', syncRain);
    document.addEventListener('visibilitychange', syncRain);
    motion.addEventListener('change', syncRain);
    const watchDialogs = new MutationObserver(syncRain);
    for (const dialog of all('dialog')) watchDialogs.observe(dialog, { attributes: true, attributeFilter: ['open'] });
    new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        syncRain();
    }).observe(canvas);
})();
