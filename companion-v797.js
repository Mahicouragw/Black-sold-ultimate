/* 7.97.0 — companions with the same attributes a hero has.
 *
 * The owner's report, in one line: a companion should be a character, not a
 * number that hits. It should have the attributes the hero has — strength,
 * dexterity, intelligence, wisdom — its own set of them, different from the next
 * companion's; those attributes should grow when it grows a level; it should be
 * able to take *anything* you hand it, not only a sword, and use what it can
 * use; and it should look after the hero as well as itself, in a fight and out
 * of one.
 *
 * So, on top of 7.96.0's companions (trade, weapon, talking, staying, distance):
 *
 *   • four attributes, the same four the hero has — strength, dexterity,
 *     intelligence, wisdom — chosen by the trade and then nudged by the
 *     companion's own name, so two Warriors are never quite the same Warrior;
 *   • each level adds to them, differently for every trade, and the numbers are
 *     said when the level is;
 *   • what the attributes do: strength is how hard it hits, dexterity is whether
 *     it lands, intelligence is whether a spell holds, wisdom is how much a
 *     mending gives back;
 *   • anything can be handed over — a weapon to hold, armour to wear, food to
 *     eat, a potion to keep for a bad moment, or something it will simply carry;
 *   • a companion uses what it has been given: a potion when it is badly hurt
 *     and out of magic, food when the fight is over and it is still hurt;
 *   • and it heals *you*: in a fight when your health is going, and on the road
 *     when you arrive somewhere hurt, with the sound of healing and the number
 *     it gave back.
 */
(() => {
    'use strict';

    const clean = value => String(value == null ? '' : value).trim();
    const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
    const Game = () => window.Game;

    /** The same four a hero is built from. */
    const ATTRIBUTES = ['str', 'dex', 'int', 'wis'];
    const NAMES = { str: 'strength', dex: 'dexterity', int: 'intelligence', wis: 'wisdom' };

    /** What each trade is made of, and what a level adds to it. */
    const TRADE_ATTRIBUTES = {
        Warrior: { base: { str: 15, dex: 11, int: 7, wis: 8 }, grow: { str: 2, dex: 1, int: 0, wis: 1 } },
        Healer: { base: { str: 8, dex: 10, int: 13, wis: 17 }, grow: { str: 0, dex: 1, int: 1, wis: 2 } },
        Rogue: { base: { str: 10, dex: 17, int: 11, wis: 8 }, grow: { str: 1, dex: 2, int: 0, wis: 0 } },
        Ranger: { base: { str: 11, dex: 16, int: 11, wis: 12 }, grow: { str: 1, dex: 2, int: 0, wis: 1 } },
        Mage: { base: { str: 6, dex: 10, int: 17, wis: 12 }, grow: { str: 0, dex: 1, int: 2, wis: 1 } }
    };

    /** A small, repeatable difference between two companions of the same trade. */
    function wobble(name, key) {
        const text = `${clean(name)}:${key}`;
        let hash = 2166136261;
        for (let index = 0; index < text.length; index++) {
            hash ^= text.charCodeAt(index);
            hash = Math.imul(hash, 16777619);
        }
        return ((hash >>> 0) % 5) - 2;                 // −2 … +2
    }

    const HEALING = new Set(['Mend', 'Blessing']);
    const ATTACK_SPELLS = new Set(['Shield Bash', 'Cheap Shot', 'Aimed Shot', 'Spark']);

    /** What a piece of equipment is for. */
    function kindOf(item) {
        const text = `${clean(item?.name)} ${clean(item?.type)}`.toLowerCase();
        const type = clean(item?.type).toLowerCase();
        if (type === 'weapon' || Number(item?.attack) > 0) return 'weapon';
        if (type === 'armor' || type === 'armour' || /shield|helmet|armour|armor|mail|cloak|boots|gloves/.test(text)) return 'armour';
        if (type === 'potion' || /potion|elixir|tonic|draught/.test(text)) return 'potion';
        if (type === 'food' || /bread|meat|cheese|apple|food|ration|stew|pie|fish/.test(text)) return 'food';
        if (Number(item?.defense) > 0 || Number(item?.defence) > 0) return 'armour';
        return 'other';
    }

    const Hero = {};

    function companionsGame(game) {
        return game || Game();
    }

    const Companion = {
        ATTRIBUTES,
        NAMES,
        TRADE_ATTRIBUTES,
        kindOf,

        /** Attribute values after a level, for the trade and the companion's own luck. */
        attributesFor(companion) {
            const trade = TRADE_ATTRIBUTES[companion.kind] || TRADE_ATTRIBUTES.Warrior;
            const level = Math.max(1, Number(companion.level) || 1);
            const out = {};
            for (const key of ATTRIBUTES) {
                const base = Number(trade.base[key]) + wobble(companion.name, key);
                out[key] = Math.max(1, Math.round(base + trade.grow[key] * (level - 1)));
            }
            return out;
        },

        /** The line a player hears when a companion grows. */
        growthLine(companion) {
            const attributes = ATTRIBUTES.map(key => `${NAMES[key]} ${companion[key]}`).join(', ');
            return `${companion.name} has grown to level ${companion.level}: ${attributes}. `
                + `Attack ${companion.attack}, health ${companion.maxHp}.`;
        }
    };

    function install() {
        const base = window.Companions;
        const game = Game();
        if (!base || !game) return null;
        if (base.attributesInstalled) return base;
        base.attributesInstalled = true;

        /* ── attributes ───────────────────────────────────────────────────── */

        const baseEnsure = base.ensure.bind(base);
        base.ensure = function (companion) {
            const filled = baseEnsure(companion);
            if (!filled) return filled;
            if (filled.kind && !TRADE_ATTRIBUTES[filled.kind]) {
                // A trade the game invented for itself keeps a sensible shape rather
                // than falling through to nothing.
                TRADE_ATTRIBUTES[filled.kind] = TRADE_ATTRIBUTES.Warrior;
            }
            // The four are given once, from the trade and the companion's own name;
            // after that they belong to the companion and only a level changes them.
            if (!filled.attributed) {
                const attributes = Companion.attributesFor(filled);
                for (const key of ATTRIBUTES) filled[key] = attributes[key];
                filled.attributed = true;
            }
            filled.defence = Math.max(0, Number(filled.defence) || 0);
            filled.pack = filled.pack && typeof filled.pack === 'object' ? filled.pack : { food: [], potion: [], other: [] };
            for (const slot of ['food', 'potion', 'other']) if (!Array.isArray(filled.pack[slot])) filled.pack[slot] = [];
            filled.armour = filled.armour || null;
            return filled;
        };

        /* ── what the attributes do ───────────────────────────────────────── */

        base.hitChance = function (companion) {
            return clamp(0.68 + companion.dex / 260 + companion.weaponBonus / 140 + companion.level * 0.008, 0.35, 0.95);
        };
        base.spellChance = function (companion, spell) {
            const trade = base.TRADES[companion.kind] || base.TRADES.Warrior;
            const native = trade.spells.includes(spell) ? 0.12 : 0;
            const healing = HEALING.has(spell) && companion.kind === 'Healer' ? 0.1 : 0;
            return clamp(0.5 + native + healing + companion.level * 0.02 + companion.int / 240 + companion.wis / 600, 0.3, 0.95);
        };
        base.damageOf = function (companion, { spell = false } = {}) {
            const weapon = companion.weaponBonus || 0;
            if (spell) return Math.max(2, Math.round(companion.int / 2 + companion.wis / 3 + companion.level * 2 + Math.random() * 6));
            return Math.max(1, Math.round(companion.attack + weapon + companion.str / 2 + Math.random() * 5));
        };
        base.healOf = function (companion) {
            return Math.max(4, Math.round(6 + companion.wis / 2 + companion.level * 2 + Math.random() * 5));
        };

        /* ── levels, and what a level does to the attributes ──────────────── */

        base.award = function (game_, amount) {
            const gameNow = companionsGame(game_);
            const xp = Math.max(1, Math.round(Number(amount) || 1));
            // 8.10.0 — one sentence for the whole fight, not one per companion per
            // monster. The owner asked why experience is announced the moment a
            // monster falls; the total belongs to the end of the battle.
            const paid = [];
            for (const companion of base.companions(gameNow)) {
                if (!base.isHere(companion, gameNow)) continue;
                companion.xp += xp;
                paid.push(companion.name);
                const needed = companion.level * 30;
                if (companion.xp < needed) continue;
                companion.xp -= needed;
                companion.level += 1;
                const trade = TRADE_ATTRIBUTES[companion.kind] || TRADE_ATTRIBUTES.Warrior;
                for (const key of ATTRIBUTES) companion[key] = Math.max(1, Number(companion[key]) + trade.grow[key]);
                companion.maxHp += 6 + Math.round(companion.wis / 6);
                companion.hp = companion.maxHp;
                companion.attack += 1;
                companion.maxMp += 2 + Math.round(companion.int / 8);
                companion.mp = companion.maxMp;
                window.MusicSystem?.playSFX?.('levelup');
                base.say(gameNow, Companion.growthLine(companion), 'treasure');
            }
            if (paid.length) {
                const names = paid.length === 1 ? paid[0] : `${paid.slice(0, -1).join(', ')} and ${paid[paid.length - 1]}`;
                base.say(gameNow, `The battle gives ${xp} experience to ${names}.`, 'system');
            }
            gameNow.save?.();
        };

        /**
         * 8.10.0 — pay the companions when the fight is over.
         *
         * <p>What a monster is worth is counted as it falls; it is said once, as a
         * total, when no monster is left standing. A fight the hero runs from pays
         * what was earned before the running.
         */
        base.flushXp = function (game_) {
            const gameNow = companionsGame(game_);
            const bank = Math.max(0, Math.round(Number(gameNow._companionXpBank) || 0));
            if (!bank) return 0;
            const state = gameNow.state || {};
            if (state.inCombat && (state.enemy?.hp || 0) > 0) return 0; // the fight goes on
            gameNow._companionXpBank = 0;
            base.award(gameNow, bank);
            return bank;
        };

        /* ── anything can be handed over ──────────────────────────────────── */

        base.give = function (game_, companion, itemName) {
            const gameNow = companionsGame(game_);
            base.ensure(companion);
            const inventory = gameNow.state.inventory || [];
            const wanted = clean(itemName).toLowerCase();
            const slot = inventory.find(entry => clean(entry.name).toLowerCase() === wanted && entry.quantity > 0);
            if (!slot) {
                gameNow.addNarrative(`You are not carrying anything called "${itemName}".`, 'system');
                return false;
            }
            const take = () => {
                slot.quantity -= 1;
                if (slot.quantity <= 0) gameNow.state.inventory = inventory.filter(entry => entry.quantity > 0);
            };
            const kind = kindOf(slot);
            const name = companion.name;

            if (kind === 'weapon') {
                take();
                companion.weapon = slot.name;
                companion.weaponBonus = Math.max(2, Math.round(Number(slot.attack) || 4));
                window.MusicSystem?.playSFX?.('pickup');
                gameNow.addNarrative(`${name} takes ${slot.name} and tests its balance. Attack is now ${companion.attack + companion.weaponBonus}.`, 'treasure');
            } else if (kind === 'armour') {
                take();
                const worn = companion.armour ? ` and puts ${companion.armour} aside` : '';
                companion.armour = slot.name;
                companion.defence = Math.max(0, Number(companion.defence) || 0) + Math.max(1, Math.round(Number(slot.defense ?? slot.defence ?? slot.armor) || 3));
                window.MusicSystem?.playSFX?.('pickup');
                gameNow.addNarrative(`${name} puts on ${slot.name}${worn}. They will take ${companion.defence} less from every blow.`, 'treasure');
            } else if (kind === 'potion') {
                take();
                companion.pack.potion.push({ name: slot.name, power: Math.max(8, Math.round(Number(slot.heal) || 18)) });
                gameNow.addNarrative(`${name} tucks ${slot.name} away for a bad moment. They will use it when they need it.`, 'item');
            } else if (kind === 'food') {
                take();
                companion.pack.food.push({ name: slot.name, power: Math.max(4, Math.round(Number(slot.heal) || 8)) });
                gameNow.addNarrative(`${name} takes ${slot.name} and says thank you. They will eat when the fighting is done.`, 'item');
            } else {
                take();
                companion.pack.other.push({ name: slot.name });
                gameNow.addNarrative(`${name} turns ${slot.name} over in their hands and puts it away carefully. It is not a weapon, but they will keep it safe.`, 'item');
            }
            gameNow.updateHUD?.();
            gameNow.save?.();
            return true;
        };

        /* ── what a companion does in a fight ─────────────────────────────── */

        base.act = function (game_, companion) {
            const gameNow = companionsGame(game_);
            base.ensure(companion);
            const enemy = gameNow.state.enemy;
            if (!enemy || enemy.hp <= 0) return null;
            const hero = gameNow.state.player || {};
            const heroHurt = Number(hero.hp) <= Number(hero.maxHp) * 0.55;
            const hurt = companion.hp <= companion.maxHp * 0.4;
            const trade = companion.kind || 'Warrior';
            const level = companion.level || 1;

            // 1. Looking after the hero comes first for a healer, and often enough for
            //    anybody else who knows a mending spell.
            const healSpell = companion.spells.find(name => HEALING.has(name));
            if (healSpell && heroHurt && companion.mp >= 4 && (trade === 'Healer' || Math.random() < 0.5)) {
                return this.castOnHero(gameNow, companion, healSpell);
            }

            // 2. Then itself: a potion if it has one, then its own mending.
            if (hurt) {
                const potion = companion.pack.potion.shift();
                if (potion) {
                    const missing = companion.maxHp - companion.hp;
                    const amount = Math.min(missing, potion.power + Math.round(companion.wis / 4));
                    companion.hp = Math.min(companion.maxHp, companion.hp + amount);
                    window.MusicSystem?.playSFX?.('drink');
                    gameNow.updateHUD?.();
                    return base.say(gameNow, `${companion.name} drinks ${potion.name} and restores ${amount} health. ${companion.hp} of ${companion.maxHp} now.`, 'magic');
                }
                if (healSpell && companion.mp >= 4) return this.castHeal(gameNow, companion, healSpell, enemy);
            }

            // 3. Its own trade's way of fighting.
            const activity = this.activityFor(companion, gameNow, enemy);
            if (activity) return activity;

            // 4. A spell, then a swing.
            const spell = companion.spells.find(name => ATTACK_SPELLS.has(name));
            if (spell && companion.mp >= 5 && Math.random() < 0.3) return this.castAttack(gameNow, companion, spell, enemy);

            const chance = this.hitChance(companion);
            const weapon = companion.weapon ? ` with ${companion.weapon}` : '';
            if (Math.random() > chance) {
                window.MusicSystem?.playSFX?.('miss');
                return base.say(gameNow, `${companion.name} swings at ${enemy.name}${weapon} and misses.`);
            }
            const damage = this.damageOf(companion);
            const applied = gameNow.applyEnemyDamage?.(damage, companion.name) ?? damage;
            window.MusicSystem?.playSFX?.('attack');
            gameNow.updateEnemyHUD?.();
            return base.say(gameNow, `${companion.name} strikes ${enemy.name} for ${applied} damage.`);
        };

        /** What makes this trade this trade — and it grows with the level. */
        base.activityFor = function (companion, gameNow, enemy) {
            const trade = companion.kind || 'Warrior';
            const level = companion.level || 1;
            const pct = Math.max(0, Math.min(1, Number(enemy.hp) / Math.max(1, Number(enemy.maxHp) || 1)));
            const chance = Math.min(0.65, 0.25 + level * 0.02);

            if (trade === 'Warrior' && Math.random() < chance) {
                // Shield Wall: the next blow aimed at the hero lands on the shield instead.
                gameNow.state.companionGuard = companion.name;
                return base.say(gameNow, `${companion.name} raises a shield wall in front of you.`);
            }
            if (trade === 'Rogue' && pct <= 0.5 && Math.random() < chance) {
                const damage = Math.round(this.damageOf(companion) * 1.6);
                const applied = gameNow.applyEnemyDamage?.(damage, companion.name) ?? damage;
                window.MusicSystem?.playSFX?.('attack');
                gameNow.updateEnemyHUD?.();
                return base.say(gameNow, `${companion.name} strikes ${enemy.name} for ${applied} damage.`, 'combat');
            }
            if (trade === 'Ranger' && pct >= 0.85 && Math.random() < chance) {
                const damage = Math.round(this.damageOf(companion) * 1.35);
                const applied = gameNow.applyEnemyDamage?.(damage, companion.name) ?? damage;
                window.MusicSystem?.playSFX?.('attack');
                gameNow.updateEnemyHUD?.();
                return base.say(gameNow, `${companion.name} strikes ${enemy.name} for ${applied} damage.`, 'combat');
            }
            if (trade === 'Mage' && Math.random() < chance && companion.mp >= 3) {
                const damage = this.damageOf(companion, { spell: true });
                companion.mp = Math.max(0, companion.mp - 3);
                const applied = gameNow.applyEnemyDamage?.(damage, companion.name) ?? damage;
                window.MusicSystem?.playSFX?.('magic');
                gameNow.updateEnemyHUD?.();
                return base.say(gameNow, `${companion.name} strikes ${enemy.name} for ${applied} damage.`, 'magic');
            }
            return null;
        };

        /* ── healing, both ways ───────────────────────────────────────────── */

        base.castHeal = function (game_, companion, spell) {
            const gameNow = companionsGame(game_);
            const chance = this.spellChance(companion, spell);
            companion.mp = Math.max(0, companion.mp - 4);
            if (Math.random() > chance) {
                return base.say(gameNow, `${companion.name} casts ${spell}. It fails.`);
            }
            const missing = companion.maxHp - companion.hp;
            const amount = Math.min(missing, this.healOf(companion));
            companion.hp = Math.min(companion.maxHp, companion.hp + amount);
            window.MusicSystem?.playSFX?.('heal');
            gameNow.updateHUD?.();
            return base.say(gameNow, `${companion.name} casts ${spell} and restores ${amount} health. ${companion.hp} of ${companion.maxHp} now.`, 'magic');
        };

        base.castAttack = function (game_, companion, spell, enemy) {
            const gameNow = companionsGame(game_);
            const chance = this.spellChance(companion, spell);
            companion.mp = Math.max(0, companion.mp - 5);
            if (Math.random() > chance) {
                return base.say(gameNow, `${companion.name} casts ${spell} at ${enemy.name}. It fails.`);
            }
            const damage = this.damageOf(companion, { spell: true });
            const applied = gameNow.applyEnemyDamage?.(damage, companion.name) ?? damage;
            window.MusicSystem?.playSFX?.('magic');
            gameNow.updateEnemyHUD?.();
            return base.say(gameNow, `${companion.name} casts ${spell} at ${enemy.name} for ${applied} damage.`, 'magic');
        };

        /** The hero is hurt and the companion mends them. */
        base.castOnHero = function (game_, companion, spell) {
            const gameNow = companionsGame(game_);
            const hero = gameNow.state.player;
            if (!hero) return null;
            const chance = this.spellChance(companion, spell);
            companion.mp = Math.max(0, companion.mp - 4);
            if (Math.random() > chance) {
                return base.say(gameNow, `${companion.name} casts ${spell} on you. It fails.`, 'combat');
            }
            const missing = Number(hero.maxHp) - Number(hero.hp);
            const amount = Math.min(missing, this.healOf(companion));
            hero.hp = Math.min(hero.maxHp, hero.hp + amount);
            window.MusicSystem?.playSFX?.('heal');
            gameNow.updateHUD?.();
            return base.say(gameNow, `${companion.name} casts ${spell} on you and restores ${amount} health. ${hero.hp} of ${hero.maxHp} now.`, 'magic');
        };

        /** Out of a fight: potions, food, mending — for itself and for you. */
        base.tend = function (game_) {
            const gameNow = companionsGame(game_);
            const list = this.companions(gameNow);
            let did = 0;
            const hero = gameNow.state?.player;

            for (const companion of list) {
                this.ensure(companion);
                if (companion.hp <= 0) continue;
                const badlyHurt = companion.hp <= companion.maxHp * 0.6;

                if (badlyHurt) {
                    const potion = companion.pack.potion.shift();
                    const food = potion ? null : companion.pack.food.shift();
                    const spell = companion.spells.find(name => HEALING.has(name));
                    if (potion) {
                        const missing = companion.maxHp - companion.hp;
                        const amount = Math.min(missing, potion.power + Math.round(companion.wis / 4));
                        companion.hp = Math.min(companion.maxHp, companion.hp + amount);
                        window.MusicSystem?.playSFX?.('drink');
                        base.say(gameNow, `${companion.name} drinks ${potion.name} and restores ${amount} health. ${companion.hp} of ${companion.maxHp} now.`, 'magic');
                        did += 1;
                    } else if (food) {
                        const missing = companion.maxHp - companion.hp;
                        const amount = Math.min(missing, food.power);
                        companion.hp = Math.min(companion.maxHp, companion.hp + amount);
                        window.MusicSystem?.playSFX?.('eat');
                        base.say(gameNow, `${companion.name} eats ${food.name} and feels better: ${amount} health back, ${companion.hp} of ${companion.maxHp}.`, 'system');
                        did += 1;
                    } else if (spell && companion.mp >= 4) {
                        this.castHeal(gameNow, companion, spell);
                        did += 1;
                    }
                }

                // And the hero: a companion that can mend mends the one it follows.
                if (hero && Number(hero.hp) <= Number(hero.maxHp) * 0.6) {
                    const spell = companion.spells.find(name => HEALING.has(name));
                    if (spell && companion.mp >= 4) {
                        this.castOnHero(gameNow, companion, spell);
                        did += 1;
                    }
                }
            }
            if (did) gameNow.updateHUD?.();
            return did;
        };

        /* ── the panel says who they are ──────────────────────────────────── */

        base.open = function () {
            const gameNow = companionsGame();
            const list = this.companions(gameNow);
            const panel = document.getElementById('companion-panel');
            const summary = document.getElementById('companion-summary');
            const box = document.getElementById('companion-list');
            if (summary) {
                summary.textContent = list.length
                    ? `${list.length} companion${list.length === 1 ? ' travels' : 's travel'} with you. Say stay here to leave one in a place, or follow me to call them back.`
                    : 'You travel alone for now. Companions join you after victories.';
            }
            if (box) {
                box.innerHTML = '';
                for (const companion of list) {
                    this.ensure(companion);
                    const row = document.createElement('div');
                    row.className = 'companion-row';
                    const attributes = ATTRIBUTES.map(key => `${NAMES[key]} ${companion[key]}`).join(', ');
                    const gear = [companion.weapon, companion.armour, companion.weaponBonus ? `+${companion.weaponBonus}` : ''].filter(Boolean).join(' ');
                    const pack = [companion.pack.potion.length ? `${companion.pack.potion.length} potion${companion.pack.potion.length === 1 ? '' : 's'}` : '',
                        companion.pack.food.length ? `${companion.pack.food.length} food` : '',
                        companion.pack.other.length ? `${companion.pack.other.length} kept` : ''].filter(Boolean).join(', ');
                    row.textContent = `${companion.name} — ${companion.kind}, level ${companion.level}. Health ${companion.hp} of ${companion.maxHp}, magic ${companion.mp} of ${companion.maxMp}. `
                        + `${attributes}. Attack ${companion.attack + companion.weaponBonus}${gear ? ` (${gear})` : ''}, guard ${companion.defence}. `
                        + `Spells: ${companion.spells.join(', ') || 'none yet'}.${pack ? ` Carrying: ${pack}.` : ''} ${this.whereabouts(companion, gameNow)}`;
                    box.appendChild(row);
                }
            }
            if (panel) panel.classList.remove('hidden');
            return list;
        };

        base.readAloud = function () {
            const gameNow = companionsGame();
            const list = this.companions(gameNow);
            if (!list.length) {
                const line = 'You travel alone for now. Companions join you after victories.';
                window.GestureAccessibility?.speak?.(line, false, 'system');
                return line;
            }
            const line = list.map(companion => {
                this.ensure(companion);
                const attributes = ATTRIBUTES.map(key => `${NAMES[key]} ${companion[key]}`).join(', ');
                return `${companion.name}, ${companion.kind}, level ${companion.level}, health ${companion.hp} of ${companion.maxHp}, ${attributes}. ${this.whereabouts(companion, gameNow)}`;
            }).join(' ');
            window.GestureAccessibility?.speak?.(line, false, 'system');
            return line;
        };

        /* ── the shield wall has to mean something ────────────────────────── */

        const oldEnemyAttack = game.enemyAttack?.bind(game);
        if (oldEnemyAttack) {
            game.enemyAttack = function (...args) {
                const guard = this.state.companionGuard;
                const guardCompanion = guard ? (this.state.companions || []).find(entry => entry.name === guard && entry.hp > 0) : null;
                if (guardCompanion) {
                    this.state.companionGuard = null;
                    // The blow lands on the shield: the companion takes a part of it and
                    // the hero is spared the whole of it.
                    const share = Math.max(1, Math.round((this.state.enemy?.attack || 4) * 0.6));
                    guardCompanion.hp = Math.max(0, guardCompanion.hp - Math.max(1, share - guardCompanion.defence));
                    this.addNarrative?.(`${guardCompanion.name} takes the blow on the shield — ${guardCompanion.hp} of ${guardCompanion.maxHp} health left.`, 'combat');
                    window.MusicSystem?.playSFX?.('hit');
                    this.updateHUD?.();
                    return undefined;
                }
                return oldEnemyAttack(...args);
            };
        }

        // The panel and the read-aloud are wired already; the rows now say more.
        return base;
    }

    window.CompanionAttributes = { ATTRIBUTES, NAMES, TRADE_ATTRIBUTES, wobble, kindOf, install };

    const start = () => install();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
