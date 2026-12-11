/**
 * 8.06.0 — the way out of the sign-in panel.
 *
 * The owner asked for two things on the way in: Continue with Google, and a
 * close. The panel had a Cancel button at its foot; a player looking at the
 * corner had nothing to press. The corner now has a close button, Escape closes
 * the panel, and the player lands back on the title with the Google button in
 * front of them instead of in a dead end.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

async function ready(t) {
    const r = await createRuntime();
    t.after(() => r.dom.window.close());
    await wait(0);
    // The real page lifecycle binds the title's controls; a test page has to ask.
    r.window.Game.init();
    return { w: r.window, d: r.window.document };
}

const panel = d => d.getElementById('google-login-panel');
const open = d => !panel(d).classList.contains('hidden');

test('the sign-in panel offers Google, a close button and the PIN way in', async t => {
    const { d } = await ready(t);
    assert.ok(d.getElementById('btn-google-signin'), 'Continue with Google is on the title');
    assert.ok(d.getElementById('btn-close-google-login-x'), 'the panel has a close button');
    assert.equal(d.getElementById('btn-close-google-login-x').getAttribute('aria-label'), 'Close');
    assert.ok(d.getElementById('btn-close-google-login'), 'the Cancel button at the foot stays');
    assert.ok(d.getElementById('btn-google-use-pin'), 'and the Player ID way stays');
});

test('the close button in the corner puts the player back on the title', async t => {
    const { w, d } = await ready(t);
    panel(d).classList.remove('hidden');
    assert.equal(open(d), true);
    d.getElementById('btn-close-google-login-x').click();
    assert.equal(open(d), false, 'the panel is gone at once');
    await wait(20);
    assert.equal(open(d), false, 'and nothing puts it back');
    // The way in is still on the title, un-disabled, so the player is not left
    // without a next step. (Where the focus settles is the interface's business:
    // the title screen moves it to its own first control.)
    const google = d.getElementById('btn-google-signin');
    assert.equal(google.hasAttribute('disabled'), false);
    assert.equal(google.closest('.hidden'), null, 'and the title is what is in front of them');
});

test('Escape closes the sign-in panel, and does nothing when it is already closed', async t => {
    const { w, d } = await ready(t);
    panel(d).classList.remove('hidden');
    d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(10);
    assert.equal(open(d), false);
    // A second Escape must not throw or steal the key from a panel that is open.
    d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await wait(10);
    assert.equal(open(d), false, 'still closed, no error');
});
