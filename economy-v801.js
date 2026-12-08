/* 8.01.0 — a market with three shelves, and a price you have to walk to see.
 *
 * Two things the owner asked for.
 *
 * **Prices that mean something.** Everything had been flattened: a bowl of soup
 * and a runed staff could both be worth a handful of rupees, while a single fish
 * could cost a thousand. Here a thing is priced by what it *does*:
 *
 *   | shelf      | what is on it                          | rupees         |
 *   | cheap      | bread, water, herbs, seed, decorations | 2 – 20         |
 *   | middle     | potions, bait, tools, keys, materials  | 20 – 150       |
 *   | dear       | weapons, armour, rings, set pieces     | 120 – 8,000    |
 *   | heirloom   | legendary and named end-game gear      | 8,000 – 20,000 |
 *
 * A set piece keeps the price it was written with, so the Iron Guard helm is still
 * a mid-game purchase and Auralis plate is still a fortune. Shops quote their own
 * shelf with their own margin — the relic dealer charges a third more than the
 * provision shop does for the same weight of goods.
 *
 * **No price on the thing in your hand.** A value is what a *merchant* tells you,
 * not a label the world prints. Examining, detailing or using a thing no longer
 * says what it is worth; a shop says the price of what it sells. Discovery stays
 * with the player, and the number is still there the moment it is sold.
 */
(() => {
    'use strict';

    const Game = () => window.Game;
    const clean = value => String(value == null ? '' : value).trim();
    const num = value => (Number.isFinite(Number(value)) ? Number(value) : 0);

    const TIERS = { cheap: [2, 20], middle: [20, 150], dear: [120, 8000], heirloom: [8000, 20000] };

    const Economy = {
        TIERS,

        /** Which shelf this thing belongs on. */
        tierOf(item) {
            if (!item) return 'cheap';
            const type = clean(item.type).toLowerCase();
            const name = clean(item.name).toLowerCase();
            if (item.legendary || /black sword|heirloom|relic of/.test(name)) return 'heirloom';
            if (['weapon', 'armor', 'armour', 'helmet', 'gloves', 'boots', 'shield', 'ring', 'accessory'].includes(type)) {
                const power = Math.max(num(item.damage), num(item.defense), num(item.weaponDamage));
                return power >= 220 ? 'heirloom' : 'dear';
            }
            if (['potion', 'tool', 'key', 'scroll', 'material', 'trinket', 'ammo', 'consumable', 'herb', 'misc'].includes(type)) return 'middle';
            if (['artifact'].includes(type)) return 'dear';
            return 'cheap';
        },

        /** What this thing should cost, from what it does. */
        price(item) {
            if (!item) return 1;
            const tier = this.tierOf(item);
            const type = clean(item.type).toLowerCase();
            const authored = num(item.value);

            // An authored set piece knows its own worth; it was never cheap.
            if (clean(item.set) && authored >= 100) return authored;
            // A price that already sits on the right shelf is left exactly as the
            // world wrote it: only the absurd ones are moved.
            const band = TIERS[tier];
            if (band && authored >= band[0] && authored <= band[1]) return authored;
            // A fish is priced by the water it came from, which is authored too:
            // a golden carp is a prize, and a dace is a dace.
            if (item.catchable && authored >= 10 && tier === 'cheap') return authored;

            if (tier === 'heirloom') {
                const power = Math.max(num(item.damage), num(item.defense));
                return Math.min(TIERS.heirloom[1], Math.round(8000 + Math.min(power, 400) * 22));
            }
            if (tier === 'dear') {
                const power = Math.max(num(item.damage), num(item.defense), num(item.weaponDamage));
                if (['ring', 'accessory'].includes(type)) return Math.min(TIERS.dear[1], Math.max(240, Math.round(90 + power * 4)));
                return Math.min(TIERS.dear[1], Math.round(120 + power * 6));
            }
            if (tier === 'middle') {
                const effect = Math.max(num(item.heal), num(item.power), num(item.value));
                return Math.max(TIERS.middle[0], Math.min(TIERS.middle[1], Math.round(18 + effect * 0.9 + (type === 'key' ? 12 : 0))));
            }
            const restore = Math.max(num(item.heal), num(item.value));
            return Math.max(TIERS.cheap[0], Math.min(TIERS.cheap[1], Math.round(2 + restore / 3)));
        },

        /** Re-price the world, and the shop shelves that quote it. */
        reprice() {
            const items = window.WorldData?.items;
            if (!items) return 0;
            let changed = 0;
            for (const item of Object.values(items)) {
                if (!item || typeof item !== 'object') continue;
                const next = this.price(item);
                if (num(item.value) !== next) { item.value = next; changed++; }
                if (typeof item.ability === 'string' && /worth\s+\d+\s+rupees/i.test(item.ability)) {
                    item.ability = item.ability.replace(/\s*Worth\s+\d+\s+rupees to a fishmonger\./i, '').trim() || 'Can be carried, stored, or sold.';
                }
            }

            const stock = window.ExpansionData?.shopStock || {};
            for (const [kind, rows] of Object.entries(stock)) {
                // A shop's margin: the relic dealer charges more than provisions.
                const margin = kind === 'relics' ? 1.35 : kind === 'weapons' ? 1.2 : kind === 'alchemy' ? 1.15 : 1;
                for (const row of rows || []) {
                    const item = items[row.id];
                    if (!item) continue;
                    row.price = Math.max(1, Math.round(num(item.value) * margin));
                }
            }
            return changed;
        },

        /** A line with any price on a possession taken out of it. */
        strip(text) {
            return String(text ?? '')
                .replace(/\s*Value:?\s*\d+\s*(?:rupees?|gold)\.?/gi, '')
                .replace(/\s*[Ii]t is worth\s+\d+\s*(?:gold|rupees?)\.?/gi, '')
                .replace(/\s*[Ww]orth\s+\d+\s*(?:gold|rupees?)(?:\s+to a fishmonger)?\.?/gi, '')
                .replace(/\s{2,}/g, ' ')
                .replace(/\s+([.,;])/g, '$1')
                .trim();
        },

        /** Every line the game says passes here; a price on a possession is cut. */
        silenceValues(game) {
            if (!game || game.valuesSilenced) return false;
            game.valuesSilenced = true;
            const say = game.addNarrative?.bind(game);
            if (!say) return false;
            game.addNarrative = function (text, type) {
                // Shop sentences quote prices on purpose: they are the merchant
                // speaking, and the owner asked for exactly that.
                if (/(?:rupees|gold)/i.test(String(text ?? '')) && !/\(\d+\s+rupees\)|lists \d+ item types|Bought .* for \d+ rupees|cost \d+/i.test(String(text ?? ''))) {
                    return say(Economy.strip(text), type);
                }
                return say(text, type);
            };
            const emit = game.emitGameEvent?.bind(game);
            if (emit) {
                game.emitGameEvent = function (text, type, options) {
                    return emit(Economy.strip(text), type, options);
                };
            }
            return true;
        },

        /** The whole market: shelves, prices, and the silence that follows. */
        install() {
            const game = Game();
            if (!game || game.economyInstalled) return false;
            game.economyInstalled = true;
            const repriced = this.reprice();
            this.silenceValues(game);
            return { repriced };
        }
    };

    window.Economy = { Economy, install: () => Economy.install() };

    const begin = () => Economy.install();
    if (window.Game && window.WorldData) begin();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    let tries = 0;
    const retry = () => {
        if (window.WorldData && !window.Game?.economyInstalled) Economy.install();
        if (window.Game?.economyInstalled) return;
        if (++tries > 60) return;
        setTimeout(retry, 250);
    };
    setTimeout(retry, 250);
})();
