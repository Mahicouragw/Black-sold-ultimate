/**
 * 7.92.0 — the phone's own address for notices.
 *
 * Everything before this spoke from inside the game. This is the first piece that
 * can reach a player whose game is closed: the phone registers with Google for an
 * address, keeps it, and answers a tap on a notice that arrives while nothing is
 * open.
 *
 * What is pinned here:
 *
 *   1. nothing is registered until the player has already agreed to notices, and a
 *      refusal is never asked twice;
 *   2. the address is kept on the device, is never spoken, logged or drawn, and is
 *      handed to the game rather than to the network;
 *   3. a tapped notice opens the part of the game it names, warm or cold;
 *   4. on a browser without the app nothing breaks and nothing pretends to work.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile('push-v792.js', 'utf8');
const notifySource = await readFile('notifications-v790.js', 'utf8');
const page = await readFile('index.html', 'utf8');
const services = JSON.parse(await readFile('android/app/google-services.json', 'utf8'));
const gradle = await readFile('android/app/build.gradle', 'utf8');
const pkg = JSON.parse(await readFile('package.json', 'utf8'));

const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));
const settle = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));

function phone({ receive = 'granted', asked = 'granted', token = 'phone-address-123', fail = false } = {}) {
    const dom = new JSDOM(`<!doctype html><html><body>
        <p id="settings-push-status"></p>
        </body></html>`, { runScripts: 'outside-only', url: 'https://localhost/' });
    const w = dom.window;
    pages.push(dom);
    const calls = { registered: 0, askedFor: 0, listeners: new Map(), opened: [], handed: [] };
    w.Capacitor = {
        Plugins: {
            PushNotifications: {
                checkPermissions: async () => ({ receive }),
                requestPermissions: async () => { calls.askedFor += 1; return { receive: asked }; },
                register: async () => {
                    calls.registered += 1;
                    if (fail) throw new Error('no address today');
                    setTimeout(() => calls.listeners.get('registration')?.({ value: token }), 5);
                },
                addListener: async (name, handler) => { calls.listeners.set(name, handler); return { remove() {} }; }
            }
        }
    };
    w.Notifications = {
        open: panel => calls.opened.push(panel),
        poll: async () => {},
        sendToken: value => calls.handed.push(value)
    };
    return { dom, w, calls };
}

// ── 1. The question has already been asked, by someone else ────────────────
test('an address is asked for only when the phone has already agreed to notices', async () => {
    const { w, calls } = phone({ receive: 'granted' });
    w.eval(source);
    await settle(20);
    assert.equal(calls.registered, 0, 'nothing happens while the opening words are being said');
    assert.equal(await w.Push.register(), true);
    await settle(20);
    assert.equal(calls.registered, 1, 'the phone is registered once');
    assert.equal(calls.askedFor, 0, 'and no second question is asked');
});

test('a phone that has not agreed is asked once, and a refusal stops there', async () => {
    const refused = phone({ receive: 'prompt', asked: 'denied' });
    refused.w.eval(source);
    assert.equal(await refused.w.Push.register(), false);
    assert.equal(refused.calls.askedFor, 1, 'asked once');
    assert.equal(refused.calls.registered, 0, 'and never registered after a refusal');

    const already = phone({ receive: 'denied' });
    already.w.eval(source);
    assert.equal(await already.w.Push.register(), false);
    assert.equal(already.calls.askedFor, 0, 'a phone that already said no is not asked again');
    assert.equal(already.calls.registered, 0);
});

test('the registration waits for the opening to settle', () => {
    // Six seconds after the page is up: the opening words are what a player hears
    // first, not the phone's settings screen.
    assert.match(source, /setTimeout\(\(\) => \{ void this\.register\(\)\.then\(\(\) => this\.paint\(\)\); \}, 6000\)/);
});

// ── 2. The address stays on the phone ─────────────────────────────────────
test('the address is kept on the device and handed to the game, not to the network', async () => {
    const { w, calls } = phone();
    w.eval(source);
    await w.Push.register();
    await settle(30);
    assert.equal(w.Push.token, 'phone-address-123');
    assert.equal(w.localStorage.getItem('bsu_push_token_v1'), 'phone-address-123', 'kept for the next opening');
    assert.deepEqual(calls.handed, ['phone-address-123'], 'the game is told, once');
    assert.ok(!/fetch\(|XMLHttpRequest/.test(source), 'this file asks no server for anything');
    assert.ok(!/console\.(log|warn|info)/.test(source), 'and the address is never written to a log');
});

test('the address is never shown or spoken to the player', async () => {
    const { w } = phone();
    w.eval(source);
    await w.Push.register();
    await settle(30);
    const text = w.document.getElementById('settings-push-status').textContent;
    assert.equal(text, 'Notices can reach this phone even when the game is closed.');
    assert.ok(!text.includes('phone-address-123'), 'the address itself is machinery, not a sentence');
});

test('a phone with no address yet says the smaller, true thing', async () => {
    const { w } = phone();
    w.eval(source);
    await settle(40);
    w.localStorage.clear();
    const fresh = phone({ fail: true });
    fresh.w.eval(source);
    await settle(40);
    assert.equal(fresh.w.document.getElementById('settings-push-status').textContent,
        'Notices arrive while the game is open.');
});

test('the game keeps the address for the account, and stays quiet about it', () => {
    assert.match(notifySource, /sendToken\(token\) \{/);
    assert.match(notifySource, /this\.token = value;/);
    assert.ok(!/localStorage[^;]*token[^;]*\)/.test(notifySource.split('sendToken')[1]?.slice(0, 300) || ''),
        'the account copy is not written to the page storage a second time');
});

// ── 3. A tap opens the part it names ─────────────────────────────────────
test('a tapped notice opens the panel it names, and the bell for a general notice', async () => {
    const { w, calls } = phone();
    w.eval(source);
    await settle(40);
    w.Push.opened('social-panel');
    assert.deepEqual(calls.opened, ['social-panel']);

    w.Push.opened('notifications');
    assert.deepEqual(calls.opened, ['social-panel', 'notifications-panel']);

    w.Push.opened('');
    assert.equal(calls.opened.length, 2, 'an empty route opens nothing');
});

test('a notice that arrives while the game is open is said, not drawn twice', async () => {
    const { w, calls } = phone();
    const spoken = [];
    w.GestureAccessibility = { speak: (text) => spoken.push(text) };
    w.eval(source);
    await settle(40);
    calls.listeners.get('pushNotificationReceived')({ title: 'Anita wants to be friends' });
    assert.deepEqual(spoken, ['Anita wants to be friends.']);
});

// ── 4. A browser without the app ─────────────────────────────────────────
test('on a plain browser nothing breaks and nothing pretends', async () => {
    const dom = new JSDOM('<!doctype html><html><body><p id="settings-push-status"></p></body></html>',
        { runScripts: 'outside-only', url: 'https://mahicouragw.github.io/Black-sold-ultimate/' });
    pages.push(dom);
    const w = dom.window;
    w.eval(source);
    await settle(40);
    assert.equal(w.Push.available(), false);
    assert.equal(await w.Push.register(), false);
    assert.equal(w.document.getElementById('settings-push-status').textContent,
        'Notices arrive inside the game on this screen.');
});

// ── The app is already registered with Google ────────────────────────────
test('the Android app is already registered for Firebase, so nothing is created twice', () => {
    assert.equal(services.project_info.project_number, '672939027677');
    assert.equal(services.project_info.project_id, 'black-sword-ultimate-43c4d');
    const client = services.client.find(entry => entry.client_info.android_client_info.package_name === 'com.blacksword.ultimate');
    assert.ok(client, 'the package is the one the game ships');
    assert.match(client.client_info.mobilesdk_app_id, /^1:672939027677:android:[0-9a-f]+$/);
    assert.match(gradle, /com\.google\.gms\.google-services/, 'the build applies it when the file is present');
    assert.equal(pkg.dependencies['@capacitor/push-notifications'] !== undefined, true,
        'and the phone side of notices is part of the build');
});

test('the page loads the module once and keeps its line in Settings', () => {
    assert.equal(page.split('push-v792.js').length - 1, 1);
    assert.match(page, /id="settings-push-status"/);
});
