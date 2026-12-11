import test from 'node:test';
import assert from 'node:assert/strict';
import { createRuntime } from '../scripts/load-world.mjs';

/**
 * 8.08.0 — opening the game puts a hero who is already in a room back in it.
 *
 * <p>The owner's complaint: every time he opens the game it asks again — the
 * start screen, the "continue to active hero" line, the tutorial. `ResumeOnOpen`
 * asks `Game.autoResumeIfActive()` once, after the page settles, and only while
 * the title screen is still the screen and nothing is covering it.
 */
function withHero(window, { room = 'kaliwasch' } = {}) {
    const roster = window.Game.getRoster();
    const id = 'hero_resume_test';
    roster.heroes[id] = {
        player: { name: 'Auralis', level: 1, hp: 10, maxHp: 10, mp: 5, maxMp: 5 },
        inventory: [], location: room, visited: [room], companions: [], combatGroup: []
    };
    roster.activeHeroId = id;
    window.localStorage.setItem(window.Game.state.rosterKey, JSON.stringify(roster));
    window.Game.state.screen = 'title-screen';
    window.Game.state.location = room;
    window.__bsuResumeDone = false;
    return id;
}

test('a hero in a room is put back in that room instead of the start screen', async t => {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    withHero(window);
    const resumed = window.ResumeOnOpen.resume(window, { force: true });
    assert.equal(resumed, true);
    assert.equal(window.Game.state.screen, 'game-screen');
});

test('a window with no hero stays on the start screen', async t => {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    const roster = window.Game.getRoster();
    roster.activeHeroId = null;
    window.localStorage.setItem(window.Game.state.rosterKey, JSON.stringify(roster));
    window.Game.state.screen = 'title-screen';
    window.__bsuResumeDone = false;
    assert.equal(window.ResumeOnOpen.resume(window, { force: true }), false);
    assert.equal(window.Game.state.screen, 'title-screen');
});

test('a hero who has never left the start does not force the game screen open', async t => {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    withHero(window, { room: '' });
    window.Game.state.screen = 'title-screen';
    window.__bsuResumeDone = false;
    assert.equal(window.ResumeOnOpen.resume(window, { force: true }), false);
});

test('an open panel is never interrupted', async t => {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    withHero(window);
    const panel = window.document.getElementById('google-login-panel');
    panel.classList.remove('hidden');
    t.after(() => panel.classList.add('hidden'));
    assert.equal(window.ResumeOnOpen.panelOpen(window.document), true);
    assert.equal(window.ResumeOnOpen.resume(window, { force: true }), false);
    assert.equal(window.Game.state.screen, 'title-screen');
});

test('a hero already in the game is not resumed twice', async t => {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    withHero(window);
    window.Game.state.screen = 'game-screen';
    assert.equal(window.ResumeOnOpen.resume(window, { force: true }), false);
    assert.equal(window.Game.state.screen, 'game-screen');
});
