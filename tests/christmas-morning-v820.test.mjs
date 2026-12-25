/**
 * 8.20.0 — Christmas morning, on the day itself.
 *
 * The twenty-fifth used to play exactly like the twenty-fourth. Now the Day
 * Keeper stands at the tree with one small parcel a year, the crier points at
 * her, and the Advent status line tells the truth about a door you passed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

process.env.BSU_TEST_NOW = '2026-07-14T10:00:00Z';

const log = w => w.document.getElementById('narrative').textContent;

async function ready(t, { iso = '2026-12-25T06:00:00Z', at = 'starlight_city_4_2' } = {}) {
    const runtime = await createRuntime();
    const w = runtime.window;
    t.after(() => runtime.dom.window.close());
    await wait(0);
    w.Date = class extends w.Date { constructor(...args) { super(...(args.length ? args : [iso])); } };
    const G = w.Game;
    G.state.player = {
        name: 'Morning Tester', hp: 100, maxHp: 100, mp: 40, maxMp: 40, gold: 10, diamonds: 5,
        level: 3, xp: 0, str: 10, dex: 10, int: 10, wis: 10, defense: 2,
        inventory: [], spells: [], weapon: 'rusty sword', weaponDamage: 8
    };
    G.state.companions = []; G.state.quests = []; G.state.buffs = {};
    G.state.location = at;
    G.save = () => true; G.updateHUD = () => {};
    w.MusicSystem.playSFX = () => {};
    const now = new w.Date();
    w.StarlightFair?.sync?.(G, now);
    return { w, G, now };
}

test('the keeper is only at the tree on the twenty-fifth', async t => {
    const { w } = await ready(t, { iso: '2026-12-24T06:00:00Z' });
    assert.equal(w.ChristmasMorning.active(), false);
    const { w: w25 } = await ready(t);
    assert.equal(w25.ChristmasMorning.active(), true);
});

test('the parcel is handed over once, and it is a real parcel', async t => {
    const { w, G } = await ready(t);
    w.Game.processCommand('christmas morning');
    const first = log(w);
    assert.match(first, /Day Keeper/);
    assert.equal(G.state.player.gold, 35);
    assert.equal(G.state.player.advent.morningGift > 0, true);
    const names = G.state.inventory.map(i => i.id);
    assert.ok(names.includes('christmas day keepsake'));
    assert.ok(names.includes('cooked winter stew'));

    w.Game.processCommand('christmas morning');
    assert.match(log(w).slice(first.length), /already given you this year/);
    assert.equal(G.state.player.gold, 35, 'nothing is handed out twice');
});

test('the parcel does not pretend to be Santa\'s great present', async t => {
    const { w, G } = await ready(t);
    w.Game.processCommand('christmas morning');
    const text = log(w);
    assert.match(text, /Of the twenty-five doors, 0 stand finished/);
    assert.match(text, /Santa's great present still asks for all twenty-five/);
    assert.equal(G.state.player.advent.santaGift, undefined);
});

test('the count follows the doors the hero actually finished', async t => {
    const { w, G } = await ready(t);
    G.state.player.advent = { year: 2026, heard: {}, secret: {}, done: { 1: 1, 2: 2, 3: 3 }, gift: {} };
    w.Game.processCommand('christmas morning');
    assert.match(log(w), /3 stand finished/);
    assert.match(log(w), /22 are still to walk/);
});

test('the greeting comes once, and only inside the fair', async t => {
    const { w, G } = await ready(t, { at: 'kaliwasch' });
    G.enterLocation('starlight_city_4_2');
    assert.match(log(w), /It is Christmas morning/);
    const mark = log(w);
    G.enterLocation('kaliwasch');
    G.enterLocation('starlight_city_4_2');
    assert.doesNotMatch(log(w).slice(mark.length), /It is Christmas morning/);
});

test('the day itself is written in Telugu when Telugu is chosen', async t => {
    const { w } = await ready(t);
    w.Narration.lang = () => 'te';
    const said = w.ChristmasMorning.line();
    assert.match(said, /[\u0C00-\u0C7F]/);
});

test('a day that is not the twenty-fifth is told so, plainly', async t => {
    const { w } = await ready(t, { iso: '2026-12-20T06:00:00Z' });
    w.Game.processCommand('christmas morning');
    assert.match(log(w), /comes on Christmas morning only/);
});

test('the Advent status line no longer claims only one door is open', async t => {
    const { w, G } = await ready(t);
    const line = w.AdventCalendar.statusLine(G);
    assert.match(line, /every door up to 25 stands open/);
    assert.match(line, /the whole row, on the last day/);
});
