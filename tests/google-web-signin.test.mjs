/**
 * The website's own Google button finishes the sign-in.
 *
 * Google Identity Services (the "Continue with Google" button drawn in a plain
 * browser) hands back a Google ID token and the game calls
 * `auth.signInWithIdToken({ provider: 'google', token })`. The Firebase client
 * had no such method, so the call threw a TypeError and every web sign-in ended
 * in "Google sign-in could not finish just now." — the account was chosen and
 * nothing happened. These tests pin the method and the whole handler.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createRuntime } from '../scripts/load-world.mjs';
import { createFakeSdk, googleUser } from './helpers/online-test-backend.mjs';

vm.runInThisContext(readFileSync('online-backend.js', 'utf8'), { filename: 'online-backend.js' });
const Backend = globalThis.BlackSwordBackend;
const config = sdk => ({ provider: 'firebase', firebase: { projectId: 'test' }, dataUrl: 'https://example.test/bsu-data', firebaseSdk: sdk, pollMs: 3600000 });

test('the Firebase client signs in with the ID token Google\'s own button returns', async () => {
    const sdk = createFakeSdk(null);
    sdk.nextGoogleUser = googleUser('uid-web', 'Mahi');
    const client = await Backend.createClient(config(sdk));
    assert.equal(typeof client.auth.signInWithIdToken, 'function', 'the method the Google button calls exists');

    const { data, error } = await client.auth.signInWithIdToken({ provider: 'google', token: 'google-id-token' });
    assert.equal(error, null, error?.message);
    assert.equal(data.user.id, 'uid-web');
    assert.equal(data.session.user.id, 'uid-web');
    assert.equal(data.user.is_anonymous, false, 'the player is a Google account, not a guest');
});

test('only the Google provider is accepted through signInWithIdToken', async () => {
    const sdk = createFakeSdk(null);
    sdk.nextGoogleUser = googleUser('uid-web', 'Mahi');
    const client = await Backend.createClient(config(sdk));
    const { data, error } = await client.auth.signInWithIdToken({ provider: 'github', token: 'x' });
    assert.equal(data.user, null, 'no player is signed in');
    assert.equal(data.session, null);
    assert.equal(error?.code, 'auth/provider-not-supported');
});

test('tapping Google\'s own button signs the player in through the whole handler', async t => {
    const sdk = createFakeSdk(null);
    sdk.nextGoogleUser = googleUser('uid-web', 'Mahi');
    const client = await Backend.createClient(config(sdk));
    const runtime = await createRuntime();
    const w = runtime.window;
    t.after(() => runtime.dom.window.close());
    const O = w.OnlineSystem;
    w.BlackSwordBackend = Backend;
    O.client = client;
    O.welcomeSignedInPlayer = async () => {};

    await O.handleGoogleCredential({ credential: 'google-id-token' });

    assert.equal(O.user?.id, 'uid-web', 'the player is signed in as their Google account');
    assert.equal(O.linked, true, 'the game shows Google as linked');
    assert.doesNotMatch(w.document.getElementById('google-login-status')?.textContent || '', /could not finish/i);
});
