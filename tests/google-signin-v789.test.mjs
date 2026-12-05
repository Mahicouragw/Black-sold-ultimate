/**
 * 7.89.0 — "Google is not sending": the three faults that made one tap do nothing.
 *
 * The owner pasted his Web client ID and still got no account list and no error.
 * Nothing was broken in a way that could show a message, and each fault alone is
 * enough to explain what he saw:
 *
 *   1. `googleClientId` in the shipped config was an empty string. Every path that
 *      asks Google to draw its own button checked that field, found nothing, and
 *      quietly hid itself — a sign-in screen with no Google button on it.
 *   2. The browser page the app opens for the account list hosted its *own*
 *      button, and every route behind it went through Firebase's auth host. A phone
 *      browser that refuses third-party storage never finishes those routes, so
 *      the page sat still after the choice, which reads as "Google is not sending".
 *      The page now draws Google's own button on its own address first.
 *   3. The panel offered exactly one way in. When that way is blocked by anything
 *      outside the app — an unregistered Web client, a network that hides Google —
 *      the player is stuck with no second door. The Player ID and six-digit PIN
 *      sign-in has always worked and is now one tap away from the same panel.
 *
 * A fourth promise is pinned here because it is what makes one tap enough: the
 * main button asks the phone's own account list first, and *any* refusal other
 * than a cancel hands the job to Chrome inside the same tap.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const config = await readFile('backend-config.js', 'utf8');
const bridge = await readFile('auth-bridge.html', 'utf8');
const web = await readFile('online.js', 'utf8');
const shell = await readFile('native-app-v780.js', 'utf8');
const chromeModule = await readFile('browser-auth-v783.js', 'utf8');
const page = await readFile('index.html', 'utf8');
const game = await readFile('game.js', 'utf8');

// ── 1. The Web client ID the game actually ships ────────────────────────────
test('the shipped config carries a real Google Web client ID, never an empty string', () => {
    const match = /googleClientId\s*:\s*'([^']*)'/.exec(config);
    assert.ok(match, 'the field exists');
    assert.match(match[1], /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/,
        'a Web client ID, not a placeholder and not an empty string');
    assert.ok(match[1].length > 40, 'a full client ID');
    // The installed app talks to its own client; the page and the app must never
    // share one string that is empty in either place.
    const native = /nativeGoogleClientId\s*:\s*'([^']*)'/.exec(config);
    assert.ok(native && native[1].endsWith('.apps.googleusercontent.com'),
        'the app side has a client ID too');
});

// ── 2. The browser page draws Google's button on its own address ────────────
test('the browser page loads Google Identity Services and draws Google\'s own button', () => {
    assert.match(bridge, /<script src="https:\/\/accounts\.google\.com\/gsi\/client"/,
        'the supported Google script, not Firebase\'s auth host');
    assert.match(bridge, /google\.accounts\.id\.renderButton\(/, 'the real button is rendered');
    assert.match(bridge, /google\.accounts\.id\.initialize\(/, 'and initialised with the client ID');
    assert.match(bridge, /response\.credential/, 'the answer Google hands back is the credential');
    assert.match(bridge, /returnToGame\(`id_token=\$\{encodeURIComponent\(response\.credential\)\}`\)/,
        'which is the token the game already accepts, returned to the game');
    assert.ok(bridge.indexOf('google.accounts.id.renderButton') < bridge.indexOf('signInWithPopup') ||
        !/\bsignInWithPopup\s*\(/.test(bridge),
        'Google\'s button comes first and the refused popup is not used');
});

test('the page falls back to its own button when Google\'s address is not allowed', () => {
    assert.match(bridge, /setTimeout\([^)]{0,80}2500\)|2500/,
        'a short wait, then the page\'s own button');
    assert.match(bridge, /useGoogleButton\(\)/, 'the attempt is a named step');
    assert.ok(!/\bsignInWithPopup\s*\(/.test(bridge),
        'the popup that never settles on a phone is never used');
    // The page must still be able to complete the round trip on its own.
    assert.match(bridge, /window\.__bridge/, 'the app can still drive the page');
});

// ── 3. One tap asks the phone first, Chrome is right behind it ──────────────
test('the main button asks the phone\'s account list first and keeps Chrome behind it', () => {
    assert.match(chromeModule, /online\.startGoogleRedirect = async function signInWithGoogle\(merge\)/,
        'the main button is one function that decides');
    assert.match(chromeModule, /online\.__inAppGoogleSignIn\.call\(this, merge\)/,
        'the phone is asked first');
    assert.match(chromeModule, /return online\.__chromeGoogleSignIn\.call\(this, merge\);/,
        'and Chrome is still the route when the phone has no account list');
});

test('any refusal except a cancel is reason enough to continue in Chrome', () => {
    const body = shell.slice(shell.indexOf('__inAppGoogleSignIn'));
    const at = body.indexOf('if (!/cancel/i.test(message)');
    assert.ok(at > 0, 'the rule is a cancel test, not a list of messages to match');
    const after = body.slice(at, at + 400);
    assert.match(after, /__chromeGoogleSignIn\(merge\)/, 'Chrome takes over inside the same tap');
    // The old rule only continued for a few known messages; a build that failed
    // with any other words left the player on the panel.
    assert.ok(!/not registered\|not set up\|could not open\|no google account/.test(shell),
        'the narrow list of messages is gone');
});

// ── 4. There is always a second door ───────────────────────────────────────
test('the Google panel offers Player ID and PIN sign-in in one tap', () => {
    assert.match(page, /id="btn-google-use-pin"/, 'the button is on the panel');
    assert.match(page, /Sign in with my Player ID and PIN instead/, 'in plain words');
    const wiring = game.slice(game.indexOf("btn-google-use-pin"));
    assert.match(wiring.slice(0, 600), /OnlineSystem\.showSettings\(\)/, 'it opens the settings card');
    assert.match(wiring.slice(0, 600), /settings-login-id/, 'and puts the player in the right field');
});

test('the panel promises what one tap now does, and names no technology', () => {
    // Only the words a player can read on this one panel are checked — the names
    // of the libraries behind it are ours to keep in the code.
    const panel = page.slice(page.indexOf('id="google-login-panel"'),
        page.indexOf('id="password-offer"'));
    const dialog = web.slice(web.indexOf('openGoogleDialog(merge=false,retry=0)'),
        web.indexOf('if(!window.google?.accounts?.id)'));
    // The words on the panel are the text between the tags, with our comments
    // removed. Code names never reach a screen, so they are not checked here.
    const onScreen = panel.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ');
    assert.ok(onScreen.includes('Continue to Black Soul Multiplayer'), 'the panel text was found');
    assert.ok(!/Firebase|OAuth|redirect URI|iframe|popup window/i.test(onScreen),
        'no raw technical words on a screen a player reads');
    assert.match(web, /Tap Continue with Google and choose the account you play with\. The game comes straight back by itself\./,
        'the sentence matches the one-tap behaviour');
});
