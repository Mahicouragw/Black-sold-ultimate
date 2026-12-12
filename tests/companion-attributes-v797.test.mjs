/**
 * 7.97.0 — companions with the same attributes a hero has.
 *
 * The owner asked for four things and then a fifth:
 *
 *   1. companions should carry the attributes the hero carries — strength,
 *      dexterity, intelligence, wisdom — and each companion's own set of them;
 *   2. those attributes should rise when the companion rises a level;
 *   3. *anything* should be giveable, not only a sword — armour, food, a potion,
 *      or something it simply keeps — and the companion should use it;
 *   4. a companion should mend the hero as well as itself, in a fight or out of
 *      one;
 *   5. and each trade should do something no other trade does.
 *
 * Plus the two of mine: the party in one breath, and handing something over with
 * one tap instead of a typed sentence.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const baseSource = await readFile('companion-v796.js', 'utf8');
const attributesSource = await readFile('companion-v797.js', 'utf8');
const kitSource = await readFile('companion-kit-v797.js', 'utf8');

const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

const panel = `<div id="companion-panel" class="panel hidden"><p id="companion-summary"></p>
    <div id="companion-list"></div><div id="companion-give" hidden></div>
    <button id="btn-read-companions"></button><button class="close-btn"></button></div>`;

function world() {
    const dom = new JSDOM(`<!doctype html><html><body>${panel}</body></html>`, {
        runScripts: 'outside-only', url: 'https://mahicouragw.github.io/Black-sold-ultimate/'
    });
    const w = dom.window;
    pages.push(dom);
    const said = [];
    const sfx = [];
    const spoken = [];
    const state = {
        location: 'kaliwasch',
        inCombat: false,
        enemy: null,
        player: { name: 'Asha', level: 4, hp: 40, maxHp: 80, mp: 20, maxMp: 30, int: 12, spells: ['Heal'] },
        companions: [
            { name: 'Anu the Brave', kind: 'Warrior', maxHp: 90, hp: 90, attack: 14, level: 1, xp: 0 },
            { name: 'Sera of the Wood', kind: 'Healer', maxHp: 70, hp: 70, attack: 6, level: 1, xp: 0 }
        ],
        inventory: [
            { name: 'Iron Sword', type: 'weapon', attack: 9, quantity: 1 },
            { name: 'Leather Mail', type: 'armour', defense: 5, quantity: 1 },
            { name: 'Healing Potion', type: 'potion', heal: 20, quantity: 2 },
            { name: 'Bread', type: 'food', heal: 6, quantity: 3 },
            { name: 'Old Map', type: 'quest', quantity: 1 }
        ]
    };
    w.WorldData = {
        locations: {
            kaliwasch: { name: 'Kaliwasch Market Square', exits: { north: 'road' } },
            road: { name: 'North Road', exits: { south: 'kaliwasch' } }
        },
        enemies: {}
    };
    w.MusicSystem = { playSFX: name => sfx.push(name) };
    w.GestureAccessibility = { speak: text => spoken.push(text) };
    let enemyAttacks = 0;
    w.Game = {
        state,
        addNarrative: (text, type) => said.push({ text, type }),
        applyEnemyDamage: damage => damage,
        updateHUD() {}, updateEnemyHUD() {}, updateEnemyGroupHUD() {},
        save() { return true; },
        combatSequence: run => run(),
        enterLocation(id) { this.state.location = id; },
        enemyDefeated: async () => {},
        enemyAttack() { enemyAttacks += 1; },
        getSaveData: () => ({}),
        roomNpcs: () => [],
        processCommand() {}
    };
    w.eval(baseSource);
    w.Companions.install();
    w.eval(attributesSource);
    w.CompanionAttributes.install();
    w.eval(kitSource);
    w.CompanionKit.install();
    // the two companions belong to this hero from the start
    for (const companion of state.companions) w.Companions.ensure(companion);
    return { w, said, sfx, spoken, state, game: w.Game, base: w.Companions, kit: w.CompanionKit, attacks: () => enemyAttacks };
}

// ── 1. Attributes ────────────────────────────────────────────────────────
test('every companion has the four attributes a hero has, and they are its own', () => {
    const { base, state } = world();
    const [warrior, healer] = state.companions;
    base.ensure(warrior); base.ensure(healer);
    for (const companion of [warrior, healer]) {
        for (const key of ['str', 'dex', 'int', 'wis']) {
            assert.equal(typeof companion[key], 'number', `${companion.name} has ${key}`);
            assert.ok(companion[key] > 0);
        }
    }
    assert.ok(healer.wis > warrior.wis, 'a healer is wiser than a warrior');
    assert.ok(warrior.str > healer.str, 'and a warrior is stronger');

    // Two companions of the same trade are not the same companion.
    const twin = base.ensure({ name: 'Borin the Bold', kind: 'Warrior', maxHp: 90, hp: 90, attack: 14, level: 1 });
    const values = ['str', 'dex', 'int', 'wis'].map(key => twin[key] - warrior[key]);
    assert.ok(values.some(value => value !== 0), 'a second warrior differs from the first');
});

test('a level raises the attributes, and says so in words', () => {
    const { base, said, state, game } = world();
    const warrior = state.companions[0];
    base.ensure(warrior);
    const before = { ...warrior };
    base.award(game, 30);
    assert.equal(warrior.level, 2);
    assert.equal(warrior.str, before.str + 2, 'a warrior gains two strength a level');
    assert.equal(warrior.dex, before.dex + 1);
    assert.ok(warrior.maxHp > before.maxHp);
    const line = said.map(entry => entry.text).find(text => /has grown to level 2/.test(text));
    assert.ok(line, 'the level is announced');
    assert.match(line, /strength \d+, dexterity \d+, intelligence \d+, wisdom \d+\./);
});

test('the attributes do the work: strength hits, dexterity lands, wits make a spell hold', () => {
    const { base, state } = world();
    const warrior = base.ensure(state.companions[0]);
    const strong = { ...warrior, str: warrior.str + 10 };
    const quick = { ...warrior, dex: warrior.dex + 10 };
    const clever = { ...warrior, int: warrior.int + 10 };

    const damage = () => { let total = 0; for (let i = 0; i < 40; i++) total += base.damageOf(warrior); return total / 40; };
    const damageStrong = () => { let total = 0; for (let i = 0; i < 40; i++) total += base.damageOf(strong); return total / 40; };
    assert.ok(damageStrong() > damage(), 'more strength is more damage');
    assert.ok(base.hitChance(quick) > base.hitChance(warrior), 'more dexterity lands more often');
    assert.ok(base.spellChance(clever, 'Mend') > base.spellChance(warrior, 'Mend'), 'more wits hold a spell together');
});

// ── 2. Anything can be given ─────────────────────────────────────────────
test('armour, food, a potion and an odd thing can all be handed over, and each is used properly', () => {
    const { base, said, state, game } = world();
    const warrior = base.ensure(state.companions[0]);

    assert.equal(base.give(game, warrior, 'Leather Mail'), true);
    assert.equal(warrior.armour, 'Leather Mail');
    assert.equal(warrior.defence, 5);
    assert.match(said.at(-1).text, /puts on Leather Mail.*take 5 less from every blow/);

    base.give(game, warrior, 'Healing Potion');
    assert.equal(warrior.pack.potion.length, 1, 'the potion is kept for a bad moment');
    assert.match(said.at(-1).text, /tucks Healing Potion away/);

    base.give(game, warrior, 'Bread');
    assert.equal(warrior.pack.food.length, 1, 'the bread is kept for after the fight');

    base.give(game, warrior, 'Old Map');
    assert.equal(warrior.pack.other.length, 1, 'and the map is carried, because it was given');
    assert.match(said.at(-1).text, /It is not a weapon, but they will keep it safe/);
});

test('a badly hurt companion drinks what it was given before it asks for magic', () => {
    const { base, said, sfx, state, game } = world();
    const warrior = base.ensure(state.companions[0]);
    warrior.maxHp = 60; warrior.hp = 10;
    warrior.pack.potion.push({ name: 'Healing Potion', power: 20 });
    state.enemy = { name: 'Forest Wolf', hp: 40, maxHp: 40, attack: 8 };
    state.inCombat = true;
    base.act(game, warrior);
    assert.match(said.at(-1).text, /drinks Healing Potion and restores \d+ health/);
    assert.ok(warrior.hp > 10);
    assert.deepEqual(sfx, ['drink']);
});

// ── 3. Companions heal the hero ──────────────────────────────────────────
test('a companion mends the hero in a fight when the hero is the one hurt', () => {
    const { base, said, sfx, state, game, w } = world();
    const healer = base.ensure(state.companions[1]);
    state.player.hp = 20;
    state.enemy = { name: 'Forest Wolf', hp: 40, maxHp: 40, attack: 8 };
    state.inCombat = true;
    w.Math.random = () => 0;                        // the mending holds, this time
    base.act(game, healer);
    const line = said.at(-1).text;
    assert.match(line, /Sera of the Wood casts Mend on you and restores \d+ health\. \d+ of 80 now\./);
    assert.ok(state.player.hp > 20, 'the hero is really healed');
    assert.ok(sfx.includes('heal'));
});

test('on the road a companion mends the hero as well as itself', () => {
    const { base, said, state, game, w } = world();
    const healer = base.ensure(state.companions[1]);
    healer.hp = 20;
    state.player.hp = 30;
    state.inCombat = false;
    w.Math.random = () => 0;                        // the mending holds for both of them
    base.tend(game);
    const lines = said.map(entry => entry.text).join(' ');
    assert.match(lines, /Sera of the Wood casts Mend and restores \d+ health/, 'it looks after itself');
    assert.match(lines, /casts Mend on you and restores \d+ health/, 'and it looks after you');
});

// ── 4. Each trade does its own thing ─────────────────────────────────────
test('a warrior raises a shield wall and the next blow finds the shield, not the hero', () => {
    const { base, said, state, game, attacks, w } = world();
    const warrior = base.ensure(state.companions[0]);
    state.player.hp = 80;
    state.enemy = { name: 'Forest Wolf', hp: 40, maxHp: 40, attack: 10 };
    state.inCombat = true;
    w.Math.random = () => 0;                        // the trade's move always comes off
    base.act(game, warrior);
    assert.match(said.at(-1).text, /raises a shield wall/);
    assert.equal(state.companionGuard, 'Anu the Brave');

    const before = warrior.hp;
    game.enemyAttack();
    assert.equal(attacks(), 0, 'the enemy hit the shield, not the hero');
    assert.ok(warrior.hp < before, 'and the shield took it');
    assert.match(said.at(-1).text, /takes the blow on the shield/);
});

test('a rogue finds the gap in a wounded enemy and a ranger strikes before it closes', () => {
    // 8.10.0 — the owner asked for the plain sentence: name, strike, damage, and
    // the monster it landed on. The flourish is gone; what the trade does to the
    // fight is not.
    const { base, said, state, game, w } = world();
    const rogue = base.ensure({ name: 'Shadow Rogue', kind: 'Rogue', maxHp: 70, hp: 70, attack: 18, level: 3 });
    state.companions.push(rogue);
    state.player.hp = 80;
    state.enemy = { name: 'Hill Troll', hp: 10, maxHp: 100 };
    state.inCombat = true;
    w.Math.random = () => 0;
    base.act(game, rogue);
    assert.match(said.at(-1).text, /^Shadow Rogue strikes Hill Troll for \d+ damage\.$/);
    // A rogue on a wounded enemy still hits harder than a plain swing.
    const dealt = Number(said.at(-1).text.match(/for (\d+) damage/)[1]);
    assert.ok(dealt > rogue.attack, 'the rogue still finds the gap');

    const ranger = base.ensure({ name: 'Forest Ranger', kind: 'Ranger', maxHp: 85, hp: 85, attack: 15, level: 3 });
    state.companions.push(ranger);
    state.enemy = { name: 'Hill Troll', hp: 100, maxHp: 100 };
    base.act(game, ranger);
    assert.match(said.at(-1).text, /^Forest Ranger strikes Hill Troll for \d+ damage\.$/);
});

// ── 5. Mine: the party line, and giving by tap ───────────────────────────
test('the party is one sentence: who is standing, who is hurt, who needs help first', () => {
    const { kit, state } = world();
    state.player.hp = 40;
    state.companions[0].hp = 90;
    state.companions[1].hp = 10;
    const line = kit.partyLine();
    assert.match(line, /^You 40 of 80, badly hurt, Anu the Brave 90 of 90, Sera of the Wood 10 of 70, nearly gone\./);
    assert.match(line, /Sera of the Wood needs help first\.$/);
});

test('a companion can be handed something with one tap, from the pack it is really in', () => {
    const { kit, base, state, w } = world();
    base.ensure(state.companions[0]);
    base.open();
    kit.decorate();
    const row = w.document.querySelector('#companion-list .companion-row');
    const giveButton = [...row.querySelectorAll('button')].find(button => /Give something/.test(button.textContent));
    assert.ok(giveButton, 'every companion row has a Give something button');
    giveButton.click();
    const box = w.document.getElementById('companion-give');
    assert.equal(box.hidden, false);
    const buttons = [...box.querySelectorAll('button')].map(button => button.textContent);
    assert.ok(buttons.includes('Iron Sword'), 'the sword is on the list');
    assert.ok(buttons.includes('Bread (3)'), 'and the bread, with how much of it there is');
    assert.ok(buttons.includes('Not now'));
    [...box.querySelectorAll('button')].find(button => button.textContent === 'Iron Sword').click();
    assert.equal(state.companions[0].weapon, 'Iron Sword', 'one tap hands it over');
    assert.equal(box.hidden, true);
});

test('you can mend a companion yourself, with a spell or with what is in the pack', () => {
    const { kit, base, said, state, game } = world();
    const warrior = base.ensure(state.companions[0]);
    warrior.hp = 30;
    game.addNarrative = (text, type) => said.push({ text, type });
    kit.healCompanion('Anu', game);
    assert.match(said.at(-1).text, /You (cast Heal on|give Healing Potion to) Anu the Brave/);
    assert.ok(warrior.hp > 30, 'and the health comes back');
});

test('"party" and "heal Anu" are commands a player can type', () => {
    const { w, state } = world();
    const said = [];
    w.Game.addNarrative = (text, type) => said.push({ text, type });
    w.Game.command = () => undefined;
    // The kit wrapped whatever processCommand existed when it installed.
    w.Game.processCommand('party');
    assert.match(said.at(-1).text, /^You \d+ of 80/);
    state.companions[0].hp = 20;
    w.Game.processCommand('heal Anu');
    assert.match(said.at(-1).text, /Anu the Brave/);
});

test('the panel says the attributes out loud as well as on the screen', () => {
    const { base, spoken, state } = world();
    base.ensure(state.companions[0]);
    base.open();
    const text = base.readAloud();
    assert.match(text, /Anu the Brave, Warrior, level 1, health 90 of 90, strength \d+, dexterity \d+, intelligence \d+, wisdom \d+\./);
    assert.ok(spoken.length >= 1);
});
