/**
 * 8.15.0 — the finished list: the English left in the interface, and Saturday.
 *
 * Two promises are tested here. First, that a player who chose Telugu reads the
 * furniture of the game in Telugu too — the title screen's doors, the choice of
 * interface, the buttons of a fight, the command box — and that the story log is
 * not touched, and English comes back exactly when English is chosen. Second,
 * that Saturday is a day that comes once a week, gives only what it really hands
 * over, cannot be taken twice on the same day, and says when the next one is.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRuntime } from '../scripts/load-world.mjs';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
/** Saturday 21 November 2026, and a Wednesday 18 November 2026. */
const SATURDAY = '2026-11-21T10:00:00';
const WEDNESDAY = '2026-11-18T10:00:00';

async function page(t) {
    const runtime = await createRuntime();
    const { window } = runtime, { Game } = window, doc = window.document;
    window.OnlineSystem.saveGame = async () => true;
    window.OnlineSystem.syncActiveHero = () => {};
    window.OnlineSystem.dropWorldItem = async () => false;
    window.OnlineSystem.init = () => {};
    window.localStorage.setItem('black_sword_game_language', 'te');
    window.localStorage.setItem('black_sword_language_asked', 'true');
    Game.init();
    Game.startNewHero();
    doc.getElementById('char-name').value = 'Seer';
    doc.querySelector('.race-btn[data-race="human"]').classList.add('selected');
    doc.querySelector('.class-btn[data-class="warrior"]').classList.add('selected');
    Game.createCharacter(false);
    t.after(() => runtime.dom.window.close());
    return { window, Game, doc };
}

const say = (game, text) => {
    const lines = [];
    const older = game.addNarrative.bind(game);
    game.addNarrative = (line, type) => { lines.push(String(line)); return older(line, type); };
    return { lines, restore: () => { game.addNarrative = older; } };
};

test('the title screen speaks Telugu, not half Telugu', async t => {
    const { window, doc } = await page(t);
    window.Narration.setLang('te', { announce: false });
    window.UILanguage.apply('te');
    assert.equal(doc.getElementById('btn-new').textContent, '🎮 కొత్త సాహసానికి కొనసాగండి');
    assert.equal(doc.getElementById('btn-heroes').textContent, '🧙 నా హీరోలు');
    assert.equal(doc.getElementById('btn-help').textContent, '📖 ఎలా ఆడాలి');
    assert.equal(doc.getElementById('choose-interface-blind').textContent, 'అందుబాటు సంజ్ఞల మోడ్');
});

test('a fight is fought in the language that was chosen', async t => {
    const { window, doc } = await page(t);
    window.UILanguage.apply('te');
    const attack = doc.querySelector('#combat-actions [data-combat-command="attack"]');
    const flee = doc.querySelector('#combat-actions [data-combat-command="flee"]');
    assert.equal(attack.textContent, '⚔️ దాడి');
    assert.equal(flee.textContent, '🏃 పారిపో');
    assert.equal(attack.dataset.combatCommand, 'attack', 'the button runs exactly the command it ran before');
    window.UILanguage.apply('en');
    assert.equal(attack.textContent, '⚔️ Attack', 'and English comes back exactly');
});

test('the command box asks in Telugu, and the story log is never rewritten', async t => {
    const { window, doc } = await page(t);
    const log = doc.getElementById('narrative');
    log.innerHTML = '<p class="location">మీరు దక్షిణం వైపు నడిచి కాళీవాష్ చేరుకున్నారు.</p>';
    const before = log.innerHTML;
    window.UILanguage.apply('te');
    assert.match(doc.getElementById('cmd-input').getAttribute('placeholder'), /ఆదేశం/);
    assert.equal(log.innerHTML, before, 'the story is not interface furniture');
});

test('Hindi is offered the same words, and English is left alone', async t => {
    const { window, doc } = await page(t);
    window.UILanguage.apply('hi');
    assert.equal(doc.getElementById('btn-new').textContent, '🎮 नए साहस की ओर बढ़ें');
    window.UILanguage.apply('en');
    assert.equal(doc.getElementById('btn-new').textContent, '🎮 Continue to new adventure');
    assert.equal(doc.getElementById('cmd-input').getAttribute('placeholder'), 'Type or speak a command...');
});

test('the interface follows the language when it changes, without a reload', async t => {
    const { window, doc } = await page(t);
    window.UILanguage.apply('en');
    window.Narration.setLang('te', { announce: false });
    assert.equal(doc.getElementById('btn-heroes').textContent, '🧙 నా హీరోలు', 'changing the language redresses the screen');
    window.Narration.setLang('en', { announce: false });
    assert.equal(doc.getElementById('btn-heroes').textContent, '🧙 My Heroes');
});

test('a button the game rewrites itself is never fought over', async t => {
    const { window, doc } = await page(t);
    const button = doc.getElementById('btn-new');
    window.UILanguage.apply('te');
    button.textContent = '5 heroes ready';
    window.UILanguage.apply('te');
    assert.equal(button.textContent, '5 heroes ready', 'a label that changed under the translator is left alone');
});

test('Saturday is a day, and the fair knows which day it is', async t => {
    const { window } = await page(t);
    const fair = window.SaturdayFair;
    assert.equal(fair.isSaturday(new Date(SATURDAY)), true);
    assert.equal(fair.isSaturday(new Date(WEDNESDAY)), false);
    assert.equal(fair.daysUntilSaturday(new Date(WEDNESDAY)), 3);
    assert.equal(fair.daysUntilSaturday(new Date(SATURDAY)), 7, 'a Saturday is a week from the next one');
});

test('on Saturday the market greets him once, and only in the market', async t => {
    const { window, Game } = await page(t);
    const fair = window.SaturdayFair;
    fair.today = () => new Date(SATURDAY);
    window.localStorage.removeItem(fair.STORE);
    const said = say(Game);
    Game.state.location = 'kaliwasch';
    assert.equal(fair.greet(Game), true);
    assert.equal(fair.greet(Game), false, 'once a day is enough');
    assert.equal(said.lines.filter(line => /శనివారం/.test(line)).length, 1);
    Game.state.location = 'great_forest_path_2';
    window.localStorage.removeItem(fair.STORE);
    assert.equal(fair.greet(Game), false, 'a forest is not a market');
    said.restore();
});

test('the parcel is two real loaves, once, in the market only', async t => {
    const { window, Game } = await page(t);
    const fair = window.SaturdayFair;
    fair.today = () => new Date(SATURDAY);
    window.localStorage.removeItem(fair.STORE);
    const bread = () => Game.state.inventory.filter(item => item.id === 'bread').reduce((n, item) => n + (item.quantity || 1), 0);
    const before = bread();
    Game.state.location = 'great_forest_path_2';
    const said = say(Game);
    assert.equal(fair.gift(Game), false, 'the parcel waits in the market');
    assert.match(said.lines.join(' '), /సంత/);
    Game.state.location = 'kaliwasch';
    assert.equal(fair.gift(Game), true);
    assert.equal(bread(), before + 2, 'two loaves, really in the bag');
    assert.equal(fair.gift(Game), false, 'and not twice on the same Saturday');
    assert.equal(bread(), before + 2);
    said.restore();
});

test('the parcel comes back on the next Saturday', async t => {
    const { window, Game } = await page(t);
    const fair = window.SaturdayFair;
    Game.state.location = 'kaliwasch';
    fair.today = () => new Date(SATURDAY);
    window.localStorage.removeItem(fair.STORE);
    assert.equal(fair.gift(Game), true);
    fair.today = () => new Date('2026-11-28T10:00:00');
    assert.equal(fair.giftTaken(), false, 'a week later it is another Saturday');
    assert.equal(fair.gift(Game), true);
});

test('the potter pays what she says she pays', async t => {
    const { window, Game } = await page(t);
    const fair = window.SaturdayFair;
    fair.today = () => new Date(SATURDAY);
    window.localStorage.removeItem(fair.STORE);
    Game.state.location = 'kaliwasch';
    const gold = Game.state.player.gold, xp = Game.state.player.xp;
    assert.equal(fair.help(Game), true);
    assert.equal(Game.state.player.gold, gold + 25);
    assert.equal(Game.state.player.xp, xp + 40);
    assert.equal(fair.help(Game), false, 'one errand per Saturday');
    assert.equal(Game.state.player.gold, gold + 25);
});

test('on any other day it says when the fair comes, and gives nothing', async t => {
    const { window, Game } = await page(t);
    const fair = window.SaturdayFair;
    fair.today = () => new Date(WEDNESDAY);
    window.localStorage.removeItem(fair.STORE);
    Game.state.location = 'kaliwasch';
    const before = Game.state.inventory.length;
    const said = say(Game);
    assert.equal(fair.gift(Game), false);
    assert.equal(fair.help(Game), false);
    assert.equal(Game.state.inventory.length, before, 'nothing is handed over on a Wednesday');
    const words = said.lines.join(' ');
    assert.match(words, /శనివారం/, 'and it says the day it comes');
    assert.match(words, /3/, 'with the number of days');
    said.restore();
});

test('the fair answers its own command and leaves every other command alone', async t => {
    const { window, Game } = await page(t);
    const fair = window.SaturdayFair;
    fair.today = () => new Date(SATURDAY);
    window.localStorage.removeItem(fair.STORE);
    Game.state.location = 'kaliwasch';
    const said = say(Game);
    Game.processCommand('saturday');
    assert.match(said.lines.join(' '), /సంత/, 'the command reports the fair');
    said.lines.length = 0;
    Game.processCommand('inventory');
    assert.equal(said.lines.some(line => /సంత/.test(line)), false, 'and another command is not the fair');
    said.restore();
});

test('the fair has its own buttons on Saturday, so a blind player can reach it by gesture', async t => {
    const { window, doc } = await page(t);
    const fair = window.SaturdayFair;
    const group = doc.getElementById('saturday-fair');
    assert.ok(group, 'the fair is on the screen it belongs to');
    fair.today = () => new Date(WEDNESDAY);
    assert.equal(fair.show(), false);
    assert.equal(group.hidden, true, 'on a Wednesday it is not there to get in the way');
    fair.today = () => new Date(SATURDAY);
    assert.equal(fair.show(), true);
    assert.equal(group.hidden, false, 'on Saturday it is one tap away');
    const buttons = [...group.querySelectorAll('[data-cmd]')].map(b => b.dataset.cmd);
    assert.deepEqual(buttons, ['saturday', 'saturday gift', 'saturday help'], 'and each button runs the command it names');
});

test('both modules are loaded by the page and kept for offline play', async () => {
    const html = await readFile('index.html', 'utf8');
    assert.match(html, /<script defer src="ui-language-v815\.js"><\/script>/);
    assert.match(html, /<script defer src="saturday-special-v815\.js"><\/script>/);
    for (const worker of ['sw.js', 'service-worker.js']) {
        const source = await readFile(worker, 'utf8');
        assert.match(source, /'ui-language-v815\.js'/);
        assert.match(source, /'saturday-special-v815\.js'/);
    }
});
