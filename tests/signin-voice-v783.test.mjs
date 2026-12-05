// v7.83.0 — the sign-in, the Player ID and the narrator changes of this build.
//
// Three promises are checked here:
//   1. "Continue with Google" uses the account chooser Android draws inside the
//      app, so nobody is left waiting on a browser; Chrome is a second button,
//      it finishes by itself when the browser comes back, and it falls back to
//      the in-app chooser when the phone has no browser to hand it to.
//   2. A guest hero has no Player ID. An account has one, and it is the same
//      account's ID on every device.
//   3. Speech on one channel replaces the last line on that channel, so a menu
//      reads the choice under the finger and the narrator reads the place the
//      hero is in, never the places left behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { createRuntime } from '../scripts/load-world.mjs';

const bridgeSource = await readFile('browser-auth-v783.js', 'utf8');
const settle = (ms = 40) => new Promise(resolve => setTimeout(resolve, ms));

// ── 1. Chrome hand-off ──────────────────────────────────────────────────────
async function chromeFixture({ canOpen = true } = {}) {
    const dom = new JSDOM('<!doctype html><html><body><p id="google-login-status"></p><div id="google-login-panel" class="hidden"></div></body></html>',
        { runScripts: 'outside-only', url: 'https://localhost/' });
    const w = dom.window;
    const opened = [];
    const listeners = new Map();
    w.Capacitor = {
        platform: 'android',
        isNativePlatform: () => true,
        Plugins: {
            BrowserAuth: {
                open: async ({ url }) => {
                    if (!canOpen) throw new Error('No browser is installed on this phone');
                    opened.push(url);
                    return {};
                },
                addListener: async (name, handler) => {
                    listeners.set(name, handler);
                    return { remove() {} };
                },
                getPending: async () => ({}),
                clearPending: async () => ({})
            }
        }
    };
    w.BLACK_SWORD_BACKEND_CONFIG = { authBridgeUrl: 'https://example.test/Black-sold-ultimate/auth-bridge.html' };
    const used = [];
    const online = {
        client: {
            auth: {
                signInWithGoogleIdToken: async token => {
                    used.push(token);
                    return { data: { session: { user: { id: 'uid-mahi', displayName: 'Mahi' } } }, error: null };
                }
            }
        },
        user: null, linked: false, ready: true, authRevision: 0,
        startGoogleRedirect: async function webPopup() { used.push('web-popup'); },
        // The app shell hands the Android account sheet in under this name.
        __inAppGoogleSignIn: async function inAppSheet() { used.push('in-app-sheet'); },
        clearGoogleFlow() {}, prepareGoogleMerge() {}, resubscribe() {},
        welcomeSignedInPlayer: async () => { used.push('welcome'); }
    };
    w.OnlineSystem = online;
    w.eval(bridgeSource);
    await settle(20);
    return { dom, w, online, opened, listeners, used };
}

test('Continue with Google is one tap: the phone is asked first, Chrome stays the route that always answers', async () => {
    const { dom, online, opened, used } = await chromeFixture();
    // One tap asks Android for the account. Nothing is opened in a browser unless
    // the phone says it cannot answer — __inAppGoogleSignIn decides that inside the
    // same tap and hands the job to Chrome, which needs nothing registered.
    await online.startGoogleRedirect(false);
    assert.ok(used.includes('in-app-sheet'), 'the tap goes to the account list on the phone');
    assert.deepEqual(opened, [], 'and no browser is opened when the phone answers');
    // Chrome itself is unchanged and still completes the whole round trip.
    const viaChrome = online.__chromeGoogleSignIn(false);
    assert.deepEqual(opened, ['https://example.test/Black-sold-ultimate/auth-bridge.html'],
        'the browser route needs nothing registered for this build');
    viaChrome.catch(() => {});
    assert.ok(!used.includes('web-popup'), 'the popup Google refuses in a web view is never used');
    dom.window.close();
});

test('the answer from Chrome signs the player in and restores their heroes with no second tap', async () => {
    const { dom, w, online, listeners, used } = await chromeFixture();
    const pending = online.__chromeGoogleSignIn(false);
    await settle();
    assert.equal(typeof listeners.get('authCallback'), 'function', 'the app listens for the browser coming back');
    listeners.get('authCallback')({ idToken: 'google-id-token' });
    await pending;
    assert.deepEqual(used.slice(0, 1), ['google-id-token'], 'the token goes straight to Firebase');
    assert.equal(online.linked, true);
    assert.equal(online.user.id, 'uid-mahi');
    assert.ok(used.includes('welcome'), 'the welcome and restore flow runs');
    assert.equal(w.document.getElementById('google-login-panel').classList.contains('hidden'), true);
    dom.window.close();
});

test('a phone with no browser falls back to the account chooser inside the app', async () => {
    const { dom, online, used } = await chromeFixture({ canOpen: false });
    await online.__chromeGoogleSignIn(false);
    assert.ok(used.includes('in-app-sheet'), 'the player is never left without a way to sign in');
    dom.window.close();
});

test('a cancelled sign-in is not reported as a failure', async () => {
    const { dom, w, online, listeners } = await chromeFixture();
    const pending = online.__chromeGoogleSignIn(false);
    await settle();
    listeners.get('authCallback')({ error: 'cancelled' });
    assert.equal(await pending, false);
    assert.match(w.document.getElementById('google-login-status').textContent, /cancelled/i);
    assert.equal(online.linked, false);
    dom.window.close();
});

test('the game page loads the browser sign-in module', async () => {
    const html = await readFile('index.html', 'utf8');
    assert.match(html, /browser-auth-v783\.js/);
    const bridge = await readFile('auth-bridge.html', 'utf8');
    assert.match(bridge, /blacksword:\/\/auth-callback/, 'the page returns to the app by itself');
    assert.match(bridge, /signInWithPopup/, 'the account chooser runs in Chrome, not in the app');
    const manifest = await readFile('android/app/src/main/AndroidManifest.xml', 'utf8');
    assert.match(manifest, /android:scheme="blacksword"/, 'Android routes the return link to the game');
});

// ── 2. A Player ID belongs to an account, never to a guest ──────────────────
test('a guest hero is given no Player ID', async t => {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    const O = window.OnlineSystem;
    O.linked = false;
    O.profile = {};
    O.user = null;
    O.ensureLocalCode();
    assert.equal(O.getPlayerCode(), '', 'a guest has no ID to share or to be copied');
    assert.ok(O.profile.display_name, 'the hero still has a name on screen');
    assert.doesNotMatch(JSON.stringify(O.profile), /LOCAL-/, 'no made-up code is stored anywhere');
});

test('an account keeps its own Player ID and shares it', async t => {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    const O = window.OnlineSystem;
    O.linked = true;
    O.profile = { player_code: 'KND-4821-9930' };
    assert.equal(O.getPlayerCode(), 'KND-4821-9930');
    const row = window.document.getElementById('player-id-row');
    if (row) assert.equal(row.hidden, false);
});

// ── 3. One channel, one voice: the current line only ────────────────────────
test('a new line on a channel replaces the line being read and drops the ones waiting', async t => {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    const A = window.AudioManager;
    A.init();
    A.voiceEnabled = true;
    const spoken = [];
    const cancelled = [];
    // A narrator that keeps reading until it is told to stop, like a phone does.
    A.speakQueuedItem = item => new Promise(resolve => {
        spoken.push(item.text);
        item.cancelSpeech = () => { cancelled.push(item.text); resolve(false); };
    });
    const menu = ['First option', 'Second option', 'Third option'];
    menu.forEach(text => A.playVoice(text, { channel: 'menu' }));
    await settle(60);
    assert.deepEqual(cancelled, ['First option', 'Second option'],
        'each choice that was overtaken stops instead of reading to the end');
    assert.equal(A.currentSpeechItem?.text, 'Third option', 'the newest choice is the one being read');
    assert.equal(A.speechQueue.length, 0, 'the choices before it are not waiting behind it');
});

test('speech on another channel is left alone', async t => {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    const A = window.AudioManager;
    A.init();
    A.voiceEnabled = true;
    const spoken = [];
    A.speakQueuedItem = item => new Promise(resolve => {
        spoken.push(item.text);
        item.cancelSpeech = () => resolve(false);
    });
    A.playVoice('You are in Ashen Vale.', { channel: 'location' });
    await settle(60);
    A.playVoice('Third option', { channel: 'menu' });
    await settle(60);
    assert.deepEqual(spoken, ['You are in Ashen Vale.'], 'a menu line never cuts off the narrator');
});

test('the narrator and the gesture menus speak on their own channels', async () => {
    const gesture = await readFile('gesture-accessibility.js', 'utf8');
    assert.match(gesture, /channel: 'menu'|, 'menu'\)/, 'menu choices have a channel');
    assert.match(gesture, /'location'/, 'world events have a channel');
    assert.doesNotMatch(gesture, /speechSynthesis\?\.cancel\(\)/, 'the queue owns the interruption, not a blunt cancel');
    const music = await readFile('music.js', 'utf8');
    assert.match(music, /interruptChannel\(channel\)/);
});

// ── 4. Saving is automatic ─────────────────────────────────────────────────
test('progress is written when the app goes away, and no save button is offered', async () => {
    const html = await readFile('index.html', 'utf8');
    assert.doesNotMatch(html, /id="btn-save-cloud"/);
    const online = await readFile('online.js', 'utf8');
    assert.match(online, /installAutoSave\(\)/);
    assert.match(online, /addEventListener\('pagehide', flush\)/);
    assert.match(online, /visibilitychange/);
});

// ── 5. Inside the app the sign-in panel is never a dead end (7.83.1) ────────
const WEBVIEW_UA = 'Mozilla/5.0 (Linux; Android 13; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36';

async function appRuntime(t, { native = true } = {}) {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    Object.defineProperty(window.navigator, 'userAgent', { value: WEBVIEW_UA, configurable: true });
    window.BLACK_SWORD_BACKEND_CONFIG = { provider: 'firebase', firebase: { projectId: 'test' } };
    if (native) window.Capacitor = { platform: 'android', isNativePlatform: () => true, Plugins: {} };
    const O = window.OnlineSystem;
    O.isOffline = () => false;
    return { window, O };
}

test('the app no longer answers Continue with Google with "blocked inside app WebViews"', async t => {
    const { window, O } = await appRuntime(t);
    O.openGoogleDialog(false);
    const status = window.document.getElementById('google-login-status').textContent;
    assert.doesNotMatch(status, /blocked inside app WebViews/i, 'the dead end is gone from the installed app');
    assert.match(status, /Chrome|account/i, 'and it says where the account chooser will appear');
    const buttons = [...window.document.querySelectorAll('#google-signin-render button')];
    assert.ok(buttons.length >= 1, 'a real button is offered instead of an instruction');
    assert.match(buttons[0].textContent, /Continue with Google/);
});

test('a page inside some other app still explains why Google will not sign in', async t => {
    const { window, O } = await appRuntime(t, { native: false });
    O.openGoogleDialog(false);
    const status = window.document.getElementById('google-login-status').textContent;
    // The reason is explained in the game's own voice: the player is told what to
    // do, not what a web view is.
    assert.match(status, /will not sign in from inside this screen/i);
    assert.match(status, /Chrome/i, 'and it says where the account chooser will appear');
    assert.doesNotMatch(status, /web ?view/i, 'no machinery words on the screen');
});

test('Chrome can actually be started: the build declares the browsers and the return link', async () => {
    const manifest = await readFile('android/app/src/main/AndroidManifest.xml', 'utf8');
    assert.match(manifest, /android:scheme="https"/, 'the browser intents are visible to the app (Android 11 and later)');
    assert.match(manifest, /com\.android\.chrome/, 'Chrome is named');
    assert.match(manifest, /android:host="auth-callback"/, 'and the answer comes back to the game');
    const plugin = await readFile('android/app/src/main/java/com/blacksword/ultimate/BrowserAuthPlugin.java', 'utf8');
    assert.match(plugin, /BROWSERS/, 'Chrome is tried first, then any browser');
    assert.match(plugin, /start\(view\)/, 'a phone without Chrome still opens a browser');
});

test('the sign-in page always offers a way back, even if Chrome ignores the jump', async () => {
    const page = await readFile('auth-bridge.html', 'utf8');
    assert.match(page, /id="open-app"/, 'an Open the game link is on the page');
    assert.match(page, /jump\(intent\)/, 'the page tries to jump by itself first');
    assert.match(page, /openApp\.hidden = false/, 'and offers the tap when the jump is ignored');
});
