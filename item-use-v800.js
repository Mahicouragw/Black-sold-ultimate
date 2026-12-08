/* 8.00.0 — every thing in the bag has a Use button, and it knows where it is.
 *
 * The bag only offered Use for food, potions and cures; a decoration, a key, a
 * tool or a torch had no button at all, so the only way to use one was to know
 * the sentence. Now every row has Use, and Use asks what the thing is for:
 *
 *   a decoration        — hang it, if the tree is here
 *   something wearable  — put it on
 *   food, drink, potion — swallow it
 *   a key or a tool     — try it on what is in front of the hero
 *   anything else       — the item's own effect, as before
 *
 * Nothing new is invented: every branch ends in a method the game already has.
 */
(() => {
    'use strict';

    const Game = () => window.Game;
    const clean = value => String(value == null ? '' : value).trim();

    const Use = {
        /** What this thing is for, in one word. */
        kindOf(item) {
            const type = clean(item?.type).toLowerCase();
            if (type === 'decoration' || clean(item?.decoration)) return 'decoration';
            if (['weapon', 'armor', 'armour', 'helmet', 'gloves', 'boots', 'shield', 'accessory', 'clothing'].includes(type)) return 'wear';
            if (type === 'food' || item?.effect === 'hunger') return 'eat';
            if (['heal', 'mana', 'both'].includes(item?.effect)) return 'drink';
            if (type === 'key' || item?.key || /key$/i.test(clean(item?.name))) return 'key';
            return 'other';
        },

        find(game, name) {
            const wanted = clean(name).toLowerCase();
            if (!wanted) return null;
            const inventory = game?.state?.inventory || [];
            return inventory.find(entry => clean(entry?.name).toLowerCase() === wanted)
                || inventory.find(entry => clean(entry?.id).toLowerCase() === wanted)
                || inventory.find(entry => clean(entry?.name).toLowerCase().includes(wanted));
        },

        /** The one button behind every row. */
        use(game, name) {
            const item = this.find(game, name);
            if (!item) { game?.addNarrative?.(`You don't have ${clean(name) || 'that'} in your bag.`, 'system'); return false; }
            const kind = this.kindOf(item);

            if (kind === 'decoration') {
                const tree = window.TreeHang?.Tree;
                const here = game.state.location === (window.TreeHang?.TREE || 'starlight_city_4_2');
                if (tree && here) {
                    const found = tree.find(game, clean(item.name));
                    if (found?.kind === 'wood') return tree.hangWood(game, found.item);
                    return tree.use(game);
                }
                game.addNarrative?.(`${item.name} is meant for the Christmas tree. Carry it to the tree and use it there.`, 'system');
                return false;
            }

            if (kind === 'wear') {
                game.equipItem?.(clean(item.name));
                return true;
            }

            if (kind === 'key') {
                const before = clean(game.state.lastCommand);
                game.processCommand?.('open door');
                if (before === clean(game.state.lastCommand)) game.addNarrative?.(`${item.name} opens nothing here.`, 'system');
                return true;
            }

            if (kind === 'eat' || kind === 'drink' || kind === 'other') {
                game.useItem?.(clean(item.name));
                return true;
            }

            return false;
        },

        /** The bag, with a Use on every row. */
        decorateRows(game) {
            const list = document.getElementById('inv-list');
            if (!list) return;
            for (const row of list.querySelectorAll('.inv-item')) {
                if (row.dataset.useReady) continue;
                row.dataset.useReady = 'true';
                const nameNode = row.querySelector('span');
                const name = clean(nameNode?.textContent || '').replace(/\s+\w+$/, '');
                if (!name) continue;
                // Two taps on the row itself use the thing, which is what a thumb
                // does with a list.
                row.addEventListener('dblclick', () => Use.use(game, name));
            }
        },

        install() {
            const game = Game();
            if (!game || game.itemUseInstalled) return false;
            game.itemUseInstalled = true;

            game.useItemContext = function (name) { return Use.use(this, name); };

            const oldShow = game.showInventory?.bind(game);
            if (oldShow) {
                game.showInventory = function (...args) {
                    const answer = oldShow(...args);
                    try {
                        const list = document.getElementById('inv-list');
                        for (const row of (list?.querySelectorAll?.('.inv-item') || [])) {
                            if (row.dataset?.useReady) continue;
                            row.dataset.useReady = 'true';
                            const label = clean(row.querySelector('span')?.textContent || '').split(' x')[0];
                            const name = label.replace(/\s+\w+$/, '').trim();
                            if (!name) continue;
                            const button = document.createElement('button');
                            button.type = 'button';
                            button.textContent = 'Use';
                            button.setAttribute('aria-label', `Use ${name}`);
                            button.addEventListener('click', () => Use.use(Game(), name));
                            row.querySelector('span:last-child')?.appendChild(button);
                        }
                    } catch { /* the panel is not on this page */ }
                    return answer;
                };
            }

            return true;
        }
    };

    window.ItemUse = { Use, install: () => Use.install() };

    const begin = () => Use.install();
    if (window.Game) begin();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    let tries = 0;
    const retry = () => {
        if (window.Game && !window.Game.itemUseInstalled) Use.install();
        if (window.Game?.itemUseInstalled) return;
        if (++tries > 60) return;
        setTimeout(retry, 250);
    };
    setTimeout(retry, 250);
})();
