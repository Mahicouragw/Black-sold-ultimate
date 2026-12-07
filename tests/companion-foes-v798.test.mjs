/**
 * 7.98.0 — a companion keeps fighting after the first monster falls.
 *
 * The owner's words: "when one is defeated the companion should also try to
 * attack, spell, hit other monsters which exist". Before this, the party's turn
 * stopped dead the moment the active monster's health reached zero: the second
 * companion never swung, and the monsters queued behind the corpse were never
 * touched at all.
 *
 * These tests pin:
 *
 *   1. a companion whose target has fallen turns on the monster behind it;
 *   2. the monster that is hit comes into the fight already wounded;
 *   3. a monster the game has not modelled yet is given an entry, with the same
 *      health the game would have given it;
 *   4. a companion with an attacking spell casts it, spends the mana, and says
 *      the spell's name; one without a spell swings;
 *   5. a monster killed before it reaches the hero is marked dead, taken out of
 *      the queue, and said out loud;
 *   6. nothing is invented when there is nobody left to hit;
 *   7. the ordinary turn — companion acts while the monster still stands — is
 *      unchanged, and a fallen companion does not act at all.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile('companion-foes-v798.js', 'utf8');

const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

function world({ companions = null, enemy = null, targets = null, queue = null } = {}) {
    const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only' });
    const w = dom.window;
    pages.push(dom);

    const said = [];
    const state = {
        inCombat: true,
        enemy: enemy || { name: 'Root Goblin', hp: 10, maxHp: 12 },
        player: { name: 'Asha', level: 3, hp: 60, maxHp: 80 },
        companions: companions || [
            { name: 'Anu the Brave', kind: 'Warrior', level: 2, hp: 40, maxHp: 60, mp: 0, attack: 12, spells: [] },
            { name: 'Sera of the Wood', kind: 'Healer', level: 2, hp: 30, maxHp: 50, mp: 20, attack: 5, spells: ['Mend'] }
        ],
        encounterTargets: targets || undefined,
        sacred: { enemyQueue: queue || [] }
    };

    w.WorldData = { enemies: { 'Cave Bat': { hp: 20 }, 'Fern Spider': { hp: 30 } } };
    w.MusicSystem = { playSFX() {} };

    const acted = [];
    w.Companions = {
        companions: game => game.state.companions.filter(c => c && c.name),
        act(game, companion) {
            acted.push(companion.name);
            if (game.state.enemy && game.state.enemy.hp > 0) game.state.enemy.hp = Math.max(0, game.state.enemy.hp - 9);
        },
        damageOf: () => 7,
        spellChance: () => 1
    };

    let defeats = 0;
    const game = {
        state,
        presentCompanions() { return state.companions.filter(companion => companion.hp > 0); },
        addNarrative(text, type) { said.push({ text: String(text), type }); },
        applyEnemyDamage(amount) { return amount; },
        updateHUD() {}, updateEnemyHUD() {}, updateEnemyGroupHUD() {},
        combatSequence: run => run(),
        async enemyDefeated() { defeats += 1; }
    };
    w.Game = game;
    w.eval(source);
    return { w, game, state, said, acted, defeats: () => defeats };
}

const lines = said => said.map(entry => entry.text);

test('when the monster in front falls, the next companion turns on the one behind it', async () => {
    const { game, state, said, acted } = world({
        enemy: { name: 'Root Goblin', hp: 4, maxHp: 12 },
        targets: [
            { name: 'Root Goblin', hp: 4, maxHp: 12, active: true },
            { name: 'Cave Bat', hp: 20, maxHp: 20, active: false }
        ]
    });
    await game.companionTurn();
    assert.deepEqual(acted, ['Anu the Brave'], 'the first companion fought the goblin, which fell');
    const strike = lines(said).find(line => line.includes('Cave Bat'));
    assert.ok(strike, 'and the second companion hit the bat instead of doing nothing');
    assert.match(strike, /Sera of the Wood turns on the Cave Bat as it comes in and hits it for \d+ damage\./);
});

test('the monster that is hit comes into the fight already wounded', async () => {
    const { game, state } = world({
        enemy: { name: 'Root Goblin', hp: 1, maxHp: 12 },
        targets: [
            { name: 'Root Goblin', hp: 1, maxHp: 12, active: true },
            { name: 'Cave Bat', hp: 20, maxHp: 20, active: false }
        ]
    });
    await game.companionTurn();
    const bat = state.encounterTargets.find(target => target.name === 'Cave Bat');
    assert.equal(bat.hp, 13, 'seven damage taken before it ever reached the hero');
    assert.equal(bat.damage, 7);
});

test('a monster the game has not modelled yet is given an entry with the health the game would give it', async () => {
    const { game, state } = world({
        enemy: { name: 'Root Goblin', hp: 1, maxHp: 12 },
        queue: ['Fern Spider']
    });
    state.player.level = 3;                     // 1 + 2 × 0.15 = 1.3
    await game.companionTurn();
    const spider = state.encounterTargets.find(target => target.name === 'Fern Spider');
    assert.ok(spider, 'the queued spider was modelled');
    assert.equal(spider.maxHp, Math.floor(30 * 1.3));
    assert.ok(spider.hp < spider.maxHp, 'and it is wounded before it arrives');
});

test('a companion with an attacking spell casts it, spends the mana and says its name', async () => {
    const { game, state, said } = world({
        companions: [{ name: 'Merra', kind: 'Mage', level: 3, hp: 30, maxHp: 40, mp: 12, attack: 7, spells: ['Fireball'] }],
        // The goblin is already down and the bat is stepping in: the only
        // companion left in the fight has nobody in front of it.
        enemy: { name: 'Root Goblin', hp: 0, maxHp: 12 },
        targets: [
            { name: 'Root Goblin', hp: 0, maxHp: 12, active: true, defeated: true },
            { name: 'Cave Bat', hp: 20, maxHp: 20, active: false }
        ]
    });
    await game.companionTurn();
    assert.equal(state.companions[0].mp, 7, 'five mana spent on the spell');
    assert.match(lines(said).join(' '), /Merra casts Fireball at the Cave Bat as it comes in for \d+ damage\./);
});

test('a companion with no mana swings instead of standing there', async () => {
    const { game, said } = world({
        companions: [{ name: 'Merra', kind: 'Mage', level: 3, hp: 30, maxHp: 40, mp: 0, attack: 7, spells: ['Fireball'] }],
        enemy: { name: 'Root Goblin', hp: 0, maxHp: 12 },
        targets: [
            { name: 'Root Goblin', hp: 0, maxHp: 12, active: true, defeated: true },
            { name: 'Cave Bat', hp: 20, maxHp: 20, active: false }
        ]
    });
    await game.companionTurn();
    assert.match(lines(said).join(' '), /Merra turns on the Cave Bat as it comes in and hits it for 7 damage\./);
});

test('a monster killed before it reaches the hero is spoken, marked dead and taken out of the queue', async () => {
    const { game, state, said } = world({
        companions: [{ name: 'Anu the Brave', kind: 'Warrior', level: 4, hp: 40, maxHp: 60, mp: 0, attack: 20, spells: [] }],
        enemy: { name: 'Root Goblin', hp: 0, maxHp: 12 },
        targets: [
            { name: 'Root Goblin', hp: 0, maxHp: 12, active: true, defeated: true },
            { name: 'Cave Bat', hp: 3, maxHp: 20, active: false }
        ],
        queue: ['Cave Bat']
    });
    await game.companionTurn();
    const bat = state.encounterTargets.find(target => target.name === 'Cave Bat');
    assert.equal(bat.hp, 0);
    assert.equal(bat.defeated, true);
    assert.deepEqual(state.sacred.enemyQueue, [], 'the queue no longer holds a dead monster');
    assert.match(lines(said).join(' '), /The Cave Bat falls before it reaches you\./);
});

test('nothing is invented when there is nobody left to hit', async () => {
    const { game, state, said, defeats } = world({
        companions: [{ name: 'Anu the Brave', kind: 'Warrior', level: 2, hp: 40, maxHp: 60, mp: 0, attack: 12, spells: [] }],
        enemy: { name: 'Root Goblin', hp: 1, maxHp: 12 }
    });
    await game.companionTurn();
    assert.equal(state.encounterTargets, undefined, 'no target list was conjured out of nothing');
    assert.ok(!lines(said).some(line => /comes in/.test(line)), 'and nobody hit a monster that is not there');
});

test('the ordinary turn is unchanged while the monster still stands', async () => {
    const { game, acted, said } = world({ enemy: { name: 'Root Goblin', hp: 40, maxHp: 40 } });
    await game.companionTurn();
    assert.deepEqual(acted, ['Anu the Brave', 'Sera of the Wood'], 'both companions took their swing');
    assert.ok(!lines(said).length, 'the party did not narrate anything of its own');
});

test('a fallen companion does not fight, and the turn still ends the fight when the last monster falls', async () => {
    const { game, state, acted, defeats } = world({
        companions: [
            { name: 'Anu the Brave', kind: 'Warrior', level: 2, hp: 0, maxHp: 60, mp: 0, attack: 12, spells: [] },
            { name: 'Sera of the Wood', kind: 'Healer', level: 2, hp: 30, maxHp: 50, mp: 20, attack: 5, spells: [] }
        ],
        enemy: { name: 'Root Goblin', hp: 5, maxHp: 12 }
    });
    await game.companionTurn();
    assert.deepEqual(acted, ['Sera of the Wood']);
    assert.equal(state.enemy.hp, 0);
    assert.equal(defeats(), 1, 'the fight is settled once, as before');
});
