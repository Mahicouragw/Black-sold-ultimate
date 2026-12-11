import test from 'node:test';
import assert from 'node:assert/strict';
import { createRuntime } from '../scripts/load-world.mjs';

/**
 * 8.08.0 — the fight says the numbers that are news.
 *
 * <p>The owner's complaint: after every blow the game read out every pool, full
 * ones included, and the monster's health — the one number he wanted — was lost
 * inside it. A companion's strike never said which monster it hit.
 */
test('a full health bar is not read out, and the monster\'s health always is', async t => {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    const Game = window.Game;
    Game.state.player = { hp: 60, maxHp: 60, mp: 30, maxMp: 30 };
    Game.state.enemy = { name: 'Goblin', hp: 12, maxHp: 20 };
    Game.state.inCombat = true;
    assert.equal(Game.battleStatusText(), 'Goblin has 12 of 20 health.');
});

test('a health or magic pool that is down is said', async t => {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    const Game = window.Game;
    Game.state.player = { hp: 40, maxHp: 60, mp: 10, maxMp: 30 };
    Game.state.enemy = { name: 'Goblin', hp: 12, maxHp: 20 };
    Game.state.inCombat = true;
    const line = Game.battleStatusText();
    assert.match(line, /You have 40 of 60 health\./);
    assert.match(line, /You have 10 of 30 magic\./);
    assert.match(line, /Goblin has 12 of 20 health\./);
});

test('peace and full pools say nothing at all', async t => {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    const Game = window.Game;
    Game.state.player = { hp: 60, maxHp: 60, mp: 30, maxMp: 30 };
    Game.state.enemy = null;
    Game.state.inCombat = false;
    assert.equal(Game.battleStatusText(), '');
});

test('a companion strike names the monster it hit', async t => {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    const Game = window.Game;
    Game.state.inCombat = true;
    Game.state.player = { hp: 60, maxHp: 60, mp: 30, maxMp: 30 };
    Game.state.enemy = { name: 'Goblin', hp: 40, maxHp: 40, attack: 5 };
    Game.state.companions = [{ name: 'Arun', hp: 10, maxHp: 10, attack: 6, kind: 'Warrior', level: 1 }];
    // No shield wall and no miss this turn: this case is about the strike line.
    const realRandom = window.Math.random;
    window.Math.random = () => 0.5;
    t.after(() => { window.Math.random = realRandom; });
    const lines = [];
    const real = Game.addNarrative;
    Game.addNarrative = (text) => { lines.push(text); };
    t.after(() => { Game.addNarrative = real; });
    await Game.companionTurn();
    const said = lines.join(' ');
    assert.match(said, /Arun (?:strikes|hits|swings at) Goblin/);
    assert.ok(Game.state.enemy.hp < 40, 'the blow landed');
});
