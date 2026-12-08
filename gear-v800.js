/* 8.00.0 — worn things, for the hero and for the companions.
 *
 * The game already carried a `slot` on most pieces of equipment, but only a few
 * of them did anything: head, face, eyes, ears, back, waist and the two hands
 * were handled, gloves and boots were not, and a companion had one unnamed piece
 * of armour. Nothing checked whether a hero was strong enough to lift what they
 * were putting on.
 *
 * Here is the whole body, in one list, for both:
 *
 *   head · face · eyes · ears · neck · shoulders · chest · back · arms · hands
 *   fingers · waist · legs · feet · rightHand · leftHand
 *
 * A piece goes on the place its `slot` names, or the place its own name names
 * when the item data is silent. A piece that is replaced goes back into the bag.
 * What is worn gives what it carries — strength, dexterity, intelligence,
 * wisdom, health, magic, guard, damage — added once and taken off exactly when
 * the piece comes off. A piece that asks for strength or dexterity the wearer
 * does not have is refused by name and by number.
 */
(() => {
    'use strict';

    const Game = () => window.Game;
    const clean = value => String(value == null ? '' : value).trim();

    /** The body, in the order a player would walk down it. */
    const SLOTS = ['head', 'face', 'eyes', 'ears', 'neck', 'shoulders', 'chest', 'back', 'arms', 'hands', 'fingers', 'waist', 'legs', 'feet', 'rightHand', 'leftHand'];

    const LABELS = {
        head: 'head', face: 'face', eyes: 'eyes', ears: 'ears', neck: 'neck', shoulders: 'shoulders',
        chest: 'chest', back: 'back', arms: 'arms', hands: 'hands', fingers: 'fingers', waist: 'waist',
        legs: 'legs', feet: 'feet', rightHand: 'right hand', leftHand: 'left hand'
    };

    const NAME_RULES = [
        ['eyes', /\b(goggles|lenses|spectacles|eyepiece)\b/i],
        ['ears', /\b(earrings?|ear-?rings?|ear-?hoops?|earcuffs?)\b/i],
        ['face', /\b(mask|visor|veil|faceguard)\b/i],
        ['head', /\b(helmet|helm|hood|hat|cap|circlet|crown|coif|headband)\b/i],
        ['neck', /\b(necklace|amulet|torc|pendant|choker|collar)\b/i],
        ['shoulders', /\b(pauldrons?|shoulders?|mantles?|spauldlers?)\b/i],
        ['back', /\b(cloak|cape|shawl|mantle-cloak)\b/i],
        ['chest', /\b(armours?|armors?|cuirass(?:es)?|breastplates?|chainmail|mails?|robes?|tunics?|vests?|jackets?|plates?)\b/i],
        ['arms', /\b(bracers?|vambraces?|armguards?|armbands?|sleeves?)\b/i],
        ['hands', /\b(gloves?|gauntlets?|mittens?)\b/i],
        ['fingers', /\b(rings?|signets?|bands?)\b/i],
        ['waist', /\b(belts?|girdles?|sashes?)\b/i],
        ['legs', /\b(greaves?|leggings?|trousers?|pants|cuisses?|legwraps?)\b/i],
        ['feet', /\b(boots?|shoes?|sandals?|slippers?)\b/i]
    ];

    const ALIASES = {
        helmet: 'head', hat: 'head', hood: 'head', mask: 'face', visor: 'face', eyes: 'eyes',
        earrings: 'ears', leftear: 'ears', rightear: 'ears', ear: 'ears', neck: 'neck',
        shoulder: 'shoulders', mantle: 'shoulders', cloak: 'back', cape: 'back', waist: 'waist',
        legs: 'legs', feet: 'feet', boots: 'feet', gloves: 'hands', hands: 'hands', gauntlets: 'hands',
        fingers: 'fingers', ring: 'fingers', arms: 'arms', bracers: 'arms', chest: 'chest',
        armor: 'chest', armour: 'chest', robe: 'chest', torso: 'chest', righthand: 'rightHand',
        lefthand: 'leftHand', weapon: 'rightHand', shield: 'leftHand', bootsLegs: 'feet'
    };

    const Gear = {
        SLOTS,
        LABELS,

        /** Which place this piece belongs to. */
        slotOf(item) {
            if (!item) return null;
            const named = clean(item.slot).toLowerCase();
            if (named) {
                if (ALIASES[named]) return ALIASES[named];
                const exact = SLOTS.find(slot => slot.toLowerCase() === named);
                if (exact) return exact;
            }
            const type = clean(item.type).toLowerCase();
            if (['weapon', 'shield'].includes(type)) {
                const hands = clean(item.hands).toLowerCase();
                if (hands === 'left' || type === 'shield') return 'leftHand';
                return 'rightHand';
            }
            const name = clean(item.name);
            if (name) {
                for (const [slot, pattern] of NAME_RULES) if (pattern.test(name)) return slot;
            }
            if (['armor', 'armour', 'clothing'].includes(type)) return 'chest';
            if (type === 'accessory') return 'neck';
            return null;
        },

        /**
         * What a piece carries: attributes, health, magic, guard, damage.
         *
         * Only fields that mean a bonus are read. An item's bare `str`/`dex`/… are
         * the sacred-offering values the shrine reads, not something a body gains,
         * so they are never counted here.
         */
        bonusOf(item) {
            const nested = [
                item?.bonus, item?.bonuses, item?.stats, item?.attributes, item?.effects, item?.grants
            ].filter(entry => entry && typeof entry === 'object');
            const pick = (...keys) => {
                for (const key of keys) {
                    const direct = Number(item?.[key]);
                    if (Number.isFinite(direct) && direct !== 0) return Math.round(direct);
                    for (const bag of nested) {
                        const value = Number(bag?.[key]);
                        if (Number.isFinite(value) && value !== 0) return Math.round(value);
                    }
                }
                return 0;
            };
            return {
                str: pick('strength', 'bonusStrength', 'strBonus'),
                dex: pick('dexterity', 'bonusDexterity', 'dexBonus'),
                int: pick('intelligence', 'bonusIntelligence', 'intBonus'),
                wis: pick('wisdom', 'bonusWisdom', 'wisBonus'),
                hp: pick('health', 'bonusHealth', 'hpBonus'),
                mp: pick('mana', 'bonusMana', 'mpBonus'),
                guard: pick('defense', 'defence', 'guard', 'protection'),
                damage: pick('damage', 'weaponDamage')
            };
        },

        /** What a piece asks of the wearer before it can be worn. */
        needs(item) {
            const source = item?.requires && typeof item.requires === 'object' ? item.requires : {};
            const num = (...keys) => {
                for (const key of keys) {
                    const value = Number(item?.[key] ?? source[key]);
                    if (Number.isFinite(value) && value > 0) return Math.round(value);
                }
                return 0;
            };
            const needs = {
                str: num('requireStr', 'reqStr', 'strReq') || Math.round(Number(source.str) || 0),
                dex: num('requireDex', 'reqDex', 'dexReq') || Math.round(Number(source.dex) || 0),
                level: num('requireLevel', 'reqLevel', 'levelReq') || Math.round(Number(source.level) || 0)
            };
            // A weapon that names no requirement still needs an arm behind it:
            // a heavy blade wants strength, a bow wants a steady hand.
            if (!needs.str && !needs.dex && !needs.level) {
                const damage = Number(item?.damage) || 0;
                if (damage >= 20) {
                    const kind = clean(item?.weaponType).toLowerCase();
                    if (['bow', 'dagger', 'thrown'].includes(kind)) needs.dex = Math.round(damage / 4);
                    else needs.str = Math.round(damage / 5);
                }
            }
            return needs;
        },

        /** Can this wearer pick it up? Answers with the missing piece of the body. */
        check(who, item, { hero = true } = {}) {
            const needs = this.needs(item);
            const missing = [];
            if (needs.level && (Number(who?.level) || 1) < needs.level) missing.push(`level ${needs.level}`);
            if (needs.str && (Number(who?.str) || 0) < needs.str) missing.push(`${needs.str} strength`);
            if (needs.dex && (Number(who?.dex) || 0) < needs.dex) missing.push(`${needs.dex} dexterity`);
            if (!missing.length) return null;
            const name = clean(who?.name) || (hero ? 'you' : 'they');
            return `${clean(item?.name) || 'That piece'} wants ${missing.join(' and ')}. ${hero ? 'You have' : `${name} has`} ${Number(who?.str) || 0} strength and ${Number(who?.dex) || 0} dexterity.`;
        },

        /** The applied bonuses of a wearer, kept apart from their own numbers. */
        applied(who) {
            if (!who.__gearApplied || typeof who.__gearApplied !== 'object') who.__gearApplied = {};
            return who.__gearApplied;
        },

        /** Put a bonus on a wearer's own numbers, or take it off again. */
        apply(who, bonus, sign = 1) {
            if (!who || !bonus) return;
            for (const key of ['str', 'dex', 'int', 'wis', 'hp', 'mp']) {
                const amount = Number(bonus[key]) || 0;
                if (!amount) continue;
                const field = key === 'hp' ? 'maxHp' : key === 'mp' ? 'maxMp' : key;
                who[field] = (Number(who[field]) || 0) + sign * amount;
                if (key === 'hp') who.hp = Math.max(0, Math.min(who.hp ?? who.maxHp, who.maxHp));
                if (key === 'mp') who.mp = Math.max(0, Math.min(who.mp ?? who.maxMp, who.maxMp));
            }
            const guard = Number(bonus.guard) || 0;
            if (guard) who.defence = Math.max(0, (Number(who.defence) || 0) + sign * guard);
        },

        /** A wearer's worn pieces, always in the full shape. */
        worn(who) {
            if (!who) return null;
            if (!who.worn || typeof who.worn !== 'object') who.worn = {};
            for (const slot of SLOTS) if (!(slot in who.worn)) who.worn[slot] = null;
            return who.worn;
        },

        /** Does this piece want both hands? */
        isTwoHanded(item) {
            if (!item) return false;
            const hands = clean(item.hands).toLowerCase();
            return hands === 'both' || hands === 'two' || item.twoHanded === true
                || /^(both|two)$/i.test(clean(item.weaponType)) || Number(item.hands) === 2;
        },

        /** The name of the two-handed weapon a hero is holding, if any. */
        twoHanded(who, state) {
            if (!who) return null;
            const worn = this.worn(who);
            if (worn.rightHand && this.isTwoHanded(worn.rightHand)) return worn.rightHand.name;
            const held = clean(worn.rightHand?.name) || clean(who.rightHand) || clean(who.weapon);
            if (!held || held.startsWith('(')) return null;
            const data = window.WorldData?.items?.[held.toLowerCase()]
                || (state?.inventory || []).find(entry => clean(entry?.name).toLowerCase() === held.toLowerCase());
            return this.isTwoHanded(data) ? held : null;
        },

        /** Record a worn piece and add what it carries. No bag movement. */
        attach(who, item) {
            const slot = this.slotOf(item);
            if (!who || !slot) return null;
            const worn = this.worn(who);
            const bonus = this.bonusOf(item);
            worn[slot] = { name: item.name, id: item.id || null, bonus };
            this.apply(who, bonus, 1);
            return { slot, bonus };
        },

        /** Take a worn piece off by name (or from one slot). No bag movement. */
        detach(game, who, name, onlySlot) {
            const worn = this.worn(who);
            if (!who || !worn) return [];
            const wanted = clean(typeof name === 'string' ? name : name?.name).toLowerCase();
            const taken = [];
            for (const slot of SLOTS) {
                if (onlySlot && slot !== onlySlot) continue;
                const piece = worn[slot];
                if (!piece) continue;
                if (wanted && clean(piece.name).toLowerCase() !== wanted) continue;
                this.apply(who, piece.bonus, -1);
                worn[slot] = null;
                taken.push(slot);
            }
            if (taken.includes('leftHand') && clean(who.shield).toLowerCase() === wanted) who.shield = null;
            if (taken.includes('chest') && clean(who.armor).toLowerCase() === wanted) who.armor = null;
            return taken;
        },

        /** Take a piece off a wearer and give it back to the bag. */
        takeOff(game, who, slot) {
            const worn = this.worn(who);
            const piece = worn[slot];
            if (!piece) return null;
            this.detach(game, who, piece.name, slot);
            this.toBag(game, piece);
            return piece;
        },

        /** A piece going back into the hero's bag. */
        toBag(game, piece) {
            const inventory = game?.state?.inventory;
            if (!Array.isArray(inventory) || !piece) return;
            const existing = inventory.find(entry => entry && clean(entry.name).toLowerCase() === clean(piece.name).toLowerCase());
            if (existing) existing.quantity = (Number(existing.quantity) || 0) + 1;
            else inventory.push({ ...(window.WorldData?.items?.[piece.id] || {}), id: piece.id || null, name: piece.name, type: 'armour', quantity: 1 });
        },

        /**
         * Put a piece on a wearer.
         *
         * <p>Answers `{ slot, previous }` when it went on, a sentence when it was
         * refused, and `null` when the piece belongs nowhere.
         */
        wear(game, who, item, { hero = true } = {}) {
            if (!game?.state || !who || !item) return null;
            const slot = this.slotOf(item);
            if (!slot) return null;
            const refusal = this.check(who, item, { hero });
            if (refusal) return refusal;

            const worn = this.worn(who);
            const previous = worn[slot] || null;
            if (previous) this.takeOff(game, who, slot);

            const attached = this.attach(who, item);
            if (hero && ['rightHand', 'leftHand'].includes(slot) && who === game.state.player) {
                who.weapon = item.name;
                who.weaponDamage = Number(item.damage) || Number(who.weaponDamage) || 0;
            }
            if (hero && slot === 'chest') who.armor = item.name;
            if (slot === 'leftHand' && clean(item.type).toLowerCase() === 'shield') who.shield = item.name;
            return { slot, previous: previous?.name || null, bonus: attached.bonus };
        },

        /**
         * What a piece gives and what it asks for, in one plain sentence.
         * "Iron Helm gives +3 guard and +1 strength. It wants 8 strength."
         */
        reading(item) {
            if (!item) return '';
            const kind = this.slotOf(item);
            if (!kind) return '';
            const bonus = this.bonusOf(item);
            const parts = [];
            for (const [key, label] of [['guard', 'guard'], ['damage', 'damage'], ['str', 'strength'], ['dex', 'dexterity'], ['int', 'intelligence'], ['wis', 'wisdom'], ['hp', 'health'], ['mp', 'magic']]) {
                const amount = Number(bonus[key]) || 0;
                if (amount) parts.push(`${amount > 0 ? '+' : ''}${amount} ${label}`);
            }
            const needs = this.needs(item);
            const wants = [];
            if (needs.str) wants.push(`${needs.str} strength`);
            if (needs.dex) wants.push(`${needs.dex} dexterity`);
            if (needs.level) wants.push(`level ${needs.level}`);
            const gives = parts.length ? ` gives ${parts.join(', ')}.` : ' gives nothing but its weight.';
            const asks = wants.length ? ` It wants ${wants.join(' and ')}.` : '';
            return `${item.name} — ${this.LABELS[kind]}.${gives}${asks}`;
        },

        /** "Head: Iron Helm (+3 guard, +1 strength). Fingers: nothing." */
        describe(who) {
            const worn = this.worn(who);
            if (!worn) return '';
            const pieces = SLOTS
                .filter(slot => worn[slot])
                .map(slot => {
                    const piece = worn[slot];
                    const parts = [];
                    for (const [key, label] of [['str', 'strength'], ['dex', 'dexterity'], ['int', 'intelligence'], ['wis', 'wisdom'], ['hp', 'health'], ['mp', 'magic'], ['guard', 'guard'], ['damage', 'damage']]) {
                        const amount = Number(piece.bonus?.[key]) || 0;
                        if (amount) parts.push(`${amount > 0 ? '+' : ''}${amount} ${label}`);
                    }
                    return `${LABELS[slot]}: ${piece.name}${parts.length ? ` (${parts.join(', ')})` : ''}`;
                });
            const name = clean(who?.name) || 'You';
            return pieces.length ? `${name} wears — ${pieces.join('; ')}.` : `${name} wear nothing.`;
        }
    };

    const Install = {
        install() {
            const game = Game();
            if (!game || game.gearInstalled) return false;
            game.gearInstalled = true;

            // The hero puts things on through the whole body, not only the hand
            // and the chest the old two-slot code knew.
            const oldEquip = game.equipItem?.bind(game);
            const oldUnequip = game.unequipItem?.bind(game);

            game.equipItem = function (name) {
                const wanted = clean(name).toLowerCase();
                const inventory = this.state?.inventory || [];
                const item = inventory.find(entry => clean(entry?.name).toLowerCase() === wanted)
                    || inventory.find(entry => clean(entry?.name).toLowerCase().includes(wanted));
                const slot = item ? Gear.slotOf(item) : null;
                if (!item || !slot) return oldEquip ? oldEquip(name) : undefined;

                // A two-handed weapon holds both hands; nothing else fits beside it.
                if (slot === 'leftHand') {
                    const held = Gear.twoHanded(this.state.player, this.state);
                    if (held) {
                        this.addNarrative?.(`You hold the ${held} in both hands. Put it away before you take up ${item.name}.`, 'system');
                        return undefined;
                    }
                }
                const refusal = Gear.check(this.state.player, item, { hero: true });
                if (refusal) { this.addNarrative?.(refusal, 'system'); return undefined; }

                const previous = Gear.worn(this.state.player)[slot] || null;
                const legacy = ['weapon', 'armor', 'accessory'].includes(clean(item.type).toLowerCase());
                let answer;
                if (legacy && oldEquip) answer = oldEquip(name);
                else this.addNarrative?.(`You put on ${item.name} — ${Gear.LABELS[slot]}.`, 'item');

                Gear.attach(this.state.player, item);

                // Taking up a two-handed weapon frees the left hand.
                if (slot === 'rightHand' && Gear.isTwoHanded(item)) {
                    const left = Gear.worn(this.state.player).leftHand;
                    if (left) {
                        Gear.detach(this, this.state.player, left.name, 'leftHand');
                        this.addNarrative?.(`The ${left.name} comes off: the ${item.name} needs both hands.`, 'item');
                    }
                }
                if (previous) this.addNarrative?.(`${previous.name} comes off and goes back in the bag.`, 'item');
                this.updateHUD?.();
                try { this.save?.(); } catch { /* a stub in a test may not save */ }
                return answer;
            };

            game.unequipItem = function (name) {
                const wanted = clean(name).toLowerCase();
                const item = (this.state?.inventory || []).find(entry => clean(entry?.name).toLowerCase() === wanted)
                    || (this.state?.inventory || []).find(entry => clean(entry?.name).toLowerCase().includes(wanted));
                const off = item ? Gear.detach(this, this.state.player, item.name) : [];
                const answer = oldUnequip ? oldUnequip(name) : undefined;
                if (off.length) {
                    this.addNarrative?.(`You take off the ${item.name}.`, 'item');
                    this.updateHUD?.();
                    try { this.save?.(); } catch { /* a stub in a test may not save */ }
                }
                return answer;
            };


            // Every piece says what it gives, in the bag as well as on the body.
            const oldExamine = game.examineInventoryItem?.bind(game);
            if (oldExamine) {
                game.examineInventoryItem = function (query) {
                    const item = oldExamine(query);
                    if (!item) return item;
                    const sentence = Gear.reading(item);
                    if (sentence) this.addNarrative?.(sentence, 'item');
                    return item;
                };
            }

            const oldDetails = game.showInventoryItemDetails?.bind(game);
            if (oldDetails) {
                game.showInventoryItemDetails = function (query) {
                    const item = oldDetails(query);
                    if (!item) return item;
                    const sentence = Gear.reading(item);
                    if (sentence) this.addNarrative?.(sentence, 'item');
                    return item;
                };
            }

            // A companion wears the same body.
            const Care = window.CompanionCare?.Care;
            if (Care) {
                if (Array.isArray(Care.SLOTS)) Care.SLOTS.splice(0, Care.SLOTS.length, ...SLOTS);
                else Care.SLOTS = SLOTS.slice();
                const careSlotOf = Care.slotOf ? Care.slotOf.bind(Care) : () => null;
                Care.slotOf = item => Gear.slotOf(item) || careSlotOf(item);
                Care.equip = function (target, companion, item) {
                    if (!target?.state || !companion || !item) return null;
                    const slot = this.slotOf(item);
                    if (!slot) return null;
                    const refusal = Gear.check(companion, item, { hero: false });
                    if (refusal) return refusal;
                    const worn = Gear.worn(companion);
                    const previous = worn[slot] ? worn[slot].name : null;
                    const result = Gear.wear(target, companion, item, { hero: false });
                    if (!result || typeof result === 'string') return result || null;
                    return { slot, defence: Math.max(0, Number(companion.defence) || 0), previous };
                };
                Care.describe = function (companion) {
                    const line = Gear.describe(companion);
                    return `${line} Guard ${Math.max(0, Number(companion.defence) || 0)}.`;
                };
            }

            // `wear`, `worn` and `what am i wearing` read the whole body.
            const oldCommand = game.processCommand?.bind(game);
            if (oldCommand) {
                game.processCommand = function (raw) {
                    const text = clean(raw).toLowerCase().replace(/\s+/g, ' ');
                    if (/^(?:worn|gear|equipment|what am i wearing|what is worn)$/.test(text)) {
                        this.addNarrative?.(Gear.describe(this.state.player), 'system');
                        return undefined;
                    }
                    const who = /^(?:what is|what's)\s+(.+?)\s+wearing$/.exec(text);
                    if (who) {
                        const name = clean(who[1]).toLowerCase();
                        const companion = (this.state?.companions || []).find(entry => clean(entry?.name).toLowerCase().startsWith(name));
                        if (companion) { this.addNarrative?.(window.CompanionCare?.Care?.describe?.(companion) || Gear.describe(companion), 'system'); return undefined; }
                        if (['i', 'me', 'you'].includes(name)) { this.addNarrative?.(Gear.describe(this.state.player), 'system'); return undefined; }
                    }
                    return oldCommand(raw);
                };
            }

            return true;
        }
    };

    window.Gear = { Gear, SLOTS, LABELS, install: () => Install.install() };

    const begin = () => Install.install();
    if (window.Game) begin();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    let tries = 0;
    const retry = () => {
        if (window.Game && !window.Game.gearInstalled) Install.install();
        if (window.Game?.gearInstalled) return;
        if (++tries > 60) return;
        setTimeout(retry, 250);
    };
    setTimeout(retry, 250);
})();
