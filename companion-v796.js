/* 7.96.0 — companions that are people, not scenery.
 *
 * The owner's report, one long list, and every item of it the same complaint:
 * a companion was a number that hit things. It had no trade, no weapon, no
 * spells, no memory of where it was standing, and no way to be spoken to. It
 * could not be left somewhere and called back, and if it was ever separated from
 * the hero, nothing in the game could tell you where it had got to.
 *
 * Now:
 *
 *   • every companion has a trade — Warrior, Healer, Rogue, Ranger or Mage — and
 *     with it its own attributes, its own spells and its own way of fighting;
 *   • you can hand it a weapon ("give sword to Anu"), and it fights better with
 *     one in its hand;
 *   • you can talk to it, as you would talk to anybody in a room;
 *   • you can tell it to stay where it is ("stay here"), and it stays, and you
 *     can call it back ("follow me");
 *   • you can ask it where it is, and it answers with the place it is standing
 *     in, the distance from you in steps, in miles and in kos, and the first way
 *     to walk to reach it;
 *   • in a fight it attacks — and misses, which is said out loud, as a miss
 *     should be — casts the spells of its trade, heals itself when it is badly
 *     hurt (in a fight or out of one, with the sound of healing and the number
 *     restored), and earns experience beside you, which is said as it is earned.
 *
 * A spell can fail. It fails less often for a companion who is good at it: the
 * chance comes from the companion's level, its trade and its intelligence, so a
 * well-kept companion is a reliable one — but never a certain one.
 */
(() => {
    'use strict';

    const clean = value => String(value == null ? '' : value).trim();
    const el = id => document.getElementById(id);
    const Game = () => window.Game;
    const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

    /** One step of the map, in the units a traveller would use. */
    const MILES_PER_STEP = 0.25;
    const MILES_PER_KOS = 2;

    const TRADES = {
        Warrior: {
            key: 'Warrior', weapon: 'a sword', str: 14, dex: 10, int: 6,
            spells: ['Shield Bash'], line: 'Keep behind me. I have done this before.'
        },
        Healer: {
            key: 'Healer', weapon: 'a staff', str: 6, dex: 8, int: 15,
            spells: ['Mend', 'Blessing'], line: 'Stand still a moment. Let me see that arm.'
        },
        Rogue: {
            key: 'Rogue', weapon: 'a knife', str: 10, dex: 16, int: 9,
            spells: ['Cheap Shot'], line: 'I will be where they are not looking.'
        },
        Ranger: {
            key: 'Ranger', weapon: 'a bow', str: 10, dex: 14, int: 10,
            spells: ['Aimed Shot', 'Mend'], line: 'The wood is quiet today. That is not always good.'
        },
        Mage: {
            key: 'Mage', weapon: 'a rod', str: 5, dex: 9, int: 17,
            spells: ['Spark', 'Mend'], line: 'Give me a moment and a clear line of sight.'
        }
    };
    const HEALING = new Set(['Mend', 'Blessing']);
    const ATTACK_SPELLS = new Set(['Shield Bash', 'Cheap Shot', 'Aimed Shot', 'Spark']);

    function tradeOf(companion) {
        const text = `${clean(companion?.name)} ${clean(companion?.kind)} ${clean(companion?.role)}`.toLowerCase();
        if (/healer|priest|cleric|monk|nun|sister/.test(text)) return TRADES.Healer;
        if (/rogue|thief|shadow|assassin|knife/.test(text)) return TRADES.Rogue;
        if (/ranger|hunter|forest|tracker|bow/.test(text)) return TRADES.Ranger;
        if (/mage|wizard|witch|sorcer|elf|spark|seer/.test(text)) return TRADES.Mage;
        return TRADES.Warrior;
    }

    const Companion = {
        TRADES,
        trades: Object.keys(TRADES),

        /** Fill in everything a companion needs, once, without losing what it has. */
        ensure(companion) {
            if (!companion || typeof companion !== 'object') return null;
            const trade = tradeOf(companion);
            companion.kind = companion.kind || trade.key;
            companion.level = Math.max(1, Number(companion.level) || 1);
            companion.xp = Math.max(0, Number(companion.xp) || 0);
            companion.maxHp = Math.max(10, Number(companion.maxHp) || (60 + companion.level * 10));
            companion.hp = Number.isFinite(Number(companion.hp)) ? Number(companion.hp) : companion.maxHp;
            companion.attack = Math.max(1, Number(companion.attack) || 10);
            companion.str = Number(companion.str) || trade.str;
            companion.dex = Number(companion.dex) || trade.dex;
            companion.int = Number(companion.int) || trade.int;
            companion.maxMp = Math.max(0, Number(companion.maxMp) || (10 + companion.level * 5));
            companion.mp = Number.isFinite(Number(companion.mp)) ? Number(companion.mp) : companion.maxMp;
            companion.weapon = companion.weapon || null;
            companion.weaponBonus = Number(companion.weaponBonus) || 0;
            companion.spells = Array.isArray(companion.spells) && companion.spells.length ? companion.spells : [...trade.spells];
            if (companion.following === undefined) companion.following = true;
            if (companion.home === undefined) companion.home = null;
            // The old game healed the hero with a number called `heal`; that is now
            // a spell in the companion's own list, and the number goes with it.
            if (companion.heal && !companion.spellPower) companion.spellPower = Math.max(8, Number(companion.heal) || 12);
            companion.spellPower = Math.max(6, Number(companion.spellPower) || (8 + companion.level * 3));
            return companion;
        },

        companions(game = Game()) {
            const list = (game?.state?.companions || []).filter(c => c && c.name);
            list.forEach(entry => this.ensure(entry));
            return list;
        },

        /** Where a companion is standing: at the hero's side, or where it was left. */
        placeOf(companion, game = Game()) {
            if (!companion.home) return clean(game?.state?.location);
            return clean(companion.home);
        },

        isHere(companion, game = Game()) {
            return Boolean(companion) && companion.hp > 0 && !companion.home && companion.following !== false;
        },

        nameOf(placeId) {
            return clean(window.WorldData?.locations?.[placeId]?.name) || placeId || 'somewhere unknown';
        },

        /**
         * How far it is, in the units a traveller uses.
         *
         * <p>A step is a room. Four steps make a mile, two miles make a kos — the
         * old measure a carter would use for a morning's walk.
         */
        distance(fromId, toId) {
            const places = window.WorldData?.locations || {};
            const from = clean(fromId), to = clean(toId);
            if (!from || !to || !places[from] || !places[to]) return null;
            if (from === to) return { steps: 0, miles: 0, kos: 0, first: null };
            const seen = new Set([from]);
            const queue = [{ id: from, steps: 0, first: null }];
            for (let i = 0; i < queue.length; i++) {
                const { id, steps, first } = queue[i];
                for (const [direction, next] of Object.entries(places[id]?.exits || {})) {
                    if (!next || seen.has(next)) continue;
                    if (next === to) {
                        const total = steps + 1;
                        const miles = Math.round(total * MILES_PER_STEP * 10) / 10;
                        return { steps: total, miles, kos: Math.round((miles / MILES_PER_KOS) * 10) / 10, first: first || direction };
                    }
                    seen.add(next);
                    queue.push({ id: next, steps: steps + 1, first: first || direction });
                }
            }
            return null;
        },

        /** The sentence a companion answers "where are you" with. */
        whereabouts(companion, game = Game()) {
            const here = clean(game?.state?.location);
            const there = this.placeOf(companion, game);
            const name = companion.name;
            if (!there || there === here) {
                return `${name} is here with you, at ${this.nameOf(here)}.`;
            }
            const far = this.distance(here, there);
            const place = this.nameOf(there);
            if (!far) {
                return `${name} is staying at ${place}. That is not on a road from here — ask a guide, or take the long way round.`;
            }
            const walk = far.first ? ` Walk ${far.first} to start.` : '';
            if (far.steps === 0) return `${name} is here with you, at ${place}.`;
            const unit = far.steps === 1 ? 'step' : 'steps';
            return `${name} is staying at ${place}, ${far.steps} ${unit} from you — about ${far.miles} ${far.miles === 1 ? 'mile' : 'miles'}, `
                + `${far.kos} ${far.kos === 1 ? 'kos' : 'kos'}.${walk}`;
        },

        /** The chance a swing lands: better weapon, quicker hands, bigger level. */
        hitChance(companion) {
            return clamp(0.72 + companion.dex / 300 + companion.weaponBonus / 120 + companion.level * 0.01, 0.35, 0.95);
        },

        /** The chance a spell works: the trade, the level and the wits behind it. */
        spellChance(companion, spell) {
            const trade = tradeOf(companion);
            const native = trade.spells.includes(spell) ? 0.12 : 0;
            const healing = HEALING.has(spell) && companion.kind === 'Healer' ? 0.1 : 0;
            return clamp(0.55 + native + healing + companion.level * 0.025 + companion.int / 260, 0.3, 0.95);
        },

        say(game, text, type = 'combat') {
            try { game.addNarrative(text, type); } catch { /* the log is optional */ }
            return text;
        },

        /** What one companion does on its turn. */
        act(game, companion) {
            this.ensure(companion);
            const enemy = game.state.enemy;
            if (!enemy || enemy.hp <= 0) return null;

            // Badly hurt: a companion looks after itself before it looks after the fight.
            const hurt = companion.hp <= companion.maxHp * 0.4;
            const healSpell = companion.spells.find(name => HEALING.has(name));
            if (hurt && healSpell && companion.mp >= 4) {
                return this.castHeal(game, companion, healSpell, enemy);
            }

            const spell = companion.spells.find(name => ATTACK_SPELLS.has(name));
            if (spell && companion.mp >= 5 && Math.random() < 0.35) {
                return this.castAttack(game, companion, spell, enemy);
            }

            const chance = this.hitChance(companion);
            const weapon = companion.weapon ? ` with ${companion.weapon}` : '';
            if (Math.random() > chance) {
                window.MusicSystem?.playSFX?.('miss');
                return this.say(game, `${companion.name} swings at ${enemy.name}${weapon} and misses.`);
            }
            const damage = Math.max(1, Math.round(companion.attack + companion.weaponBonus + Math.random() * 5));
            const applied = game.applyEnemyDamage?.(damage, companion.name) ?? damage;
            window.MusicSystem?.playSFX?.('attack');
            game.updateEnemyHUD?.();
            return this.say(game, `${companion.name} hits ${enemy.name}${weapon} for ${applied} damage.`);
        },

        /** Healing, with the sound of it and the number it gave back. */
        castHeal(game, companion, spell, enemy = null) {
            const chance = this.spellChance(companion, spell);
            companion.mp = Math.max(0, companion.mp - 4);
            if (Math.random() > chance) {
                return this.say(game, `${companion.name} reaches for ${spell}, and it slips away.`);
            }
            const missing = companion.maxHp - companion.hp;
            const amount = Math.min(missing, Math.round(companion.spellPower + companion.level * 2 + Math.random() * 6));
            companion.hp = Math.min(companion.maxHp, companion.hp + amount);
            window.MusicSystem?.playSFX?.('heal');
            game.updateHUD?.();
            return this.say(game, `${companion.name} casts ${spell} and restores ${amount} health. `
                + `${companion.hp} of ${companion.maxHp} now.`, 'magic');
        },

        /** An attacking spell. */
        castAttack(game, companion, spell, enemy) {
            const chance = this.spellChance(companion, spell);
            companion.mp = Math.max(0, companion.mp - 5);
            if (Math.random() > chance) {
                return this.say(game, `${companion.name} begins ${spell}, and the words come apart.`);
            }
            const damage = Math.max(2, Math.round(companion.spellPower + companion.int / 2 + Math.random() * 8));
            const applied = game.applyEnemyDamage?.(damage, companion.name) ?? damage;
            window.MusicSystem?.playSFX?.('magic');
            game.updateEnemyHUD?.();
            return this.say(game, `${companion.name} casts ${spell} at ${enemy.name} for ${applied} damage.`, 'magic');
        },

        /** Out of a fight a companion mends itself, too — the owner asked for it. */
        tend(game = Game()) {
            const list = this.companions(game);
            let healed = 0;
            for (const companion of list) {
                if (companion.hp <= 0) continue;
                if (companion.hp > companion.maxHp * 0.5) continue;
                const spell = companion.spells.find(name => HEALING.has(name));
                if (!spell || companion.mp < 4) continue;
                const chance = this.spellChance(companion, spell);
                companion.mp = Math.max(0, companion.mp - 4);
                if (Math.random() > chance) { this.say(game, `${companion.name} mutters ${spell} and gives it up.`, 'system'); continue; }
                const missing = companion.maxHp - companion.hp;
                const amount = Math.min(missing, Math.round(companion.spellPower + companion.level * 2));
                companion.hp = Math.min(companion.maxHp, companion.hp + amount);
                healed += 1;
                window.MusicSystem?.playSFX?.('heal');
                this.say(game, `${companion.name} casts ${spell} and restores ${amount} health. ${companion.hp} of ${companion.maxHp} now.`, 'magic');
            }
            if (healed) game.updateHUD?.();
            return healed;
        },

        /** Experience, said as it is earned. */
        award(game, amount) {
            const xp = Math.max(1, Math.round(Number(amount) || 1));
            for (const companion of this.companions(game)) {
                if (!this.isHere(companion, game)) continue;
                companion.xp += xp;
                this.say(game, `${companion.name} earns ${xp} experience.`);
                const needed = companion.level * 30;
                if (companion.xp >= needed) {
                    companion.xp -= needed;
                    companion.level += 1;
                    companion.maxHp += 8;
                    companion.hp = companion.maxHp;
                    companion.attack += 2;
                    companion.maxMp += 3;
                    companion.mp = companion.maxMp;
                    window.MusicSystem?.playSFX?.('levelup');
                    this.say(game, `${companion.name} has grown to level ${companion.level}: attack ${companion.attack}, health ${companion.maxHp}.`, 'treasure');
                }
            }
            game.save?.();
        },

        /** Hand something over: a weapon is strapped on, anything else is carried. */
        give(game, companion, item) {
            this.ensure(companion);
            const inventory = game.state.inventory || [];
            const slot = inventory.find(entry => entry.name.toLowerCase() === clean(item).toLowerCase() && entry.quantity > 0);
            if (!slot) {
                game.addNarrative(`You are not carrying anything called "${item}".`, 'system');
                return false;
            }
            const isWeapon = String(slot.type || '').toLowerCase() === 'weapon' || Number(slot.attack) > 0;
            if (!isWeapon) {
                game.addNarrative(`${companion.name} turns ${slot.name} over in their hands. It is not a weapon, but they will carry it.`, 'system');
                return true;
            }
            slot.quantity -= 1;
            if (slot.quantity <= 0) game.state.inventory = inventory.filter(entry => entry.quantity > 0);
            const bonus = Math.max(2, Math.round(Number(slot.attack) || 4));
            companion.weapon = slot.name;
            companion.weaponBonus = bonus;
            window.MusicSystem?.playSFX?.('pickup');
            game.addNarrative(`${companion.name} takes ${slot.name} and tests its balance. Attack is now ${companion.attack + bonus}.`, 'treasure');
            game.updateHUD?.();
            game.save?.();
            return true;
        },

        /** Talking to a companion is talking to a person. */
        talk(game, companion) {
            this.ensure(companion);
            const trade = tradeOf(companion);
            const weapon = companion.weapon ? `I have ${companion.weapon} in my hand.` : `I would fight better with ${trade.weapon} in my hand.`;
            const hurt = companion.hp <= companion.maxHp * 0.5 ? ' I am not at my best.' : '';
            const line = `${companion.name} (${companion.kind}, level ${companion.level}) says: "${trade.line} ${weapon}${hurt}"`;
            game.addNarrative(line, 'npc');
            const place = this.whereabouts(companion, game);
            game.addNarrative(place, 'system');
            return line;
        },

        /** The panel: everything about every companion, in one place. */
        open() {
            const game = Game();
            const list = this.companions(game);
            const panel = el('companion-panel');
            const summary = el('companion-summary');
            const box = el('companion-list');
            if (summary) {
                summary.textContent = list.length
                    ? `${list.length} companion${list.length === 1 ? ' travels' : 's travel'} with you. Say stay here to leave one in a place, or follow me to call them back.`
                    : 'You travel alone for now. Companions join you after victories.';
            }
            if (box) {
                box.innerHTML = '';
                for (const companion of list) {
                    const row = document.createElement('div');
                    row.className = 'companion-row';
                    const spells = companion.spells.join(', ') || 'no spells yet';
                    row.textContent = `${companion.name} — ${companion.kind}, level ${companion.level}. Health ${companion.hp} of ${companion.maxHp}. `
                        + `Attack ${companion.attack + companion.weaponBonus}${companion.weapon ? ` (${companion.weapon})` : ''}. Spells: ${spells}. ${this.whereabouts(companion, game)}`;
                    box.appendChild(row);
                }
            }
            if (panel) panel.classList.remove('hidden');
            return list;
        },

        readAloud() {
            const game = Game();
            const list = this.companions(game);
            if (!list.length) {
                const line = 'You travel alone for now. Companions join you after victories.';
                window.GestureAccessibility?.speak?.(line, false, 'system');
                return line;
            }
            const line = list.map(companion => `${companion.name}, ${companion.kind}, level ${companion.level}, health ${companion.hp} of ${companion.maxHp}. ${this.whereabouts(companion, game)}`).join(' ');
            window.GestureAccessibility?.speak?.(line, false, 'system');
            return line;
        },

        /** "stay here", "follow me", "where are you", "talk to Anu", "give sword to Anu". */
        command(game, raw) {
            const c = clean(raw).toLowerCase();
            const list = this.companions(game);
            // A companion answers to the whole of their name and to either half of
            // it: "talk to Anu", "talk to Brave" and "talk to Anu the Brave" are the
            // same request.
            const named = (text) => {
                const ask = clean(text).toLowerCase();
                if (!ask) return null;
                const keys = companion => [companion.name.toLowerCase(), ...companion.name.toLowerCase().split(/\s+/).filter(word => word.length > 2)];
                return list.find(companion => keys(companion).some(key => ask.includes(key))) || null;
            };

            if (/^(stay here|stay|stay put|wait here|hold here|stop here)$/.test(c) || /^stay (here|put)$/.test(c)) {
                const companion = list.find(entry => this.isHere(entry, game)) || list[0];
                if (!companion) { game.addNarrative('There is no companion with you to leave here.', 'system'); return true; }
                companion.home = clean(game.state.location);
                companion.following = false;
                game.addNarrative(`${companion.name} will wait at ${this.nameOf(companion.home)} until you come back for them.`, 'system');
                game.save?.();
                return true;
            }
            if (/^(follow me|follow|come here|come with me|come|join me|return to me)$/.test(c)) {
                const companion = named(c) || list.find(entry => entry.home) || list[0];
                if (!companion) { game.addNarrative('There is no companion to call.', 'system'); return true; }
                companion.home = null;
                companion.following = true;
                game.addNarrative(`${companion.name} falls in beside you again.`, 'system');
                game.save?.();
                return true;
            }
            if (/^(where are you|where is (my )?companion|where is the party|companions where|where is )/.test(c) || /^where is /.test(c)) {
                const companion = named(c) || list[0];
                if (!companion) { game.addNarrative('You travel alone. There is nobody to ask.', 'system'); return true; }
                game.addNarrative(this.whereabouts(companion, game), 'system');
                return true;
            }
            const talk = c.match(/^(?:talk to|speak to|speak with|talk with)\s+(.+)$/);
            if (talk) {
                const companion = named(talk[1]);
                if (companion) { this.talk(game, companion); return true; }
                return false;                               // somebody else in the room answers
            }
            const give = c.match(/^give\s+(.+?)\s+to\s+(.+)$/) || c.match(/^equip\s+(.+?)\s+with\s+(.+)$/);
            if (give) {
                const [, item, who] = c.startsWith('equip') ? [null, give[2], give[1]] : [null, give[1], give[2]];
                const companion = named(who);
                if (companion) { this.give(game, companion, item); return true; }
                return false;
            }
            if (/^(companions?|party|team status|companion status)$/.test(c)) {
                this.open();
                return true;
            }
            return false;
        },

        install() {
            const game = Game();
            if (!game || game.companionInstalled) return this;
            game.companionInstalled = true;

            /** The ones who are actually standing beside the hero. */
            game.presentCompanions = function () {
                return Companion.companions(this).filter(companion => Companion.isHere(companion, this));
            };

            game.companionTurn = function () {
                return this.combatSequence(async () => {
                    window.StarlightFair?.elf(this);
                    for (const companion of this.presentCompanions()) {
                        if (!this.state.enemy || this.state.enemy.hp <= 0) break;
                        Companion.act(this, companion);
                        this.updateHUD?.();
                    }
                    if (this.state.enemy && this.state.enemy.hp <= 0) await this.enemyDefeated();
                });
            };

            const oldDefeat = game.enemyDefeated.bind(game);
            game.enemyDefeated = async function (...args) {
                const enemy = this.state.enemy;
                const reward = Math.max(4, Math.round((enemy?.xp || enemy?.experience || 10) / 3) || 6);
                const answer = await oldDefeat(...args);
                // 8.10.0 — count what the monster was worth, and pay it when the
                // fight is over: experience is the reward for the battle, not a
                // line between two blows.
                this._companionXpBank = (Number(this._companionXpBank) || 0) + reward;
                Companion.flushXp?.(this);
                return answer;
            };

            // A fight that is run from still pays for what was killed first.
            const oldFlee = game.tryFlee?.bind(game);
            if (oldFlee) {
                game.tryFlee = function (...args) {
                    const answer = oldFlee(...args);
                    const settle = () => { try { window.Companion?.flushXp?.(this); } catch { /* no companions */ } };
                    if (answer && typeof answer.then === 'function') answer.then(settle, settle);
                    else settle();
                    return answer;
                };
            }

            const oldEnter = game.enterLocation.bind(game);
            game.enterLocation = function (...args) {
                const answer = oldEnter(...args);
                Companion.tend(this);
                return answer;
            };

            const oldCommand = game.processCommand.bind(game);
            game.processCommand = function (command) {
                const handled = Companion.command(this, command);
                if (handled === true) return undefined;
                return oldCommand(command);
            };

            el('btn-open-companions')?.addEventListener?.('click', () => this.open());
            el('btn-read-companions')?.addEventListener?.('click', () => this.readAloud());
            el('companion-panel')?.querySelector?.('.close-btn')?.addEventListener?.('click', () => el('companion-panel')?.classList.add('hidden'));
            this.companions(game);
            return this;
        }
    };

    window.Companions = Companion;

    function start() {
        Companion.install();
        setTimeout(() => {
            window.FeatureIntro?.offer?.({
                id: 'companions-796',
                title: '🛡️ Companions who answer',
                body: 'Companions now have a trade, a weapon and spells. You can give them a weapon, tell one to stay where it is, call it back, '
                    + 'and ask it where it is — it will say the place, the steps, the miles and the kos. In a fight they attack, miss out loud, '
                    + 'heal themselves and earn experience beside you.',
                action: 'See my companions',
                run: () => Companion.open()
            });
        }, 45000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
