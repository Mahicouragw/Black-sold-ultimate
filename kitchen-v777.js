/**
 * 7.77.0 — the kitchen asks for a basket, not an apple.
 *
 * The old cooking system took one food item and gave back “cooked” plus that
 * item’s name. That is not cooking; it is warming something up. Every dish here
 * now has a short list of ingredients — two, three or four things out of the
 * bag — and the bag is asked for all of them before the pan is put on.
 *
 * `cook` on its own reads the recipe book against what the hero is carrying;
 * `cook <dish>` cooks one; `cook <ingredient>` names the dishes that use it.
 * A dish that comes out right is called “Cooked …”, which is also the name the
 * Advent calendar counts when a door asks a hero to cook one dish.
 */
(() => {
    'use strict';
    const w = window, G = w.Game;
    if (!G) return;

    const say = (game, text, type = 'system') => game.addNarrative(text, type);
    const sfx = name => { try { w.MusicSystem?.playSFX?.(name); } catch { /* audio is optional */ } };

    /**
     * Every dish, its basket, and what comes out of the pan. `key` is the item
     * the bag must hold; ingredients are matched on id or on name.
     */
    const RECIPES = [
        {
            id: 'herb_trout', name: 'Herb Trout', skill: 1,
            needs: [['silver trout', 1], ['mountain flower', 1], ['swamp herb', 1]],
            makes: { id: 'cooked herb trout', name: 'Cooked Herb Trout', effect: 'heal', power: 55, value: 48, desc: 'A whole trout packed in herbs and baked in a clay shell. Eat it to restore health.' },
            line: 'You lay the trout on the mountain flower and the swamp herb, wrap it in clay and set it in the embers.'
        },
        {
            // The Christmas fish: the pond behind the bell court gives perch, and a
            // perch under the same herbs makes a dish of its own for the fair.
            id: 'herb_perch', name: 'Herb Perch', skill: 1,
            needs: [['frost perch', 1], ['mountain flower', 1], ['swamp herb', 1]],
            makes: { id: 'cooked herb perch', name: 'Cooked Herb Perch', effect: 'heal', power: 50, value: 44, desc: 'An ice-pond perch baked in clay with two herbs. Eat it to restore health.' },
            line: 'You lay the perch on the mountain flower and the swamp herb, wrap it in clay and set it in the embers.'
        },
        {
            id: 'hunters_broth', name: 'Hunter’s Broth', skill: 1,
            needs: [['cave eel', 1], ['forest ration', 1], ['swamp herb', 1]],
            makes: { id: 'cooked hunters broth', name: 'Cooked Hunter’s Broth', effect: 'heal', power: 50, value: 44, desc: 'A dark broth with eel in it. Eat it to restore health.' },
            line: 'The eel goes in first, then the ration broken up, then the herb last so it keeps its bite.'
        },
        {
            id: 'honey_cakes', name: 'Honey Cakes', skill: 1,
            needs: [['flour sack', 1], ['honey jar', 1], ['moon berry', 1]],
            makes: { id: 'honey cake', name: 'Honey Cake', effect: 'heal', power: 20, value: 12, qty: 2, desc: 'A small cake, still warm, with a berry pressed into the top.' },
            line: 'Flour, honey, and a berry pressed into each cake before it goes to the oven.'
        },
        {
            id: 'gingerbread', name: 'Gingerbread', skill: 2,
            needs: [['flour sack', 1], ['ginger root', 1], ['honey jar', 1]],
            makes: { id: 'gingerbread', name: 'Gingerbread Man', effect: 'heal', power: 25, value: 14, qty: 2, desc: 'Still warm from an oven somewhere. Eat it to restore health.' },
            line: 'The ginger goes in grated, the honey after it, and the dough rests while the oven comes up.'
        },
        {
            id: 'mulled_cider', name: 'Mulled Cider', skill: 2,
            needs: [['winter apples', 2], ['honey jar', 1], ['mountain flower', 1]],
            makes: { id: 'mulled cider', name: 'Mulled Cider', effect: 'both', power: 30, value: 26, desc: 'A clay cup of hot cider with honey and a flower steeped in it. Restores health and magic.' },
            line: 'The apples go in whole, honey after, and the flower is steeped at the last moment.'
        },
        {
            id: 'chocolate_pot', name: 'Chocolate Pot', skill: 3,
            needs: [['chocolate', 2], ['honey jar', 1], ['moon berry', 1], ['cocoa cup', 1]],
            makes: { id: 'chocolate pot', name: 'Chocolate Pot', effect: 'both', power: 45, value: 40, desc: 'Thick chocolate in a small pot, kept warm in a cloth. Drink it to restore health and magic.' },
            line: 'Chocolate melted into cocoa, honey stirred through, and the berry crushed on top.'
        }
    ];

    const byId = id => RECIPES.find(recipe => recipe.id === id) || null;
    const byName = name => {
        const wanted = String(name || '').trim().toLowerCase();
        if (!wanted) return null;
        return RECIPES.find(recipe => recipe.id === wanted || recipe.name.toLowerCase() === wanted)
            || RECIPES.find(recipe => wanted.length >= 4 && recipe.name.toLowerCase().includes(wanted));
    };

    const keyOf = item => String(item?.id || item?.name || '').toLowerCase();
    const labelOf = (game, key) => w.WorldData?.items?.[key]?.name
        || (game.state.inventory || []).find(item => keyOf(item) === key)?.name
        || key.replace(/\b\w/g, c => c.toUpperCase());

    const held = (game, key) => (game.state.inventory || [])
        .filter(item => keyOf(item) === key)
        .reduce((sum, item) => sum + Number(item.quantity || 1), 0);

    /** Take one stack of `qty` out of the bag, by id or by name. */
    function take(game, key, qty) {
        let left = qty;
        for (const item of [...(game.state.inventory || [])]) {
            if (left <= 0) break;
            if (keyOf(item) !== key) continue;
            const have = Number(item.quantity || 1);
            const used = Math.min(have, left);
            item.quantity = have - used;
            left -= used;
            if (item.quantity <= 0) game.state.inventory.splice(game.state.inventory.indexOf(item), 1);
        }
        return left === 0;
    }

    function give(game, make, qty = 1) {
        const list = game.state.inventory || (game.state.inventory = []);
        const existing = list.find(item => keyOf(item) === String(make.id).toLowerCase());
        if (existing) {
            existing.quantity = Number(existing.quantity || 1) + qty;
            return existing;
        }
        const entry = {
            id: make.id, name: make.name, type: 'food', effect: make.effect || 'heal',
            power: make.power, value: make.value, quantity: qty, desc: make.desc || ''
        };
        list.push(entry);
        if (!w.WorldData.items?.[make.id]) {
            w.WorldData.items[make.id] = {
                id: make.id, name: make.name, type: 'food', effect: make.effect || 'heal',
                power: make.power, value: make.value, desc: make.desc || ''
            };
        }
        return entry;
    }

    const missingOf = (game, recipe) => recipe.needs
        .map(([key, qty]) => ({ key, qty, have: held(game, key), label: labelOf(game, key) }))
        .filter(row => row.have < row.qty);

    const plural = (word, qty) => (qty > 1 && !/s$/i.test(word) ? `${word}s` : word);
    const basketText = (game, recipe) => recipe.needs
        .map(([key, qty]) => {
            const have = held(game, key);
            return `${qty} ${plural(labelOf(game, key), qty)} (you carry ${have})`;
        })
        .join(', ');

    /** Fill the cooking chooser with dishes rather than loose ingredients. */
    function fillChooser(game) {
        const select = document.getElementById('cooking-ingredient');
        const panel = document.getElementById('cooking-choice');
        if (!select) return;
        const previous = select.value;
        select.replaceChildren(...RECIPES.map(recipe => {
            const short = missingOf(game, recipe).length;
            return new Option(short ? `${recipe.name} — missing ${short} of ${recipe.needs.length}` : `${recipe.name} — ready`, recipe.id);
        }));
        if ([...select.options].some(option => option.value === previous)) select.value = previous;
        if (panel) panel.hidden = false;
    }

    /* ────────────────────────────── the book ────────────────────────────── */

    function readCookBook() {
        fillChooser(this);
        const rows = RECIPES.map(recipe => {
            const short = missingOf(this, recipe);
            return short.length
                ? `${recipe.name} — needs ${basketText(this, recipe)}; missing ${short.map(row => row.label).join(', ')}`
                : `${recipe.name} — ready to cook: ${basketText(this, recipe)}`;
        });
        say(this, `The kitchen book, dish by dish. ${rows.join('. ')}. Say “cook” then a dish — “cook herb trout”.`, 'system');
        return RECIPES;
    }

    /* ─────────────────────────────── cooking ─────────────────────────────── */

    function cook(name) {
        const wanted = String(name || '').trim();
        if (!wanted) { return this.readCookBook(); }

        const recipe = byName(wanted);
        if (!recipe) {
            // A loose ingredient: name the dishes that would use it.
            const key = wanted.toLowerCase();
            const uses = RECIPES.filter(row => row.needs.some(([need]) => need === key || labelOf(this, need).toLowerCase() === key));
            if (uses.length) {
                say(this, `${labelOf(this, key)} goes into ${uses.map(row => row.name).join(' or ')}. ${basketText(this, uses[0])} is the basket for the first.`, 'system');
                return false;
            }
            say(this, `There is no dish called “${wanted}” in the book. Say “cook” to read it — every dish here wants a basket of two or more things, not one.`, 'system');
            return false;
        }

        const short = missingOf(this, recipe);
        if (short.length) {
            say(this, `${recipe.name} needs ${basketText(this, recipe)}. You are missing ${short.map(row => row.label).join(', ')}. Nothing was used.`, 'system');
            sfx('shop-refuse');
            return false;
        }

        const skill = this.state.skills?.cooking || (this.state.skills = { ...(this.state.skills || {}), cooking: { level: 1, xp: 0, xpToNext: 40 } }).cooking;
        sfx('cook-chop');
        say(this, `${recipe.line}`, 'item');
        for (const [key, qty] of recipe.needs) take(this, key, qty);
        sfx('cook-pot');

        const chance = Math.max(40, Math.min(95, 70 + (skill.level - (recipe.skill || 1)) * 10));
        const roll = Math.random() * 100;
        sfx('cook-sizzle');

        if (roll <= chance) {
            give(this, recipe.makes, recipe.makes.qty || 1);
            sfx('cook-plate');
            skill.xp = (skill.xp || 0) + 20 + (recipe.skill || 1) * 5;
            if (skill.xp >= (skill.xpToNext || 40)) {
                skill.level = (skill.level || 1) + 1;
                skill.xp -= skill.xpToNext || 40;
                skill.xpToNext = Math.floor((skill.xpToNext || 40) * 1.5);
                say(this, `The kitchen knows you now. Cooking is level ${skill.level}.`, 'system');
                sfx('levelup');
            }
            // The Advent quest line is spoken before the dish's own line, so the
            // player's last word about the pan is about the food, not the door.
            // The quest does not save here; the single save at the end covers both.
            this.finishCookingQuest?.({ save: false });
            say(this, `${recipe.makes.name}${(recipe.makes.qty || 1) > 1 ? ` ×${recipe.makes.qty}` : ''} comes off the heat and goes into your bag.`, 'treasure');
        } else {
            sfx('cook-burn');
            say(this, `It catches, and there is nothing to save. Every ingredient of ${recipe.name} is gone.`, 'system');
            skill.xp = (skill.xp || 0) + 5;
        }

        fillChooser(this);
        this.updateHUD?.();
        this.save?.();
        return true;
    }

    /** The Advent calendar counts “Cooked …” dishes; tell it when one is made. */
    function finishCookingQuest(options = {}) {
        try {
            const advent = w.AdventCalendar;
            if (!advent?.days || !advent.journal) return false;
            const journal = advent.journal(this);
            const day = advent.days.find(row => row.n === w.SeasonalEvents?.parts?.(new Date())?.d);
            if (!day || day.task?.type !== 'cook' || journal.done?.[day.n]) return false;
            return advent.finishQuest(this, day, 'cook', options);
        } catch { return false; }
    }

    /* ─────────────────────────── installing ─────────────────────────── */

    /**
     * The shipped skill system (game-systems-v747) installs its own single-item
     * cooking from a timer after load, and would quietly replace these. So the
     * kitchen reinstates itself whenever that happens, and marks its methods so
     * it can tell the difference.
     */
    function install() {
        const game = w.Game;
        if (!game) return false;
        // The skill sheet belongs to the game, not to whoever installs it first.
        const skills = game.state.skills || (game.state.skills = {});
        skills.fishing ||= { level: 1, xp: 0, xpToNext: 100 };
        skills.cooking ||= { level: 1, xp: 0, xpToNext: 100 };
        skills.crafting ||= { level: 1, xp: 0, xpToNext: 100 };
        // A cooked dish exists even before it is cooked: the bag, the shop and
        // the save all read its entry, and a hero who reloads mid-cook must not
        // find yesterday's supper missing from the world's list of things.
        for (const recipe of RECIPES) {
            const make = recipe.makes;
            if (!w.WorldData?.items || w.WorldData.items[make.id]) continue;
            w.WorldData.items[make.id] = {
                id: make.id, name: make.name, type: 'food', effect: make.effect || 'heal',
                power: make.power, value: make.value, desc: make.desc || ''
            };
        }
        game.readCookBook = readCookBook;
        game.inspectCooking = readCookBook;
        game.goCooking = cook;
        game.finishCookingQuest = finishCookingQuest;
        game.goCooking.__kitchen = true;
        game.inspectCooking.__kitchen = true;
        game.readCookBook.__kitchen = true;
        wireButton();
        installCommand();
        return true;
    }

    /**
     * The “Cook” button under the chooser. The shipped skill system binds it to
     * its own cooking; when the kitchen is the one cooking, the kitchen binds it
     * — and does so only once, however often this file reinstates itself.
     */
    function wireButton() {
        const button = document.getElementById('cook-selected');
        if (!button || button.dataset.kitchen === 'true') return;
        button.dataset.kitchen = 'true';
        button.addEventListener('click', () => {
            const select = document.getElementById('cooking-ingredient');
            const dish = String(select?.value || '').trim();
            if (!dish) return;
            w.Game.processCommand(`cook ${dish}`);
        });
    }
    install();
    if (typeof document !== 'undefined') {
        document.addEventListener('DOMContentLoaded', () => {
            install();
            for (const delay of [300, 1200, 2500, 4000]) setTimeout(install, delay);
        });
    }
    setTimeout(install, 0);

    /* ────────────────────────────── the words ────────────────────────────── */

    /**
     * Commands. Putting this on top of whatever is already there each time the
     * kitchen installs itself matters: other files wrap `processCommand` from
     * their own timers, and a wrapper that is put on too early ends up buried
     * under one that answers “I don’t understand” before the kitchen is asked.
     */
    function installCommand() {
        const game = w.Game;
        if (!game || game.processCommand.__kitchenCmd) return;
        const previous = game.processCommand;
        const mine = function (raw) {
            const text = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
            if (/^(cook|cooking|recipes|cooking recipes|cook book|kitchen book|kitchen)$/.test(text)) { this.readCookBook(); return; }
            const dish = /^cook (.+)$/.exec(text);
            if (dish) { this.goCooking(dish[1].trim()); return; }
            return previous.call(this, raw);
        };
        mine.__kitchenCmd = true;
        game.processCommand = mine;
    }

    w.Kitchen = { recipes: RECIPES, byId, byName, missingOf, basketText, held, keyOf };
})();
