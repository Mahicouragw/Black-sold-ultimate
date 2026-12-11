/**
 * 8.06.0 — the notice doctor.
 *
 * The owner's report was the plain one: notices arrive while the game is open
 * and never while it is closed, and nothing in the game says why. Every step in
 * the way round could fail quietly — the phone's permission, Google's address,
 * the account keeping it, the sender holding a Google account — and the player
 * was left with silence.
 *
 * What is pinned here:
 *
 *   1. the doctor names each step in the order a notice travels it;
 *   2. it stops the promise at the step that is missing, and says the fix;
 *   3. the phone's address is never printed;
 *   4. a page without the plugin (the website) is told it needs the app.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile('notices-doctor-v806.js', 'utf8');
const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

const TOKEN = 'phone-address-ABCDEFGHIJKLMNOP';
const DATA_URL = 'https://example.supabase.co/functions/v1/bsu-data';

function page({ plugin = true, permission = 'granted', token = TOKEN, signedIn = true, kept = true, keepError = '', ready = true, google = 'ready', posted = true, postError = '' } = {}) {
    const dom = new JSDOM(`<!doctype html><html><body>
        <button id="btn-notices-doctor" type="button"></button>
        <ul id="notices-doctor-out"></ul>
        <p id="settings-notifications-status"></p>
        </body></html>`, { runScripts: 'outside-only', url: 'https://localhost/' });
    const w = dom.window;
    pages.push(dom);
    const calls = { fetch: [], rpc: [], spoken: [] };

    w.Capacitor = { Plugins: {} };
    if (plugin) {
        w.Capacitor.Plugins.PushNotifications = {
            checkPermissions: async () => ({ receive: permission }),
            requestPermissions: async () => ({ receive: permission }),
            register: async () => {}
        };
    }
    w.Push = { token };
    w.BLACK_SWORD_BACKEND_CONFIG = { dataUrl: DATA_URL };
    w.OnlineSystem = signedIn ? { user: { id: 'me' }, client: { rpc: async name => { calls.rpc.push(name); return { data: null, error: null }; } } } : { user: null, client: null };
    w.Notifications = {
        lastTokenError: keepError,
        lastOutside: posted ? null : { ok: false, why: postError },
        say: text => calls.spoken.push(text),
        keepToken: async () => kept,
        testFromOutside: async () => posted
    };
    w.fetch = async url => {
        calls.fetch.push(url);
        if (String(url).includes('check=pass')) return { ok: true, json: async () => ({ google }) };
        return { ok: true, json: async () => ({ ready }) };
    };

    w.eval(source);
    return { w, calls };
}

const lines = w => w.NoticesDoctor.lines.map(line => line.text).join(' | ');

test('the way round is named in order: the app, the permission, the address, the account, the sender, the send', async () => {
    const { w } = page();
    const report = await w.NoticesDoctor.run();
    assert.equal(report.lines.length, 6);
    assert.equal(report.lines[0].level, 'ok', 'the app comes first');
    assert.match(lines(w), /address from Google/);
    assert.match(lines(w), /account knows this phone/);
    assert.match(lines(w), /sender is ready/);
    assert.equal(report.lines.filter(line => line.level === 'bad').length, 0);
    assert.match(report.verdict, /Everything on the way is in place/);
});

test('the phone\'s address is never printed, and no secret is asked for', async () => {
    const { w } = page();
    await w.NoticesDoctor.run();
    const output = `${lines(w)} ${w.document.getElementById('notices-doctor-out').textContent}`;
    assert.equal(output.includes(TOKEN), false);
    assert.doesNotMatch(output, /password|token/i);
});

test('a website without the phone plugin is told to open the installed app', async () => {
    const { w } = page({ plugin: false });
    const report = await w.NoticesDoctor.run();
    assert.equal(report.lines[0].level, 'bad');
    assert.match(report.verdict, /installed app/);
});

test('a refused permission points at the phone settings, before anything else', async () => {
    const { w } = page({ permission: 'denied' });
    const report = await w.NoticesDoctor.run();
    assert.equal(report.lines.find(line => /allowed notices/.test(line.text)).level, 'bad');
    assert.match(report.verdict, /phone settings/);
});

test('an account that refuses the address points at the notices table, in the account\'s words', async () => {
    const { w } = page({ kept: false, keepError: 'function bsu_social.rpc_register_push does not exist' });
    const report = await w.NoticesDoctor.run();
    assert.match(lines(w), /does not exist/);
    assert.match(report.verdict, /not been given its notices yet/);
});

test('a sender with no Google account is named as the missing secret', async () => {
    const { w } = page({ ready: false });
    const report = await w.NoticesDoctor.run();
    assert.match(lines(w), /no Google account/);
    assert.match(report.verdict, /no Google account of its own/);
});

test('a sender that is ready but whose Google account does not answer is not called ready', async () => {
    const { w } = page({ google: 'unreachable' });
    const report = await w.NoticesDoctor.run();
    assert.match(lines(w), /Google did not answer/);
    assert.doesNotMatch(report.verdict, /Everything on the way is in place/);
});

test('a refused send says so instead of promising a notice', async () => {
    const { w } = page({ posted: false, postError: 'bsu-push answered 500' });
    const report = await w.NoticesDoctor.run();
    assert.match(lines(w), /bsu-push answered 500/);
    assert.doesNotMatch(report.verdict, /Everything on the way is in place/);
});

test('the button runs the doctor, and the list is what the player hears', async () => {
    const { w, calls } = page();
    w.document.getElementById('btn-notices-doctor').click();
    await new Promise(resolve => setTimeout(resolve, 60));
    assert.ok(w.document.querySelectorAll('#notices-doctor-out .notice-step').length >= 5);
    assert.equal(calls.spoken.length, 1, 'the verdict is said once');
});

test('a phone with no address is asked for one, and the answer is used at once', async () => {
    const dom = new JSDOM(`<!doctype html><html><body>
        <button id="btn-notices-doctor" type="button"></button>
        <ul id="notices-doctor-out"></ul>
        </body></html>`, { runScripts: 'outside-only', url: 'https://localhost/' });
    const w = dom.window;
    pages.push(dom);
    let asked = 0;
    w.Capacitor = { Plugins: { PushNotifications: {
        checkPermissions: async () => ({ receive: 'granted' }),
        requestPermissions: async () => ({ receive: 'granted' }),
        register: async () => {}
    } } };
    w.Push = {
        token: '',
        register: async () => { asked += 1; w.Push.token = TOKEN; return true; }
    };
    w.BLACK_SWORD_BACKEND_CONFIG = { dataUrl: DATA_URL };
    w.OnlineSystem = { user: { id: 'me' }, client: { rpc: async () => ({ data: null, error: null }) } };
    w.Notifications = { lastTokenError: '', lastOutside: null, say() {}, keepToken: async () => true, testFromOutside: async () => true };
    w.fetch = async url => ({ ok: true, json: async () => (String(url).includes('check=pass') ? { google: 'ready' } : { ready: true }) });
    w.eval(source);
    await w.NoticesDoctor.run();
    assert.equal(asked, 1, 'the phone is asked for an address exactly once');
    assert.match(lines(w), /address from Google/);
});
