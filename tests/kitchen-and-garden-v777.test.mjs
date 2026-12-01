/**
 * 7.77.0 — a kitchen that wants a basket, and a garden that grows one.
 *
 * Cooking used to take a single food item. Every dish now needs two or more
 * ingredients, and the garden behind the market grows three of them.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

const narrative = w => w.document.getElementById('narrative').textContent;
const since = (w, mark) => narrative(w).slice(String(mark).length);

async function ready(t, { gold = 300, at = 'kaliwasch' } = {}) {
    const runtime = await createRuntime();
    const w = runtime.window;
    t.after(() => runtime.dom.window.close());
    await wait(0);
    const G = w.Game;
    G.state.player = {
        name: 'Kitchen Tester', hp: 100, maxHp: 100, mp: 40, maxMp: 40, gold, diamonds: 10,
        level: 3, xp: 0, str: 10, dex: 10, int: 10, wis: 10, defense: 2,
        inventory: [], spells: [], weapon: 'rusty sword', weaponDamage: 8
    };
    G.state.skills = { cooking: { level: 2, xp: 0, xpToNext: 40 }, fishing: { level: 1, xp: 0, xpToNext: 40 } };
    G.state.companions = []; G.state.quests = []; G.state.location = at;
    G.state.farm = { plots: [null, null, null, null] };
    G.save = () => true; G.updateHUD = () => {};
    w.MusicSystem.playSFX = () => {};
    // The pan is allowed to catch; the tests should decide when it does.
    w.Math.random = () => 0.05;
    return { w, G };
}

const give = (G, id, name, qty = 1, type = 'food') => {
    const existing = G.state.inventory.find(item => item.id === id);
    if (existing) { existing.quantity += qty; return; }
    G.state.inventory.push({ id, name, type, quantity: qty, value: 10, effect: 'heal', power: 10 });
};

/* ───────────────────────────────── the kitchen ───────────────────────────────── */

test('every dish asks for more than one thing', async t => {
    const { w } = await ready(t);
    assert.ok(w.Kitchen.recipes.length >= 6);
    for (const recipe of w.Kitchen.recipes) {
        assert.ok(recipe.needs.length >= 2, `${recipe.name} wants a basket, not one item`);
        const sum = recipe.needs.reduce((total, [, qty]) => total + qty, 0);
        assert.ok(sum >= 3, `${recipe.name} takes three things or more in total`);
    }
});

test('the book reads the bag against every recipe', async t => {
    const { w, G } = await ready(t);
    G.processCommand('cook');
    const text = narrative(w);
    assert.match(text, /Herb Trout — needs 1 Silver Trout/);
    assert.match(text, /missing Silver Trout, Mountain Flower, Swamp Herb/);
    assert.match(text, /Chocolate Pot/);
});

test('a dish with one ingredient missing uses nothing at all', async t => {
    const { w, G } = await ready(t);
    give(G, 'silver trout', 'Silver Trout');
    give(G, 'mountain flower', 'Mountain Flower');
    const mark = narrative(w);
    G.processCommand('cook herb trout');
    const text = since(w, mark);
    assert.match(text, /Herb Trout needs/);
    assert.match(text, /missing Swamp Herb/);
    assert.match(text, /Nothing was used/);
    assert.equal(G.state.inventory.length, 2, 'the trout is still in the bag');
});

test('a full basket becomes a dish and empties the basket', async t => {
    const { w, G } = await ready(t);
    give(G, 'silver trout', 'Silver Trout');
    give(G, 'mountain flower', 'Mountain Flower');
    give(G, 'swamp herb', 'Swamp Herb');
    const mark = narrative(w);
    G.processCommand('cook herb trout');
    const text = since(w, mark);
    assert.match(text, /clay|embers/i, 'the cooking itself is narrated');
    const dish = G.state.inventory.find(item => item.id === 'cooked herb trout');
    assert.ok(dish, 'the dish is in the bag');
    assert.equal(dish.name, 'Cooked Herb Trout');
    assert.equal(G.state.inventory.some(item => item.id === 'silver trout'), false, 'the trout was used');
    assert.equal(G.state.inventory.some(item => item.id === 'swamp herb'), false, 'the herb was used');
    assert.equal(w.WorldData.items['cooked herb trout'].power, 55, 'and it is real food');
});

test('two of a thing means two of a thing', async t => {
    const { w, G } = await ready(t);
    give(G, 'winter apples', 'Winter Apples', 1);
    give(G, 'honey jar', 'Honey Jar');
    give(G, 'mountain flower', 'Mountain Flower');
    G.processCommand('cook mulled cider');
    assert.match(narrative(w), /needs 2 Winter Apples/);
    assert.equal(G.state.inventory.find(item => item.id === 'winter apples').quantity, 1, 'left alone');
    give(G, 'winter apples', 'Winter Apples', 1);
    G.processCommand('cook mulled cider');
    assert.ok(G.state.inventory.some(item => item.id === 'mulled cider'), 'and with two it cooks');
});

test('a dish multiplies when the pan is full', async t => {
    const { w, G } = await ready(t);
    give(G, 'flour sack', 'Flour Sack');
    give(G, 'ginger root', 'Ginger Root');
    give(G, 'honey jar', 'Honey Jar');
    const mark = narrative(w);
    G.processCommand('cook gingerbread');
    const text = since(w, mark);
    assert.match(text, /Gingerbread Man ×2/);
    const bread = G.state.inventory.find(item => item.id === 'gingerbread');
    assert.equal(bread.quantity, 2);
});

test('a pan that catches loses the basket and says so', async t => {
    const { w, G } = await ready(t);
    w.Math.random = () => 0.99;
    give(G, 'flour sack', 'Flour Sack');
    give(G, 'ginger root', 'Ginger Root');
    give(G, 'honey jar', 'Honey Jar');
    const mark = narrative(w);
    G.processCommand('cook gingerbread');
    const text = since(w, mark);
    assert.match(text, /nothing to save/);
    assert.equal(G.state.inventory.some(item => item.id === 'gingerbread'), false);
    assert.equal(G.state.inventory.length, 0, 'the basket really is gone');
});

test('a loose ingredient names the dishes that use it', async t => {
    const { w, G } = await ready(t);
    give(G, 'honey jar', 'Honey Jar');
    G.processCommand('cook honey jar');
    assert.match(narrative(w), /Honey Jar goes into Honey Cakes or Gingerbread/);
});

/* ───────────────────────────────── the garden ───────────────────────────────── */

test('the garden has four beds and a seed tray with prices', async t => {
    const { w, G } = await ready(t);
    G.processCommand('farm');
    const text = narrative(w);
    assert.match(text, /four beds/);
    assert.match(text, /Bed 1: bare/);
    G.processCommand('seeds');
    assert.match(narrative(w), /Wheat Seed 5 rupees/);
    assert.match(narrative(w), /Bean Seed 4 rupees/);
    assert.equal(w.Farm.plots, 4);
});

test('seed is bought with rupees and pressed into a bed', async t => {
    const { w, G } = await ready(t, { gold: 50 });
    assert.equal(G.buySeed('wheat'), true);
    assert.equal(G.state.player.gold, 45);
    assert.ok(G.state.inventory.some(item => item.id === 'wheat seed'));
    assert.equal(G.plantSeed('wheat'), true);
    assert.equal(G.state.inventory.some(item => item.id === 'wheat seed'), false, 'the seed went into the soil');
    assert.equal(G.state.farm.plots[0].seed, 'wheat');
    assert.match(narrative(w), /turn bed 1 over with the spade/);
});

test('a bed left alone ripens in real time, and watering brings it on', async t => {
    const { w, G } = await ready(t);
    G.buySeed('herb'); G.plantSeed('herb');
    const plot = G.state.farm.plots[0];
    const firstReady = w.Farm.ripeAt(plot);
    assert.ok(firstReady > Date.now(), 'nothing is ripe the moment it is planted');
    assert.equal(w.Farm.ripe(plot), false);
    G.processCommand('water');
    assert.ok(w.Farm.ripeAt(G.state.farm.plots[0]) < firstReady, 'watered beds come on sooner');
    assert.equal(G.state.farm.plots[0].watered, true);
    // Time passes because the clock says so, not because a timer ran.
    G.state.farm.plots[0].plantedAt -= w.Farm.growMs + 1000;
    assert.equal(w.Farm.ripe(G.state.farm.plots[0]), true);
    G.processCommand('farm');
    assert.match(narrative(w), /ready to pick/);
});

test('harvesting fills the bag with the crop and empties the bed', async t => {
    const { w, G } = await ready(t);
    G.buySeed('wheat'); G.plantSeed('wheat');
    G.state.farm.plots[0].plantedAt -= w.Farm.growMs + 1000;
    assert.equal(G.harvestGarden(), true);
    const sacks = G.state.inventory.find(item => item.id === 'flour sack');
    assert.ok(sacks && sacks.quantity >= 2, 'two or three sacks');
    assert.equal(G.state.farm.plots[0], null, 'the bed is bare again');
    // Nothing ripe: nothing happens, and nothing is lost.
    assert.equal(G.harvestGarden(), false);
    assert.match(narrative(w), /Nothing is ready/);
});

test('the garden is a place, not a menu', async t => {
    const { w, G } = await ready(t, { at: 'forest' });
    assert.equal(G.buySeed('wheat'), false);
    assert.match(narrative(w), /Seed is sold at the market/);
    assert.equal(G.plantSeed('wheat'), false);
    assert.match(narrative(w), /garden is behind Kaliwasch Market Square/);
});

test('the garden travels with the hero in the save', async t => {
    const { w, G } = await ready(t);
    G.buySeed('bean'); G.plantSeed('bean');
    const saved = G.getSaveData();
    assert.equal(saved.farm.plots[0].seed, 'bean');
    assert.ok(saved.farm.plots[0].plantedAt > 0);
    assert.equal(w.Farm.describe(G).includes('Bean'), true);
});

/* ───────────────────────── cabbage and kettle, together ───────────────────────── */

test('the garden feeds the kitchen: grow it, cook it, eat it', async t => {
    const { w, G } = await ready(t);
    G.buySeed('wheat'); G.plantSeed('wheat');
    G.state.farm.plots[0].plantedAt -= w.Farm.growMs + 1000;
    G.harvestGarden();
    give(G, 'honey jar', 'Honey Jar');
    give(G, 'moon berry', 'Moon Berry');
    assert.ok(G.state.inventory.some(item => item.id === 'flour sack'), 'the garden gave flour');
    G.processCommand('cook honey cakes');
    const cakes = G.state.inventory.find(item => item.id === 'honey cake');
    assert.ok(cakes, 'the kitchen turned it into cakes');
    assert.equal(cakes.quantity, 2);
});

test('the seed tray sits on the market counter like any other goods', async t => {
    const { w, G } = await ready(t, { at: 'kaliwasch_market_hall' });
    const stock = w.ExpansionData.shopStock.provisions;
    const wheat = stock.find(row => row.id === 'wheat seed');
    assert.ok(wheat, 'wheat seed is stocked');
    assert.equal(wheat.price, 5);
    G.save = () => true; G.showShop = () => {}; G.updateHUD = () => {};
    w.Game.buyShopQuantity('wheat seed');
    assert.equal(G.state.player.gold, 295, 'bought at the counter price');
    assert.equal(G.state.inventory.find(item => item.id === 'wheat seed').quantity, 1);
});

test('the garden path is a second place to dig', async t => {
    const { G } = await ready(t, { at: 'kaliwasch_district_19' });
    G.buySeed('bean');
    assert.equal(G.state.inventory.some(item => item.id === 'bean seed'), false, 'seed is bought at the market, not on the path');
    G.state.inventory.push({ id: 'bean seed', name: 'Bean Seed', type: 'seed', quantity: 1 });
    assert.equal(G.plantSeed('bean'), true);
    assert.equal(G.state.farm.plots[0].seed, 'bean');
});

test('the garden has its own buttons where it is', async t => {
    const { w, G } = await ready(t);
    G.updateContextActions?.();
    let html = w.document.getElementById('context-actions').innerHTML;
    assert.match(html, /Garden/);
    assert.match(html, /Harvest/);
    assert.match(html, /Seed tray/);
    // A forest that really exists in this build: a made-up id would leave the
    // previous room's buttons on screen and prove nothing.
    const forest = Object.keys(w.WorldData.locations).find(id => /forest/.test(id) && w.WorldData.locations[id]?.exits);
    assert.ok(forest, 'the world has a forest to walk into');
    G.state.location = forest;
    G.updateContextActions?.();
    html = w.document.getElementById('context-actions').innerHTML;
    assert.doesNotMatch(html, />Garden</, 'no garden buttons in the forest');
});
