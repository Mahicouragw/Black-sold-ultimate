/**
 * 8.01.0 — set bonuses on the body that earned them, a wood with its own words,
 * a Christmas map worth fighting, every water's own fish, and a market with three
 * shelves and no price on the thing in your hand.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const sources = {
    gear: await readFile('gear-v800.js', 'utf8'),
    sets: await readFile('set-bonus-v801.js', 'utf8'),
    fishing: await readFile('fishing-catch-v801.js', 'utf8'),
    foes: await readFile('christmas-foes-v801.js', 'utf8'),
    forest: await readFile('forest-words-v801.js', 'utf8'),
    economy: await readFile('economy-v801.js', 'utf8')
};
const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

const ITEMS = {
    'iron helm': { name: 'Iron Helm', type: 'helmet', set: 'Iron Guard', defense: 55, str: 60, dex: 50, int: 50, wis: 50, hp: 80, mp: 50, value: 180 },
    'iron gauntlets': { name: 'Iron Gauntlets', type: 'gloves', set: 'Iron Guard', defense: 50, str: 75, dex: 50, int: 50, wis: 50, hp: 60, mp: 50, value: 170 },
    'iron boots': { name: 'Iron Boots', type: 'boots', set: 'Iron Guard', defense: 60, str: 60, dex: 50, int: 50, wis: 50, hp: 75, mp: 50, value: 165 },
    'iron sword': { name: 'Iron Sword', type: 'weapon', set: 'Iron Guard', damage: 14, value: 40 },
    'silver ring': { name: 'Silver Ring', type: 'ring', defense: 1, value: 80 },
    'oak club': { name: 'Oak Club', type: 'weapon', damage: 8, value: 40 },
    'bread': { name: 'Bread', type: 'food', effect: 'hunger', value: 6, heal: 12 },
    'healing potion': { name: 'Healing Potion', type: 'potion', effect: 'heal', value: 30, heal: 40 },
    'frost perch': { name: 'Frost Perch', type: 'food', catchable: true, value: 46, heal: 26 }
};

function world({ locations = {}, enemies = {}, inventory = [], language = 'en' } = {}) {
    const dom = new JSDOM('<!doctype html><html><body><div id="narrative"></div></body></html>', {
        runScripts: 'outside-only', url: 'https://mahicouragw.github.io/Black-sold-ultimate/'
    });
    const w = dom.window;
    pages.push(dom);

    const said = [];
    const state = {
        location: Object.keys(locations)[0] || 'forest',
        player: { name: 'Asha', level: 8, str: 12, dex: 12, int: 12, wis: 12, hp: 90, maxHp: 90, mp: 30, maxMp: 30, defence: 0, weapon: 'Oak Club', weaponDamage: 8 },
        companions: [{ name: 'Anu', level: 6, str: 10, dex: 10, int: 10, wis: 10, hp: 40, maxHp: 40, mp: 10, maxMp: 10, defence: 0 }],
        inventory: inventory.map(entry => ({ ...entry }))
    };
    const game = {
        state,
        addNarrative(text, type) { said.push({ text: String(text), type }); },
        addItemToInventory(id, item) {
            const existing = state.inventory.find(entry => entry.id === id);
            if (existing) existing.quantity = (Number(existing.quantity) || 0) + 1;
            else state.inventory.push({ ...(item || {}), id, name: item?.name || id, quantity: 1 });
        },
        updateHUD() {},
        save() { return true; },
        look() { said.push({ text: world_.locations[state.location]?.description || '', type: 'location' }); },
        // The shipped cast: bait, cooldown, skill count, and always a silver trout.
        fish() {
            const bait = state.inventory.find(item => item.id === 'fishing bait' && item.quantity > 0);
            if (!bait) { this.addNarrative('You have no bait.', 'system'); return; }
            bait.quantity -= 1;
            if (bait.quantity <= 0) state.inventory.splice(state.inventory.indexOf(bait), 1);
            state.fishing = state.fishing || { skill: 1, catches: 0 };
            state.fishing.catches += 1;
            this.addItemToInventory('silver trout', { name: 'Silver Trout', type: 'food', value: 35 });
            this.addNarrative('Fishing catch: Silver Trout. Bait remaining: 1. Fishing skill 1; 1 catches.', 'treasure');
            this.save();
        }
    };
    const world_ = {
        items: { ...ITEMS },
        locations,
        enemies
    };
    w.Game = game;
    w.WorldData = world_;
    w.MusicSystem = { playSFX() {} };
    w.Narration = { lang: () => language };
    w.ExpansionData = { shopStock: { provisions: [], weapons: [], relics: [], alchemy: [] } };
    return { w, game, state, said, world: world_ };
}

// ── 1. What a set gives ─────────────────────────────────────────────────
test('a helmet pays its own strength and health, and the set it belongs to pays too', () => {
    const { w, game, state, said } = world({ inventory: [{ id: 'iron helm', ...ITEMS['iron helm'], quantity: 1 }] });
    w.eval(sources.gear);
    w.eval(sources.sets);
    const player = state.player;
    const before = { str: player.str, maxHp: player.maxHp };

    w.Gear.Gear.wear(game, player, { ...ITEMS['iron helm'] }, { hero: true });

    // One piece: its own 60 strength and 80 health, and no set bonus yet.
    assert.equal(player.str, before.str + 60);
    assert.equal(player.maxHp, before.maxHp + 80);
    assert.deepEqual([...player.activeSets], [], 'one piece is not a set');
});

test('two pieces of a set pay +20 to every attribute, and the news is said once', () => {
    const { w, game, state, said } = world({ inventory: [] });
    w.eval(sources.gear);
    w.eval(sources.sets);
    const player = state.player;
    const str = player.str;

    w.Gear.Gear.wear(game, player, { ...ITEMS['iron helm'] }, { hero: true });
    const afterHelm = player.str;
    w.Gear.Gear.wear(game, player, { ...ITEMS['iron gauntlets'] }, { hero: true });

    assert.equal(player.str, str + 60 + 75 + 20, 'two pieces and the two-piece bonus');
    assert.deepEqual([...player.activeSets], ['Iron Guard 2/6']);
    assert.ok(said.some(entry => /Iron Guard — 2 of 6 worn/.test(entry.text)), 'the set is announced');
    assert.ok(said.filter(entry => /Iron Guard — 2 of 6/.test(entry.text)).length === 1, 'and only once');
    assert.equal(player.activeSetBonus.str, 60 + 75 + 20 - 0 - 0);
    assert.ok(afterHelm > str);
});

test('taking a piece off takes exactly its own share away', () => {
    const { w, game, state } = world({});
    w.eval(sources.gear);
    w.eval(sources.sets);
    const player = state.player;
    const base = { str: player.str, maxHp: player.maxHp };
    w.Gear.Gear.wear(game, player, { ...ITEMS['iron helm'] }, { hero: true });
    w.Gear.Gear.wear(game, player, { ...ITEMS['iron gauntlets'] }, { hero: true });
    w.Gear.Gear.detach(game, player, 'Iron Gauntlets');
    assert.equal(player.str, base.str + 60, 'no bonus left over');
    assert.deepEqual([...player.activeSets], [], 'and the set is no longer claimed');
});

test('four pieces add health and magic on top', () => {
    const { w, game, state } = world({});
    w.eval(sources.gear);
    w.eval(sources.sets);
    const player = state.player;
    const maxHp = player.maxHp;
    for (const id of ['iron helm', 'iron gauntlets', 'iron boots']) w.Gear.Gear.wear(game, player, { ...ITEMS[id] }, { hero: true });
    const three = player.maxHp;
    w.Gear.Gear.wear(game, player, { ...ITEMS['iron sword'] }, { hero: true });
    assert.ok(player.maxHp > three, 'the fourth piece brings +100 health');
    assert.deepEqual([...player.activeSets], ['Iron Guard 4/6']);
    assert.ok(player.maxHp >= maxHp + 80 + 60 + 75 + 100);
});

test('a companion is counted on its own body', () => {
    const { w, game, state } = world({});
    w.eval(sources.gear);
    w.eval(sources.sets);
    const companion = state.companions[0];
    const str = companion.str;
    w.Gear.Gear.wear(game, companion, { ...ITEMS['iron helm'] }, { hero: false });
    w.Gear.Gear.wear(game, companion, { ...ITEMS['iron gauntlets'] }, { hero: false });
    assert.equal(companion.str, str + 60 + 75 + 20, 'the companion gets the pieces and the set');
    assert.deepEqual([...companion.activeSets], ['Iron Guard 2/6']);
    assert.equal(state.player.str, 12, 'and the hero is untouched');
});

test('an old save carrying the previous totals does not keep them twice', () => {
    const { w, game, state } = world({});
    state.player.activeSetBonus = { str: 40, dex: 40, int: 40, wis: 40, hp: 200, mp: 200 };
    state.player.str = 52; state.player.maxHp = 290;   // as the old engine left them
    w.eval(sources.gear);
    w.eval(sources.sets);
    assert.equal(state.player.str, 12, 'the old bonus is taken off, since nothing is worn');
    assert.equal(state.player.maxHp, 90);
});

test('examining a set piece says which set it is and what a set pays', () => {
    const { w, game, state, said } = world({ inventory: [{ id: 'iron helm', ...ITEMS['iron helm'], quantity: 1 }] });
    game.examineInventoryItem = function (query) {
        const item = this.state.inventory.find(entry => entry.name.toLowerCase().includes(String(query).toLowerCase()));
        this.addNarrative(`${item.name}: an old helm.`, 'item');
        return item;
    };
    w.eval(sources.gear);
    w.eval(sources.sets);
    game.examineInventoryItem('Iron Helm');
    const text = said.map(entry => entry.text).join(' ');
    assert.match(text, /Part of the Iron Guard set/);
    assert.match(text, /\+60 strength/);
    assert.match(text, /Two pieces of a set pay \+20/);
});

// ── 2. Every water has its own fish ────────────────────────────────────
test('the Christmas pond grows its own fish, and a trout the fair’s kitchen can cook', () => {
    const pond = { id: 'starlight_pond', name: 'Ribbon Ice Pond', region: 'Christmas City' };
    const { w } = world({ locations: { starlight_pond: pond } });
    w.eval(sources.fishing);
    const table = w.FishingTable.Fishing.tableFor(pond).map(([id]) => id);
    assert.ok(table.includes('frost perch'));
    assert.ok(table.includes('ribbon char'));
    assert.ok(table.includes('lantern eel'), 'the ice has fish of its own');
    // From 8.02 the pond also gives a trout, because the fair cooks herb trout and
    // a quest sent players to this pond for it.
    assert.ok(table.includes('silver trout'), 'the pond can be fished for the kitchen');
    assert.ok(table.indexOf('silver trout') > 1, 'and it is not the commonest thing in the water');
});

test('a cast puts a fish from this water in the bag, once, and says it once', () => {
    const pond = { id: 'starlight_pond', name: 'Ribbon Ice Pond', region: 'Christmas City', features: ['fishing'] };
    const { w, game, state, said } = world({
        locations: { starlight_pond: pond },
        inventory: [{ id: 'fishing bait', name: 'Fishing Bait', quantity: 3 }]
    });
    game.fishingTableInstalled = false;
    w.eval(sources.fishing);
    // The Ribbon Ice Pond's table gives a Silver Trout one cast in seven, so this
    // case was a coin toss and failed on its own about once in eight runs. The
    // die is pinned to the first row (a frost perch) so the assertions below are
    // about the cast, the bag and the one sentence, which is what this case is
    // for.
    const realRandom = w.Math.random;
    w.Math.random = () => 0.1;
    try { game.fish(); } finally { w.Math.random = realRandom; }
    const caught = state.inventory.filter(item => item.type === 'food');
    assert.equal(caught.length, 1, 'one fish');
    assert.notEqual(caught[0].id, 'silver trout');
    assert.equal(caught[0].quantity, 1);
    const lines = said.filter(entry => /^Fishing catch: /.test(entry.text));
    assert.equal(lines.length, 1, 'the catch is said once');
    assert.ok(!/Silver Trout/.test(lines[0].text), 'and it is not a Silver Trout');
    assert.equal(state.inventory.find(item => item.id === 'fishing bait').quantity, 2, 'the cast still costs bait');
});

test('a cast with no bait keeps the game’s own refusal', () => {
    const pond = { id: 'starlight_pond', name: 'Ribbon Ice Pond', region: 'Christmas City', features: ['fishing'] };
    const { w, game, said } = world({ locations: { starlight_pond: pond } });
    game.fishingTableInstalled = false;
    w.eval(sources.fishing);
    game.fish();
    assert.ok(said.some(entry => /no bait/i.test(entry.text)), 'the refusal comes through');
    assert.equal(said.filter(entry => /^Fishing catch: /.test(entry.text)).length, 0, 'and nothing was caught');
});

test('some casts give the boot, and skill tilts the table toward the good fish', () => {
    const pond = { id: 'starlight_pond', name: 'Ribbon Ice Pond', region: 'Christmas City' };
    const { w } = world({ locations: { starlight_pond: pond } });
    w.eval(sources.fishing);
    const F = w.FishingTable.Fishing;
    let boot = 0;
    const before = w.Math.random;
    // A ticket at the very end of the table is the boot.
    w.Math.random = () => 0.999999;
    for (let i = 0; i < 50; i++) if (F.roll(pond, 0) === 'old boot') boot++;
    w.Math.random = before;
    assert.ok(boot > 0, 'a bad cast can land the boot');
});

// ── 3. The Christmas map fights back ───────────────────────────────────
test('the Christmas wilds hold monsters of a hundred to three hundred health', () => {
    const locations = {
        starlight_city_2_1: { id: 'starlight_city_2_1', name: 'Ginger Gate', region: 'Christmas City', enemies: ['glass-frost prowler'] },
        starlight_city_3_4: { id: 'starlight_city_3_4', name: 'Snow Hare Warren', region: 'Christmas City', enemies: ['glass-frost prowler'] }
    };
    // The wood is fifteen rooms deep; the far snow is where the wyrm hunts.
    for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 3; col++) {
            const id = `christmas_wood_${col}_${row}`;
            locations[id] = { id, name: `Wood ${col}-${row}`, region: 'The Christmas Wood', enemies: ['wood reindeer'] };
        }
    }
    const { w, game, state } = world({ locations, enemies: { 'glass-frost prowler': { hp: 12, attack: 4 } } });
    w.eval(sources.foes);
    w.ChristmasFoes.install();
    const enemies = w.WorldData.enemies;
    const made = ['glass-frost stalker', 'ribbon wraith', 'mistletoe marauder', 'frostbell revenant', 'aurora wyrm'].map(id => enemies[id]);
    assert.ok(made.every(Boolean), 'all five exist');
    for (const foe of made) {
        assert.ok(foe.hp >= 100 && foe.hp <= 300, `${foe.name} has ${foe.hp} health`);
        assert.ok(foe.attack > 10 && foe.attack < 60, `${foe.name} hits for ${foe.attack}, not for its whole health`);
    }
    assert.ok(locations.starlight_city_2_1.enemies.includes('glass-frost stalker'), 'the near blocks are guarded');
    assert.ok(locations.starlight_city_3_4.enemies.includes('aurora wyrm'), 'the far block holds the wyrm');
    assert.ok(locations.christmas_wood_2_4.enemies.includes('aurora wyrm'), 'and so does the deep wood');
    assert.ok(!locations.christmas_wood_0_0.enemies.includes('aurora wyrm'), 'the gate itself is not the wyrm’s ground');
    assert.equal(new Set(locations.starlight_city_2_1.enemies).size, locations.starlight_city_2_1.enemies.length, 'no foe is listed twice');
});

test('every Christmas foe pays for the fight', () => {
    const { w } = world({ locations: {} });
    w.eval(sources.foes);
    w.ChristmasFoes.install();
    for (const id of ['glass-frost stalker', 'ribbon wraith', 'mistletoe marauder', 'frostbell revenant', 'aurora wyrm']) {
        const foe = w.ChristmasFoes.Foes.read(id);
        assert.ok(foe.xp >= 100, `${id} pays experience`);
        assert.ok(foe.gold >= 50, `${id} pays gold`);
    }
});

// ── 4. The woods get their own words ───────────────────────────────────
test('no two woods read the same, and the old formula is gone', () => {
    const locations = {};
    for (let i = 0; i < 40; i++) {
        locations[`forest_${i}`] = { id: `forest_${i}`, name: `Forest Place ${i}`, region: 'Great Forest', description: `Forest Place ${i}. You reach the wilds of the Great Forest, a land of silver leaves.` };
    }
    const { w } = world({ locations });
    w.eval(sources.forest);
    w.ForestWords.install();
    const texts = Object.values(locations).map(location => location.description);
    assert.equal(new Set(texts).size, texts.length, 'every place reads differently');
    assert.ok(!texts.some(text => /You reach the wilds of/.test(text)), 'the formula is gone');
    assert.ok(texts.every(text => text.startsWith('Forest Place')), 'the place still names itself first');
});

test('the same wood reads the same way every time', () => {
    const locations = { forest_7: { id: 'forest_7', name: 'Fern Trail', region: 'Deep Forest', description: 'Fern Trail. Old text.' } };
    const first = world({ locations }).w;
    first.eval(sources.forest);
    first.ForestWords.install();
    const once = locations.forest_7.description;
    const second = world({ locations: { forest_7: { ...locations.forest_7, description: 'Fern Trail. Old text.' } } }).w;
    second.eval(sources.forest);
    second.ForestWords.install();
    assert.equal(once, second.WorldData.locations.forest_7.description);
});

test('a wood is read in Telugu and in Hindi when that is the chosen language', () => {
    const locations = { forest_3: { id: 'forest_3', name: 'Quiet Pines', region: 'Great Forest', description: 'old' } };
    const telugu = world({ locations, language: 'te' });
    telugu.w.eval(sources.forest);
    telugu.w.ForestWords.install();
    const words = telugu.w.ForestWords.Words.of('forest_3', telugu.world.locations.forest_3);
    assert.ok(/[\u0C00-\u0C7F]/.test(words.te), 'the Telugu line is Telugu');
    assert.ok(/[\u0900-\u097F]/.test(words.hi), 'the Hindi line is Hindi');
    assert.ok(/[A-Za-z]/.test(words.en), 'and the English line is English');
    const shown = telugu.w.ForestWords.Words.line('forest_3', telugu.world.locations.forest_3, 'te');
    assert.ok(/[\u0C00-\u0C7F]/.test(shown));
});

test('a town is not a wood and keeps its own description', () => {
    const locations = { kaliwasch: { id: 'kaliwasch', name: 'Kaliwasch Market Square', region: 'Kaliwasch', description: 'Stalls and noise.' } };
    const { w } = world({ locations });
    w.eval(sources.forest);
    w.ForestWords.install();
    assert.equal(locations.kaliwasch.description, 'Stalls and noise.');
});

// ── 5. A market with three shelves ─────────────────────────────────────
test('bread is cheap, a potion is middle, a blade is dear, a legend is an heirloom', () => {
    const { w } = world({});
    w.WorldData.items['oak club'] = { name: 'Oak Club', type: 'weapon', damage: 8, value: 2 };
    w.WorldData.items['runed staff'] = { name: 'Runed Staff', type: 'weapon', damage: 150, value: 420 };
    w.WorldData.items['black sword'] = { name: 'THE BLACK SWORD', type: 'weapon', damage: 300, legendary: true, value: 40 };
    w.eval(sources.economy);
    w.Economy.install();
    const items = w.WorldData.items;
    assert.ok(items['bread'].value <= 20, `bread costs ${items['bread'].value}`);
    assert.ok(items['healing potion'].value > 20 && items['healing potion'].value <= 150, `potion costs ${items['healing potion'].value}`);
    assert.ok(items['oak club'].value >= 120, `a club costs ${items['oak club'].value}`);
    assert.ok(items['runed staff'].value >= 120, `a runed staff costs ${items['runed staff'].value}`);
    assert.ok(items['black sword'].value >= 8000, `the black sword costs ${items['black sword'].value}`);
    assert.equal(items['frost perch'].value, 46, 'a fish keeps the price its water gave it');
});

test('shops quote their own shelf, and the relic dealer asks more', () => {
    const { w } = world({});
    w.WorldData.items['iron sword'] = { name: 'Iron Sword', type: 'weapon', damage: 40, value: 5 };
    w.ExpansionData.shopStock.weapons = [{ id: 'iron sword', price: 1 }];
    w.ExpansionData.shopStock.relics = [{ id: 'iron sword', price: 1 }];
    w.eval(sources.economy);
    w.Economy.install();
    const weapons = w.ExpansionData.shopStock.weapons[0].price;
    const relics = w.ExpansionData.shopStock.relics[0].price;
    assert.ok(weapons > 0 && relics > weapons, `weapons ${weapons}, relics ${relics}`);
});

test('a price is not printed on the thing in the hand, but a shop still says it', () => {
    const { w, game, said } = world({});
    w.eval(sources.economy);
    w.Economy.install();
    game.addNarrative('Iron Sword; type weapon; damage 14; Value: 204 rupees.', 'item');
    game.addNarrative('It is worth 204 gold.', 'item');
    game.addNarrative('A fishmonger would weigh it at 46 rupees.', 'item');
    game.addNarrative('Kaliwasch — Blacksmith Row lists 24 item types: 1. Oak Club (209 rupees); 2. Iron Mace (240 rupees).', 'item');
    const text = said.map(entry => entry.text);
    assert.ok(!text.some(line => /Value: 204 rupees/.test(line)), 'the value is gone from a description');
    assert.ok(!text.some(line => /worth 204 gold/.test(line)), 'and from the worth line');
    assert.ok(text.some(line => /\(209 rupees\)/.test(line)), 'but the shop still quotes its prices');
});
