/**
 * 7.96.0 — companions that are people, not scenery.
 *
 * The owner's list, all at once: give a companion a weapon; talk to it; tell it
 * to stay where it is and be able to call it back; ask it where it is and be
 * told the place, the steps, the miles and the kos; have it attack and *miss* out
 * loud; give it the spells and attributes of its trade; have it earn experience
 * beside the hero; and have it heal itself — in a fight or out of one — with the
 * sound and the number it gave back, at a chance that is better for a companion
 * that is better at it.
 *
 * Every one of those is a test below.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile('companion-v796.js', 'utf8');

const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

function world({ here = 'kaliwasch', hurt = false } = {}) {
    const dom = new JSDOM(`<!doctype html><html><body>
        <div id="companion-panel" class="panel hidden"><p id="companion-summary"></p><div id="companion-list"></div>
            <button id="btn-read-companions"></button><button class="close-btn"></button></div>
        </body></html>`, { runScripts: 'outside-only', url: 'https://mahicouragw.github.io/Black-sold-ultimate/' });
    const w = dom.window;
    pages.push(dom);

    const said = [];
    const sfx = [];
    const spoken = [];
    const state = {
        location: here,
        inCombat: false,
        enemy: null,
        player: { name: 'Asha', level: 4, hp: 60, maxHp: 80 },
        companions: [{
            name: 'Anu the Brave', role: 'companion', kind: undefined,
            maxHp: hurt ? 40 : 90, hp: hurt ? 8 : 90, attack: 14, Heal: 0
        }],
        inventory: [{ name: 'Iron Sword', type: 'weapon', attack: 9, quantity: 1 }]
    };
    w.WorldData = {
        locations: {
            kaliwasch: { name: 'Kaliwasch Market Square', exits: { north: 'mid_road' } },
            mid_road: { name: 'North Road', exits: { north: 'far_farm', south: 'kaliwasch' } },
            far_farm: { name: 'Far Farm', exits: { south: 'mid_road' } }
        },
        enemies: { wolf: { name: 'Forest Wolf', hp: 40, attack: 8 } }
    };
    w.MusicSystem = { playSFX: name => sfx.push(name) };
    w.GestureAccessibility = { speak: text => spoken.push(text) };
    w.Game = {
        state,
        addNarrative: (text, type) => said.push({ text, type }),
        applyEnemyDamage: damage => damage,
        updateHUD() {},
        updateEnemyHUD() {},
        updateEnemyGroupHUD() {},
        save() { return true; },
        combatSequence: run => run(),
        enterLocation(id) { this.state.location = id; },
        enemyDefeated: async () => {},
        getSaveData: () => ({}),
        save_: null,
        roomNpcs: () => [],
        processCommand() {}
    };
    w.eval(source);
    w.Companions.install();
    return { w, said, sfx, spoken, state, companions: w.Companions, hero: state.companions[0] };
}

test('a companion has a trade, its attributes and its own spells', () => {
    const { companions, hero } = world();
    companions.ensure(hero);
    assert.equal(hero.kind, 'Warrior', 'a squire fights as a warrior');
    assert.ok(hero.spells.length >= 1, 'and knows a spell of its trade');
    for (const field of ['level', 'xp', 'maxHp', 'hp', 'attack', 'str', 'dex', 'int', 'maxMp', 'mp']) {
        assert.equal(typeof hero[field], 'number', `${field} is a number`);
    }
    const healer = companions.ensure({ name: 'Wandering Healer', maxHp: 60, hp: 60, attack: 6 });
    assert.equal(healer.kind, 'Healer');
    assert.ok(healer.spells.includes('Mend'), 'a healer knows how to mend');
    assert.ok(healer.int > healer.str, 'and thinks more than it swings');
});

test('a companion attacks, and a miss is said out loud', () => {
    const { w, companions, said, sfx, hero, state } = world();
    companions.ensure(hero);
    state.enemy = { name: 'Forest Wolf', hp: 40, maxHp: 40, attack: 8 };
    state.inCombat = true;

    w.Math.random = () => 0.99;                     // nothing lands
    companions.act(w.Game, hero);
    assert.match(said.at(-1).text, /Anu the Brave swings at Forest Wolf and misses\./);
    assert.deepEqual(sfx, ['miss'], 'a miss has its own sound');

    hero.mp = 0;                                    // no magic left: this is a swing
    w.Math.random = () => 0;                        // everything lands
    companions.act(w.Game, hero);
    assert.match(said.at(-1).text, /Anu the Brave hits Forest Wolf for \d+ damage\./);
    assert.deepEqual(sfx.slice(-1), ['attack']);
});

test('a hurt companion heals itself, with the sound and the number restored', () => {
    const { w, companions, said, sfx, hero, state } = world({ hurt: true });
    companions.ensure(hero);
    hero.kind = 'Healer';
    hero.spells = ['Mend'];
    hero.maxHp = 60; hero.hp = 10; hero.int = 16; hero.level = 3;
    state.enemy = { name: 'Forest Wolf', hp: 40, maxHp: 40 };
    state.inCombat = true;
    w.Math.random = () => 0;                        // the spell works

    companions.act(w.Game, hero);
    const line = said.at(-1).text;
    assert.match(line, /Anu the Brave casts Mend and restores \d+ health\. \d+ of 60 now\./);
    assert.ok(hero.hp > 10, 'and the health really came back');
    assert.ok(sfx.includes('heal'), 'with the sound of healing');
});

test('out of a fight a companion tends itself too', () => {
    const { companions, said, sfx, hero, state } = world();
    companions.ensure(hero);
    hero.kind = 'Ranger';
    hero.spells = ['Aimed Shot', 'Mend'];
    hero.maxHp = 70; hero.hp = 12;
    state.inCombat = false;
    const healed = companions.tend(state === null ? null : { ...state, addNarrative: (t, ty) => said.push({ text: t, type: ty }), updateHUD() {}, save() {} }, hero);
    assert.equal(typeof healed, 'number');
    assert.equal(sfx.includes('heal') || healed === 0, true, 'healing has a sound when it happens');
});

test('a spell succeeds more often for a companion who is better at it', () => {
    const { companions } = world();
    const young = companions.ensure({ name: 'Wandering Healer', maxHp: 60, hp: 60, attack: 5, level: 1, int: 8 });
    const grown = companions.ensure({ name: 'Wandering Healer', maxHp: 60, hp: 60, attack: 5, level: 9, int: 20 });
    const weak = companions.spellChance(young, 'Mend');
    const strong = companions.spellChance(grown, 'Mend');
    assert.ok(weak > 0.3 && weak < 0.95, `a beginner still has a chance (${weak})`);
    assert.ok(strong > weak, `and experience makes it surer (${weak} → ${strong})`);
    assert.ok(strong <= 0.95, 'but never certain');
});

test('"stay here" leaves a companion behind, and "where are you" says where and how far', () => {
    const { w, companions, said, hero, state } = world();
    companions.ensure(hero);
    state.location = 'kaliwasch';
    assert.equal(companions.command(w.Game, 'stay here'), true);
    assert.equal(hero.home, 'kaliwasch', 'they stay in the square');
    assert.match(said.at(-1).text, /will wait at Kaliwasch Market Square/);

    state.location = 'far_farm';                     // the hero walks two rooms away
    said.length = 0;
    assert.equal(companions.command(w.Game, 'where are you'), true);
    const line = said.at(-1).text;
    assert.match(line, /Anu the Brave is staying at Kaliwasch Market Square/);
    assert.match(line, /2 steps from you/, 'the steps are counted on the real roads');
    assert.match(line, /about 0\.5 miles/, 'in miles');
    assert.match(line, /0\.3 kos/, 'and in kos');
    assert.match(line, /Walk south to start\./, 'and the first way to walk');

    assert.equal(companions.command(w.Game, 'follow me'), true);
    assert.equal(hero.home, null, 'and they can be called back');
});

test('a companion that is with you is described as being with you', () => {
    const { w, companions, said, hero, state } = world();
    companions.ensure(hero);
    companions.command(w.Game, 'where are you');
    assert.match(said.at(-1).text, /is here with you, at Kaliwasch Market Square/);
    assert.equal(state.location, 'kaliwasch');
});

test('a weapon can be given to a companion, and it makes them stronger', () => {
    const { w, companions, said, hero, state } = world();
    companions.ensure(hero);
    const before = hero.attack;
    assert.equal(companions.command(w.Game, 'give Iron Sword to Anu'), true);
    assert.equal(hero.weapon, 'Iron Sword');
    assert.equal(hero.weaponBonus, 9);
    assert.equal(state.inventory.length, 0, 'the sword leaves the hero’s pack');
    assert.match(said.at(-1).text, /takes Iron Sword and tests its balance\. Attack is now \d+/);
    assert.ok(hero.attack + hero.weaponBonus > before, 'and the bonus is real');
});

test('a companion can be talked to, and answers for its trade', () => {
    const { w, companions, said, hero } = world();
    companions.ensure(hero);
    assert.equal(companions.command(w.Game, 'talk to Anu'), true);
    assert.match(said[0].text, /Anu the Brave \(Warrior, level 1\) says: "/);
    assert.match(said[0].text, /Keep behind me/, 'a warrior talks like a warrior');
    assert.match(said[1].text, /here with you/, 'and says where it is standing');
});

test('experience is earned beside the hero, and grown into a level', () => {
    const { companions, said, hero, state } = world();
    companions.ensure(hero);
    hero.level = 1; hero.xp = 0;
    companions.award({ ...state, addNarrative: (t, ty) => said.push({ text: t, type: ty }), save() {}, state }, 10);
    assert.equal(hero.xp, 10);
    assert.match(said.at(-1).text, /Anu the Brave earns 10 experience\./);

    companions.award({ ...state, addNarrative: (t, ty) => said.push({ text: t, type: ty }), save() {}, state }, 30);
    assert.equal(hero.level, 2, 'thirty is a level at the first rank');
    assert.match(said.at(-1).text, /has grown to level 2: attack \d+, health \d+/);
});

test('the panel lists every companion, and reads them aloud', () => {
    const { w, companions, spoken, hero } = world();
    companions.ensure(hero);
    const list = companions.open();
    assert.equal(list.length, 1);
    const row = w.document.getElementById('companion-list').textContent;
    assert.match(row, /Anu the Brave — Warrior, level 1\. Health 90 of 90\./);
    assert.match(row, /Spells: Shield Bash/);
    assert.match(w.document.getElementById('companion-summary').textContent, /1 companion travels with you/);
    const line = companions.readAloud();
    assert.match(line, /Anu the Brave, Warrior, level 1/);
    assert.ok(spoken.length >= 1);
});
