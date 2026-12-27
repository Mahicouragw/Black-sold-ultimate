/**
 * 7.88.0 — the Chrome page comes back to the game by itself.
 *
 * The owner's screenshot showed `auth-bridge.html` in Chrome, an account already
 * chosen in Google, and the page still saying "Waiting for Google…" — for ever.
 * The page was calling `signInWithPopup`; on a phone Chrome opens that as another
 * tab and, when the account is picked, the answer frequently never comes back.
 * The promise never settles, so the page could not know anything had happened.
 *
 * The page now rides a redirect (the tab leaves for Google and returns here), and
 * the way back into the game is attempted by itself with an intent:// link before
 * the plain blacksword:// link and the button. These tests pin each of those hops.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const html = await readFile('auth-bridge.html', 'utf8');
/** The page as the player loads it: no Firebase CDN, a stand-in instead. */
const pages = () => {
    const source = html
        .replace(/<script src="https:\/\/www\.gstatic\.com[^"]*"><\/script>/g, '')
        .replace(/<script src="backend-config.js"><\/script>/, '');
    return source;
};

// Firebase's redirect result: the user, plus Google's own ID token in `credential`.
// The game signs in with that Google token; a Firebase token is rejected there.
const GOOGLE_USER = {
    displayName: 'Mahi',
    email: 'mahi@example.test',
    getIdToken: async (fresh) => `firebase-token${fresh ? '-fresh' : '-old'}`
};
const GOOGLE_RESULT = { user: GOOGLE_USER, credential: { idToken: 'google-id-token' } };

/** The page, with Firebase replaced by something that answers as asked. */
function bridge({ redirectUser = null, redirectError = null, popupWorks = false } = {}) {
    const dom = new JSDOM(pages(), { runScripts: 'outside-only', url: 'https://mahicouragw.github.io/Black-sold-ultimate/auth-bridge.html', pretendToBeVisual: true });
    const w = dom.window;
    const calls = { redirect: 0, popup: 0, tokens: [] };
    const provider = class { setCustomParameters() { return this; } };
    const auth = {
        currentUser: null,
        async getRedirectResult() {
            if (redirectError) throw redirectError;
            if (redirectUser && redirectUser.__result) return redirectUser.__result;
            return { user: redirectUser, credential: redirectUser ? { idToken: 'google-id-token' } : null };
        },
        async signInWithRedirect() { calls.redirect++; },
        async signInWithPopup() { calls.popup++; if (!popupWorks) return new Promise(() => {}); return { user: GOOGLE_USER }; }
    };
    w.firebase = {
        apps: [{ name: '[DEFAULT]' }],
        app: () => ({}),
        initializeApp: () => ({}),
        auth: () => auth
    };
    w.firebase.auth.GoogleAuthProvider = provider;
    w.BLACK_SWORD_BACKEND_CONFIG = { provider: 'firebase', firebase: { projectId: 'test' } };
    // Watch the jumps instead of leaving the page.
    const jumps = [];
    w.__jumps = jumps;
    const script = [...source().matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]).join('\n');
    w.__bridgeReady = (() => {
        w.eval(script);
        w.__bridge.onJump = url => jumps.push(url);
        return true;
    })();
    return { w, calls, jumps, auth };
}

const source = () => pages();
const settle = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));

test('the store page for Chrome never waits in a window', () => {
    const script = source();
    assert.doesNotMatch(script, /signInWithPopup\s*\(/, 'a popup cannot survive a phone browser');
    assert.match(script, /signInWithRedirect/);
    assert.match(script, /getRedirectResult/);
});

test('tapping Continue with Google sends the page itself to Google', async () => {
    const { w, calls } = bridge();
    await settle(10);
    w.document.getElementById('continue').click();
    await settle(10);
    assert.equal(calls.redirect, 1, 'the whole page leaves for Google');
    assert.equal(calls.popup, 0, 'no window is opened');
    assert.match(w.__bridge.state().status, /Choose your account in Google/i);
});

test('coming back from Google hands the game Google\'s ID token, not Firebase\'s', async () => {
    const { w } = bridge({ redirectUser: GOOGLE_USER });
    await settle(30);
    const href = w.document.getElementById('open-app').getAttribute('href');
    assert.match(href, /^blacksword:\/\/auth-callback\?id_token=/, 'the game link carries the token');
    assert.match(href, /id_token=google-id-token/, 'the Google token is what the game signs in with');
    assert.doesNotMatch(href, /firebase-token/, 'a Firebase token would be rejected by the game sign-in');
    assert.match(w.__bridge.state().status, /Signed in|Opening the game/i);
});

test('the page tries the intent link first, so Android opens the game without asking', async () => {
    const { w, jumps } = bridge({ redirectUser: GOOGLE_USER });
    await settle(1500);
    assert.ok(jumps.length >= 1, 'a jump was attempted by itself');
    assert.match(jumps[0], /^intent:\/\/auth-callback\?id_token=/, 'the intent link leads');
    assert.match(jumps[0], /scheme=blacksword;package=com\.blacksword\.ultimate;end$/, 'aimed at this package');
    assert.ok(jumps.some(url => url.startsWith('blacksword://auth-callback?id_token=')), 'and the plain link follows');
});

test('an ordinary visit stays put and offers the button', async () => {
    const { w, jumps } = bridge();
    await settle(40);
    assert.deepEqual(jumps, [], 'nothing leaves the page on its own');
    assert.equal(w.__bridge.state().disabled, false);
    assert.match(w.document.getElementById('continue').textContent, /Continue with Google/);
});

test('a refusal is said in words, and the button is usable again', async () => {
    const refusal = Object.assign(new Error('This domain is not authorized'), { code: 'auth/unauthorized-domain' });
    const { w } = bridge({ redirectError: refusal });
    await settle(40);
    const state = w.__bridge.state();
    assert.match(state.status, /not allowed to sign in yet/i);
    assert.doesNotMatch(state.status, /auth\/|unauthorized-domain/, 'no codes on the screen');
    assert.equal(state.disabled, false, 'the player can try again or go back');
});

test('a dead sign-in never says "Waiting for Google" for ever', async () => {
    const { w, calls } = bridge();
    await settle(10);
    w.document.getElementById('continue').click();
    await settle(4300);
    const state = w.__bridge.state();
    assert.equal(calls.redirect, 1);
    assert.match(state.status, /did not open|try again/i, 'it says what to do instead of spinning');
    assert.equal(state.disabled, false);
});

test('the game link is URL-encoded, so a token with symbols survives Android', async () => {
    const odd = { getIdToken: async () => 'x' };
    const { w } = bridge({ redirectUser: { ...odd, __result: { user: odd, credential: { idToken: 'a+b/c=d&e' } } } });
    await settle(30);
    const href = w.document.getElementById('open-app').getAttribute('href');
    assert.match(href, /id_token=a%2Bb%2Fc%3Dd%26e/, 'the token is encoded');
});
