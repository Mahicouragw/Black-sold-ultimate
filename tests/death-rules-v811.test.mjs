import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

/**
 * 8.11.0 — the Arko rule of death, and the one question before the game.
 *
 * The owner's rules, in his words: an Arko hero survives death at the temple; a
 * hero who is not Arko is gone for good and their name is unclaimed. And the
 * language is asked once, before play, never again.
 */

const source = await readFile('death-rules-v811.js', 'utf8');
const languageSource = await readFile('language-first-v811.js', 'utf8');

function deathWorld({ mode = 'standard', dead = false } = {}) {
    const dom = new JSDOM(`<!doctype html><body>
        <div id="narrative"></div>
        <div id="gameover-screen" class="screen"><div id="final-stats"></div>
            <button class="menu-btn">Retry</button></div>
        <div id="hero-roster"><article class="hero-card"><h3>Anu</h3><button>Walk Spirit to Temple</button></article></div>
    </body>`, { url: 'https://example.test/', runScripts: 'outside-only', pretendToBeVisual: true });
    const window = dom.window;
    const told = [];
    const released = [];
    const saved = [];
    window.OnlineSystem = {
        releaseHeroName: async slot => { released.push(slot); },
        saveGame: roster => { saved.push(roster); }
    };
    window.MusicSystem = { playSFX() { return true; } };
    const state = {
        player: { name: 'Anu', mode, hp: 0, mp: 0, level: 4 },
        inCombat: true, enemy: { name: 'Troll', hp: 3 }, location: 'forest', kills: 9, completedQuests: ['a']
    };
    window.Game = {
        state,
        addNarrative: (text, type) => told.push({ text, type }),
        emitGameEvent: (text, type) => { told.push({ text, type }); return Promise.resolve(true); },
        save() { return true; },
        saveActiveHeroLocally() { return true; },
        getRoster: () => ({ heroes: { hero1: { player: state.player } }, activeHeroId: 'hero1' }),
        showScreen(name) { this.screen = name; },
        startNewHero() { this.startedNew = true; },
        gameOver() { this.oldGameOverRan = true; },
        reviveHero() { this.revived = true; },
        divineRevive() { this.divine = true; },
        playHero() { this.played = true; return true; },
        showHeroRoster() { this.rosterShown = true; },
        state_activeHeroId: null
    };
    window.Game.state.activeHeroId = 'hero1';
    window.eval(source);
    window.ArkoDeathRules.install();
    return { window, Game: window.Game, told, released, saved, state };
}

test('an Arko hero wakes in the temple at once, whole, and loses one item', () => {
    const { Game, state } = deathWorld({ mode: 'archo' });
    // The temple's revival (prayer-rules-v824) is the one that restores the hero.
    Game.restoreAtTemple = function () {
        this.state.player.hp = this.state.player.maxHp;
        this.state.player.mp = this.state.player.maxMp;
        this.state.player.pendingTempleRevival = false;
        this.state.location = 'grand_temple';
        this.restoredAt = 'grand_temple';
    };
    Game.gameOver();
    assert.equal(Game.restoredAt, 'grand_temple', 'the hero is restored at the temple');
    assert.equal(state.player.pendingTempleRevival, false, 'nobody has to walk or pray to come back');
    assert.equal(state.player.dead, false, 'the hero is not dead for good');
    assert.equal(state.location, 'grand_temple');
    assert.equal(Game.startedNew, undefined, 'no new adventure is forced on an Arko hero');
});

test('a hero who is not Arko is gone for good', () => {
    const { Game, state, told } = deathWorld({ mode: 'standard' });
    Game.gameOver();
    assert.equal(state.player.dead, true, 'the hero is dead');
    assert.equal(state.player.permadead, true);
    assert.equal(state.player.pendingTempleRevival, false, 'no temple waits for this one');
    assert.equal(Game.oldGameOverRan, undefined, 'the revival screen is not used');
    assert.ok(told.some(line => /gone for good/.test(line.text)), 'the player is told plainly');
});

test('a fallen hero leaves the name unclaimed', async () => {
    const { Game, released, told } = deathWorld({ mode: 'hardcore' });
    Game.gameOver();
    await new Promise(resolve => setTimeout(resolve, 10));
    assert.deepEqual(released, ['hero1'], 'the server is told to free the name');
    assert.ok(told.some(line => /unclaimed/.test(line.text)), 'and the player is told the name is free');
});

test('a fallen hero cannot be revived or played', () => {
    const { Game, state, told } = deathWorld({ mode: 'standard' });
    Game.gameOver();
    told.length = 0;
    Game.reviveHero();
    Game.divineRevive();
    const played = Game.playHero('hero1');
    assert.equal(Game.revived, undefined, 'reviveHero refuses');
    assert.equal(Game.divine, undefined, 'divineRevive refuses');
    assert.equal(played, false, 'the roster refuses to open it');
    assert.ok(told.every(line => /gone for good|free/i.test(line.text)), 'every refusal says why');
});

test('the roster shows a fallen hero as fallen', () => {
    const { window, Game } = deathWorld({ mode: 'standard' });
    Game.gameOver();
    Game.showHeroRoster();
    const card = window.document.querySelector('.hero-card');
    assert.equal(card.classList.contains('hero-fallen'), true, 'the card is marked');
    assert.match(card.textContent, /Fallen\. Anu is gone for good, and the name is unclaimed\./);
    const templeButton = [...card.querySelectorAll('button')].find(button => /Fallen — name free/.test(button.textContent));
    assert.ok(templeButton, 'the temple button now reads as the truth');
    assert.equal(templeButton.disabled, true, 'and cannot be pressed');
});

test('the sentence in game.js matches the rule for each mode', async () => {
    const text = await readFile('game.js', 'utf8');
    assert.match(text, /Fallen — gone for good/);
    assert.match(text, /Arko — the temple calls the spirit back/);
    assert.equal(/Permanent Hero/.test(text), false, 'the old label that called Arko death permanent is gone');
});

/* ── the language question ─────────────────────────────────────────────── */

function languageWorld({ stored = {}, answered = false } = {}) {
    const dom = new JSDOM('<!doctype html><body><div id="game-container"></div><select id="game-language"><option value="en">English</option><option value="te">Telugu</option><option value="hi">Hindi</option></select></body>',
        { url: 'https://example.test/', runScripts: 'outside-only', pretendToBeVisual: true });
    const window = dom.window;
    for (const [key, value] of Object.entries(stored)) window.localStorage.setItem(key, value);
    window.speechSynthesis = { speak() {}, cancel() {} };
    window.SpeechSynthesisUtterance = function (line) { this.text = line; this.lang = ''; };
    window.eval(languageSource);
    return { window, answered };
}

test('a new player is asked once, before the game', () => {
    const { window } = languageWorld();
    const opened = window.LanguageFirst.maybeAsk();
    assert.equal(opened, true, 'the question is asked');
    const dialog = window.document.getElementById('language-first-dialog');
    assert.ok(dialog, 'the dialog exists');
    assert.equal(dialog.classList.contains('hidden'), false, 'and it is visible');
    const buttons = [...dialog.querySelectorAll('[data-language]')];
    assert.deepEqual(buttons.map(button => button.dataset.language), ['te', 'en', 'hi']);
    // Each answer is written in its own script.
    assert.match(buttons[0].textContent, /తెలుగు/);
    assert.match(buttons[2].textContent, /हिन्दी/);
});

test('answering is remembered, and the question is never asked again', () => {
    const { window } = languageWorld();
    window.LanguageFirst.maybeAsk();
    window.document.querySelector('[data-language="te"]').click();
    assert.equal(window.localStorage.getItem('black_sword_game_language'), 'te');
    assert.equal(window.localStorage.getItem('black_sword_language_asked'), 'true');
    assert.equal(window.LanguageFirst.maybeAsk(), false, 'the second visit is not asked');
    assert.equal(window.document.getElementById('language-first-dialog').classList.contains('hidden'), true);
});

test('a player who already chose a language in Settings is not asked', () => {
    const { window } = languageWorld({ stored: { black_sword_game_language: 'hi' } });
    assert.equal(window.LanguageFirst.maybeAsk(), false);
    assert.equal(window.localStorage.getItem('black_sword_language_asked'), 'true', 'the answer is recorded, not repeated');
});

test('choosing a language speaks it in that language', () => {
    const { window } = languageWorld();
    const said = [];
    window.speechSynthesis.speak = utter => said.push(utter);
    window.LanguageFirst.maybeAsk();
    window.document.querySelector('[data-language="te"]').click();
    assert.equal(window.document.documentElement.getAttribute('data-game-language'), 'te');
    assert.ok(said.length >= 1, 'the choice is read aloud');
    assert.equal(said[0].lang, 'te-IN', 'in the chosen language');
    assert.equal(window.document.getElementById('game-language').value, 'te', 'Settings agrees');
});
