(() => {
    'use strict';

    const button = document.getElementById('mobile-menu-button');
    const menu = document.getElementById('mobile-menu');

    function setOpen(open) {
        button.setAttribute('aria-expanded', String(open));
        menu.classList.toggle('hidden', !open);
        document.getElementById('menu-open-icon').classList.toggle('hidden', open);
        document.getElementById('menu-close-icon').classList.toggle('hidden', !open);
    }

    button.addEventListener('click', () => setOpen(menu.classList.contains('hidden')));
    menu.addEventListener('click', event => {
        if (event.target.closest('a')) setOpen(false);
    });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !menu.classList.contains('hidden')) {
            setOpen(false);
            button.focus();
        }
    });
    document.getElementById('current-year').textContent = new Date().getFullYear();
})();
