/**
 * 7.86.0 — a failure speaks to the player, not to the log.
 *
 * Backend text is written for whoever built the backend: "new row violates
 * row-level security policy", "JWT expired", "Failed to fetch", "duplicate key
 * value". None of that tells a player what happened or what to do, and all of it
 * makes the game feel broken rather than busy. PlayerMessage turns a failure into
 * one plain sentence, keeps the technical text in the log, and is used everywhere
 * a failure used to be printed raw.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';

const source = await readFile('player-messages-v786.js', 'utf8');

/** The helper as the game loads it: a classic script with a window. */
function load() {
    const sandbox = { console, setTimeout, clearTimeout };
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(source, sandbox);
    return sandbox.window.PlayerMessage;
}

test('the helper loads as a classic script and exposes the same names in both shapes', () => {
    const PlayerMessage = load();
    assert.equal(typeof PlayerMessage.error, 'function');
    assert.equal(typeof PlayerMessage.status, 'function');
    assert.equal(PlayerMessage.status, PlayerMessage.error);
    assert.match(PlayerMessage.DEFAULT, /try again/i);
});

test('each family of failure gets its own plain sentence', () => {
    const PlayerMessage = load();
    const cases = [
        ['Failed to fetch', /connection/i],
        ['TypeError: NetworkError when attempting to fetch resource.', /connection/i],
        ['The operation timed out', /connection/i],
        ['JWT expired', /sign in again|expired/i],
        ['new row violates row-level security policy for table "profiles"', /sign in again|not available/i],
        ['permission denied for table chat_rooms', /not allowed|not available/i],
        ['duplicate key value violates unique constraint "profiles_display_name_key"', /already exists|available/i],
        ['PGRST116: JSON object requested, multiple (or no) rows returned', /not found|available/i],
        ['Too many requests', /too quick|wait/i],
        ['This room is full', /full/i],
        ['The invite has expired', /expired|fresh/i],
        ['moderation check failed', /will not send/i]
    ];
    for (const [raw, expected] of cases) {
        const text = PlayerMessage.error(new Error(raw));
        assert.match(text, expected, `${raw} → ${text}`);
        assert.doesNotMatch(text, /[{}[\]<>]|_error|PGRST|JWT|row-level|constraint/i, `${raw} leaked through as: ${text}`);
    }
});

test('an unknown failure falls back to the sentence written for that action', () => {
    const PlayerMessage = load();
    assert.equal(
        PlayerMessage.error(new Error('WAL segment 00000001000000000000001D'), 'That drop is no longer there.'),
        'That drop is no longer there.'
    );
    assert.match(PlayerMessage.error(null), /try again/i);
    assert.match(PlayerMessage.error(undefined, 'Custom.'), /custom/i);
});

test('the technical text is logged, never returned', () => {
    const PlayerMessage = load();
    const logged = [];
    const original = console.warn;
    console.warn = (...args) => logged.push(args.join(' '));
    try {
        const text = PlayerMessage.error(new Error('relation "world_drops" does not exist'));
        assert.doesNotMatch(text, /world_drops/);
        assert.ok(logged.some(line => /world_drops/.test(line)), 'the detail must still be in the log');
    } finally {
        console.warn = original;
    }
});

test('a cancel is not dressed up as a failure', () => {
    const PlayerMessage = load();
    assert.match(PlayerMessage.error(new Error('The user canceled the sign-in flow.')), /cancelled/i);
    assert.match(PlayerMessage.error(new Error('SIGN_IN_CANCELLED')), /cancelled/i);
});

/** Every .js that a player loads, with the failure text bindings in it. */
async function surface() {
    const files = (await readdir('.')).filter(name => name.endsWith('.js') && !name.startsWith('.'));
    const hits = [];
    for (const file of files) {
        const text = await readFile(file, 'utf8');
        for (const pattern of [
            /addNarrative\??\.?\(\s*[^,)]{0,80}\.message/g,
            /say\??\.?\([^)]{0,100}\.message/g,
            /speak\([^)]{0,100}\.message/g,
            /status\.textContent\s*=[^;]{0,140}\.message/g
        ]) {
            for (const match of text.matchAll(pattern)) hits.push(`${file}: ${match[0].replace(/\s+/g, ' ')}`);
        }
    }
    return hits;
}

test('no screen prints a raw failure message', async () => {
    const hits = await surface();
    // The single allowed shape reads the message to decide *which* friendly
    // sentence to show; it never prints it.
    const allowed = hit => /not authorized\|permission\|denied\/i\.test\(error\.message/.test(hit);
    assert.deepEqual(hits.filter(hit => !allowed(hit)), []);
});

test('the helper is loaded before anything that can fail', async () => {
    const html = await readFile('index.html', 'utf8');
    const helper = html.indexOf('player-messages-v786.js');
    const firstUser = html.indexOf('online.js');
    assert.ok(helper > 0, 'the helper must be part of the page');
    assert.ok(helper < firstUser, 'the helper must load before the online layer');
});

test('the sign-in failures a player can meet read as sentences', async () => {
    const online = await readFile('online.js', 'utf8');
    assert.match(online, /PlayerMessage\.error\(error, 'Google sign-in could not finish just now\.'\)/);
    assert.match(online, /PlayerMessage\.error\(err, 'Google sign-in could not start in this browser\./);
    const native = await readFile('native-app-v780.js', 'utf8');
    assert.doesNotMatch(native, /SHA-1 \$\{identity\.sha1\}/, 'the fingerprint must not be printed on screen');
    assert.match(native, /Google sign-in is not ready on this phone yet\./);
});
