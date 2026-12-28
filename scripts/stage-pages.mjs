import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const routes = [
    '', 'airdrop', 'alchemy', 'asunder', 'climb', 'construct', 'districts', 'intel',
    'launchpad', 'launchpad/operator', 'lpshare', 'merch', 'mint', 'mint2', 'pay',
    'pay/request', 'predict', 'secrets', 'sluice', 'staking', 'swap', 'tools', 'venture', 'verify',
];

// Intel embeds a configured service origin. Pin the final code after that
// substitution, normalizing line endings just as the HTML parser does.
export function secureHtml(html, page) {
    html = html.replace(/\r\n?/g, '\n');
    const hashes = [];
    for (const [, code] of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
        if (code.trim()) hashes.push("'sha256-" + createHash('sha256').update(code).digest('base64') + "'");
    }
    const policy = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i)?.[1];
    const scripts = policy?.match(/script-src [^;]+/)?.[0];
    if (!scripts || scripts.includes("'unsafe-eval'") ||
        (hashes.length && !['intel/index.html', 'predict/index.html'].includes(page))) {
        throw new Error('Unexpected script policy or inline controller in ' + page);
    }
    const strict = scripts.replace(" 'unsafe-inline'", '') + (hashes.length ? ' ' + hashes.join(' ') : '');
    return html.replace(scripts, strict);
}

async function collect(directory, allowed, files) {
    for (const entry of await readdir(path.join(root, directory), { withFileTypes: true })) {
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        const name = directory + '/' + entry.name;
        if (entry.isDirectory()) await collect(name, allowed, files);
        if (entry.isFile() && allowed.test(name)) files.add(name);
    }
}

export async function stagePages(output) {
    // A fresh directory prevents stale files surviving across deployments.
    await mkdir(output);
    const files = new Set([
        'CNAME', 'climb/leaderboard-config.json', 'intel/data-config.json', 'merch/og.png',
        'climb/assets/game.js', 'climb/assets/game.css',
    ]);
    const pages = new Map();
    for (const route of routes) {
        const page = path.posix.join(route, 'index.html');
        const source = await readFile(path.join(root, page), 'utf8');
        // Preserve the standalone LP Share dashboard as distributed with its local worker.
        const html = route === 'lpshare' ? source : secureHtml(source, page);
        pages.set(page, html);
        // Copy only the stylesheets and runtime scripts loaded by public pages.
        for (const [, ref] of html.matchAll(/<(?:link|script)\b[^>]*?\b(?:src|href)="([^"]+)"/gi)) {
            const url = new URL(ref, 'https://site.invalid/' + page);
            if (url.origin !== 'https://site.invalid') continue;
            const name = decodeURIComponent(url.pathname.slice(1));
            if (/\.(?:js|css)$/i.test(name)) {
                if (name.includes('..') || name.includes('\\') || !/^[a-z0-9./_-]+$/i.test(name)) {
                    throw new Error('Invalid runtime asset in ' + page);
                }
                files.add(name);
            }
        }
    }
    await collect('assets', /\.(?:png|webp)$/i, files);
    await collect('merch/images', /\.webp$/i, files);
    await collect('asunder/assets', /\.(?:webp|mp3|ttf|txt)$/i, files);
    await collect('mint2/assets', /\.(?:webp|svg|mp3)$/i, files);
    await collect('mint2/fonts', /\.(?:woff2|txt)$/i, files);
    await collect('climb/assets', /\.(?:js|css|webp|woff2)$/i, files);
    await collect('launchpad/collections', /\.(?:json|csv|png|jpe?g|webp|gif|svg)$/i, files);
    await collect('launchpad/operator/example', /\.(?:json|csv)$/i, files);
    // Validate paths against the exact case-sensitive artifact, including
    // references that a disconnected wallet or lazy loading may not exercise.
    function checkReference(from, ref) {
        if (!ref || ref.startsWith('#') || ref.includes('${')) return;
        const url = new URL(ref, 'https://site.invalid/' + from);
        if (url.origin !== 'https://site.invalid') return;
        const name = decodeURIComponent(url.pathname.slice(1)) + (url.pathname.endsWith('/') ? 'index.html' : '');
        if (!pages.has(name) && !files.has(name)) throw new Error(from + ' references missing ' + name);
    }
    for (const [name, html] of pages) {
        for (const [, ref] of html.matchAll(/\b(?:href|src)=["']([^"'\s]+)["']/g)) checkReference(name, ref);
    }
    for (const name of files) {
        if (!name.endsWith('.css')) continue;
        const css = await readFile(path.join(root, name), 'utf8');
        for (const [, ref] of css.matchAll(/url\(['"]?([^"')\s]+)['"]?\)/g)) checkReference(name, ref);
    }
    for (const [name, html] of pages) {
        const target = path.join(output, name);
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, html);
    }
    for (const name of files) {
        const target = path.join(output, name);
        await mkdir(path.dirname(target), { recursive: true });
        await copyFile(path.join(root, name), target);
    }
    return { pages, files };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const { pages, files } = await stagePages(path.join(root, '_site'));
    console.log('Staged ' + pages.size + ' pages and ' + files.size + ' public files.');
}
