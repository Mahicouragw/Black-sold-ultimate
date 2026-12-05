/**
 * 7.93.0 — the address, kept with the account.
 *
 * 7.92.0 taught the installed game to ask Google for an address that belongs to
 * this app on this phone. Keeping it was left for later, and "later" is this: the
 * address is handed to the account, so that a friend request, a guild invitation,
 * a room invitation or a message can find the phone while the game is closed.
 *
 * What is pinned here:
 *
 *   1. the address is kept with the account, and only with the account;
 *   2. a player who is not signed in yet is not an error — the address waits on
 *      the device and the next opening tries again;
 *   3. the address is never spoken, drawn or written into the page;
 *   4. the test button now proves the whole way round: close the game, and the
 *      notice still arrives.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const notifySource = await readFile('notifications-v790.js', 'utf8');
const pushSource = await readFile('push-v792.js', 'utf8');

const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));
const settle = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));

const TOKEN = 'phone-address-ABCDEFGHIJKLMNOP';

/** A page with the game's notice parts, a fake phone, and a fake account. */
function page({ signedIn = true, rpc = null, granted = true } = {}) {
    const dom = new JSDOM(`<!doctype html><html><body>
        <p id="settings-notifications-status"></p>
        <p id="settings-push-status"></p>
        </body></html>`, { runScripts: 'outside-only', url: 'https://localhost/' });
    const w = dom.window;
    pages.push(dom);
    const calls = { rpc: [], shown: [], spoken: [], asked: 0 };

    w.Capacitor = {
        Plugins: {
            Notifications: {
                request: async () => { calls.asked += 1; return { granted }; },
                check: async () => ({ granted }),
                show: async notice => { calls.shown.push(notice); },
                addListener: async () => ({ remove() {} })
            },
            PushNotifications: {
                checkPermissions: async () => ({ receive: 'granted' }),
                requestPermissions: async () => ({ receive: 'granted' }),
                register: async () => {},
                addListener: async () => ({ remove() {} })
            }
        }
    };
    w.GestureAccessibility = { speak: text => calls.spoken.push(text) };
    w.Game = { addNarrative: () => {} };
    w.OnlineSystem = signedIn
        ? {
            user: { id: 'player-1' },
            client: {
                rpc: async (name, args) => {
                    calls.rpc.push({ name, args });
                    if (rpc) return rpc(name, args);
                    return name === 'push_test' ? { data: { requested: true }, error: null } : { data: { saved: true }, error: null };
                }
            }
        }
        : null;
    w.eval(notifySource);
    w.eval(pushSource);
    return { dom, w, calls };
}

// ── 1. The address goes to the account ────────────────────────────────────
test('the phone\'s address is kept with the account, once', async () => {
    const { w, calls } = page();
    w.Notifications.load();
    assert.equal(await w.Notifications.sendToken(TOKEN), true);
    assert.equal(calls.rpc.length, 1);
    assert.equal(calls.rpc[0].name, 'register_push');
    assert.equal(calls.rpc[0].args.token, TOKEN);
    assert.equal(calls.rpc[0].args.platform, 'android');
});

test('a phone that is not signed in yet is not an error: the address waits', async () => {
    const { w, calls } = page({ signedIn: false });
    w.Notifications.load();
    assert.equal(await w.Notifications.sendToken(TOKEN), false);
    assert.equal(calls.rpc.length, 0, 'nothing is sent into nowhere');
    assert.equal(w.Notifications.token, TOKEN, 'and the address is not thrown away');
});

test('an account that cannot be reached now is tried again later', async () => {
    let attempts = 0;
    const { w, calls } = page({ rpc: () => { attempts += 1; return attempts < 3 ? { data: null, error: { message: 'offline' } } : { data: { saved: true }, error: null }; } });
    w.Push.waitMs = 0;
    w.Push.token = TOKEN;
    assert.equal(await w.Push.save(), false);
    assert.equal(await w.Push.saveUntilKept(), true, 'the third try is kept');
    assert.equal(calls.rpc.filter(call => call.name === 'register_push').length, 3);
    assert.equal(w.Push.saved, true);
    assert.equal(await w.Push.save(), true, 'once kept, it is not kept again');
    assert.equal(calls.rpc.length, 3);
});

test('a tap on a notice hands the address over, and the game keeps it', async () => {
    const { w, calls } = page();
    w.Notifications.load();
    const listeners = new Map();
    w.Capacitor.Plugins.PushNotifications.addListener = async (name, handler) => { listeners.set(name, handler); return { remove() {} }; };
    w.Push.wire();
    listeners.get('registration')({ value: TOKEN });
    await settle(30);
    assert.equal(w.Push.token, TOKEN);
    assert.equal(calls.rpc.filter(call => call.name === 'register_push').length >= 1, true);
});

// ── 2. The address stays out of sight ─────────────────────────────────────
test('the address is never spoken, never drawn and never written into the page', async () => {
    const { w, calls } = page();
    w.Notifications.load();
    await w.Notifications.sendToken(TOKEN);
    await settle(10);
    assert.equal(calls.spoken.some(text => String(text).includes(TOKEN)), false);
    assert.equal(w.document.body.textContent.includes(TOKEN), false);
    assert.equal(w.document.body.innerHTML.includes(TOKEN), false);
});

// ── 3. The proof, all the way round ───────────────────────────────────────
test('the test button sends the notice on to the phone, so it can arrive with the game closed', async () => {
    const { w, calls } = page();
    w.Notifications.load();
    await w.Notifications.sendToken(TOKEN);
    await w.Notifications.test();
    const proof = calls.rpc.filter(call => call.name === 'push_test');
    assert.equal(proof.length, 1, 'the game is asked for one proof notice');
    assert.equal(calls.shown.length, 1, 'and the phone is shown one on the spot');
    assert.match(w.document.getElementById('settings-notifications-status').textContent,
        /still arrive/);
    assert.equal(w.document.getElementById('settings-notifications-status').textContent.includes(TOKEN), false);
});

test('a player with no address yet is told the plain truth, not a promise', async () => {
    const { w, calls } = page({ signedIn: false });
    w.Notifications.load();
    await w.Notifications.test();
    assert.equal(calls.rpc.length, 0);
    assert.equal(w.document.getElementById('settings-notifications-status').textContent,
        'A test notification has been sent to your phone.');
    assert.doesNotMatch(w.document.getElementById('settings-notifications-status').textContent, /game closed/);
});

test('a refusal from the account leaves the player with the notice they can see', async () => {
    const { w, calls } = page({ rpc: () => ({ data: null, error: { code: 'P0001', message: 'This phone has not been asked for an address yet.' } }) });
    w.Notifications.load();
    assert.equal(await w.Notifications.testFromOutside(), false);
    assert.equal(calls.rpc.length, 1);
    await w.Notifications.test();
    assert.equal(calls.shown.length, 1, 'the notice on the spot still happens');
});
