/* 8.01.0 — what a set gives, worn on the body that was actually earned.
 *
 * The sets in `equipment-sets.js` (Iron Guard, Arcane Weaver, Shadow Hunter,
 * Auralis Champion) were counted from six old fields — `weapon`, `armor`,
 * `helmet`, `gloves`, `boots`, `accessory` — and a helmet only reached `p.helmet`
 * if the old two-slot code was the road that put it on. Since the body model in
 * `gear-v800.js` took that road away for helmets, gloves and boots, a worn helmet
 * stopped paying anything at all: the piece's own strength and health, and the
 * set it belongs to, were silently dropped.
 *
 * Here the counting is done from what is *worn*, in one place, for the hero and
 * for every companion:
 *
 *   • each authored set piece pays what it carries (strength, dexterity,
 *     intelligence, wisdom, health, magic, guard) while it is worn;
 *   • a set pays at 2 worn, at 4 worn and at 6 worn, exactly as it always did;
 *   • a companion wearing set pieces is counted the same way, on its own body.
 *
 * The total is applied as a difference against what was applied last time, so a
 * piece can never pay twice, and taking it off takes exactly its own share away.
 * Only pieces that name a `set` are read: the bare `str`/`dex`/… on an ordinary
 * item are the shrine's offering figures, not a bonus.
 */
(() => {
    'use strict';

    const Game = () => window.Game;
    const world = () => window.WorldData || {};
    const clean = value => String(value == null ? '' : value).trim();
    const KEYS = ['str', 'dex', 'int', 'wis', 'hp', 'mp', 'guard'];
    const LABEL = { str: 'strength', dex: 'dexterity', int: 'intelligence', wis: 'wisdom', hp: 'health', mp: 'magic', guard: 'guard' };
    const EMPTY = () => ({ str: 0, dex: 0, int: 0, wis: 0, hp: 0, mp: 0, guard: 0 });

    /** The authored item this worn name points at, or null. */
    function itemFor(name) {
        const wanted = clean(name).toLowerCase();
        if (!wanted) return null;
        const items = world().items || {};
        return items[wanted] || Object.values(items).find(entry => clean(entry?.name).toLowerCase() === wanted) || null;
    }

    const Sets = {
        /** Every name on this body, from the body model and from the older fields. */
        wornNames(who) {
            if (!who) return [];
            const names = [];
            const worn = who.worn && typeof who.worn === 'object' ? who.worn : {};
            for (const slot of Object.keys(worn)) {
                const piece = worn[slot];
                if (piece && clean(piece.name)) names.push(clean(piece.name));
            }
            for (const field of ['weapon', 'armor', 'accessory', 'helmet', 'gloves', 'boots', 'shield', 'rightHand', 'leftHand']) {
                const value = clean(who[field]);
                if (value && !value.startsWith('(')) names.push(value);
            }
            return [...new Set(names)];
        },

        /** Which sets a body is wearing, and how many pieces of each. */
        counts(who) {
            const counts = {};
            for (const name of this.wornNames(who)) {
                const item = itemFor(name);
                const set = clean(item?.set);
                if (!set) continue;
                counts[set] = (counts[set] || 0) + 1;
            }
            return counts;
        },

        /** What one authored set piece carries while it is worn. */
        pieceBonus(item) {
            const bonus = EMPTY();
            if (!item || !clean(item.set)) return bonus;
            for (const key of ['str', 'dex', 'int', 'wis', 'hp', 'mp']) {
                const amount = Number(item[key]);
                if (Number.isFinite(amount) && amount) bonus[key] = Math.round(amount);
            }
            const guard = Number(item.defense ?? item.defence);
            if (Number.isFinite(guard) && guard) bonus.guard = Math.round(guard);
            return bonus;
        },

        /** What the counts pay: two pieces, four pieces, six pieces. */
        setBonus(counts) {
            const total = EMPTY();
            for (const count of Object.values(counts)) {
                if (count >= 2) { total.str += 20; total.dex += 20; total.int += 20; total.wis += 20; }
                if (count >= 4) { total.hp += 100; total.mp += 100; }
                if (count >= 6) { total.str += 50; total.dex += 50; total.int += 50; total.wis += 50; total.hp += 150; total.mp += 150; }
            }
            return total;
        },

        /** Everything a body's worn set gear pays, piece by piece and in sets. */
        total(who) {
            const counts = this.counts(who);
            const total = this.setBonus(counts);
            for (const name of this.wornNames(who)) {
                const item = itemFor(name);
                const piece = this.pieceBonus(item);
                for (const key of KEYS) total[key] += piece[key];
            }
            return { counts, total };
        },

        /** Add a difference to a body, never below what a hero needs to stand. */
        apply(who, delta) {
            for (const key of ['str', 'dex', 'int', 'wis']) {
                if (!delta[key]) continue;
                who[key] = Math.max(1, (Number(who[key]) || 0) + delta[key]);
            }
            if (delta.hp) {
                who.maxHp = Math.max(1, (Number(who.maxHp) || 0) + delta.hp);
                who.hp = Math.max(0, Math.min(Number(who.hp) || 0, who.maxHp));
            }
            if (delta.mp) {
                who.maxMp = Math.max(0, (Number(who.maxMp) || 0) + delta.mp);
                who.mp = Math.max(0, Math.min(Number(who.mp) || 0, who.maxMp));
            }
            if (delta.guard) who.defence = Math.max(0, (Number(who.defence) || 0) + delta.guard);
        },

        /** The sentence for a set that has just reached a new mark. */
        line(setName, count, counts) {
            const marks = [];
            if (count >= 2) marks.push('+20 strength, dexterity, intelligence and wisdom');
            if (count >= 4) marks.push('+100 health and magic');
            if (count >= 6) marks.push('+50 to every attribute, +150 health and magic');
            return `${setName} — ${count} of 6 worn${count >= 2 ? `: ${marks.join('; ')}` : ''}.`;
        },

        /**
         * Bring a body's set gear up to date.
         *
         * <p>Answers the change that was made, if any, so the caller can say it.
         */
        refresh(game, who, { say = false } = {}) {
            if (!who) return null;
            const { counts, total } = this.total(who);
            const applied = who.__setBonusApplied && typeof who.__setBonusApplied === 'object' ? who.__setBonusApplied : EMPTY();
            const delta = EMPTY();
            for (const key of KEYS) delta[key] = (total[key] || 0) - (Number(applied[key]) || 0);
            const changed = KEYS.some(key => delta[key] !== 0);

            if (changed) this.apply(who, delta);
            who.__setBonusApplied = total;
            who.activeSetBonus = { str: total.str, dex: total.dex, int: total.int, wis: total.wis, hp: total.hp, mp: total.mp };
            who.activeSets = Object.entries(counts).filter(([, count]) => count >= 2).map(([set, count]) => `${set} ${count}/6`);

            const before = who.__setAnnounced && typeof who.__setAnnounced === 'object' ? who.__setAnnounced : {};
            const news = [];
            for (const [set, count] of Object.entries(counts)) {
                const mark = count >= 6 ? 6 : count >= 4 ? 4 : count >= 2 ? 2 : 0;
                const was = Number(before[set]) || 0;
                if (mark > was) news.push(this.line(set, count, counts));
            }
            who.__setAnnounced = { ...counts };

            if (say && game && news.length) {
                for (const text of news) {
                    try { game.addNarrative?.(text, 'treasure'); } catch { /* no log in this runtime */ }
                }
            }
            return news.length ? news.join(' ') : (changed ? '' : null);
        },

        /** What a piece would pay if it went on, and which set it belongs to. */
        reading(item) {
            if (!item || !clean(item.set)) return '';
            const bonus = this.pieceBonus(item);
            const parts = [];
            for (const key of ['str', 'dex', 'int', 'wis', 'hp', 'mp', 'guard']) parts.push([key, bonus[key]]);
            const named = parts.filter(([, amount]) => amount).map(([key, amount]) => `${amount > 0 ? '+' : ''}${amount} ${LABEL[key]}`);
            const gives = named.length ? ` worn it gives ${named.join(', ')}` : '';
            return `Part of the ${item.set} set${gives}. Two pieces of a set pay +20 to every attribute; four add +100 health and magic; six add +50 more to every attribute and +150 health and magic.`;
        }
    };

    const Install = {
        install() {
            const game = Game();
            if (!game || game.setBonusInstalled) return false;
            game.setBonusInstalled = true;

            // Any road that changes what is worn brings the sets up to date.
            const Gear = window.Gear?.Gear;
            if (Gear) {
                const attach = Gear.attach.bind(Gear);
                Gear.attach = function (who, item) {
                    const answer = attach(who, item);
                    try { Sets.refresh(Game(), who, { say: true }); } catch { /* a body without a game */ }
                    return answer;
                };
                const detach = Gear.detach.bind(Gear);
                Gear.detach = function (game_, who, name, onlySlot) {
                    const answer = detach(game_, who, name, onlySlot);
                    try { Sets.refresh(game_ || Game(), who, { say: true }); } catch { /* a body without a game */ }
                    return answer;
                };
            }

            // The older equipment roads set `p.weapon` / `p.armor` / `p.accessory`
            // themselves, so the counting is refreshed after them as well.
            const oldEquip = game.equipItem?.bind(game);
            if (oldEquip) {
                game.equipItem = function (name) {
                    const answer = oldEquip(name);
                    try { Sets.refresh(this, this.state?.player, { say: false }); } catch { /* no player yet */ }
                    return answer;
                };
            }
            const oldUnequip = game.unequipItem?.bind(game);
            if (oldUnequip) {
                game.unequipItem = function (name) {
                    const answer = oldUnequip(name);
                    try { Sets.refresh(this, this.state?.player, { say: false }); } catch { /* no player yet */ }
                    return answer;
                };
            }

            // The old engine's own recalculation is replaced, not stacked: it counts
            // six fields and would pay a second time for the same pieces.
            game.recalculateSetBonuses = function () {
                if (this.state?.player) Sets.refresh(this, this.state.player, { say: false });
            };

            // An old save already carrying the previous set totals: take those off
            // first, so the body does not keep a bonus it was never standing under.
            const player = game.state?.player;
            if (player && player.activeSetBonus && !player.__setBonusApplied) {
                const previous = player.activeSetBonus || {};
                const delta = EMPTY();
                for (const key of KEYS) delta[key] = -(Number(previous[key]) || 0);
                Sets.apply(player, delta);
            }
            if (player) Sets.refresh(game, player, { say: false });

            // A set piece says what it belongs to and what it pays, in the bag.
            const oldExamine = game.examineInventoryItem?.bind(game);
            if (oldExamine && !game.__setExamineWrapped) {
                game.__setExamineWrapped = true;
                game.examineInventoryItem = function (query) {
                    const item = oldExamine(query);
                    if (item) {
                        const line = Sets.reading(item);
                        if (line) this.addNarrative?.(line, 'item');
                    }
                    return item;
                };
            }

            // A companion's gear is counted on its own body, at the moment it changes.
            const Care = window.CompanionCare?.Care;
            if (Care && typeof Care.equip === 'function' && !Care.__setBonusWrapped) {
                const equip = Care.equip.bind(Care);
                Care.equip = function (target, companion, item) {
                    const answer = equip(target, companion, item);
                    try { Sets.refresh(target || Game(), companion, { say: true }); } catch { /* a companion without a game */ }
                    return answer;
                };
                Care.__setBonusWrapped = true;
            }

            return true;
        }
    };

    window.GearSets = { Sets, install: () => Install.install() };

    const begin = () => Install.install();
    if (window.Game) begin();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    let tries = 0;
    const retry = () => {
        if (window.Game && !window.Game.setBonusInstalled) Install.install();
        if (window.Game?.setBonusInstalled) return;
        if (++tries > 60) return;
        setTimeout(retry, 250);
    };
    setTimeout(retry, 250);
})();
