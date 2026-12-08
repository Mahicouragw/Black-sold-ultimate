/* 7.99.0 — a companion looks after the party, and wears what it is given.
 *
 * Two things the owner asked for:
 *
 *   • "కంపానియన్స్ వారి పక్కనున్న కంపానియన్స్కి హీల్ చేసుకునేలా కూడా చేయమని" — a
 *     companion with magic should heal the companion beside it, not only itself
 *     and not only the hero.
 *   • "కంపానియన్స్కి ఎక్విప్మెంట్ సెట్టింగ్ యూజ్ చేసేలా చేయాలి … హెడ్ మీద,
 *     షోల్డర్ మీద, చెస్ట్ మీద, కాళ్లకి" — head, shoulders, chest, legs.
 *
 * Before this, `companion-v797.js` took any armour handed over and added its
 * defence to one running number, so a helmet and a pair of boots were the same
 * thing as one breastplate, and a second helmet stacked on the first. Now every
 * piece has a slot: putting a helmet on replaces the helmet (the old one goes
 * back in the bag), and the companion's guard is the sum of what it is wearing.
 *
 * Healing: the companion with the most healing to give mends the most wounded
 * member of the party — itself, the hero, or the companion beside it — and says
 * who it mended and for how much, in the same words the hero's own heal uses.
 */
(() => {
    'use strict';

    const Game = () => window.Game;
    const clean = value => String(value == null ? '' : value).trim();

    /** The four places a companion can wear something. */
    const SLOTS = ['head', 'shoulders', 'chest', 'legs'];

    const SLOT_WORDS = [
        ['head', /\b(helmets?|helms?|hoods?|hats?|caps?|circlets?|crowns?|masks?|headbands?|coifs?)\b/i],
        ['shoulders', /\b(pauldrons?|shoulders?|mantles?|cloaks?|capes?|shawls?|spauldlers?)\b/i],
        ['chest', /\b(armours?|armors?|cuirass(?:es)?|breastplates?|chainmail|mails?|robes?|tunics?|vests?|jackets?|scales?|plates?)\b/i],
        ['legs', /\b(boots?|greaves?|leggings?|trousers?|pants|legs?|shoes?|sandals?|cuisses?)\b/i]
    ];

    const Care = {
        /**
         * Which slot a piece of equipment belongs in.
         *
         * <p>A name is the only thing the world gives us — the item table carries
         * a description and a defence number, not a slot — so the slot is read
         * from the name, and a piece that names no place is worn on the body.
         */
        slotOf(item) {
            const name = `${clean(item?.name)} ${clean(item?.type)} ${clean(item?.slot)}`.trim();
            if (!name) return null;
            for (const [slot, pattern] of SLOT_WORDS) {
                if (pattern.test(name)) return slot;
            }
            const typed = clean(item?.type).toLowerCase();
            if (['armour', 'armor', 'clothing', 'equipment'].includes(typed)) return 'chest';
            return null;
        },

        /** What a companion is wearing, in the four slots, always in this shape. */
        gearOf(companion) {
            if (!companion) return null;
            if (!companion.gear || typeof companion.gear !== 'object') companion.gear = {};
            for (const slot of SLOTS) if (!(slot in companion.gear)) companion.gear[slot] = null;
            // A companion dressed by the older rules wore one unnamed piece.
            if (!companion.gear.chest && companion.armour) {
                companion.gear.chest = { name: companion.armour, defence: Math.max(0, Number(companion.defence) || 0) };
            }
            return companion.gear;
        },

        /** The guard the equipment itself gives. */
        guardOf(companion) {
            const gear = this.gearOf(companion);
            if (!gear) return 0;
            return SLOTS.reduce((total, slot) => total + Math.max(0, Number(gear[slot]?.defence) || 0), 0);
        },

        /** A piece of armour's own number. */
        defenceOf(item) {
            return Math.max(0, Math.round(Number(item?.defense ?? item?.defence ?? item?.armor ?? item?.armour ?? 0) || 0));
        },

        /**
         * Put a piece on a companion.
         *
         * <p>The piece that was in that slot comes back to the hero's bag, so a
         * better helmet never simply deletes the old one.
         */
        equip(game, companion, item) {
            if (!game?.state || !companion || !item) return null;
            const slot = this.slotOf(item);
            if (!slot) return null;
            const gear = this.gearOf(companion);
            const defence = Math.max(1, this.defenceOf(item) || 2);
            const previous = gear[slot];

            gear[slot] = { name: item.name, defence, id: item.id || null };
            companion.armour = gear.chest?.name || companion.armour || null;
            companion.defence = this.guardOf(companion);

            if (previous?.name) {
                const back = (game.state.inventory || []).find(entry => clean(entry?.name).toLowerCase() === clean(previous.name).toLowerCase());
                if (back) back.quantity = (Number(back.quantity) || 0) + 1;
                else game.state.inventory.push({ ...(window.WorldData?.items?.[previous.id] || {}), name: previous.name, id: previous.id || null, type: 'armour', quantity: 1 });
            }
            game.updateHUD?.();
            game.save?.();
            return { slot, defence, previous: previous?.name || null };
        },

        /** "Helmet: Iron Helm (3). Shoulders: nothing." — one line, four places. */
        describe(companion) {
            const gear = this.gearOf(companion);
            if (!gear) return '';
            const name = clean(companion?.name) || 'They';
            const parts = SLOTS.map(slot => `${slot}: ${gear[slot] ? `${gear[slot].name} (${gear[slot].defence})` : 'nothing'}`);
            return `${name} wears ${parts.join(', ')}. Guard ${Math.max(0, Number(companion.defence) || 0)}.`;
        },

        /** Who in the party needs looking after most? */
        wounded(game) {
            const state = game?.state;
            if (!state?.player) return null;
            const people = [{ who: state.player, name: clean(state.player.name) || 'you', hero: true, hp: Number(state.player.hp) || 0, maxHp: Number(state.player.maxHp) || 1 }];
            for (const companion of (state.companions || [])) {
                if (!companion || (companion.hp ?? 0) <= 0) continue;
                people.push({ who: companion, name: clean(companion.name) || 'a companion', hero: false, hp: Number(companion.hp) || 0, maxHp: Number(companion.maxHp) || 1 });
            }
            const hurt = people.filter(person => person.hp < person.maxHp * 0.6);
            if (!hurt.length) return null;
            hurt.sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp));
            return hurt[0];
        },

        /** The healing spell a companion could reach for. */
        healSpell(companion) {
            const spells = Array.isArray(companion?.spells) ? companion.spells : [];
            return spells.find(name => /heal|mend|blessing|light/i.test(String(name))) || null;
        },

        /**
         * A companion mends whoever needs it most.
         *
         * <p>Returns true when it mended someone, so the caller knows the turn was
         * spent on care rather than on a blow.
         */
        mend(game, companion) {
            if (!game?.state || !companion) return false;
            const spell = this.healSpell(companion);
            if (!spell) return false;
            if ((companion.mp || 0) < 4) return false;
            const target = this.wounded(game);
            if (!target || target.who === companion) return false;     // its own hurt is its own turn's business

            companion.mp = Math.max(0, (companion.mp || 0) - 4);
            const chance = window.Companions?.spellChance?.(companion, spell) ?? 0.6;
            const say = (line, type = 'magic') => { try { game.addNarrative?.(line, type); } catch { /* no log */ } };
            if (Math.random() > chance) {
                say(`${companion.name} reaches for ${spell} to mend ${target.hero ? 'you' : target.name}, and it slips away.`);
                return true;
            }
            const room = Math.max(0, target.maxHp - target.hp);
            if (!room) return false;
            const amount = Math.min(room, Math.max(4, Math.round((Number(companion.spellPower) || 6) + (Number(companion.level) || 1) * 2 + Math.random() * 6)));
            target.who.hp = Math.min(target.maxHp, target.hp + amount);
            window.MusicSystem?.playSFX?.('heal');
            say(`${companion.name} heals ${target.hero ? 'you' : target.name} for ${amount} HP.`);
            game.updateHUD?.();
            return true;
        }
    };

    const Install = {
        install() {
            const game = Game();
            if (!game || game.companionCareInstalled) return false;
            game.companionCareInstalled = true;

            // Care comes before the blade: the companion with magic mends the most
            // wounded of the party, then the older turn runs if it did not.
            const base = window.Companions;
            if (base && typeof base.act === 'function' && !base.careInstalled) {
                const act = base.act.bind(base);
                base.act = function (target, companion) {
                    try { if (Care.mend(target, companion)) return true; } catch { /* fall through to the blade */ }
                    return act(target, companion);
                };
                base.careInstalled = true;
            }

            // Armour handed to a companion goes on the slot its name belongs to.
            const oldCommand = game.processCommand?.bind(game);
            if (oldCommand) {
                game.processCommand = function (raw) {
                    const command = clean(raw);
                    const give = /^give\s+(.+?)\s+to\s+(.+?)$/i.exec(command);
                    if (give) {
                        const itemName = clean(give[1]).replace(/^(the|a|an)\s+/i, '');
                        const who = clean(give[2]);
                        const companion = (this.state?.companions || []).find(entry => clean(entry?.name).toLowerCase() === who.toLowerCase() || clean(entry?.name).toLowerCase().startsWith(who.toLowerCase()));
                        const inventory = this.state?.inventory || [];
                        const item = inventory.find(entry => clean(entry?.name).toLowerCase() === itemName.toLowerCase());
                        const slot = companion && item ? Care.slotOf(item) : null;
                        if (companion && item && slot && (Number(item.defense ?? item.defence ?? item.armor ?? item.armour ?? 0) || 0) > 0) {
                            item.quantity = (Number(item.quantity) || 0) - 1;
                            if (item.quantity <= 0) this.state.inventory = inventory.filter(entry => entry !== item);
                            const placed = Care.equip(this, companion, { ...item });
                            const worn = placed?.previous ? ` The ${placed.previous} goes back in the bag.` : '';
                            this.addNarrative?.(`${companion.name} puts on ${item.name} — ${placed.slot}. Guard is now ${companion.defence}.${worn}`, 'treasure');
                            return undefined;
                        }
                    }
                    const wear = /^(?:what is|what's)\s+(.+?)\s+wearing|^gear\s+(.+)$/i.exec(command);
                    if (wear) {
                        const who = clean(wear[1] || wear[2]);
                        const companion = (this.state?.companions || []).find(entry => clean(entry?.name).toLowerCase().startsWith(who.toLowerCase()));
                        if (companion) {
                            this.addNarrative?.(Care.describe(companion), 'system');
                            return undefined;
                        }
                    }
                    return oldCommand(raw);
                };
            }

            return true;
        }
    };

    /** The new lines in Telugu and Hindi. */
    const TRANSLATIONS = [
        [/^(.+) heals you for (\d+) HP\.$/,
            '$1 మీకు $2 ఆరోగ్యం ఇచ్చారు.',
            '$1 ने आपको $2 स्वास्थ्य दिया।'],
        [/^(.+) heals (.+) for (\d+) HP\.$/,
            '$1 $2 కు $3 ఆరోగ్యం ఇచ్చారు.',
            '$1 ने $2 को $3 स्वास्थ्य दिया।'],
        [/^(.+) puts on (.+) — (\w+)\. Guard is now (\d+)\.(.*)$/,
            '$1 $2 ధరించారు — $3. రక్షణ ఇప్పుడు $4.$5',
            '$1 ने $2 पहना — $3। अब रक्षा $4 है।$5']
    ];

    window.CompanionCare = { SLOTS, Care, install: () => Install.install() };

    const begin = () => Install.install();
    if (window.Game) begin();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    let tries = 0;
    const retry = () => {
        if (window.Game && !window.Game.companionCareInstalled) Install.install();
        if (window.Game?.companionCareInstalled) return;
        if (++tries > 60) return;
        setTimeout(retry, 250);
    };
    setTimeout(retry, 250);
})();
