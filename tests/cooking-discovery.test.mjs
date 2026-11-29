/**
 * Cooking, seen from the player's side: the book, the chooser, the pan.
 *
 * Since 7.77.0 a dish takes a basket. These tests keep the old promises — that
 * reading the book costs nothing, that the chooser spends only what it says it
 * spends, that ingredients are counted across stacks — under the new rule that
 * one dish is two or more things.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

async function boot(t) {
    const { window, dom } = await createRuntime();
    t.after(() => dom.window.close());
    const G = window.Game;
    for (let i = 0; !G.inspectCooking && i < 20; i += 1) await wait(15);
    G.state.player = { hp: 60, maxHp: 100, mp: 10, maxMp: 10, gold: 0, str: 10, satiety: 100 };
    G.state.skills = { cooking: { level: 2, xp: 0, xpToNext: 40 } };
    return { window, G };
}

const food = (id, name, quantity = 1) => ({ id, name, type: 'food', quantity, value: 10, effect: 'heal', power: 10 });

test('the book reads the bag and rolls nothing, spends nothing, saves nothing', async t => {
    const { window, G } = await boot(t);
    const lines = [];
    G.addNarrative = text => lines.push(text);
    G.state.inventory = [{ name: 'knife', type: 'weapon', quantity: 1 }, { name: 'old trout', type: 'food', quantity: 0 }];
    G.processCommand('cook');
    assert.match(lines.at(-1), /nothing that will sit in a pan|needs/i, 'an empty bag is said plainly');

    G.state.inventory.push(food('silver trout', 'Silver Trout', 1), food('mountain flower', 'Mountain Flower', 1));
    const before = JSON.stringify([G.state.inventory, G.state.skills]);
    G.save = () => assert.fail('reading the book must not save');
    window.Math.random = () => assert.fail('reading the book must not roll');
    window.document.querySelector('button[data-cmd="cooking recipes"]').click();
    assert.match(lines.at(-1), /Herb Trout — needs 1 Silver Trout/);
    assert.match(lines.at(-1), /missing [^.]*Swamp Herb/, 'and says what the basket still wants');
    assert.match(lines.at(-1), /Honey Cakes — needs/, 'the whole book is read, not just the nearest dish');
    assert.equal(JSON.stringify([G.state.inventory, G.state.skills]), before, 'nothing left the bag');
});

test('the chooser lists dishes and cooks the one chosen, spending only that basket', async t => {
    const { window, G } = await boot(t);
    const d = window.document;
    let saves = 0;
    G.save = () => { saves += 1; };
    G.state.inventory = [
        food('silver trout', 'Silver Trout', 2), food('mountain flower', 'Mountain Flower', 2),
        food('swamp herb', 'Swamp Herb', 1), food('flour sack', 'Flour Sack', 1),
        food('honey jar', 'Honey Jar', 1), food('moon berry', 'Moon Berry', 1)
    ];
    G.processCommand('cook');
    const select = d.getElementById('cooking-ingredient');
    const labels = [...select.options].map(option => option.textContent);
    assert.ok(labels.some(label => /^Herb Trout — ready/.test(label)), 'a dish you can make says so');
    assert.ok(labels.some(label => /^Chocolate Pot — missing/.test(label)), 'and one you cannot says how far off it is');
    assert.equal(select.selectedOptions[0].textContent.startsWith('Herb Trout'), true, 'the first dish is offered first');

    window.Math.random = () => 0;
    d.getElementById('cook-selected').click();
    assert.equal(saves, 1);
    assert.equal(G.state.inventory.find(item => item.id === 'silver trout').quantity, 1, 'one trout used');
    assert.equal(G.state.inventory.find(item => item.id === 'swamp herb'), undefined, 'the last herb used');
    assert.equal(G.state.inventory.find(item => item.id === 'honey jar').quantity, 1, 'the honey was not touched');
    assert.ok(G.state.inventory.some(item => item.name === 'Cooked Herb Trout'));

    // A dish whose basket is gone must not quietly cook something else.
    select.value = 'herb_trout';
    d.getElementById('cook-selected').click();
    assert.equal(saves, 1, 'a failed basket does not save');
    assert.match(d.getElementById('narrative').textContent, /missing 2|missing Swamp Herb/);
});

test('ingredients are counted across stacks before a dish is allowed', async t => {
    const { window, G } = await boot(t);
    const lines = [];
    G.addNarrative = text => lines.push(text);
    G.save = () => {};
    G.state.inventory = [
        food('winter apples', 'Winter Apples', 1), food('winter apples', 'Winter Apples', 1),
        food('honey jar', 'Honey Jar', 1), food('mountain flower', 'Mountain Flower', 1)
    ];
    window.Math.random = () => 0;
    G.processCommand('cook mulled cider');
    assert.match(lines.at(-1), /goes into your bag|comes off the heat/);
    const cup = G.state.inventory.find(item => item.id === 'mulled cider');
    assert.ok(cup, 'two apples in two stacks are still two apples');
    assert.equal(G.state.inventory.some(item => item.id === 'winter apples'), false);
    assert.equal(G.state.skills.cooking.xp > 0, true, 'the kitchen learned something');
});

test('an ingredient on its own points at the dishes that want it', async t => {
    const { G } = await boot(t);
    const lines = [];
    G.addNarrative = text => lines.push(text);
    G.state.inventory = [food('honey jar', 'Honey Jar', 3)];
    G.processCommand('cook honey jar');
    assert.match(lines.at(-1), /Honey Cakes/);
    assert.match(lines.at(-1), /Gingerbread/);
    assert.equal(G.state.inventory[0].quantity, 3, 'and nothing was spent finding out');
});
