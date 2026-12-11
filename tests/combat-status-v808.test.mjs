import test from 'node:test';
import assert from 'node:assert/strict';
import { createRuntime } from '../scripts/load-world.mjs';

/**
 * 8.08.0 — the fight says the numbers that are news.
 *
 * <p>The owner's complaint: after every blow the game read out every pool, full
 * ones included, and the monster's health — the one number he wanted — was lost
 * inside it. A companion's strike never said which monster it hit.
 *
 * <p>One world per case group, reused across the state the case sets: booting the
 * whole game costs seconds and memory, and this file is about three strings.
 */
test('a full bar is silent, a bar that is down is said, the monster is always said', async t => {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    const Game = window.Game;

    Game.state.player = { hp: 60, maxHp: 60, mp: 30, maxMp: 30 };
    Game.state.enemy = { name: 'Goblin', hp: 12, maxHp: 20 };
    Game.state.inCombat = true;
    assert.equal(Game.battleStatusText(), 'Goblin has 12 of 20 health.');

    Game.state.player = { hp: 40, maxHp: 60, mp: 10, maxMp: 30 };
    const hurt = Game.battleStatusText();
    assert.match(hurt, /You have 40 of 60 health\./);
    assert.match(hurt, /You have 10 of 30 magic\./);
    assert.match(hurt, /Goblin has 12 of 20 health\./);

    Game.state.player = { hp: 60, maxHp: 60, mp: 30, maxMp: 30 };
    Game.state.enemy = null;
    Game.state.inCombat = false;
    assert.equal(Game.battleStatusText(), '', 'peace says nothing at all');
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
    const real = Game.addNarrative;
    const lines = [];
    Game.addNarrative = (text) => { lines.push(text); };
    t.after(() => { Game.addNarrative = real; });
    await Game.companionTurn();
    assert.match(lines.join(' '), /Arun (?:strikes|hits|swings at) Goblin/);
    assert.ok(Game.state.enemy.hp < 40, 'the blow landed');
    window.Math.random = realRandom;
});
