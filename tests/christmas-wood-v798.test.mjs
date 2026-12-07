/**
 * 7.98.0 — the Christmas Wood: fifteen places, three reindeer, six ornaments and a
 * tree to hang them on.
 *
 * What the owner asked for, in his words: a Christmas forest he can walk in,
 * reindeer he can fight, ornaments off them, and a way to decorate the Christmas
 * tree — and the game itself must never tell him where the tree is.
 *
 * These tests pin:
 *
 *   1. fifteen rooms, each with its own name and its own prose, joined in a grid;
 *   2. the way in from North Watch, and the way back;
 *   3. three reindeer, real monsters with health, a swing, experience and coin;
 *   4. an ornament off every reindeer, and the old stag's star exactly once;
 *   5. ornaments are ordinary items in the bag;
 *   6. hanging happens at the tree and nowhere else, and the game never says where
 *      that is;
 *   7. all six kinds lit the tree, once, and pay for it;
 *   8. the panel, the read-aloud and the way out of the wood;
 *   9. the ledger travels in the hero's save.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile('christmas-wood-v798.js', 'utf8');
const narrationSource = await readFile('narration-v755.js', 'utf8');

const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

const panel = `<div id="christmas-wood-panel" class="panel hidden">
    <p id="christmas-wood-summary"></p><div id="christmas-wood-list"></div>
    <button id="btn-hang-ornaments"></button><button id="btn-wood-guide"></button>
    <button id="btn-read-christmas-wood"></button></div>`;

function world({ location = 'christmas_wood_0_0', inventory = [] } = {}) {
    const dom = new JSDOM(`<!doctype html><html><body>${panel}</body></html>`, {
        runScripts: 'outside-only', url: 'https://mahicouragw.github.io/Black-sold-ultimate/'
    });
    const w = dom.window;
    pages.push(dom);

    const said = [];
    const spoken = [];
    w.SeasonalEvents = { activeEvents: () => [{ id: 'christmas' }] };
    w.MusicSystem = { playSFX() {} };
    // A stand-in for the game's group formatter, so the fight lines can be read.
    w.MonsterGroupFormatter = Object.freeze({
        pluralize: (name, count) => count === 1 ? name : name,
        format: names => {
            const counts = new Map();
            for (const name of names) counts.set(name, (counts.get(name) || 0) + 1);
            const words = ['zero', 'one', 'two', 'three', 'four', 'five'];
            return [...counts.entries()].map(([name, n]) => `${words[n] || n} ${name}`).join(', ');
        }
    });
    w.GestureAccessibility = { speak: text => spoken.push(String(text)) };
    w.WorldData = {
        locations: {
            starlight_city_4_0: { id: 'starlight_city_4_0', name: 'North Watch', exits: { south: 'starlight_city_3_0', east: 'starlight_city_4_1' }, enemies: [], items: [] },
            starlight_city_3_0: { id: 'starlight_city_3_0', name: 'Ginger Gate', exits: { north: 'starlight_city_4_0' }, enemies: [], items: [] },
            starlight_city_4_2: {
                id: 'starlight_city_4_2', name: 'Grand Christmas Tree',
                description: 'Grand Christmas Tree. Its branches wait for glass balls and a star.',
                exits: { south: 'starlight_city_3_2', west: 'starlight_city_4_1' }, enemies: [], items: []
            },
            kaliwasch: { id: 'kaliwasch', name: 'Kaliwasch Market Square', exits: { north: 'starlight_city_4_0' }, enemies: [], items: [] }
        },
        items: { gingerbread: { id: 'gingerbread', name: 'Gingerbread Man' }, spiced_cider: { id: 'spiced_cider', name: 'Spiced Cider' } },
        enemies: {}
    };

    const state = {
        location,
        player: { name: 'Asha', level: 4, hp: 60, maxHp: 80, diamonds: 0 },
        inventory: inventory.map(entry => ({ ...entry })),
        companions: [],
        christmasWood: undefined
    };

    const game = {
        state,
        addNarrative(text, type) { said.push({ text: String(text), type }); },
        save() { return true; },
        updateHUD() {}, updateEnemyHUD() {}, updateEnemyGroupHUD() {},
        getSaveData() { return { player: this.state.player, christmasWood: this.state.christmasWood }; },
        getRoster() { return { activeHeroId: 'hero_1', heroes: { hero_1: this.state.saved || {} } }; },
        processCommand(raw) { this.lastCommand = raw; },
        enterLocation(id) { this.state.location = id; },
        continueGame() { return true; },
        enemyDefeated() { return Promise.resolve(true); },
        findPhysicalRoute(from, to) {
            if (from === to) return [];
            if (from === 'christmas_wood_0_0' && to === 'starlight_city_4_0') return ['south'];
            if (from === 'starlight_city_4_0' && to === 'christmas_wood_0_0') return ['north'];
            return ['south', 'south', 'north'];
        },
        startCombat() { return true; }
    };
    // The game's own narration layer first, so the wood can be heard in Telugu and Hindi.
    w.Game = game;
    w.eval(narrationSource);
    w.eval(source);
    return { w, game, state, said, spoken };
}

const lines = said => said.map(entry => entry.text);
const woodIds = w => Object.keys(w.WorldData.locations).filter(id => id.startsWith('christmas_wood_'));

// ── 1. The wood ─────────────────────────────────────────────────────────
test('the wood is fifteen places, each with its own name and its own prose', () => {
    const { w } = world();
    const ids = woodIds(w);
    assert.equal(ids.length, 15);
    const names = ids.map(id => w.WorldData.locations[id].name);
    const descriptions = ids.map(id => w.WorldData.locations[id].description);
    assert.equal(new Set(names).size, 15, 'no two places share a name');
    assert.equal(new Set(descriptions).size, 15, 'no two places share a paragraph');
    for (const text of descriptions) {
        assert.ok(text.length > 180, 'every place is described in real prose');
        assert.ok(text.includes('.'), 'and it is a sentence, not a label');
    }
});

test('every place in the wood is joined to its neighbours, and to the city', () => {
    const { w } = world();
    const L = w.WorldData.locations;
    const ids = woodIds(w);
    const OPPOSITE = { north: 'south', south: 'north', east: 'west', west: 'east', up: 'down', down: 'up' };
    for (const id of ids) {
        const exits = L[id].exits;
        assert.ok(Object.keys(exits).length >= 2, `${L[id].name} has ways on`);
        for (const [direction, target] of Object.entries(exits)) {
            assert.ok(L[target], `${id} ${direction} goes somewhere real`);
            const back = OPPOSITE[direction];
            assert.ok(back, `${direction} is a direction a person can walk back`);
            assert.equal(L[target].exits[back], id, `${id} ${direction} is walked back`);
        }
    }
    assert.equal(L.starlight_city_4_0.exits.north, 'christmas_wood_0_0', 'the city opens into the wood');
    assert.equal(L['christmas_wood_0_0'].exits.south, 'starlight_city_4_0', 'and the wood opens back into the city');
});

test('every place in the wood is somewhere a fight can happen, and the herd thins with depth', () => {
    const { w } = world();
    const L = w.WorldData.locations;
    for (const id of woodIds(w)) {
        assert.equal(L[id].safe, false, `${L[id].name} is not a safe room`);
        assert.ok(L[id].enemies.length >= 1, `${L[id].name} has something in it`);
    }
    assert.ok(!L['christmas_wood_0_0'].enemies.includes('old stag'), 'the stag is not at the gate');
    assert.ok(L['christmas_wood_1_4'].enemies.includes('old stag'), 'the stag is deep in the wood');
});

// ── 2. The reindeer ─────────────────────────────────────────────────────
test('three reindeer live in the world, and they are real monsters', () => {
    const { w } = world();
    const enemies = w.WorldData.enemies;
    for (const name of ['wood reindeer', 'snow reindeer', 'old stag']) {
        const data = enemies[name];
        assert.ok(data, `${name} exists`);
        assert.ok(data.hp > 0 && data.attack > 0 && data.xp > 0 && data.gold > 0, `${name} can fight and can pay`);
        assert.ok(String(data.desc).length > 40, `${name} is described`);
    }
    assert.ok(enemies['old stag'].hp > enemies['snow reindeer'].hp, 'the stag is the hardest of the three');
});

// ── 3. Ornaments off them ───────────────────────────────────────────────
test('a reindeer that falls leaves an ornament in the bag, and the game says so', async () => {
    const { game, state, said } = world();
    game.state.enemy = { name: 'wood reindeer', hp: 0 };
    await game.enemyDefeated();
    assert.equal(state.inventory.length, 1, 'one ornament came off it');
    assert.equal(state.inventory[0].quantity, 1);
    assert.match(lines(said).join(' '), /Among the antlers there is something that was not bone: a .+\. It goes in the bag\./);
});

test('the ornaments come round, so a hero can collect all six kinds', async () => {
    const { game, state } = world();
    for (let i = 0; i < 5; i++) {
        game.state.enemy = { name: 'snow reindeer', hp: 0 };
        await game.enemyDefeated();
    }
    const ids = state.inventory.map(item => item.id).sort();
    assert.deepEqual(ids, ['wood_ball', 'wood_bell', 'wood_cane', 'wood_garland', 'wood_lights']);
});

test("the old stag's silver star comes from him, and only once", async () => {
    const { game, state } = world();
    game.state.enemy = { name: 'old stag', hp: 0 };
    await game.enemyDefeated();
    assert.ok(state.inventory.some(item => item.id === 'wood_star'), 'the star came off the stag');

    game.state.enemy = { name: 'old stag', hp: 0 };
    await game.enemyDefeated();
    const stars = state.inventory.filter(item => item.id === 'wood_star').reduce((n, item) => n + item.quantity, 0);
    assert.equal(stars, 1, 'a second stag carries an ordinary ornament');
});

test('every reindeer in a group pays, and a monster settles only once', async () => {
    const { game, state } = world();
    for (let i = 0; i < 3; i++) {
        game.state.enemy = { name: 'wood reindeer', hp: 0 };
        await game.enemyDefeated();
    }
    assert.equal(state.christmasWood.kills, 3, 'three reindeer, three ornaments');
    assert.equal(state.inventory.reduce((n, item) => n + item.quantity, 0), 3);

    // The same monster, settled twice by a fight that was already finished.
    const corpse = { name: 'wood reindeer', hp: 0 };
    game.state.enemy = corpse;
    await game.enemyDefeated();
    await game.enemyDefeated();
    assert.equal(state.christmasWood.kills, 4, 'the corpse paid once');
});

test('the game\'s own plural knows that a reindeer is already plural', async () => {
    // The fight lines are built by the plural table in stabilization-v7211.js;
    // "three wood reindeers" came from that table, not from the wood.
    const source = await readFile(new URL('../stabilization-v7211.js', import.meta.url), 'utf8');
    assert.match(source, /\['reindeer','reindeer'\]/, 'the irregular table carries reindeer');
});

test('ornaments are ordinary things in the bag, with a name and a description', () => {
    const { w } = world();
    for (const id of ['wood_ball', 'wood_lights', 'wood_garland', 'wood_bell', 'wood_cane', 'wood_star']) {
        const item = w.WorldData.items[id];
        assert.ok(item, `${id} is an item`);
        assert.equal(item.type, 'decoration');
        assert.ok(item.name && item.desc.length > 40, `${id} is a real item with a real description`);
    }
});

// ── 4. Hanging them ─────────────────────────────────────────────────────
test('hanging away from the tree is refused, and the refusal does not say where the tree is', () => {
    const { game, state, said } = world({ inventory: [{ id: 'wood_ball', name: 'Glass Tree Ball', quantity: 2 }] });
    game.state.location = 'kaliwasch';
    game.processCommand('hang the ornaments');
    const line = lines(said).at(-1);
    assert.match(line, /Stand under its branches/);
    assert.doesNotMatch(line, /starlight|north row|city|map|west of/i, 'the game does not point at the tree');
    assert.equal(state.inventory[0].quantity, 2, 'nothing was hung');
});

test('asking the game where the tree is gets a refusal, not directions', () => {
    const { game, said } = world();
    game.processCommand('where is the christmas tree?');
    const line = lines(said).at(-1);
    assert.match(line, /Nobody in the game will tell you where the Grand Christmas Tree is\. It is found, not asked for\./);
    assert.doesNotMatch(line, /north|step|map|row/i);
});

test('at the tree, an ornament comes out of the bag and onto the branches', () => {
    const { game, state, said } = world({ inventory: [{ id: 'wood_ball', name: 'Glass Tree Ball', quantity: 2 }] });
    game.state.location = 'starlight_city_4_2';
    game.processCommand('hang the ornaments');
    assert.equal(state.inventory.length, 0, 'both balls left the bag');
    assert.equal(state.christmasWood.hung.ball, 2, 'and both are on the tree');
    assert.match(lines(said).join(' '), /You hang 2 glass tree balls on the tree: the ball catches the light/);
});

test('the tree says what is still missing, by name', () => {
    const { game, said } = world({
        inventory: [
            { id: 'wood_ball', name: 'Glass Tree Ball', quantity: 1 },
            { id: 'wood_bell', name: 'Little Brass Bell', quantity: 1 }
        ]
    });
    game.state.location = 'starlight_city_4_2';
    game.processCommand('hang ornaments');
    const line = lines(said).at(-1);
    assert.match(line, /The tree wants string of lights, fir garland, candy cane, silver tree star still\./);
});

test('all six kinds lit the tree, once, and they pay for it', () => {
    const { game, state, said } = world({
        inventory: [
            { id: 'wood_ball', name: 'Glass Tree Ball', quantity: 1 },
            { id: 'wood_lights', name: 'String of Lights', quantity: 1 },
            { id: 'wood_garland', name: 'Fir Garland', quantity: 1 },
            { id: 'wood_bell', name: 'Little Brass Bell', quantity: 1 },
            { id: 'wood_cane', name: 'Candy Cane', quantity: 1 },
            { id: 'wood_star', name: 'Silver Tree Star', quantity: 1 }
        ]
    });
    game.state.location = 'starlight_city_4_2';
    game.processCommand('hang the ornaments');
    assert.equal(state.christmasWood.dressed, true, 'the tree is dressed');
    assert.equal(state.player.diamonds, 2, 'and it pays two diamonds');
    assert.ok(state.inventory.some(item => item.id === 'gingerbread'), 'with something warm in the bag');

    const celebrations = lines(said).filter(line => /The tree is dressed\./.test(line));
    assert.equal(celebrations.length, 1, 'said once');

    // Hanging more afterwards does not pay twice.
    game.state.inventory.push({ id: 'wood_ball', name: 'Glass Tree Ball', quantity: 1 });
    game.processCommand('hang the ornaments');
    assert.equal(state.player.diamonds, 2);
    assert.equal(lines(said).filter(line => /The tree is dressed\./.test(line)).length, 1);
});

test('the tree answers with how it looks when a hero walks up to it', () => {
    const { game, state, said } = world();
    state.christmasWood = { found: { ball: 1 }, hung: { ball: 1 }, kills: 1, dressed: false };
    game.state.location = 'kaliwasch';
    game.enterLocation('starlight_city_4_2');
    assert.match(lines(said).join(' '), /Its branches carry what the reindeer gave up: the ball catches the light/);
});

// ── 5. The panel and the guide ──────────────────────────────────────────
test('the panel lists every ornament, what was found, what hangs, and reads it aloud', () => {
    const { game, state, w, spoken } = world({ inventory: [{ id: 'wood_lights', name: 'String of Lights', quantity: 2 }] });
    state.christmasWood = { found: { ball: 3, lights: 2 }, hung: { ball: 3 }, kills: 5, dressed: false };
    game.processCommand('christmas wood');
    assert.ok(!w.document.getElementById('christmas-wood-panel').classList.contains('hidden'), 'the panel opened');
    const summary = w.document.getElementById('christmas-wood-summary').textContent;
    assert.match(summary, /5 ornaments/);
    assert.match(summary, /3 hang on the tree/);
    const rows = [...w.document.querySelectorAll('#christmas-wood-list .christmas-wood-row')].map(row => row.textContent);
    assert.equal(rows.length, 6, 'one row per kind of ornament');
    assert.ok(rows.some(row => /Glass Tree Ball\. Found 3, on the tree 3/.test(row)));
    assert.ok(rows.some(row => /String of Lights\. Found 2, on the tree 0, in the bag 2/.test(row)));

    game.processCommand('christmas wood');   // the panel speaks its summary
    assert.ok(spoken.length >= 1, 'and it is read out');

    w.ChristmasWood.Panel.readAloud(game);
    assert.match(spoken.at(-1), /Still missing/);
});

test('the way out of the wood is measured in steps, in one line', () => {
    const { game, said } = world({ location: 'christmas_wood_0_0' });
    game.processCommand('wood guide');
    assert.match(lines(said).at(-1), /1 step back to North Watch: South\./);
});

// ── 6. The ledger travels ───────────────────────────────────────────────
test('the wood speaks Telugu and Hindi, not only English', async () => {
    const { w, game } = world();
    assert.ok(w.Narration, 'the narration layer is here');
    const lines = [
        'Among the antlers there is something that was not bone: a glass tree ball. It goes in the bag.',
        'You hang a glass tree ball on the tree: the ball catches the light.',
        'The tree wants fir garland still.',
        'Nobody in the game will tell you where the Grand Christmas Tree is. It is found, not asked for.',
        '3 steps back to North Watch: South, East, South.'
    ];
    for (const lang of ['te', 'hi']) {
        w.Narration.setLang(lang, { announce: false });
        for (const line of lines) {
            const heard = w.Narration.localize(line);
            assert.notEqual(heard, line, `${lang} speaks: ${line.slice(0, 30)}`);
            assert.match(heard, lang === 'te' ? /[\u0C00-\u0C7F]/ : /[\u0900-\u097F]/, 'the right script');
        }
    }
    w.Narration.setLang('en', { announce: false });
    assert.equal(w.Narration.localize(lines[0]), lines[0], 'English is left alone');
});

test('the ornaments a hero has found and hung travel in the hero save', () => {
    const { game, state } = world({ inventory: [{ id: 'wood_bell', name: 'Little Brass Bell', quantity: 1 }] });
    game.state.location = 'starlight_city_4_2';
    game.processCommand('hang the ornaments');
    const saved = game.getSaveData();
    assert.equal(saved.christmasWood.hung.bell, 1);
    assert.equal(saved.christmasWood.found.bell, 0);

    state.saved = saved;
    state.christmasWood = undefined;
    game.enterLocation('kaliwasch');
    // The hero's ledger comes back with the hero.
    game.continueGame();
    assert.equal(state.christmasWood.hung.bell, 1);
});
