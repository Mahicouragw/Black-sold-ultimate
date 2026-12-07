/**
 * 7.98.0 — the game stops explaining itself.
 *
 * The owner's report, in his words: opening the game still reads the place, where
 * he is and which monsters roam there; a fight begins and it reads combat twice —
 * the encounter and then the whole gesture lecture; one monster falls and it
 * starts explaining the gestures again. What he asked for: an explanation **two or
 * three times per hero**, and after that the game gets on with it.
 *
 * So these tests pin, in the order a player meets them:
 *
 *   1. the opening is one line — welcome, name, the place, the ways out;
 *   2. walking still describes every place in full, every time;
 *   3. the tour lines ("Monsters roam here…") are said three times a hero;
 *   4. the gesture lectures for a mode are spoken three times, and after that the
 *      mode is one word, never twice in a row;
 *   5. the end of a fight says what happened once, and never re-teaches the fight;
 *   6. the budget belongs to the hero and travels in the hero's save;
 *   7. nothing about the fight itself is rationed.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile('quiet-opening-v798.js', 'utf8');

const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

function world() {
    const dom = new JSDOM('<!doctype html><html><body><div id="narrative"></div></body></html>', {
        runScripts: 'outside-only', url: 'https://mahicouragw.github.io/Black-sold-ultimate/'
    });
    const w = dom.window;
    pages.push(dom);

    const spoken = [];
    const said = [];
    w.AudioManager = {
        voices: spoken,
        playVoice(text, options) { spoken.push(String(text)); this.last = options; return Promise.resolve(true); }
    };
    w.ScreenReader = { announced: [], announce(text) { this.announced.push(String(text)); } };
    w.WorldData = {
        locations: {
            kaliwasch: {
                name: 'Kaliwasch Market Square',
                description: 'Kaliwasch Market Square. Awnings in every colour, bread and wet stone, and somebody arguing about the price of oranges.',
                exits: { north: 'district_3', east: 'district_8', south: 'district_27', west: 'district_16' },
                items: ['gold_coin'], enemies: ['root goblin']
            },
            forest: {
                name: 'Forest',
                description: 'Forest. Old trees stand close together and the ground keeps every footstep a moment longer than it should.',
                exits: { north: 'deep_wood' }, items: [], enemies: ['root goblin', 'fern spider']
            }
        },
        items: { gold_coin: { name: 'Gold Coin' } }
    };

    const state = {
        location: 'kaliwasch',
        player: { name: 'Asha', hp: 40, maxHp: 40 },
        inventory: [],
        explanations: undefined
    };

    const game = {
        state,
        addNarrative(text, type) { said.push({ text: String(text), type }); return true; },
        emitGameEvent(text, type) { return Promise.resolve(this.addNarrative(text, type)); },
        getSaveData() { return { player: this.state.player, explanations: this.state.explanations }; },
        getRoster() { return { activeHeroId: 'hero_1', heroes: { hero_1: this.state.saved || {} } }; },
        startCombat(name) { this.state.inCombat = true; this.state.enemy = { name, hp: 12, maxHp: 12 }; return true; },
        /** The real loader describes the room it has just entered. */
        continueGame() {
            if (!this.state.player) return false;
            this.enterLocation(this.state.location);
            this.look();
            return true;
        },
        enterLocation(id) { this.state.location = id; },
        createCharacter() {
            this.state.player = { name: 'Asha', hp: 40, maxHp: 40 };
            this.state.location = 'kaliwasch';
            this.enterLocation('kaliwasch');
            this.look();
            return true;
        },
        look() {
            const place = w.WorldData.locations[this.state.location];
            this.addNarrative(place.description, 'location');
            this.addNarrative('Available directions: North, East, South, West', 'system');
            this.addNarrative('You see: Gold Coin', 'item');
            this.addNarrative('Nearby: Merchant Aldric. Type "talk" or "invite [name]".', 'npc');
            this.addNarrative('🐾 Monsters roam here: root goblin. Combat begins when an enemy encounters you, a quest requires it, or an NPC initiates it.', 'system');
            return true;
        }
    };

    w.Game = game;
    w.eval(source);
    return { w, game, said, spoken, state };
}

const lines = said => said.map(entry => entry.text);
const clear = (...lists) => lists.forEach(list => { list.length = 0; });

// ── 1. The opening ───────────────────────────────────────────────────────
test('the opening is one line: the welcome, the name, the place and the ways out', () => {
    const { game, said } = world();
    game.continueGame();
    assert.equal(said.length, 1, 'exactly one line is said');
    const [opening] = lines(said);
    assert.match(opening, /^Welcome (?:to the Black Sword|back), Asha\./);
    assert.match(opening, /You are at Kaliwasch Market Square\./);
    assert.match(opening, /You can go north, east, south and west\./);
    assert.doesNotMatch(opening, /Awnings in every colour/, 'the room keeps its prose for the Look button');
});

test('the opening does not read the directions, the items, the neighbours or the monsters', () => {
    const { game, said } = world();
    game.continueGame();
    const all = lines(said).join(' ');
    for (const noise of ['Available directions', 'You see:', 'Nearby:', 'Monsters roam here']) {
        assert.ok(!all.includes(noise), `${noise} is not read at the opening`);
    }
});

test('a brand new hero is welcomed, and a returning hero is welcomed back', () => {
    const { game, said, w } = world();
    game.createCharacter(false);
    assert.match(lines(said)[0], /^Welcome to the Black Sword, Asha\./);
    clear(said);
    game.continueGame();
    assert.match(lines(said)[0], /^Welcome back, Asha\./);
    assert.equal(w.Explained.report(game).openings, 2, 'the openings are counted for the hero');
});

test('a hero with nothing to resume gets no greeting at all', () => {
    const { game, said, state } = world();
    state.player = null;
    assert.equal(game.continueGame(), false);
    assert.deepEqual(said, []);
});

// ── 2. Walking is untouched ──────────────────────────────────────────────
test('one step out and back still describes the place in full', () => {
    const { game, said, state } = world();
    game.continueGame();
    clear(said);
    state.location = 'forest';
    game.look();
    const all = lines(said);
    assert.ok(all[0].startsWith('Forest. Old trees stand close'), 'the prose is said');
    assert.ok(all.some(line => line.startsWith('Available directions:')), 'the ways out are said');
    assert.ok(all.some(line => line.includes('Monsters roam here')), 'what roams here is said');
});

// ── 3. The tour lines ────────────────────────────────────────────────────
test('"monsters roam here" is a tour: three times a hero, and then on request only', () => {
    const { game, said, state } = world();
    game.continueGame();
    clear(said);
    state.location = 'forest';
    for (let i = 0; i < 6; i++) game.look();
    const tours = lines(said).filter(line => line.includes('Monsters roam here'));
    assert.equal(tours.length, 3, 'said three times and no more');
    assert.ok(lines(said).some(line => line.startsWith('Forest. Old trees')), 'the place itself is still described every look');
});

// ── 4. The gesture lectures ──────────────────────────────────────────────
test('the combat lecture is spoken three times, then a fight is one word', () => {
    const { game, w, spoken } = world();
    game.continueGame();
    spoken.length = 0;
    const lecture = 'Combat mode. Up right attacks, up left casts the chosen spell, down right defends, down left heals.';
    for (let i = 0; i < 6; i++) {
        // Each fight is a breath apart in this test; the real page is minutes apart.
        w.Explained.Lines.lastModeAt = 0;
        w.AudioManager.playVoice(lecture);
    }
    assert.equal(spoken.filter(line => line.startsWith('Combat mode.')).length, 3, 'the lecture is heard three times');
    const short = spoken.filter(line => line === 'Combat.');
    assert.equal(short.length, 3, 'after that the mode is a word, and only the word');
});

test('a mode word is never said twice in a row', () => {
    const { game, w, spoken } = world();
    game.continueGame();
    spoken.length = 0;
    const lecture = 'Combat mode. Up right attacks, up left casts the chosen spell, down right defends, down left heals.';
    for (let i = 0; i < 3; i++) w.AudioManager.playVoice(lecture);   // the three lectures
    for (let i = 0; i < 4; i++) w.AudioManager.playVoice(lecture);   // four changes in a breath
    const words = spoken.filter(line => line === 'Combat.');
    assert.equal(words.length, 1, 'four mode changes in a breath are one word');
});

test('the exploration lecture after a monster falls is spoken three times, then "Exploring."', () => {
    const { game, w, spoken } = world();
    game.continueGame();
    spoken.length = 0;
    const lecture = 'Exploration mode. Swipe up to walk, left and right to turn, two finger left or right to hear what is nearby.';
    for (let i = 0; i < 5; i++) {
        w.AudioManager.playVoice(lecture);
        w.AudioManager.playVoice('Combat mode. Up right attacks, up left casts the chosen spell, down right defends, down left heals.');
    }
    assert.equal(spoken.filter(line => line.startsWith('Exploration mode.')).length, 3);
    assert.ok(spoken.includes('Exploring.'), 'after the third fight it is one word');
});

test('the combat menu the game opens by itself is read three times, and then not at all', () => {
    const { game, w, spoken } = world();
    game.continueGame();
    spoken.length = 0;
    for (let i = 0; i < 5; i++) {
        game.startCombat('root goblin');
        w.AudioManager.playVoice('Combat actions. You have 40 of 40 health and 20 of 20 magic. root goblin has 12 of 12 health.');
    }
    assert.equal(spoken.filter(line => line.startsWith('Combat actions.')).length, 3);
});

test('"Combat started" is a lecture too: three times, then "Combat."', () => {
    const { game, w, spoken } = world();
    game.continueGame();
    spoken.length = 0;
    const started = 'Combat started. One enemy (root goblin) is nearby. Up-right attacks, up-left casts, down-right defends or dodges, down-left heals.';
    for (let i = 0; i < 5; i++) {
        game.startCombat('root goblin');
        w.AudioManager.playVoice(started);
    }
    assert.equal(spoken.filter(line => line.startsWith('Combat started.')).length, 3);
    assert.ok(spoken.includes('Combat.'), 'a fourth fight is one word');
});

// ── 5. The end of a fight ────────────────────────────────────────────────
test('"the battle is over" is said three times a hero, and then not at all', () => {
    const { game, said } = world();
    game.continueGame();
    clear(said);
    for (let i = 0; i < 5; i++) game.addNarrative('The battle is over. You return to exploring.', 'system');
    assert.equal(lines(said).filter(line => line === 'The battle is over. You return to exploring.').length, 3);
});

test('the advancement ceremony is said three times, and then a hero is trusted to remember it', () => {
    const { game, said } = world();
    game.continueGame();
    clear(said);
    for (let i = 0; i < 5; i++) game.addNarrative('All five core attributes increased by 3. You must now visit the Royal Palace for an advancement ceremony, bonus attribute, and companion training point.', 'treasure');
    assert.equal(said.length, 3);
});

test('a level is announced once, not twice, and "ground loot: none" is not news', () => {
    const { game, said } = world();
    game.continueGame();
    clear(said);
    game.addNarrative('⬆️ LEVEL UP! You are now level 4!', 'treasure');
    game.addNarrative('Level up! Asha reached level 4.', 'treasure');
    game.addNarrative('Ground loot: none.', 'system');
    assert.deepEqual(lines(said), ['⬆️ LEVEL UP! You are now level 4!']);
});

test('a monster is reported defeated once, not twice', () => {
    const { game, said } = world();
    game.continueGame();
    clear(said);
    game.addNarrative('root goblin defeated.', 'combat');
    game.addNarrative('You defeated one root goblin.', 'treasure');
    // The summary is the report, so it is said. The same sentence again is the
    // echo, and an echo is not the news.
    game.addNarrative('You defeated one root goblin.', 'treasure');
    assert.deepEqual(lines(said), ['root goblin defeated.', 'You defeated one root goblin.']);
    // A different fight, later, still gets its own line.
    game.addNarrative('fern spider defeated.', 'combat');
    game.addNarrative('You defeated one fern spider.', 'treasure');
    assert.deepEqual(lines(said).slice(-2), ['fern spider defeated.', 'You defeated one fern spider.']);
});

// ── 6. The budget belongs to the hero ────────────────────────────────────
test('the count travels in the hero save and comes back with the hero', () => {
    const { game, w } = world();
    game.continueGame();
    game.startCombat('root goblin');
    w.AudioManager.playVoice('Combat mode. Up right attacks, up left casts the chosen spell, down right defends, down left heals.');
    game.addNarrative('The battle is over. You return to exploring.', 'system');
    const saved = game.getSaveData();
    assert.equal(saved.explanations.battleEnd, 1, 'the battle-end count is in the save');
    assert.equal(saved.explanations.modes.combat, 1, 'and the combat lecture count');

    // A fresh opening restores what the hero has already heard.
    game.state.saved = saved;
    game.state.explanations = undefined;
    game.continueGame();
    assert.equal(game.state.explanations.battleEnd, 1, 'the count came back with the hero');
    assert.equal(game.state.explanations.modes.combat, 1);
});

// ── 7. The fight itself is never rationed ────────────────────────────────
test('a swing, a miss, a heal and a spell failing are said every time, as before', () => {
    const { game, said } = world();
    game.continueGame();
    clear(said);
    const fight = [
        'root goblin hits you for 11 damage!',
        'root goblin hits you for 11 damage!',
        'Your attack misses root goblin!',
        'root goblin attacks but you dodge the blow!',
        'You cast Minor Heal. Healed 12 HP!',
        'The light flickers from your fingers, but Multi Strike fails. 12 MP used.'
    ];
    for (let round = 0; round < 3; round++) fight.forEach(line => game.addNarrative(line, 'combat'));
    const all = lines(said);
    assert.equal(all.filter(line => line === 'root goblin hits you for 11 damage!').length, 6, 'two hits a round, every round');
    assert.equal(all.filter(line => line === 'Your attack misses root goblin!').length, 3);
    assert.equal(all.length, fight.length * 3, 'nothing was swallowed');
});

test('the report says what a hero has been told and how many times he may hear it', () => {
    const { game, w } = world();
    game.continueGame();
    game.addNarrative('The battle is over. You return to exploring.', 'system');
    const report = w.Explained.report(game);
    assert.equal(report.limit, 3);
    assert.equal(report.battleEnd, 1);
    assert.ok(report.openings >= 1);
    assert.equal(typeof report.modes.combat, 'number');
});
