'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const page = fs.readFileSync(path.join(root, 'launchpad', 'index.html'), 'utf8');
const redirect = fs.readFileSync(path.join(root, 'launchpad', 'redirect.js'), 'utf8');
const source = fs.readFileSync(path.join(root, 'launchpad', 'operator-app.js'), 'utf8');
const storage = fs.readFileSync(path.join(root, 'launchpad', 'draft-store.js'), 'utf8');

test('launchpad is a six-step project builder and legacy public links move to mint', () => {
    for (const label of ['Collection', 'Items', 'Mint phases', 'Payouts', 'Review', 'Prepare']) assert.match(page, new RegExp(label));
    assert.match(page, /Alpha City Launchpad/);
    assert.match(page, /src="\/launchpad\/redirect\.js"/);
    assert.match(redirect, /target = new URL\('\/mint\/'/);
    assert.match(redirect, /params\.get\('mode'\) !== 'edit'/);
    assert.match(page, /\/launchpad\/operator-app\.js/);
    assert.match(page, /\/launchpad\/tailwind\.css/);
    assert.doesNotMatch(page, /cdn\.tailwindcss\.com/);
});

test('builder saves locally and keeps media and signing credentials out of browser persistence', () => {
    assert.match(storage, /indexedDB\.open/);
    assert.match(storage, /localStorage\.setItem/);


    assert.doesNotMatch(source.slice(source.indexOf('function currentDraft'), source.indexOf('function autosaveStatus')), /csvText|csvName|mediaFiles/);
    assert.match(source, /state\.resetting = true/);
    assert.match(source, /if \(!state\.loaded \|\| state\.resetting\) return/);
    assert.match(page, /Files stay in this tab and are never uploaded by this page/);
    assert.doesNotMatch(page + source, /type="password"/);
    assert.doesNotMatch(page + source, /privateKey|seedPhrase|apiToken/);
});

test('builder supports phase CRUD, allowlist imports, exact royalties, validation, preview, and exports', () => {
    assert.match(source, /function exactPercentToBps/);
    assert.match(source, /function parseAllowlist/);
    assert.match(source, /data-phase-action/);
    assert.match(source, /core\.validateSubmission/);
    assert.match(source, /state\.validation = \{ \.\.\.result, errors: itemErrors/);
    assert.match(source, /core\.prepareLaunch/);
    assert.match(source, /platformFeeBps:\s*0/);
    assert.match(source, /core\.validateMediaBaseUrl/);
    assert.match(source, /requireMediaSignatures: true/);
    assert.match(source, /core\.readMediaSignatures/);
    assert.match(fs.readFileSync(path.join(root, 'shared', 'launchpad-core.js'), 'utf8'), /file\.slice\(0, 16\)\.arrayBuffer/);
    assert.match(source, /assignment-policy-equivalent/);
    assert.match(source, /\['collection-name', 'collection-slug', 'hero-file'\]\.includes\(element\.id\)/);
    assert.match(page, /equivalent mint value/);
    assert.match(page, /verified the published images/i);
    assert.match(page, /id="preview-name"/);
    assert.match(page, /Delayed reveal \(unavailable\)/);
});

test('builder source parses as JavaScript', () => {
    assert.doesNotThrow(() => new Function(source));
});
