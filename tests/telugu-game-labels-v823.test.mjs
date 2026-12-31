/**
 * 8.23.0 — a Telugu player's game screen shows Telugu for the labels of play
 * (look, move, map, items, the 12 Lights doors, the story road), and an English
 * player's screen stays English.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

async function playing(t, language) {
    const r = await createRuntime();
    t.after(() => r.dom.window.close());
    await wait(0);
    const w = r.window, G = w.Game, d = w.document;
    w.OnlineSystem.saveGame = async () => true;
    w.OnlineSystem.syncActiveHero = () => {};
    w.OnlineSystem.dropWorldItem = async () => false;
    w.Narration.setLang(language, { announce: false });
    await wait(50);
    G.startNewHero();
    d.getElementById('char-name').value = 'Labels';
    d.querySelector('[data-race="human"]').classList.add('selected');
    d.querySelector('[data-class="warrior"]').classList.add('selected');
    G.createCharacter(false);
    w.InterfaceMode.apply('blind');
    await wait(100);
    G.processCommand('look');
    await wait(150);
    return { w, d };
}

const labelsOf = (d, id) => [...d.getElementById(id).querySelectorAll('button, span, p, div')]
    .filter(n => !n.children.length).map(n => (n.textContent || '').trim()).filter(Boolean);

test('a Telugu player sees the play labels in Telugu', async t => {
    const { d } = await playing(t, 'te');
    const shown = labelsOf(d, 'context-actions');
    assert.ok(shown.length > 0, 'the location actions are shown');
    const english = shown.filter(text => /[A-Za-z]{3,}/.test(text) && !/[\u0C00-\u0C7F]/.test(text));
    assert.deepEqual(english, [], 'no English location action remains');
    assert.ok(shown.some(text => /[\u0C00-\u0C7F]/.test(text)), 'the location actions carry Telugu');
});

test('a Telugu player gets the 12 Lights and the story road in Telugu', async t => {
    const { d } = await playing(t, 'te');
    const lights = labelsOf(d, 'game-screen').filter(text => /^12 Lights:/.test(text));
    assert.equal(lights.length, 0, 'no English 12 Lights label is left on the game screen');
    const road = labelsOf(d, 'story-road').filter(text => /^Walk the story road|Tap a direction/.test(text));
    assert.equal(road.length, 0, 'the story road hint is not English');
});

test('an English player keeps English on the same labels', async t => {
    const { d } = await playing(t, 'en');
    const shown = labelsOf(d, 'context-actions');
    assert.ok(shown.includes('Gift Shop'), 'Gift Shop stays English');
    assert.ok(shown.every(text => !/[\u0C00-\u0C7F]/.test(text)), 'no Telugu for an English player');
});
