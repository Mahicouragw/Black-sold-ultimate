/**
 * 7.86.0 — no private retry engines.
 *
 * Fourteen feature files each carried this:
 *
 *     let tries = 0;
 *     const timer = setInterval(() => { if (bind() || ++tries > 50) clearInterval(timer); }, 100);
 *
 * It is not game logic. It is a workaround for the order the files happen to be
 * written in: a timer waking ten times a second to ask whether the game exists
 * yet, still waking after the page that needed it has gone. Two of them ran their
 * work eighty times over whether or not anything had changed.
 *
 * GameBoot.whenReady replaced all fourteen: run the work now if the world is
 * there, otherwise once when the page finishes loading, then stop.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readdir } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const boot = await readFile('game-boot-v786.js', 'utf8');

function world() {
    const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', url: 'https://localhost/' });
    const w = dom.window;
    w.eval(boot);
    return w;
}

const settle = (ms = 20) => new Promise(resolve => setTimeout(resolve, ms));

test('work that can run now runs at once, and only once', async () => {
    const w = world();
    let calls = 0;
    const immediate = w.GameBoot.whenReady(() => { calls++; return true; });
    assert.equal(immediate, true);
    await settle();
    w.dispatchEvent(new w.Event('game-ready'));
    await settle();
    assert.equal(calls, 1);
});

test('work that needs the world waits for the single ready event', async () => {
    const w = world();
    let calls = 0;
    let ready = false;
    const immediate = w.GameBoot.whenReady(() => { calls++; return ready; });
    assert.equal(immediate, false, 'nothing has run yet');
    assert.equal(calls, 1, 'it did try once');

    ready = true;
    w.dispatchEvent(new w.Event('game-ready'));
    await settle(10);
    assert.equal(calls, 2, 'ran the moment the page was complete');

    w.dispatchEvent(new w.Event('game-ready'));
    w.dispatchEvent(new w.Event('pageshow'));
    await settle(10);
    assert.equal(calls, 2, 'and then forgot about it — no loops');
});

test('if the world never arrives, the wait ends quietly', async () => {
    const w = world();
    let calls = 0;
    w.GameBoot.whenReady(() => { calls++; return false; }, { timeoutMs: 30 });
    await settle(80);
    const after = calls;
    assert.ok(after >= 1 && after <= 2, `one attempt, or one plus the page-ready moment: ${after}`);
    w.dispatchEvent(new w.Event('game-ready'));
    w.dispatchEvent(new w.Event('pageshow'));
    await settle(20);
    assert.equal(calls, after, 'nothing is still waking up once the wait has ended');
});

test('a feature that throws does not stop the world', async () => {
    const w = world();
    const warnings = [];
    const original = w.console.warn;
    w.console.warn = (...args) => warnings.push(args.join(' '));
    try {
        const done = w.GameBoot.whenReady(() => { throw new Error('missing Graveyard'); });
        assert.equal(done, true);
        assert.ok(warnings.some(line => /missing Graveyard/.test(line)));
    } finally {
        w.console.warn = original;
    }
});

test('the page finishes loading into one ready event', async () => {
    const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', url: 'https://localhost/' });
    const w = dom.window;
    let heard = 0;
    w.addEventListener('game-ready', () => { heard++; });
    w.eval(boot);
    w.dispatchEvent(new w.Event('load'));
    w.dispatchEvent(new w.Event('load'));
    await settle(10);
    assert.equal(heard, 1, 'announced once, after every other script had its turn');
});

test('no file keeps a private retry engine', async () => {
    const files = (await readdir('.')).filter(name => name.endsWith('.js') && !name.startsWith('.'));
    const offenders = [];
    for (const file of files) {
        const source = await readFile(file, 'utf8');
        for (const match of source.matchAll(/setInterval\([^)]*\+\+\w+\s*>\s*\d+/g)) {
            offenders.push(`${file}: ${match[0].slice(0, 90)}`);
        }
    }
    assert.deepEqual(offenders, []);
});

test('the fourteen features that had one now use the shared helper', async () => {
    const files = [
        'ai-npc-v7223.js', 'bag-verbs-v778.js', 'black-sword-features-v31.js', 'game-tutorials-v29.js',
        'healer-monsters-v7222.js', 'hunt-achievements-v20.js', 'hunt-clear-v19.js', 'hunt-wayfinder-v21.js',
        'items-hunger-v30.js', 'seasonal-events-v729.js', 'sfx-world-v779.js',
        'summon-allegiance-rings-v727.js', 'trading-v7224.js', 'world-guide-rewards-v728.js'
    ];
    for (const file of files) {
        const source = await readFile(file, 'utf8');
        assert.match(source, /GameBoot\.whenReady\(/, `${file} still waits on its own timer`);
    }
});

test('the helper loads before the features that call it', async () => {
    const html = await readFile('index.html', 'utf8');
    const boot_at = html.indexOf('game-boot-v786.js');
    const first_user = html.indexOf('src="ai-npc-v7223.js"');
    assert.ok(boot_at > 0, 'the helper is part of the page');
    assert.ok(boot_at < first_user, 'the helper must come first');
});

test('the waiting connect loop is gone from the account layer too', async () => {
    const chrome = await readFile('browser-auth-v783.js', 'utf8');
    assert.doesNotMatch(chrome, /while \(!online\.client/, 'the sign-in answer must not poll for the client');
    assert.match(chrome, /online\.whenReady\(30000\)/);
    const online = await readFile('online.js', 'utf8');
    assert.match(online, /whenReady\(timeoutMs = 30000\)/);
});
