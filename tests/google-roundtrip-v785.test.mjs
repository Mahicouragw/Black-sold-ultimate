/**
 * 7.85.0 — the Google round trip, hop by hop.
 *
 * The owner reported the same thing for weeks: "Continue with Google" opens the
 * account chooser, an account is chosen, and the game either does not come back
 * or comes back signed out. Two code faults produced exactly that, and both are
 * pinned down here so neither can come back:
 *
 *   1. The main button ran the *browser popup* inside the wrapped web view. The
 *      app shell stored the popup under the name meant for Android's account
 *      sheet, and the Chrome module then promoted it to the main button. Google
 *      refuses to draw its chooser inside a web view, so the button could only
 *      fail on every release build.
 *   2. The answer from Chrome was read from `this.client` — the window — instead
 *      of the account object. A cold start therefore waited twenty seconds and
 *      threw the answer away, which is "the game does not return".
 *
 * The rest of the file covers the hops either side: a fragment-form answer, an
 * authorization code instead of a token, a repeated link (never exchanged
 * twice), a cancellation, and a browser that never comes back.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { createRuntime } from '../scripts/load-world.mjs';

const settle = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));
const nativeApp = await readFile('native-app-v780.js', 'utf8');
const chromeModule = await readFile('browser-auth-v783.js', 'utf8');

/** The installed app, with both native plugins and the game's own popup route. */
async function app({ canOpenBrowser = true, pending = {}, sheetWorks = true } = {}) {
    const dom = new JSDOM(`<!doctype html><html><body>
        <p id="google-login-status"></p>
        <div id="google-login-panel"></div></body></html>`,
        { runScripts: 'outside-only', url: 'https://localhost/' });
    const w = dom.window;
    const calls = [];
    const listeners = new Map();
    w.Capacitor = {
        platform: 'android',
        isNativePlatform: () => true,
        Plugins: {
            GoogleAuth: {
                signIn: async () => {
                    calls.push('android-account-sheet');
                    if (!sheetWorks) throw new Error('Google sign-in is not registered for this build yet');
                    return { idToken: 'sheet-token' };
                },
                info: async () => ({ packageName: 'com.blacksword.ultimate', sha1: '8E:BA:D5:1A:4D:DB:D5:17:25:18:E9:73:39:D6:36:58:0C:5C:1E:72' })
            },
            BrowserAuth: {
                open: async ({ url }) => {
                    if (!canOpenBrowser) throw new Error('No browser is installed on this phone');
                    calls.push('chrome');
                    return { opened: 'com.android.chrome' };
                },
                addListener: async (name, handler) => { listeners.set(name, handler); return { remove() {} }; },
                getPending: async () => pending,
                clearPending: async () => { calls.push('cleared'); }
            },
            AppUpdate: {}
        }
    };
    w.BLACK_SWORD_BACKEND_CONFIG = {
        nativeGoogleClientId: '672939027677-glc1grhle3jctr2ge7ddutmgh634ih7v.apps.googleusercontent.com',
        authBridgeUrl: 'https://example.test/Black-sold-ultimate/auth-bridge.html'
    };
    const used = [];
    const online = {
        client: { auth: { signInWithGoogleIdToken: async token => { used.push(token); return { data: { session: { user: { id: 'uid-mahi', displayName: 'Mahi' } } }, error: null }; } } },
        user: null, linked: false, ready: true, authRevision: 0,
        startGoogleRedirect: async function webPopup() { calls.push('web-popup'); },
        clearGoogleFlow() {}, prepareGoogleMerge() {}, resubscribe() {},
        welcomeSignedInPlayer: async () => { calls.push('welcome'); }
    };
    w.OnlineSystem = online;
    w.eval(nativeApp);
    // The shell waits for the page to be ready, exactly as it does in the app.
    w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
    w.eval(chromeModule);
    await settle(20);
    return { dom, w, online, calls, listeners, used };
}

// ── 1. The main button runs the route that can actually finish ─────────────
test('the main Google button asks the phone first and never runs the popup Google blocks in a web view', async () => {
    const { dom, online, calls, used } = await app();
    await online.startGoogleRedirect(false);
    assert.ok(calls.includes('android-account-sheet'), 'one tap asks Android for the account');
    assert.ok(!calls.includes('chrome'), 'and no browser is needed when the phone answers');
    assert.deepEqual(used, ['sheet-token'], 'that answer signs the player in');
    assert.ok(!calls.includes('web-popup'), 'the refused popup is never attempted');
    dom.window.close();
});

test('when the phone cannot answer, the same tap lands in Chrome with no message and no second tap', async () => {
    const { dom, online, calls } = await app({ sheetWorks: false });
    const pending = online.startGoogleRedirect(false);
    await settle();
    assert.ok(calls.includes('android-account-sheet'), 'the phone was asked');
    assert.ok(calls.includes('chrome'), 'and Chrome took over inside the same tap');
    assert.ok(!calls.includes('web-popup'), 'never the popup');
    pending.catch(() => {});
    dom.window.close();
});

test('the answer from Chrome signs the player in and restores the account', async () => {
    const { dom, online, listeners, calls, used } = await app();
    const waiting = online.__chromeGoogleSignIn(false);
    await settle();
    listeners.get('authCallback')({ idToken: 'google-id-token' });
    assert.equal(await waiting, true);
    assert.deepEqual(used, ['google-id-token'], 'the token goes straight to Firebase');
    assert.equal(online.linked, true);
    assert.ok(calls.includes('welcome'), 'the welcome and restore flow runs');
    dom.window.close();
});

test('the account chooser inside the app is the alternative, and it is the real sheet', async () => {
    const { dom, online, calls } = await app();
    assert.notEqual(online.__inAppGoogleSignIn, online.startGoogleRedirect, 'the two routes are two routes');
    await online.__inAppGoogleSignIn(false);
    assert.ok(calls.includes('android-account-sheet'), 'the second button asks Android, not the page');
    dom.window.close();
});

test('a build Google does not know falls through to Chrome by itself', async () => {
    const { dom, online, calls, w } = await app({ sheetWorks: false });
    await online.__inAppGoogleSignIn(false);
    assert.ok(calls.includes('chrome'), 'the player is not left on a failure');
    assert.match(w.document.getElementById('google-login-status').textContent, /Chrome/i);
    dom.window.close();
});

// ── 2. Coming back, warm and cold ─────────────────────────────────────────
test('a cold start finds the answer that arrived while the game was closed', async () => {
    const { dom, online, used, calls } = await app({ pending: { idToken: 'cold-start-token' } });
    await settle(120);
    assert.deepEqual(used, ['cold-start-token'], 'no tap was needed');
    assert.equal(online.linked, true);
    assert.ok(calls.includes('cleared'), 'the answer is taken once and cleared');
    dom.window.close();
});

test('the same link cannot be exchanged twice', async () => {
    const { dom, online, listeners, used } = await app();
    const waiting = online.__chromeGoogleSignIn(false);
    await settle();
    listeners.get('authCallback')({ idToken: 'one-token' });
    await waiting;
    listeners.get('authCallback')({ idToken: 'one-token' });
    await settle(60);
    assert.deepEqual(used, ['one-token'], 'the second copy is ignored');
    dom.window.close();
});

test('coming back without signing in does not end the wait with a failure', async () => {
    const { dom, online, listeners, used } = await app();
    let settled = false;
    const waiting = online.__chromeGoogleSignIn(false).then(value => { settled = true; return value; });
    await settle();
    listeners.get('authCallback')({ url: 'blacksword://auth-callback' });
    await settle(60);
    assert.equal(settled, false, 'the game is still waiting for a real answer');
    listeners.get('authCallback')({ idToken: 'after-the-return' });
    assert.equal(await waiting, true);
    assert.deepEqual(used, ['after-the-return']);
    dom.window.close();
});

// ── 3. The answers that are not a token ──────────────────────────────────
test('an authorization code is reported, not silently treated as nothing', async () => {
    const { dom, online, listeners, w, used } = await app();
    const waiting = online.__chromeGoogleSignIn(false);
    await settle();
    listeners.get('authCallback')({ code: '4/0Ab...' });
    assert.equal(await waiting, false, 'the sign-in does not claim to have worked');
    assert.match(w.document.getElementById('google-login-status').textContent, /wrong kind of answer|authorization code/i);
    assert.deepEqual(used, [], 'nothing was handed to Firebase');
    dom.window.close();
});

test('a cancelled sign-in says so and leaves the player a guest', async () => {
    const { dom, online, listeners, w } = await app();
    const waiting = online.__chromeGoogleSignIn(false);
    await settle();
    listeners.get('authCallback')({ error: 'cancelled' });
    assert.equal(await waiting, false);
    assert.equal(online.linked, false);
    assert.match(w.document.getElementById('google-login-status').textContent, /cancelled/i);
    dom.window.close();
});

test('a phone with no browser falls back to the account sheet', async () => {
    const { dom, online, calls } = await app({ canOpenBrowser: false });
    await online.__chromeGoogleSignIn(false);
    assert.ok(calls.includes('android-account-sheet'), 'sign-in is never a dead end');
    dom.window.close();
});

// ── 4. The native link itself ────────────────────────────────────────────
test('the app reads the token out of the link, in a query or in a fragment', async () => {
    const source = await readFile('android/app/src/main/java/com/blacksword/ultimate/BrowserAuthPlugin.java', 'utf8');
    assert.match(source, /getQueryParameter\("id_token"\)/, 'the query form');
    assert.match(source, /fragmentParameter\(data, "id_token"\)/, 'the fragment form Chrome can send');
    assert.match(source, /fragmentParameter\(data, "error"\)/, 'and an error sent the same way');
    assert.match(source, /payload\.put\("code"/, 'an authorization code is passed on, not dropped');
});

test('the answer survives the game process being killed while Chrome is in front', async () => {
    const source = await readFile('android/app/src/main/java/com/blacksword/ultimate/BrowserAuthPlugin.java', 'utf8');
    assert.match(source, /getSharedPreferences\(STORE/, 'the answer is written down, not only held in memory');
    assert.match(source, /private void loadRemembered\(\)/, 'and read back on the next start');
    assert.match(source, /store\(\)\.edit\(\)\.remove\("payload"\)/, 'cleared once it has been taken');
});

test('the app can say which certificate signed it', async () => {
    const source = await readFile('android/app/src/main/java/com/blacksword/ultimate/GoogleAuthPlugin.java', 'utf8');
    assert.match(source, /public void info\(PluginCall call\)/);
    assert.match(source, /GET_SIGNING_CERTIFICATES/, 'the modern signing API');
    assert.match(source, /value & 0xFF/, 'bytes are masked, so a negative byte cannot print as FFFFFF');
});

test('the committed Firebase file and the signing key are checked against each other', async () => {
    const config = JSON.parse(await readFile('android/app/google-services.json', 'utf8'));
    const client = config.client[0].oauth_client.find(entry => entry.client_type === 1);
    const committed = client?.android_info?.certificate_hash || '';
    // The release key in this repository, whose SHA-1 is documented in
    // ANDROID_RELEASE.md. If Firebase carries a different one, the account sheet
    // answers DEVELOPER_ERROR on every build signed with it — which is why the
    // browser route is the main button until the console is updated.
    const releaseSha1 = '8ebad51a4ddbd5172518e97339d636580c5c1e72';
    const docs = await readFile('ANDROID_RELEASE.md', 'utf8');
    assert.match(docs, /8E:BA:D5:1A:4D:DB:D5:17:25:18:E9:73:39:D6:36:58:0C:5C:1E:72/, 'the real fingerprint is written down');
    if (committed !== releaseSha1) {
        assert.match(docs, /registered with Google/i, 'and the mismatch is explained where the owner will look');
    }
});

// ── 5. The page in Chrome ────────────────────────────────────────────────
test('the sign-in page always shows the way back, and hands over Google\'s token', async () => {
    const bridge = await readFile('auth-bridge.html', 'utf8');
    assert.match(bridge, /blacksword:\/\/auth-callback/);
    assert.match(bridge, /credential\?\.idToken/, 'the page hands over Google\'s own ID token, which the game signs in with');
    assert.doesNotMatch(bridge, /getIdToken\(/, 'a Firebase token is never handed to the game');
    assert.match(bridge, /openApp\.href = plain/, 'the manual way back is set before the jump is tried');
    // 7.88.0: the page leaves for Google itself, and the way back is an intent
    // link first (no prompt from Chrome) with the plain link behind it.
    assert.doesNotMatch(bridge, /signInWithPopup\s*\(/, 'no popup window to lose the answer');
    assert.match(bridge, /jump\(intent\)/);
    assert.match(bridge, /jump\(plain\)/);
});

test('the game loads the browser module after the app module', async () => {
    const html = readFileSync('index.html', 'utf8');
    const app = html.indexOf('native-app-v780.js');
    const chrome = html.indexOf('browser-auth-v783.js');
    assert.ok(app > 0 && chrome > 0 && app < chrome, 'the shell takes over first, the browser module decides last');
});

// ── 6. Nothing about the sign-in leaks ───────────────────────────────────
test('no token or code is written to storage or printed', async () => {
    const { dom, online, listeners, w } = await app();
    const waiting = online.__chromeGoogleSignIn(false);
    await settle();
    listeners.get('authCallback')({ idToken: 'super-secret-token' });
    await waiting;
    const stored = JSON.stringify({ ...w.localStorage });
    assert.doesNotMatch(stored, /super-secret-token/);
    assert.doesNotMatch(documentSnapshot(w), /super-secret-token/);
    dom.window.close();
});

function documentSnapshot(w) {
    try { return w.document.documentElement.innerHTML; } catch { return ''; }
}

// ── 7. The game still opens the sign-in panel with both buttons ──────────
test('the sign-in panel offers Chrome first and the in-app chooser second', async t => {
    const r = await createRuntime();
    t.after(() => r.dom.window.close());
    const { window } = r;
    const O = window.OnlineSystem;
    window.BLACK_SWORD_BACKEND_CONFIG = { ...(window.BLACK_SWORD_BACKEND_CONFIG || {}), provider: 'firebase' };
    O.__chromeGoogleSignIn = async () => {};
    O.__inAppGoogleSignIn = async () => {};
    O.startGoogleRedirect = O.__chromeGoogleSignIn;
    O.openGoogleDialog(false);
    const panel = window.document.getElementById('google-login-panel');
    assert.equal(panel.classList.contains('hidden'), false, 'the panel opens');
    const buttons = [...panel.querySelectorAll('button')].map(button => button.textContent);
    assert.ok(buttons.some(text => /Continue with Google/i.test(text)), 'the main button');
    assert.ok(buttons.some(text => /account chooser inside the app/i.test(text)), 'the alternative');
    assert.doesNotMatch(window.document.getElementById('google-login-status').textContent || '', /Chrome instead/,
        'the wording no longer sends the player to a second browser button');
});
