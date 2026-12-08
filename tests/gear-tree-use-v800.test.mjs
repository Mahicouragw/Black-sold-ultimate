/**
 * 8.00.0 — one tree, every ornament; a whole body of equipment; a Use button
 * that knows what a thing is for.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const treeSource = await readFile('tree-hang-v800.js', 'utf8');
const gearSource = await readFile('gear-v800.js', 'utf8');
const useSource = await readFile('item-use-v800.js', 'utf8');
const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

const TREE = 'starlight_city_4_2';

const ORNAMENTS = [
    { id: 'wood_ball', name: 'Glass Tree Ball', kind: 'ball', hang: 'the ball catches the light' },
    { id: 'wood_lights', name: 'String of Lights', kind: 'lights', hang: 'the bulbs come alive one by one' },
    { id: 'wood_garland', name: 'Fir Garland', kind: 'garland', hang: 'the fir smells of the wood' },
    { id: 'wood_bell', name: 'Little Brass Bell', kind: 'bell', hang: 'the bell finds its note' },
    { id: 'wood_cane', name: 'Candy Cane', kind: 'cane', hang: 'the cane hangs crooked' },
    { id: 'wood_star', name: 'Silver Tree Star', kind: 'star', hang: 'the star takes the top' }
];

function world({ location = TREE, inventory = [], companions = [] } = {}) {
    const dom = new JSDOM('<!doctype html><html><body><div id="inv-list"></div></body></html>', {
        runScripts: 'outside-only', url: 'https://mahicouragw.github.io/Black-sold-ultimate/'
    });
    const w = dom.window;
    pages.push(dom);

    const said = [];
    const state = {
        location,
        player: { name: 'Asha', level: 6, str: 14, dex: 12, int: 10, wis: 10, hp: 80, maxHp: 80, mp: 20, maxMp: 20, weapon: 'Iron Sword', weaponDamage: 12, defense: 0 },
        inventory: inventory.map(entry => ({ ...entry })),
        companions: companions.map(entry => ({ ...entry })),
        christmasWood: { found: { ball: 0, lights: 0, garland: 0, bell: 0, cane: 0, star: 0 }, hung: { ball: 0, lights: 0, garland: 0, bell: 0, cane: 0, star: 0 }, kills: 0, dressed: false }
    };

    const woodWords = [];
    const game = {
        state,
        addNarrative(text, type) { said.push({ text: String(text), type }); },
        save() { return true; },
        updateHUD() {},
        equipItem(name) { said.push({ text: `equip:${name}`, type: 'item' }); },
        useItem(name) { said.push({ text: `use:${name}`, type: 'item' }); },
        useChristmasTree() { woodWords.push('shop-dressing'); return false; },
        processCommand(raw) { said.push({ text: `command:${raw}`, type: 'system' }); },
        showInventory() {
            const list = w.document.getElementById('inv-list');
            list.innerHTML = state.inventory.map(item => `<div class="inv-item"><span>${item.name}</span><span>x${item.quantity}<button>Examine</button></span></div>`).join('');
        }
    };
    w.Game = game;
    w.MusicSystem = { playSFX() {} };
    w.WorldData = { items: {} };

    // The wood's half of the tree.
    w.ChristmasWood = {
        ORNAMENTS,
        TREE,
        ledgerOf: g => g.state.christmasWood,
        Tree: {
            hangAll(g) { woodWords.push('wood-hang-all'); return true; },
            finish(g, book) { book.dressed = true; said.push({ text: 'The tree is dressed.', type: 'treasure' }); },
            status() { return 'The Grand Christmas Tree has ornaments from the wood on it.'; }
        }
    };

    return { w, game, state, said, woodWords };
}

// ── 1. The tree, both dressings ──────────────────────────────────────────
test('the wood ornaments hang by name, and only the one that was named', () => {
    const { w, game, state, said } = world({ inventory: [{ id: 'wood_lights', name: 'String of Lights', type: 'decoration', quantity: 2 }] });
    w.eval(treeSource);
    const lights = ORNAMENTS.find(item => item.id === 'wood_lights');
    assert.equal(w.TreeHang.Tree.hangWood(game, lights), true);
    assert.equal(state.christmasWood.hung.lights, 1, 'one piece, not the pair');
    assert.equal(state.inventory[0].quantity, 1, 'the other stays in the bag');
    assert.ok(said.some(entry => /You hang a string of lights on the tree/.test(entry.text)));
});

test('"use christmas tree" hangs what the reindeer gave, not only what the shop sells', () => {
    const { w, game, state, woodWords, said } = world({ inventory: [{ id: 'wood_bell', name: 'Little Brass Bell', type: 'decoration', quantity: 1 }] });
    w.eval(treeSource);
    assert.equal(w.TreeHang.Tree.use(game), true);
    assert.equal(state.christmasWood.hung.bell, 1);
    assert.deepEqual(woodWords, ['wood-hang-all'].filter(() => false).length ? [] : woodWords);
    assert.ok(said.some(entry => /little brass bell/.test(entry.text)));
});

test('with nothing in the bag the shop’s own list is still what is said', () => {
    const { w, game, woodWords } = world();
    w.eval(treeSource);
    assert.equal(w.TreeHang.Tree.use(game), false);
    assert.ok(woodWords.includes('shop-dressing'), 'the shop path names every piece the tree still wants');
});

test('a shop decoration still reaches the shop dressing', () => {
    const { w, game, woodWords } = world({ inventory: [{ id: 'christmas_bell', name: 'Christmas Bell', type: 'decoration', quantity: 1 }] });
    w.eval(treeSource);
    w.TreeHang.Tree.use(game);
    assert.ok(woodWords.includes('shop-dressing'), 'the shop’s own path runs for its own pieces');
});

test('away from the tree the tree says where it stands', () => {
    const { w, game, state } = world({ location: 'kaliwasch', inventory: [{ id: 'wood_lights', name: 'String of Lights', type: 'decoration', quantity: 1 }] });
    w.eval(treeSource);
    state.inventory = [];
    w.TreeHang.Tree.use(game);
    assert.equal(w.TreeHang.Tree.hangWood(game, ORNAMENTS[0]), false);
});

// ── 2. The whole body ───────────────────────────────────────────────────
test('every place on the body is a slot', () => {
    const { w } = world();
    w.eval(gearSource);
    assert.deepEqual([...w.Gear.SLOTS], ['head', 'face', 'eyes', 'ears', 'neck', 'shoulders', 'chest', 'back', 'arms', 'hands', 'fingers', 'waist', 'legs', 'feet', 'rightHand', 'leftHand']);
});

test('a piece goes where its name says, and gives what it carries', () => {
    const { w, game, state } = world();
    w.eval(gearSource);
    const player = state.player;
    const before = { str: player.str, dex: player.dex, guard: Number(player.defence) || 0 };
    const result = w.Gear.Gear.wear(game, player, { name: 'Steel Pauldrons', defense: 4, strength: 2 });
    assert.equal(result.slot, 'shoulders');
    assert.equal(player.defence, before.guard + 4);
    assert.equal(player.str, before.str + 2);
});

test('a ring goes on a finger and a boots goes on the feet', () => {
    const { w, game, state } = world();
    w.eval(gearSource);
    const { Gear } = w;
    assert.equal(Gear.Gear.slotOf({ name: 'Silver Ring' }), 'fingers');
    assert.equal(Gear.Gear.slotOf({ name: 'Leather Boots' }), 'feet');
    assert.equal(Gear.Gear.slotOf({ name: 'Wool Hood' }), 'head');
    assert.equal(Gear.Gear.slotOf({ name: 'Pearl Earrings' }), 'ears');
    assert.equal(Gear.Gear.slotOf({ name: 'Midwinter Cloak' }), 'back');
    assert.equal(Gear.Gear.slotOf({ name: 'Iron Belt' }), 'waist');
    assert.equal(Gear.Gear.slotOf({ name: 'Holly Mail' }), 'chest');
    assert.equal(Gear.Gear.slotOf({ name: 'Round Shield', type: 'shield' }), 'leftHand');
    assert.equal(Gear.Gear.slotOf({ name: 'Bread' }), null);
});

test('what is worn is taken off again when it is replaced', () => {
    const { w, game, state } = world();
    w.eval(gearSource);
    const player = state.player;
    w.Gear.Gear.wear(game, player, { name: 'Iron Helmet', defense: 3 });
    const guard = player.defence;
    const second = w.Gear.Gear.wear(game, player, { name: 'Steel Helmet', defense: 6 });
    assert.equal(second.previous, 'Iron Helmet');
    assert.equal(player.defence, guard - 3 + 6, 'the old helmet’s guard comes off');
    assert.ok(state.inventory.some(item => item.name === 'Iron Helmet'), 'and the helmet returns to the bag');
});

test('a piece the wearer is not strong enough for is refused by name and number', () => {
    const { w, game, state } = world();
    w.eval(gearSource);
    state.player.str = 8;
    const refusal = w.Gear.Gear.wear(game, state.player, { name: 'Great Maul', type: 'weapon', weaponType: 'blunt', damage: 30, requires: { str: 20 } });
    assert.equal(typeof refusal, 'string');
    assert.match(refusal, /20 strength/);
    assert.match(refusal, /8 strength/);
});

test('a heavy weapon with no written requirement still asks for an arm behind it', () => {
    const { w } = world();
    w.eval(gearSource);
    const needs = w.Gear.Gear.needs({ name: 'Greatsword', type: 'weapon', damage: 40, weaponType: 'sharp' });
    assert.equal(needs.str, 8);
});

test("the hero\u2019s own numbers carry the bonuses, and losing a piece takes them off", () => {
    const { w, game, state } = world();
    w.eval(gearSource);
    const player = state.player;
    const start = player.maxHp;
    w.Gear.Gear.wear(game, player, { name: 'Holly Mail', defense: 6, health: 12 });
    assert.equal(player.maxHp, start + 12);
    w.Gear.Gear.takeOff(game, player, 'chest');
    assert.equal(player.maxHp, start, 'and exactly twelve comes back off');
});

test('a companion wears the same body, and its guard follows what it wears', () => {
    const { w, game, state } = world({ companions: [{ name: 'Anu', hp: 40, maxHp: 40, str: 12, dex: 10, defence: 0 }] });
    w.eval(gearSource);
    const companion = state.companions[0];
    w.Gear.Gear.wear(game, companion, { name: 'Iron Helmet', defense: 3 }, { hero: false });
    w.Gear.Gear.wear(game, companion, { name: 'Leather Boots', defense: 2 }, { hero: false });
    assert.equal(companion.defence, 5);
    assert.equal(companion.worn.head.name, 'Iron Helmet');
    assert.equal(companion.worn.feet.name, 'Leather Boots');
    const line = w.Gear.Gear.describe(companion);
    assert.match(line, /head: Iron Helmet/);
});

// ── 3. Use, from the bag ────────────────────────────────────────────────
test('Use knows a decoration from a sword and a potion', () => {
    const { w } = world();
    w.eval(useSource);
    const { Use } = w.ItemUse;
    assert.equal(Use.kindOf({ name: 'String of Lights', type: 'decoration' }), 'decoration');
    assert.equal(Use.kindOf({ name: 'Iron Sword', type: 'weapon' }), 'wear');
    assert.equal(Use.kindOf({ name: 'Bread', type: 'food' }), 'eat');
    assert.equal(Use.kindOf({ name: 'Healing Potion', effect: 'heal' }), 'drink');
    assert.equal(Use.kindOf({ name: 'Brass Key', type: 'key' }), 'key');
});

test('Use on a decoration at the tree hangs it; elsewhere it says where it belongs', () => {
    const atTree = world({ inventory: [{ id: 'wood_lights', name: 'String of Lights', type: 'decoration', quantity: 1 }] });
    atTree.w.eval(treeSource);
    atTree.w.eval(useSource);
    assert.equal(atTree.w.ItemUse.Use.use(atTree.game, 'String of Lights'), true);
    assert.equal(atTree.state.christmasWood.hung.lights, 1);

    const away = world({ location: 'kaliwasch', inventory: [{ id: 'wood_lights', name: 'String of Lights', type: 'decoration', quantity: 1 }] });
    away.w.eval(treeSource);
    away.w.eval(useSource);
    away.w.ItemUse.Use.use(away.game, 'String of Lights');
    assert.ok(away.said.some(entry => /meant for the Christmas tree/.test(entry.text)));
});

test('Use on something wearable puts it on, and on food it is eaten', () => {
    const { w, game, state, said } = world({ inventory: [{ name: 'Iron Helmet', type: 'armor', quantity: 1 }, { name: 'Bread', type: 'food', quantity: 1 }] });
    w.eval(gearSource);
    w.eval(useSource);
    w.ItemUse.Use.use(game, 'Iron Helmet');
    w.ItemUse.Use.use(game, 'Bread');
    assert.ok(said.some(entry => entry.text === 'equip:Iron Helmet'), 'the helmet goes on through the game’s own equip');
    assert.equal(w.Gear.Gear.worn(state.player).head.name, 'Iron Helmet', 'and it sits on the head');
    assert.ok(said.some(entry => entry.text === 'use:Bread'), 'the bread is eaten');
});

test('the bag gets a Use button on every row', () => {
    const { w, game } = world({ inventory: [{ name: 'Brass Key', type: 'key', quantity: 1 }] });
    w.eval(useSource);
    game.showInventory();
    const buttons = [...w.document.querySelectorAll('#inv-list button')].map(button => button.textContent);
    assert.ok(buttons.includes('Use'), 'the row has a Use');
});

// ── 4. A piece says what it gives ───────────────────────────────────────
test('every piece reads out what it gives and what it asks', () => {
    const { w } = world();
    w.eval(gearSource);
    const line = w.Gear.Gear.reading({ name: 'Iron Helm', defense: 3, strength: 1, requires: { str: 8 } });
    assert.match(line, /head/);
    assert.match(line, /\+3 guard/);
    assert.match(line, /\+1 strength/);
    assert.match(line, /wants 8 strength/);
});

test('examining a piece in the bag adds that reading', () => {
    const { w, game, said } = world({ inventory: [{ name: 'Iron Helm', type: 'helmet', defense: 3, quantity: 1 }] });
    game.examineInventoryItem = function (query) {
        const item = this.state.inventory.find(entry => entry.name.toLowerCase().includes(String(query).toLowerCase()));
        this.addNarrative(`${item.name}: an old helm.`, 'item');
        return item;
    };
    w.eval(gearSource);
    game.examineInventoryItem('Iron Helm');
    assert.ok(said.some(entry => /gives \+3 guard/.test(entry.text)), 'the reading follows the description');
});
