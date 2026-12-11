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
}

function withoutHero(window) {
    const roster = window.Game.getRoster();
    roster.activeHeroId = null;
    roster.heroes = {};
    window.localStorage.setItem(window.Game.state.rosterKey, JSON.stringify(roster));
    window.Game.state.screen = 'title-screen';
    window.__bsuResumeDone = false;
}

test('a hero in a room is put back in that room instead of the start screen', async t => {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    withHero(window);
    assert.equal(window.ResumeOnOpen.resume(window, { force: true }), true);
    assert.equal(window.Game.state.screen, 'game-screen');
});

test('nothing to resume stays where it is: no hero, no room, already in the game', async t => {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    withoutHero(window);
    assert.equal(window.ResumeOnOpen.resume(window, { force: true }), false);
    assert.equal(window.Game.state.screen, 'title-screen');

    withHero(window, { room: '' });
    assert.equal(window.ResumeOnOpen.resume(window, { force: true }), false);

    withHero(window);
    window.Game.state.screen = 'game-screen';
    assert.equal(window.ResumeOnOpen.resume(window, { force: true }), false, 'already playing');
    assert.equal(window.Game.state.screen, 'game-screen');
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

test('the settled-page timer belongs to a real page, never to an automated one', async t => {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    assert.equal(window.ResumeOnOpen.realPage(window), false, 'a test DOM is not a player');
    withHero(window);
    window.ResumeOnOpen.begin(window);
    assert.equal(window.__bsuResumeScheduled, undefined, 'no timer is left running');
    assert.equal(window.Game.state.screen, 'title-screen');
});
