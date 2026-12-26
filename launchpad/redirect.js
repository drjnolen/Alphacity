(() => {
    const params = new URLSearchParams(window.location.search);
    const collection = params.get('collection');
    if (collection && params.get('mode') !== 'edit') {
        const target = new URL('/mint/', window.location.origin);
        target.searchParams.set('collection', collection);
        window.location.replace(target.pathname + target.search);
    }
})();
