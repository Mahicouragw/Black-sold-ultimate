import test from 'node:test';
import assert from 'node:assert/strict';
import { createRuntime } from '../scripts/load-world.mjs';

/**
 * 8.08.0 — Continue with Google opens Google.
 *
 * <p>The owner's rule: one tap, and the account list is on the screen. On the
 * phone — the installed app, Android's account sheet, a redirect — the sign-in
 * starts inside that same tap. A plain browser keeps the panel, because a popup
 * needs the tap itself; the panel is also where the Player-ID and PIN door lives.
 */
async function runtime(t) {
    const booted = await createRuntime();
    t.after(() => booted.dom.window.close());
    const online = booted.window.OnlineSystem;
    online.openGoogleDialog = () => {};
    online.shouldMergeGuestHeroes = () => false;
    online.isOffline = () => false;
    online.client = {};
    online.linked = false;
    online.ready = true;
    return { ...booted, online };
}

test('on the phone the account list opens in the same tap', async t => {
    const { online } = await runtime(t);
    online.nativeSignInAvailable = () => true;
    online.isAppMode = () => false;
    let opened = 0;
    online.startGoogleRedirect = () => { opened += 1; return Promise.resolve(); };
    await online.signInGoogle();
    assert.equal(opened, 1);
});

test('the app route opens Google even without the native bridge', async t => {
    const { online } = await runtime(t);
    online.nativeSignInAvailable = () => false;
    online.isAppMode = () => true;
    let opened = 0;
    online.startGoogleRedirect = () => { opened += 1; return Promise.resolve(); };
    await online.signInGoogle();
    assert.equal(opened, 1);
});

test('offline, nothing is opened and the player is not left waiting', async t => {
    const { online } = await runtime(t);
    online.nativeSignInAvailable = () => true;
    online.isAppMode = () => false;
    online.isOffline = () => true;
    let opened = 0;
    online.startGoogleRedirect = () => { opened += 1; return Promise.resolve(); };
    await online.signInGoogle();
    assert.equal(opened, 0);
});

test('a browser popup still waits for its own tap', async t => {
    const { online } = await runtime(t);
    online.nativeSignInAvailable = () => false;
    online.isAppMode = () => false;
    let opened = 0;
    online.startGoogleRedirect = () => { opened += 1; return Promise.resolve(); };
    await online.signInGoogle();
    assert.equal(opened, 0, 'a popup opened here would be blocked by the browser');
});
