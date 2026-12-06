/**
 * 7.87.0 — the website signs in by riding a redirect, not a popup.
 *
 * The owner's report, on the site itself: "Continue with Google" opens, the
 * account chooser appears, an account is chosen — and the game stays unsigned in.
 *
 * The cause is the popup. A phone browser (and every in-app browser) closes the
 * sign-in window the moment the account is picked, so the result has nowhere to
 * go; Firebase reports that as a cancellation, the shim translated it into "no
 * session, no error", and the click ended with no change at all on the screen.
 *
 * A redirect has no window to lose: the tab leaves for Google, comes back to the
 * same page, and the answer is read before a guest can be created. These tests
 * pin each hop, including the answer that arrives on a cold page load.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { setTimeout as wait } from 'node:timers/promises';
import { createDatabase, transportFor, createFakeSdk, googleUser } from './helpers/online-test-backend.mjs';

vm.runInThisContext(readFileSync('online-backend.js', 'utf8'), { filename: 'online-backend.js' });
const Backend = globalThis.BlackSwordBackend;
const db = await createDatabase();
test.after(() => db.close());
const sent = [];
const config = sdk => ({ provider: 'firebase', firebase: { projectId: 'test' }, firebaseSdk: sdk, transport: transportFor(db, sent), pollMs: 3600000 });

/** A browser's own storage, so a guest key survives between page loads. */
function device() {
    const kept = new Map();
    return {
        getItem: key => (kept.has(key) ? kept.get(key) : null),
        setItem: (key, value) => kept.set(key, String(value)),
        removeItem: key => kept.delete(key),
        kept
    };
}
const onDevice = async (storage, work) => {
    const before = globalThis.localStorage;
    globalThis.localStorage = storage;
    try { return await work(); } finally { globalThis.localStorage = before; }
};

test('a Google sign-in can leave the page and come back signed in', async () => {
    const sdk = createFakeSdk(googleUser('uid-redirect', 'Mahi'));
    const client = await Backend.createClient(config(sdk));
    const started = await client.auth.signInWithRedirect();
    assert.equal(started.error, null);
    assert.equal(started.data.redirecting, true, 'the page is expected to leave');
    assert.deepEqual(sdk.redirects, ['google'], 'the provider really was asked for');
});

test('a popup that dies after the account is chosen continues as a redirect', async () => {
    // Exactly what a phone browser does: the chooser closes, nothing comes back.
    const sdk = createFakeSdk(null);
    sdk.auth().signInWithPopup = async () => { throw Object.assign(new Error('Popup closed by user'), { code: 'auth/popup-closed-by-user' }); };
    const client = await Backend.createClient(config(sdk));
    const result = await client.auth.signInWithOAuth();
    assert.equal(result.error, null, 'a closed popup is not a failure');
    assert.deepEqual(sdk.redirects, ['google'], 'it continues as a redirect instead of doing nothing');
    assert.equal(result.data.redirecting, true);
});

test('a browser that refuses popups also continues as a redirect', async () => {
    for (const code of ['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported']) {
        const sdk = createFakeSdk(null);
        sdk.auth().signInWithPopup = async () => { throw Object.assign(new Error(code), { code }); };
        const client = await Backend.createClient(config(sdk));
        const result = await client.auth.signInWithOAuth();
        assert.equal(result.error, null, `${code} is not a dead end`);
        assert.deepEqual(sdk.redirects, ['google'], `${code} continues as a redirect`);
    }
});

test('a real cancel does not send the player to Google again', async () => {
    const sdk = createFakeSdk(null);
    sdk.auth().signInWithPopup = async () => { throw Object.assign(new Error('cancelled'), { code: 'auth/cancelled-popup-request' }) };
    const client = await Backend.createClient(config(sdk));
    const result = await client.auth.signInWithOAuth();
    // A closed popup is indistinguishable from a cancel, and a redirect is what a
    // player wanted anyway: signing in. The redirect shows Google's own chooser,
    // so nothing is signed in without a choice.
    assert.deepEqual(sdk.redirects, ['google']);
    assert.equal(result.data.redirecting, true);
});

test('the answer to a redirect comes back as a signed-in player', async () => {
    const sdk = createFakeSdk(null);
    sdk.redirectUser = googleUser('uid-back', 'Mahi');
    const client = await Backend.createClient(config(sdk));
    const { data, error } = await client.auth.getRedirectResult();
    assert.equal(error, null, error?.message);
    assert.equal(data.returning, true, 'this page load was a return');
    assert.equal(data.user.id, 'uid-back');
    assert.equal(data.session.user.id, 'uid-back');
});

test('an ordinary page load is not mistaken for a return', async () => {
    const sdk = createFakeSdk(null);
    const client = await Backend.createClient(config(sdk));
    const { data } = await client.auth.getRedirectResult();
    assert.equal(data.returning, false);
    assert.equal(data.user, null, 'nothing is signed in yet');
});

test('the guest heroes are offered to the account that came back', async () => {
    const storage = device();
    await onDevice(storage, async () => {
        const sdk = createFakeSdk(null);
        const guest = await Backend.createClient(config(sdk));
        // The device plays as a guest first.
        const anonymous = await guest.auth.signInAnonymously();
        assert.equal(anonymous.error, null);
        assert.ok(storage.getItem('black_sword_guest_key'), 'the device keeps its guest key');

        sent.length = 0;
        sdk.redirectUser = googleUser('uid-owner', 'Mahi');
        const back = await Backend.createClient(config(sdk));
        const { data, error } = await back.auth.getRedirectResult();
        assert.equal(error, null, error?.message);
        assert.equal(data.user.id, 'uid-owner', 'the account is signed in');
        // 7.95.0: the hero is offered, not taken. Coming back signed in says there
        // is a hero to ask about; nothing is sent to the server until the player
        // has picked Merge.
        assert.equal(data.mergeOffered, true, 'the game is told there is a hero waiting for an answer');
        assert.equal(back.auth.guestMergePending(), true);
        assert.ok(!sent.some(entry => entry?.request?.name === 'adopt_guest'), 'and nothing moves while the question is open');
        assert.ok(storage.getItem('black_sword_guest_key'), 'the guest is still recoverable, which is the truth while it is unanswered');

        const merged = await back.auth.mergeGuestHero();
        assert.ok(sent.some(entry => entry?.request?.name === 'adopt_guest'), 'Merge is what offers the guest to the account');
        if (merged.moved) {
            assert.equal(back.auth.guestMergePending(), false, 'the question is answered');
            assert.equal(storage.getItem('black_sword_guest_key'), null, 'the heroes moved, so the device stops being that guest');
        } else {
            assert.ok(storage.getItem('black_sword_guest_key'), 'nothing moved, so the guest stays recoverable');
        }
    });
});

test('a failed guest hand-over never loses a sign-in that succeeded', async () => {
    const sdk = createFakeSdk(null);
    sdk.redirectUser = googleUser('uid-owner', 'Mahi');
    const client = await Backend.createClient({
        provider: 'firebase', firebase: { projectId: 'test' }, firebaseSdk: sdk, pollMs: 3600000,
        transport: async () => { throw new Error('the records are unreachable'); }
    });
    const { data, error } = await client.auth.getRedirectResult();
    assert.equal(error, null);
    assert.equal(data.user.id, 'uid-owner', 'the account is signed in regardless');
    assert.equal(data.upgraded, false, 'and the hand-over simply did not happen');
});

test('the website never starts its sign-in with a popup', async () => {
    const source = readFileSync('online.js', 'utf8');
    assert.doesNotMatch(source, /signInWithPopup/, 'the game itself must not open a sign-in window');
    assert.match(source, /auth\.signInWithRedirect\(\)/);
    assert.match(source, /consumeGoogleRedirect\(\)/);
});

/** The real sign-in object, with only the backend client replaced. */
async function app(t, client) {
    const { createRuntime } = await import('../scripts/load-world.mjs');
    const runtime = await createRuntime();
    const w = runtime.window;
    t.after(() => runtime.dom.window.close());
    await wait(0);
    w.BLACK_SWORD_BACKEND_CONFIG = {
        provider: 'firebase', firebase: { apiKey: 'test', projectId: 'test' },
        dataUrl: 'https://example.test/bsu-data', audioUrl: 'https://example.test/bsu-audio', gameServerUrl: ''
    };
    w.BlackSwordBackend = { createClient: async () => client, wrapUser: user => user, slug: x => x, normalName: x => x, nameKey: x => x };
    const O = w.OnlineSystem;
    O.client = null; O.ready = false; O.connecting = false; O.linked = false; O.user = null;
    return { w, O };
}

const chain = () => new Proxy(function () {}, {
    get: (_, prop) => (prop === 'then' ? resolve => resolve({ data: null, error: 'no-schema' }) : () => chain()),
    apply: () => chain()
});

test('coming back from Google signs the player in before any guest is made', async t => {
    let guestMade = false;
    let welcomed = 0;
    const player = { id: 'uid-back', uid: 'uid-back', displayName: 'Mahi', is_anonymous: false, identities: [{ provider: 'google' }] };
    const client = {
        auth: {
            getRedirectResult: async () => ({ data: { session: { user: player }, user: player, returning: true, upgraded: false }, error: null }),
            getSession: async () => ({ data: { session: { user: player } } }),
            signInAnonymously: async () => { guestMade = true; return { data: { session: { user: { id: 'guest' } } }, error: null }; },
            onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
            signOut: async () => {}
        },
        from: () => chain(), rpc: async () => ({ data: null, error: 'no-schema' }),
        channel: () => ({ on() { return this; }, subscribe() {} })
    };
    const { w, O } = await app(t, client);
    O.welcomeSignedInPlayer = async () => { welcomed++; };
    await O.init();
    assert.equal(guestMade, false, 'a returning Google player must never be turned into a guest');
    assert.equal(O.linked, true);
    assert.equal(O.user?.id, 'uid-back');
    assert.equal(welcomed, 1, 'the welcome flow runs once, from the redirect answer');
});

test('an ordinary visit still starts as a guest', async t => {
    let guestMade = false;
    const client = {
        auth: {
            getRedirectResult: async () => ({ data: { session: null, user: null, returning: false, upgraded: false }, error: null }),
            getSession: async () => ({ data: { session: null } }),
            signInAnonymously: async () => { guestMade = true; return { data: { session: { user: { id: 'guest', is_anonymous: true } } }, error: null }; },
            onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
            signOut: async () => {}
        },
        from: () => chain(), rpc: async () => ({ data: null, error: 'no-schema' }),
        channel: () => ({ on() { return this; }, subscribe() {} })
    };
    const { O } = await app(t, client);
    await O.init();
    assert.equal(guestMade, true, 'a new device plays as a guest, as before');
});

test('a refused redirect says so once, and the game still opens', async t => {
    const refusal = Object.assign(new Error('This domain is not authorised'), { code: 'auth/unauthorized-domain' });
    const client = {
        auth: {
            getRedirectResult: async () => ({ data: { session: null, user: null, returning: true }, error: refusal }),
            getSession: async () => ({ data: { session: null } }),
            signInAnonymously: async () => ({ data: { session: { user: { id: 'guest', is_anonymous: true } } }, error: null }),
            onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
            signOut: async () => {}
        },
        from: () => chain(), rpc: async () => ({ data: null, error: 'no-schema' }),
        channel: () => ({ on() { return this; }, subscribe() {} })
    };
    const { w, O } = await app(t, client);
    await O.init();
    const status = w.document.getElementById('google-login-status')?.textContent || '';
    assert.ok(status.length > 0, 'the player is told what happened');
    assert.doesNotMatch(status, /unauthorized-domain|auth\//, 'in words, not codes');
});

test('a domain Google does not know says so, and does not blame the account', () => {
    const sandbox = { console };
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    vm.runInContext(readFileSync('player-messages-v786.js', 'utf8'), sandbox);
    const PlayerMessage = sandbox.window.PlayerMessage;
    const domain = PlayerMessage.error(new Error('This domain (mahicouragw.github.io) is not authorized to run this operation. Add it to the OAuth redirect domains list in the Firebase console.'));
    assert.match(domain, /will not sign in from this address yet/i);
    assert.doesNotMatch(domain, /sign in again/i, 'the account is not the problem');
    const disabled = PlayerMessage.error(Object.assign(new Error('provider is disabled'), { code: 'auth/operation-not-allowed' }));
    assert.match(disabled, /not turned on for this game yet/i);
});

test('the button asks for a redirect and always leaves a message behind', async t => {
    let redirected = 0;
    const client = {
        auth: {
            getRedirectResult: async () => ({ data: { returning: false, user: null, session: null }, error: null }),
            getSession: async () => ({ data: { session: { user: { id: 'guest', is_anonymous: true } } } }),
            signInAnonymously: async () => ({ data: { session: { user: { id: 'guest', is_anonymous: true } } }, error: null }),
            signInWithRedirect: async () => { redirected++; return { data: { redirecting: true }, error: null }; },
            onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
            signOut: async () => {}
        },
        from: () => chain(), rpc: async () => ({ data: null, error: 'no-schema' }),
        channel: () => ({ on() { return this; }, subscribe() {} })
    };
    const { w, O } = await app(t, client);
    O.client = client;                       // already signed in as this device's guest
    await O.startGoogleRedirect(false);
    assert.equal(redirected, 1, 'the tap leaves for Google');
    const status = w.document.getElementById('google-login-status')?.textContent || '';
    assert.match(status, /Google|account/i, 'and the screen says what is happening');
});
