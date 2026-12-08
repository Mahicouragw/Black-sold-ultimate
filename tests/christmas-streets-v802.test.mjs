/**
 * 8.02.0 — twenty-five streets that read differently, twenty-five doors that look
 * different, a west door that comes back, and a fish the fair's kitchen can cook.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const streetsSource = await readFile('christmas-streets-v802.js', 'utf8');
const fishingSource = await readFile('fishing-catch-v801.js', 'utf8');
const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

const BLOCK_NAMES = [
    ['Carolers’ Arch', 'Parcel Office', 'Pinecone Exchange', 'Toymaker Lane', 'Cocoa Terrace'],
    ['Candle Chapel', 'Ribbon Arcade', 'Clockwork Lobby', 'Glassblower Court', 'Music Box Theatre'],
    ['Snowshoe Bridge', 'Fawn Meadow', 'Reindeer Crossing', 'Lantern Orchard', 'Sleighwright Yard'],
    ['Ginger Gate', 'Peppermint Thicket', 'Frostbell Hollow', 'Silver Fir Copse', 'Snow Hare Warren'],
    ['North Watch', 'Mistletoe Ridge', 'Grand Christmas Tree', 'Star Observatory', 'Northern Lights Pier']
];

function world({ language = 'en' } = {}) {
    const dom = new JSDOM('<!doctype html><html><body><div id="narrative"></div></body></html>', {
        runScripts: 'outside-only', url: 'https://mahicouragw.github.io/Black-sold-ultimate/'
    });
    const w = dom.window;
    pages.push(dom);

    const locations = {};
    for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 5; col++) {
            const id = `starlight_city_${row}_${col}`;
            locations[id] = {
                id, name: BLOCK_NAMES[row][col], region: 'Christmas City',
                description: `${BLOCK_NAMES[row][col]}. Follow the brass stars set into the snowy pavement.`,
                exits: {}, items: [], enemies: [], safe: true
            };
        }
    }
    locations.starlight_city_0_0.exits.west = 'starlight_advent_gate';
    locations.starlight_advent_gate = {
        id: 'starlight_advent_gate', name: 'Advent Gate', region: 'Christmas City',
        description: 'Advent Gate. Two candy-striped pillars mark the foot of Advent Row.',
        exits: { west: 'starlight_city_0_0', north: 'starlight_advent_row_1', east: 'starlight_candy_cane_lane' }
    };
    for (let day = 1; day <= 25; day++) {
        locations[`starlight_advent_row_${day}`] = {
            id: `starlight_advent_row_${day}`, name: `Advent Row · Door ${day}`, region: 'Christmas City',
            description: `Advent Row · Door ${day}. Advent Row, in front of the door numbered ${day}. Door ${day} is sealed.`,
            exits: { south: day === 1 ? 'starlight_advent_gate' : `starlight_advent_row_${day - 1}`, north: day === 25 ? 'starlight_candy_cane_lane' : `starlight_advent_row_${day + 1}` }
        };
    }
    locations.starlight_candy_cane_lane = {
        id: 'starlight_candy_cane_lane', name: 'Candy Cane Lane', region: 'Christmas City',
        description: 'Candy Cane Lane. Poles striped red and white lean against the posts.',
        exits: { west: 'starlight_advent_gate', north: 'starlight_advent_row_25' }
    };

    const said = [];
    const game = {
        state: { location: 'starlight_city_0_0', player: { name: 'Asha' }, inventory: [] },
        addNarrative(text, type) { said.push({ text: String(text), type }); },
        look() { said.push({ text: world_.locations[game.state.location].description, type: 'location' }); },
        updateHUD() {}, save() { return true; }
    };
    const world_ = { items: {}, locations, enemies: {} };
    w.Game = game;
    w.WorldData = world_;
    w.Narration = { lang: () => language };
    w.MusicSystem = { playSFX() {} };
    w.ExpansionData = { shopStock: {} };
    w.eval(streetsSource);
    w.ChristmasStreets.install();
    return { w, game, said, locations };
}

// ── 1. Twenty-five streets, twenty-five sentences ──────────────────────
test('every block of Christmas City has its own description', () => {
    const { w, locations } = world();
    w.ChristmasStreets.install();
    const ids = Object.keys(locations).filter(id => /^starlight_city_\d_\d$/.test(id));
    const texts = ids.map(id => locations[id].description);
    assert.equal(ids.length, 25);
    assert.equal(new Set(texts).size, 25, 'no two blocks read alike');
    assert.ok(!texts.some(text => /Follow the brass stars/.test(text)), 'the shared line is gone');
    for (const text of texts) assert.ok(text.split('.').length >= 2, 'each block names itself and says something');
});

test('a block keeps its own name in front, so a player knows where they are', () => {
    const { w, locations } = world();
    w.ChristmasStreets.install();
    assert.match(locations.starlight_city_3_0.description, /^Ginger Gate\./);
    assert.match(locations.starlight_city_4_2.description, /^Grand Christmas Tree\./);
});

test('a block is read in Telugu and Hindi when that is the chosen language', () => {
    const { w, locations } = world();
    w.ChristmasStreets.install();
    const te = w.ChristmasStreets.Streets.line('starlight_city_2_2', locations.starlight_city_2_2, 'te');
    const hi = w.ChristmasStreets.Streets.line('starlight_city_2_2', locations.starlight_city_2_2, 'hi');
    assert.match(te, /[\u0C00-\u0C7F]/);
    assert.match(hi, /[\u0900-\u097F]/);
    assert.match(te, /^Reindeer Crossing\./);
});

test('looking at a block says it in the chosen language, and leaves the world in English', () => {
    const { w, game, said, locations } = world({ language: 'te' });
    w.ChristmasStreets.install();
    game.state.location = 'starlight_city_1_1';
    game.look();
    assert.match(said.at(-1).text, /[\u0C00-\u0C7F]/, 'the hero hears Telugu');
    assert.match(locations.starlight_city_1_1.description, /Ribbon Arcade\./);
    assert.ok(!/[\u0C00-\u0C7F]/.test(locations.starlight_city_1_1.description), 'and the world keeps its own English');
});

// ── 2. Twenty-five doors, twenty-five faces ────────────────────────────
test('no two Advent doors look alike, and each keeps its day', () => {
    const { w, locations } = world();
    w.ChristmasStreets.install();
    const faces = new Set();
    for (let day = 1; day <= 25; day++) {
        const id = `starlight_advent_row_${day}`;
        const line = w.ChristmasStreets.Streets.line(id, locations[id], 'en');
        assert.match(line, new RegExp(`^Advent Row · Door ${day}\\.`), 'the door is named');
        assert.match(line, /sealed/i, 'a sealed door still reads sealed');
        faces.add(line.replace(/^Advent Row · Door \d+\./, ''));
    }
    assert.equal(faces.size, 25, 'every door has its own face');
});

test('a door that has had its night reads open, and the stored day is untouched', () => {
    const { w, locations } = world();
    w.ChristmasStreets.install();
    const door = locations.starlight_advent_row_4;
    const stored = door.description;
    door.description = 'Advent Row · Door 4. Advent Row, in front of the door numbered 4. Door 4 has already had its night; the wreath is faded but the latch still works.';
    const line = w.ChristmasStreets.Streets.line('starlight_advent_row_4', door, 'en');
    assert.match(line, /stands open/);
    assert.notEqual(door.description, stored, 'the calendar owns that field, not this module');
});

test('no exit of the district leads to a place with no way back', () => {
    const { w, locations } = world();
    w.ChristmasStreets.install();
    const broken = [];
    for (const [id, location] of Object.entries(locations)) {
        for (const [direction, target] of Object.entries(location.exits || {})) {
            const back = locations[target];
            if (!back) { broken.push(`${id}.${direction} → missing ${target}`); continue; }
            if (!Object.values(back.exits || {}).includes(id)) broken.push(`${id}.${direction} → ${target}, and no way back`);
        }
    }
    assert.deepEqual(broken, []);
    assert.equal(locations.starlight_city_0_0.exits.west, 'starlight_advent_gate');
    assert.equal(locations.starlight_advent_gate.exits.west, 'starlight_city_0_0', 'the arch and the gate answer each other');
});

// ── 3. The fair's kitchen can cook what its pond gives ─────────────────
test('the Christmas pond gives a trout as well as its own ice fish', () => {
    const { w } = world();
    w.eval(fishingSource);
    const table = w.FishingTable.Fishing.tableFor({ id: 'starlight_pond', name: 'Ribbon Ice Pond', region: 'Christmas City' });
    const ids = table.map(([id]) => id);
    assert.ok(ids.includes('silver trout'), 'the herb trout’s fish can be caught at the pond');
    assert.ok(ids.includes('frost perch') && ids.includes('ribbon char'), 'and the ice fish are still there');
    assert.ok(ids.length >= 6, 'the pond is not one fish again');
});
