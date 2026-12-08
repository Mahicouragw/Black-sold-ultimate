/**
 * 7.99.0 — companions look after the party, and wear what they are given.
 *
 * The owner asked for two things in one breath: a companion with magic should be
 * able to heal the companion beside it, and a companion should be able to wear
 * equipment — head, shoulders, chest, legs — the way the hero can.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile('companion-care-v799.js', 'utf8');
const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

function world({ companions = [], inventory = [], random = 0 } = {}) {
    const dom = new JSDOM('<!doctype html><html><body></body></html>', {
        runScripts: 'outside-only', url: 'https://mahicouragw.github.io/Black-sold-ultimate/'
    });
    const w = dom.window;
    pages.push(dom);

    const said = [];
    const state = {
        player: { name: 'Asha', level: 5, hp: 80, maxHp: 80, mp: 20, maxMp: 20 },
        companions: companions.map(entry => ({ ...entry })),
        inventory: inventory.map(entry => ({ ...entry })),
        inCombat: true
    };
    const game = {
        state,
        addNarrative(text, type) { said.push({ text: String(text), type }); },
        save() { return true; },
        updateHUD() {},
        processCommand() { said.push({ text: 'the game’s own command ran', type: 'system' }); }
    };
    w.Game = game;
    w.Math.random = () => random;
    w.MusicSystem = { playSFX() {} };
    w.Companions = {
        spellChance: () => 0.95,
        act() { said.push({ text: 'struck a blow', type: 'combat' }); return true; }
    };
    w.WorldData = { items: {} };
    w.eval(source);
    return { w, game, state, said };
}

const lines = said => said.map(entry => entry.text);

// ── 1. A companion mends the party, not only itself ──────────────────────
test('a companion with healing magic mends the companion beside it', () => {
    const { w, game, state, said } = world({
        companions: [
            { name: 'Anu', hp: 40, maxHp: 40, mp: 20, level: 3, spellPower: 8, spells: ['minor heal'] },
            { name: 'Bela', hp: 6, maxHp: 30, mp: 0, level: 2, spells: [] }
        ]
    });
    const mended = w.CompanionCare.Care.mend(game, state.companions[0]);
    assert.equal(mended, true, 'the turn went on care');
    assert.ok(state.companions[1].hp > 6, 'Bela is better for it');
    assert.ok(lines(said).some(text => /^Anu heals Bela for \d+ HP\.$/.test(text)), 'and the game says who mended whom');
});

test('the hero is mended when the hero is the one who is worst hurt', () => {
    const { w, game, state, said } = world({
        companions: [{ name: 'Anu', hp: 40, maxHp: 40, mp: 20, level: 3, spellPower: 8, spells: ['heal'] }]
    });
    state.player.hp = 12;
    w.CompanionCare.Care.mend(game, state.companions[0]);
    assert.ok(state.player.hp > 12);
    assert.ok(lines(said).some(text => /^Anu heals you for \d+ HP\.$/.test(text)));
});

test('a party in good health is left alone to fight', () => {
    const { w, game, state, said } = world({
        companions: [{ name: 'Anu', hp: 40, maxHp: 40, mp: 20, level: 3, spells: ['heal'] }]
    });
    assert.equal(w.CompanionCare.Care.mend(game, state.companions[0]), false);
    assert.deepEqual(lines(said), [], 'nothing is said when nothing is needed');
});

test('a companion with no magic, or no mana, does not mend', () => {
    const { w, game, state } = world({
        companions: [
            { name: 'Anu', hp: 10, maxHp: 40, mp: 20, spells: [] },
            { name: 'Bela', hp: 10, maxHp: 40, mp: 0, spells: ['heal'] }
        ]
    });
    assert.equal(w.CompanionCare.Care.mend(game, state.companions[0]), false, 'no spell');
    assert.equal(w.CompanionCare.Care.mend(game, state.companions[1]), false, 'no mana');
});

// ── 2. Equipment ────────────────────────────────────────────────────────
test('equipment has four places: head, shoulders, chest, legs', () => {
    const { w } = world();
    assert.deepEqual([...w.CompanionCare.SLOTS], ['head', 'shoulders', 'chest', 'legs']);
    const { Care } = w.CompanionCare;
    assert.equal(Care.slotOf({ name: 'Iron Helmet' }), 'head');
    assert.equal(Care.slotOf({ name: 'Wool Hood' }), 'head');
    assert.equal(Care.slotOf({ name: 'Steel Pauldrons' }), 'shoulders');
    assert.equal(Care.slotOf({ name: 'Traveller’s Cloak' }), 'shoulders');
    assert.equal(Care.slotOf({ name: 'Chain Mail' }), 'chest');
    assert.equal(Care.slotOf({ name: 'Leather Boots' }), 'legs');
    assert.equal(Care.slotOf({ name: 'Greaves of Ash' }), 'legs');
    assert.equal(Care.slotOf({ name: 'Bread' }), null, 'a loaf is not armour');
});

test('what a companion wears is what guards it', () => {
    const { w, game, state } = world({ companions: [{ name: 'Anu', hp: 40, maxHp: 40, defence: 0 }] });
    const { Care } = w.CompanionCare;
    const companion = state.companions[0];
    Care.equip(game, companion, { name: 'Iron Helmet', defense: 3 });
    Care.equip(game, companion, { name: 'Leather Boots', defense: 2 });
    assert.equal(companion.defence, 5);
    assert.equal(companion.gear.head.name, 'Iron Helmet');
    assert.equal(companion.gear.legs.name, 'Leather Boots');
    assert.equal(companion.gear.chest, null);
});

test('a better helmet replaces the old one, and the old one comes back to the bag', () => {
    const { w, game, state } = world({ companions: [{ name: 'Anu', defence: 0, hp: 40, maxHp: 40 }] });
    const { Care } = w.CompanionCare;
    const companion = state.companions[0];
    Care.equip(game, companion, { name: 'Rusty Helmet', defense: 2 });
    Care.equip(game, companion, { name: 'Steel Helmet', defense: 5 });
    assert.equal(companion.gear.head.name, 'Steel Helmet');
    assert.equal(companion.defence, 5, 'not seven: a slot holds one piece');
    const back = state.inventory.find(entry => entry.name === 'Rusty Helmet');
    assert.ok(back, 'the old helmet is in the bag');
});

test('giving a companion a helmet puts it on the head, not on the pile', () => {
    const { game, state, said } = world({
        companions: [{ name: 'Anu', defence: 0, hp: 40, maxHp: 40 }],
        inventory: [{ name: 'Iron Helmet', type: 'armour', defense: 3, quantity: 1 }]
    });
    game.processCommand('give iron helmet to Anu');
    const companion = state.companions[0];
    assert.equal(companion.gear.head.name, 'Iron Helmet');
    assert.equal(companion.defence, 3);
    assert.equal(state.inventory.length, 0, 'it left the bag');
    assert.ok(lines(said).some(text => /Anu puts on Iron Helmet/.test(text)));
});

test('giving something that is not armour still goes to the game', () => {
    const { game, said } = world({
        companions: [{ name: 'Anu', hp: 40, maxHp: 40 }],
        inventory: [{ name: 'Bread', quantity: 1 }]
    });
    game.processCommand('give bread to Anu');
    assert.ok(lines(said).includes('the game’s own command ran'), 'the ordinary path is untouched');
});

test('"what is Anu wearing" reads the four slots out in one line', () => {
    const { w, game, state, said } = world({ companions: [{ name: 'Anu', defence: 0, hp: 40, maxHp: 40 }] });
    w.CompanionCare.Care.equip(game, state.companions[0], { name: 'Iron Helmet', defense: 3 });
    game.processCommand('what is Anu wearing');
    const line = lines(said).find(text => /Anu wears/.test(text));
    assert.ok(line, 'the line is said');
    assert.match(line, /head: Iron Helmet \(3\)/);
    assert.match(line, /legs: nothing/);
});

// ── 3. The turn itself ──────────────────────────────────────────────────
test('care comes before the blade in the companion\'s turn', () => {
    const { w, game, state, said } = world({
        companions: [
            { name: 'Anu', hp: 40, maxHp: 40, mp: 20, level: 3, spellPower: 8, spells: ['minor heal'] },
            { name: 'Bela', hp: 4, maxHp: 30 }
        ]
    });
    w.Companions.act(game, state.companions[0]);
    assert.ok(lines(said).some(text => /heals Bela/.test(text)), 'it mended instead');
    assert.ok(!lines(said).includes('struck a blow'), 'and did not also strike');
});
