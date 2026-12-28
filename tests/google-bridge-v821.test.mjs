/**
 * 8.21.2 — "Google did not finish signing in".
 *
 * The page's own Continue with Google button uses Google Identity Services
 * first (the answer comes straight back to the page). The Firebase redirect is
 * only the fallback, because a phone browser that blocks cross-site storage
 * loses the redirect answer and the player came back to that error.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile('auth-bridge.html', 'utf8');

test('the button asks Google first, and redirects only when Google will not show its prompt', () => {
    assert.match(source, /google\.accounts\.id\.prompt\(/, 'Google prompt is used first');
    assert.match(source, /isNotDisplayed\?\.\(\)\s*\|\|\s*note\?\.isSkippedMoment/, 'a refused prompt falls back');
    const click = source.slice(source.indexOf("button.addEventListener('click'"));
    const firstPrompt = click.indexOf('google.accounts.id.prompt');
    const redirect = click.indexOf('startRedirect()');
    assert.ok(firstPrompt > 0 && redirect > firstPrompt, 'the redirect is never the first route');
});

test('a Google answer goes straight into the game, with no redirect in between', () => {
    assert.match(source, /function onGoogleCredential\(response\)/);
    assert.match(source, /returnToGame\(`id_token=\$\{encodeURIComponent\(response\.credential\)\}`\)/);
});

test('the Google ID token is still the one handed to the game', () => {
    assert.match(source, /result\?\.credential\?\.idToken/);
});
