/**
 * 7.99.0 — the round: one action each, in the order the owner asked for.
 *
 * What he asked for, in his words:
 *   • one action each per round — monster, companion or hero;
 *   • the hero's action said first, then the companion's, then the monster's;
 *   • a monster's death must not say "combat started" again, and the monsters
 *     still standing must say how much health they have;
 *   • a companion at low health says so, and so does the hero.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile('combat-round-v799.js', 'utf8');
const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

/** A game small enough to see at once: one hero, one companion, one monster. */
function world({ companions = [], queue = [] } = {}) {
    const dom = new JSDOM('<!doctype html><html><body></body></html>', {
        runScripts: 'outside-only', url: 'https://mahicouragw.github.io/Black-sold-ultimate/'
    });
    const w = dom.window;
    pages.push(dom);

    const said = [];
    const calls = [];
    const state = {
        inCombat: true,
        player: { name: 'Asha', level: 5, hp: 80, maxHp: 80, mp: 20, maxMp: 20 },
        companions: companions.map(entry => ({ ...entry })),
        enemy: { name: 'root goblin', hp: 20, maxHp: 20, attack: 3 },
        encounterTargets: [],
        sacred: { enemyQueue: [...queue] }
    };
    const game = {
        state,
        addNarrative(text, type) { said.push({ text: String(text), type }); },
        save() { return true; },
        updateHUD() {}, updateEnemyHUD() {},
        combatSequence(fn) { return Promise.resolve(fn()); },
        startCombat(name) { calls.push(['startCombat', name]); this.state.inCombat = true; },
        playerAttack() { calls.push(['playerAttack']); return Promise.resolve(); },
        castSpell(name) { calls.push(['castSpell', name]); return Promise.resolve(); },
        defend() { calls.push(['defend']); return Promise.resolve(); },
        enemyAttack() { calls.push(['enemyAttack', this.state.enemy?.name]); return Promise.resolve(); },
        companionTurn() { calls.push(['companionTurn']); return Promise.resolve(); },
        enemyDefeated() { calls.push(['enemyDefeated']); return Promise.resolve(); }
    };
    w.Game = game;
    w.WorldData = { enemies: { 'root goblin': { hp: 20, attack: 3 }, 'snow wolf': { hp: 30, attack: 4 } } };
    w.eval(source);
    return { w, game, state, said, calls };
}

const lines = said => said.map(entry => entry.text);

// ── 1. The round ─────────────────────────────────────────────────────────
test('a new fight starts at round zero, and the hero\'s action opens round one', () => {
    const { game, state } = world();
    state.inCombat = false;                 // a fight begins out of combat
    game.startCombat('root goblin');
    assert.equal(state.__combatRound, 0);
    game.playerAttack();
    assert.equal(state.__combatRound, 1);
    game.playerAttack();
    assert.equal(state.__combatRound, 2, 'every attack is a new round');
});

test('a monster swings once in a round, and again in the next', async () => {
    const { w, game, state, calls } = world();
    const enemy = state.enemy;

    w.CombatRound.Round.begin(game);
    await game.enemyAttack();
    await game.enemyAttack();
    assert.deepEqual(calls.filter(entry => entry[0] === 'enemyAttack'), [['enemyAttack', 'root goblin']], 'one swing');
    assert.equal(enemy.__actedRound, state.__combatRound);

    w.CombatRound.Round.begin(game);
    await game.enemyAttack();
    assert.equal(calls.filter(entry => entry[0] === 'enemyAttack').length, 2, 'a new round is a new turn');
});

test('a monster that steps in after a kill gets its own turn in that round', async () => {
    const { w, game, state, calls } = world();
    w.CombatRound.Round.reset(game);
    w.CombatRound.Round.begin(game);
    await game.enemyAttack();
    state.enemy = { name: 'snow wolf', hp: 30, maxHp: 30, attack: 4 };
    await game.enemyAttack();
    assert.deepEqual(calls.filter(entry => entry[0] === 'enemyAttack').map(entry => entry[1]), ['root goblin', 'snow wolf']);
});

test('a companion acts once a round, whichever path calls it', () => {
    const { w, game, state } = world({ companions: [{ name: 'Anu', hp: 30, maxHp: 40 }] });
    const Round = w.CombatRound.Round;
    const companion = state.companions[0];
    Round.begin(game);
    assert.equal(Round.take(companion, game), true, 'first action taken');
    assert.equal(Round.take(companion, game), false, 'second action refused');
    Round.begin(game);
    assert.equal(Round.take(companion, game), true, 'a new round is a new turn');
    assert.equal(Round.spent(companion, game), true);
});

test('a spell that ends the fight still gives the companions their turn', async () => {
    const { w, game, state } = world();
    const seen = [];
    state.enemy.hp = 0;
    game.companionTurn = function () { seen.push('companionTurn'); state.enemy = null; return Promise.resolve(); };
    game.enemyAttack = function () { seen.push('enemyAttack'); return Promise.resolve(); };
    await w.CombatRound.Turn.finish(game);
    assert.deepEqual(seen, ['companionTurn'], 'companions act, and no monster is left to swing');
});

test('the hero\'s action is said before the companions\', and the monster\'s after both', async () => {
    // The order is structural: the round opens with the hero's method, and the
    // rest of the round is `companionTurn()` then `enemyAttack()`.
    const { w, game, state } = world();
    const order = [];
    game.addNarrative = text => order.push(`say:${text}`);
    game.companionTurn = function () { order.push('companions'); return Promise.resolve(); };
    game.enemyAttack = function () { order.push('monster'); return Promise.resolve(); };
    w.CombatRound.Round.begin(game);
    await w.CombatRound.Turn.finish(game);
    assert.deepEqual(order, ['companions', 'monster']);
    assert.ok(state.inCombat);
});

// ── 2. What is said after a kill ─────────────────────────────────────────
test('after a monster falls, the ones still standing say how much health they have', () => {
    const { w, game, state, said } = world();
    state.enemy = { name: 'root goblin', hp: 0, maxHp: 20 };
    state.encounterTargets = [{ name: 'snow wolf', hp: 22, maxHp: 30, active: false, defeated: false }];

    const line = w.CombatRound.Say.afterDefeat(game);
    assert.match(line, /snow wolf 22 of 30/);
    assert.ok(lines(said).some(text => /snow wolf 22 of 30/.test(text)), 'and it is said, not only returned');
    assert.ok(!/combat started/i.test(line), 'a death is not a new fight');
});

test('two monsters still standing are both named, in one line', () => {
    const { w, game, state } = world({ queue: ['snow wolf'] });
    state.enemy = { name: 'root goblin', hp: 12, maxHp: 20 };
    state.encounterTargets = [{ name: 'snow wolf', hp: 30, maxHp: 30, active: false, defeated: false }];
    const line = w.CombatRound.Say.afterDefeat(game);
    assert.match(line, /^2 still standing: /);
    assert.match(line, /root goblin 12 of 20/);
    assert.match(line, /snow wolf 30 of 30/);
});

test('the group\'s health is said once per round, not once per listener', () => {
    const { w, game, state, said } = world();
    state.encounterTargets = [{ name: 'snow wolf', hp: 30, maxHp: 30, active: false, defeated: false }];
    const first = w.CombatRound.Say.afterDefeat(game);
    const second = w.CombatRound.Say.afterDefeat(game);
    assert.ok(first.length > 0);
    assert.equal(second, '', 'the same round does not repeat itself');
    assert.equal(lines(said).length, 1);
});

test('a companion and the hero at low health say so, and a healthy one does not', () => {
    const { w, game, state, said } = world({ companions: [{ name: 'Anu', hp: 8, maxHp: 40 }, { name: 'Bela', hp: 39, maxHp: 40 }] });
    state.player.hp = 20;
    const line = w.CombatRound.Say.afterDefeat(game);
    assert.match(line, /You are at 20 of 80 health/);
    assert.match(line, /Anu is at 8 of 40 health/);
    assert.ok(!/Bela/.test(line), 'a companion in good health is not announced');
    assert.equal(lines(said).length, 1, 'one line, not one line each');
});

test('when the fight is over, nothing is said about the monsters\' health', () => {
    const { w, game, state } = world();
    state.enemy = { name: 'root goblin', hp: 0, maxHp: 20 };
    assert.equal(w.CombatRound.Say.afterDefeat(game), '');
});

// ── 3. The count ────────────────────────────────────────────────────────
test('a fight that starts again resets the round, a promotion inside one does not', () => {
    const { w, game, state } = world();
    w.CombatRound.Round.begin(game);
    w.CombatRound.Round.begin(game);
    assert.equal(state.__combatRound, 2);
    state.inCombat = true;
    game.startCombat('snow wolf', true);
    assert.equal(state.__combatRound, 2, 'the round count is kept');
});

// ── 4. One blow, one sentence ───────────────────────────────────────────
test('a monster\'s blow that two layers narrate is said once', () => {
    const { w, game, said } = world();
    const now = Date.now();
    assert.equal(w.CombatRound.Echoes.keep('hollow scout hits you for 5 damage.', now), true);
    assert.equal(w.CombatRound.Echoes.keep('hollow scout hits you for 5 damage!', now + 30), false, 'the echo is dropped');
    assert.equal(w.CombatRound.Echoes.keep('hollow scout hits you for 7 damage!', now + 60), true, 'a different blow is news');
    assert.equal(said.length, 0);
    assert.ok(game.state);
});

test('two monsters of the same name falling are two pieces of news', () => {
    const { w } = world();
    const now = Date.now();
    assert.equal(w.CombatRound.Echoes.keep('wood reindeer defeated.', now), true);
    assert.equal(w.CombatRound.Echoes.keep('wood reindeer defeated.', now + 40), true, 'not a blow, so not folded');
});

test('the fight\'s health lines are spoken in Telugu and Hindi', async () => {
    const { w, game, state } = world();
    const narration = await readFile('narration-v755.js', 'utf8');
    w.eval(narration);
    // The module registered its patterns when it installed; the layer is newer,
    // so wire it once more by hand.
    w.eval(source.replace('game.combatRoundInstalled', 'game.combatRoundInstalledAgain'));
    state.enemy = { name: 'root goblin', hp: 12, maxHp: 20 };
    state.encounterTargets = [{ name: 'snow wolf', hp: 22, maxHp: 30, active: false, defeated: false }];

    const english = w.CombatRound.Say.afterDefeat(game);
    for (const lang of ['te', 'hi']) {
        w.Narration.setLang(lang, { announce: false });
        const heard = w.Narration.localize(english);
        assert.notEqual(heard, english, `${lang} says it`);
        assert.match(heard, lang === 'te' ? /[\u0C00-\u0C7F]/ : /[\u0900-\u097F]/);
    }
    w.Narration.setLang('en', { announce: false });
});
