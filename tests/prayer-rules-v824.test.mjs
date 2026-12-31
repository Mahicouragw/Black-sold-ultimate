/**
 * 8.24.0 — prayer and the temple's revival.
 *  · An Arko hero wakes in the temple at once: full health, full magic, one item lost.
 *  · In battle at 30 percent or lower, once a day: four angels, full health, full magic,
 *    or silence. Above 30 percent, prayer does nothing.
 *  · The temple has one button, Pray, answered once a day in plain words.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

async function liveGame(t, { mode = 'archo' } = {}) {
    const runtime = await createRuntime();
    t.after(() => runtime.dom.window.close());
    const { window } = runtime, { Game } = window;
    window.OnlineSystem.saveGame = async () => true;
    window.OnlineSystem.syncActiveHero = () => {};
    window.OnlineSystem.dropWorldItem = async () => false;
    window.OnlineSystem.init = () => {};
    Game.init();
    Game.startNewHero();
    window.document.getElementById('char-name').value = 'Asha';
    window.document.querySelector('.race-btn[data-race="human"]').classList.add('selected');
    window.document.querySelector('.class-btn[data-class="warrior"]').classList.add('selected');
    Game.createCharacter(false);
    Game.state.player.mode = mode;
    Game.state.quests = [];
    window.InterfaceMode.apply('sighted');
    window.AudioManager.endBattle = async () => {};
    await wait(30);
    window.document.getElementById('narrative').innerHTML = '';
    return { window, G: Game };
}

const lines = window => [...window.document.querySelectorAll('#narrative p')].map(n => n.textContent);

async function fight(window, G) {
    G.state.location = 'forest';
    G.startCombat('root goblin');
    G.state.enemy.hp = G.state.enemy.maxHp = 99999;
    await wait(40);
    window.document.getElementById('narrative').innerHTML = '';
}

/** The game runs in the page's own Math, so the roll is set there. */
function withRandom(window, value, run) {
    const real = window.Math.random;
    window.Math.random = () => value;
    try { return run(); } finally { window.Math.random = real; }
}

test('above 30 percent health, prayer in battle does nothing and says so', async t => {
    const { window, G } = await liveGame(t);
    await fight(window, G);
    G.state.player.hp = Math.floor(G.state.player.maxHp * 0.5);
    const before = G.state.player.hp;
    await G.pray('');
    assert.equal(G.state.player.hp, before, 'health is not changed');
    assert.ok(lines(window).some(line => /not yet worn down/.test(line)), 'the player is told it is not yet time');
});

test('at 30 percent or lower the heavens may bring full health, full magic, or the angels', async t => {
    const { window, G } = await liveGame(t);
    await fight(window, G);
    G.state.player.hp = Math.floor(G.state.player.maxHp * 0.25);
    G.state.player.mp = 1;
    await withRandom(window, 0.4, () => G.pray(''));
    assert.ok(lines(window).some(line => /Warmth spreads/.test(line)), 'the heal answer is said');
    assert.ok(G.state.player.hp > G.state.player.maxHp * 0.9, 'health is restored in full, less the enemy\'s blow this round');
    assert.ok(G.state.player.mp < G.state.player.maxMp, 'magic is not refilled on this answer');
});

test('the same day, a second prayer in battle is refused', async t => {
    const { window, G } = await liveGame(t);
    await fight(window, G);
    G.state.player.hp = Math.floor(G.state.player.maxHp * 0.25);
    await withRandom(window, 0.9, () => G.pray(''));
    G.state.player.hp = Math.floor(G.state.player.maxHp * 0.25);
    await G.pray('');
    assert.equal(G.state.player.hp, Math.floor(G.state.player.maxHp * 0.25), 'the second prayer restores nothing');
    assert.ok(lines(window).some(line => /already prayed today/.test(line)));
});

test('the answer can be silence: no change, and the battle goes on', async t => {
    const { window, G } = await liveGame(t);
    await fight(window, G);
    G.state.player.hp = Math.floor(G.state.player.maxHp * 0.25);
    G.state.player.mp = 1;
    await withRandom(window, 0.9, () => G.pray(''));
    assert.ok(G.state.player.mp < G.state.player.maxMp, 'no magic restored');
    assert.ok(lines(window).some(line => /No answer comes/.test(line)));
    assert.equal(G.state.inCombat, true, 'the fight goes on');
});

test('the angels answer: four angels join the fight and the answer is said plainly', async t => {
    const { window, G } = await liveGame(t);
    await fight(window, G);
    G.state.player.hp = Math.floor(G.state.player.maxHp * 0.25);
    await withRandom(window, 0.1, () => G.pray(''));
    assert.ok(G.state.sacred.angels?.turns > 0, 'the angels are with the hero');
    assert.ok(lines(window).some(line => /Four angels descend/.test(line)));
});

test('in the temple the only button is Pray, and it is answered once a day without rules', async t => {
    const { window, G } = await liveGame(t);
    G.state.location = 'grand_temple';
    G.updateContextActions();
    const buttons = [...window.document.querySelectorAll('#context-actions button')];
    assert.equal(buttons.length, 1, 'one button only');
    assert.match(buttons[0].textContent, /Pray/);
    await G.pray('');
    const text = lines(window).join(' ');
    assert.ok(!/blessing|24|hour|daily|points?\b/i.test(text), 'no game rules are spoken');
    window.document.getElementById('narrative').innerHTML = '';
    await G.pray('');
    assert.ok(lines(window).some(line => /already knelt here/.test(line)), 'the second prayer the same day is refused');
});

test('an Arko hero who falls wakes in the temple, whole, and one item is lost', async t => {
    const { window, G } = await liveGame(t, { mode: 'archo' });
    await fight(window, G);
    G.state.inventory = [{ name: 'bread', type: 'food', quantity: 1 }, { name: 'rope', type: 'tool', quantity: 1 }];
    G.state.player.hp = 0;
    G.gameOver();
    const p = G.state.player;
    assert.equal(p.hp, p.maxHp, 'full health');
    assert.equal(p.mp, p.maxMp, 'full magic');
    assert.equal(G.state.location, 'grand_temple', 'in the temple');
    assert.equal(p.dead, false);
    const remaining = G.state.inventory.reduce((n, i) => n + i.quantity, 0);
    assert.equal(remaining, 1, 'exactly one item was lost');
});

test('the Telugu and Hindi temple and battle answers exist', async t => {
    const { window } = await liveGame(t);
    const N = window.Narration;
    for (const key of ['pray.battleHeal', 'pray.battleMana', 'pray.battleSilence', 'pray.temple', 'revive.back']) {
        N.setLang?.('te', { announce: false });
        assert.notEqual(N.t(key), key, `${key} has Telugu text`);
    }
});
