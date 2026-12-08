/**
 * Fishing, then the kitchen, using nothing but the buttons on the page.
 *
 * Since 7.77.0 a dish is a basket: a fish on its own is an ingredient, not a
 * meal. These tests follow the same path a player does — cast, land it, open
 * the book, choose a dish the bag can pay for — and check that burning the
 * basket costs the basket, and that a cooked meal still restores health once
 * and survives a fresh session.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

const herbKit = () => [
    { id: 'mountain flower', name: 'Mountain Flower', type: 'food', quantity: 1, value: 12, effect: 'heal', power: 8 },
    { id: 'swamp herb', name: 'Swamp Herb', type: 'food', quantity: 1, value: 10, effect: 'heal', power: 6 }
];

for (const burns of [false, true]) {
    test(`a fish is caught on the river and ${burns ? 'burned' : 'cooked'} with its herbs using only gameplay controls`, async t => {
        const { window, dom } = await createRuntime();
        t.after(() => dom.window.close());
        const { Game, document } = window;
        for (let i = 0; !Game.goCooking && i < 20; i += 1) await wait(15);
        Game.bindEvents();
        Game.save = () => {};
        // Silver River water, where the trout the kitchen's first dish wants is the
        // commonest fish on the line.
        Game.state.location = 'silver_river_3';
        Game.state.inventory = [
            { name: 'Bread', type: 'food', quantity: 2 },
            { id: 'fishing rod', quantity: 1 }, { id: 'fishing bait', quantity: 2 }
        ];
        const quantity = name => Game.state.inventory.filter(i => i.name === name).reduce((n, i) => n + i.quantity, 0);
        const clickCommand = cmd => document.querySelector(`button[data-cmd="${cmd}"]`).click();
        window.Math.random = () => 0.05; // First ticket on the river table: Silver Trout.
        clickCommand('cast fishing line');
        assert.equal(quantity('Silver Trout'), 1);
        Game.state.inventory.push(...herbKit());

        clickCommand('cooking recipes');
        const select = document.querySelector('#cooking-ingredient');
        assert.equal(document.querySelector('#cooking-choice').hidden, false);
        assert.match(select.options[0].textContent, /^Herb Trout — ready/, 'the fish and its herbs make one dish, and the book says so');

        window.Math.random = () => (burns ? 0.99 : 0.05);
        document.querySelector('#cook-selected').click();
        assert.equal(quantity('Silver Trout'), 0, 'the fish went into the pan');
        assert.equal(quantity('Mountain Flower'), 0, 'and so did the herb');
        assert.equal(quantity('Swamp Herb'), 0);
        assert.equal(quantity('Cooked Herb Trout'), burns ? 0 : 1);
        assert.equal(quantity('Bread'), 2, 'nothing else in the bag was touched');
        assert.equal(Game.state.inventory.find(i => i.id === 'fishing bait').quantity, 1);
        assert.equal(Game.state.fishing.catches, 1);
        assert.ok(Game.state.skills.cooking.xp > 0, burns ? 'a burn still teaches something' : 'cooking earns its keep');
        assert.match(document.getElementById('narrative').textContent, burns ? /nothing to save/ : /goes into your bag/);
    });
}

for (const [start, restored] of [[30, 55], [94, 6], [100, 0]]) {
    test(`a cooked trout at ${start} HP restores ${restored} once, even with a full stomach`, async t => {
        const { window, dom } = await createRuntime();
        t.after(() => dom.window.close());
        const { Game, document } = window;
        for (let i = 0; !Game.goCooking && i < 20; i += 1) await wait(15);
        Game.bindEvents();
        Game.save = () => {};
        Game.state.player = { hp: start, maxHp: 100, mp: 10, maxMp: 10, satiety: 100, str: 10 };
        Game.state.inventory = [
            { name: 'Bread', type: 'food', quantity: 2 },
            { id: 'cooked herb trout', name: 'Cooked Herb Trout', type: 'food', effect: 'heal', power: 55, value: 48, quantity: 2 }
        ];
        const messages = [];
        Game.emitGameEvent = (text, ...rest) => { messages.push(text); return Promise.resolve(true); };
        document.querySelector('button[data-cmd="inventory"]').click();
        const use = [...document.querySelectorAll('#inv-list button')].find(b => b.textContent === 'Eat Cooked Herb Trout');
        assert.ok(use, 'inventory offers the dish by name');
        use.click(); use.click();
        assert.equal(Game.state.player.hp, Math.min(100, start + 55));
        const left = Game.state.inventory.filter(i => i.id === 'cooked herb trout').reduce((n, i) => n + i.quantity, 0);
        assert.equal(left, restored ? 1 : 2, restored ? 'one dish eaten, the second kept for later' : 'a full hero keeps both');
        assert.equal(Game.state.inventory.some(i => i.name === 'Bread' && i.quantity === 2), true, 'bread untouched');
    });
}

test('a cooked dish survives a fresh local session and a consumed serving stays gone', async t => {
    async function boot(saved = {}) {
        const { window, dom } = await createRuntime();
        t.after(() => dom.window.close());
        for (const [key, value] of Object.entries(saved)) window.localStorage.setItem(key, value);
        window.OnlineSystem.init = () => {};
        window.OnlineSystem.saveGame = async () => false;
        window.OnlineSystem.syncActiveHero = () => {};
        window.Game.init();
        for (let i = 0; !window.Game.goCooking && i < 20; i += 1) await wait(15);
        return window;
    }
    const storage = w => Object.fromEntries(Object.keys(w.localStorage).map(k => [k, w.localStorage.getItem(k)]));
    const name = 'Cooked Herb Trout';

    const first = await boot();
    const G = first.Game;
    G.startNewHero();
    first.document.getElementById('char-name').value = 'River Cook';
    first.document.querySelector('.race-btn[data-race="human"]').classList.add('selected');
    first.document.querySelector('.class-btn[data-class="warrior"]').classList.add('selected');
    assert.notEqual(G.createCharacter(false), false);
    const id = G.state.activeHeroId;
    G.state.player.hp = 20; G.state.player.maxHp = 100;
    G.state.skills.cooking = { level: 2, xp: 0, xpToNext: 40 };
    G.state.inventory = [
        { ...first.WorldData.items['silver trout'], id: 'silver trout', name: 'Silver Trout', quantity: 4 },
        { id: 'mountain flower', name: 'Mountain Flower', type: 'food', quantity: 2, value: 12, effect: 'heal', power: 8 },
        { id: 'swamp herb', name: 'Swamp Herb', type: 'food', quantity: 2, value: 10, effect: 'heal', power: 6 }
    ];
    first.Math.random = () => 0.05;
    G.processCommand('cook herb trout');
    G.processCommand('cook herb trout');

    const second = await boot(storage(first));
    const meal = w => w.Game.state.inventory.find(i => i.name === name);
    const count = w => w.Game.state.inventory.filter(i => i.name === name).reduce((n, i) => n + i.quantity, 0);
    assert.equal(second.Game.state.activeHeroId, id);
    assert.equal(count(second), 2, 'both dishes were saved without anyone saving by hand');
    assert.equal(second.WorldData.items['cooked herb trout'].power, 55, 'the dish knows what it is worth');

    second.document.querySelector('button[data-cmd="inventory"]').click();
    const eat = [...second.document.querySelectorAll('#inv-list button')].find(b => b.textContent === `Eat ${name}`);
    assert.ok(eat);
    eat.click();
    assert.equal(count(second), 1);
    assert.equal(second.Game.state.player.hp, 75);

    const third = await boot(storage(second));
    assert.equal(third.Game.state.activeHeroId, id);
    assert.equal(count(third), 1);
    assert.equal(third.Game.state.player.hp, 75);
});
