/* 7.99.0 — one turn each, in the order the owner asked for.
 *
 * The owner's rules, in his words:
 *
 *   • "ఒక్క రౌండ్లో ఒక్కసారి అటాక్ చేయాలి మాన్స్టర్ అయినా, కాంపెనియన్ అయినా, నేనైనా"
 *     — one action each per round, whatever the combatant.
 *   • the hero's action is said first, then the companions', then the monsters'.
 *   • a monster falling must not restart the fight: no "combat started" again,
 *     and the monsters still standing say how much health they have left.
 *   • a companion at low health says so, and so does the hero.
 *
 * What was actually broken:
 *
 *   1. `startCombat()` is called again for every monster promoted out of the
 *      queue, and `gesture-accessibility.js` announced "Combat started…" on
 *      every one of those calls — so a group of three announced the fight three
 *      times (fixed there, where the sentence is made).
 *   2. A round could give the same monster two turns: `playerAttack()` runs the
 *      monster's turn, then `resolveSurvivorTurn()` runs one more for the
 *      monster that stepped in — and the promoted monster had already acted.
 *   3. A spell that killed the monster skipped the companions' turn entirely
 *      (`castSpell()` went straight from `enemyDefeated()` to `enemyAttack()`).
 *   4. Nothing said how the rest of the group was doing after a kill.
 *
 * The round is a number in the saved state. Every combatant carries the number
 * of the round in which it last acted; a second attempt in the same round is
 * dropped. The round starts with the hero's action, which is also what makes the
 * narration order (hero → companions → monsters) true by construction.
 */
(() => {
    'use strict';

    const Game = () => window.Game;
    const clean = value => String(value == null ? '' : value).trim();

    /** Below this share of full health, a combatant says how badly hurt it is. */
    const LOW = 0.35;

    const Round = {
        number(game) {
            const state = game?.state;
            if (!state) return 0;
            state.__combatRound = Math.max(0, Number(state.__combatRound) || 0);
            return state.__combatRound;
        },

        /** The hero takes their action: a new round begins with it. */
        begin(game) {
            const state = game?.state;
            if (!state) return 0;
            state.__combatRound = this.number(game) + 1;
            state.__hpSaidInRound = -1;
            return state.__combatRound;
        },

        /** A new fight is round zero, so nobody starts with a turn spent. */
        reset(game) {
            const state = game?.state;
            if (!state) return;
            state.__combatRound = 0;
            state.__hpSaidInRound = -1;
            for (const who of [state.player, ...(state.companions || []), state.enemy]) {
                if (who) delete who.__actedRound;
            }
        },

        /**
         * Has this combatant already acted this round?
         *
         * <p>A monster's own object is the token: the promoted monster is a new
         * object, so it gets its turn, while the corpse that was already in the
         * slot cannot swing twice.
         */
        spent(who, game = Game()) {
            if (!who) return true;
            return who.__actedRound === this.number(game);
        },

        take(who, game = Game()) {
            if (!who) return false;
            if (this.spent(who, game)) return false;
            who.__actedRound = this.number(game);
            try { window.Narration?.pattern?.(TRANSLATIONS); } catch { /* narration is optional */ }
            return true;
        }
    };

    const Foes = {
        /** Every monster still standing, the one in front first. */
        standing(state) {
            if (!state) return [];
            const list = [];
            const enemy = state.enemy;
            if (enemy && (enemy.hp ?? 0) > 0) list.push({ name: enemy.name, hp: enemy.hp, maxHp: enemy.maxHp });
            for (const target of Array.isArray(state.encounterTargets) ? state.encounterTargets : []) {
                if (!target || target.defeated) continue;
                if (target.active) continue;                     // the one in front, already counted
                if ((target.hp ?? 0) <= 0) continue;
                if (list.some(entry => entry.name === target.name)) continue;
                list.push({ name: target.name, hp: target.hp, maxHp: target.maxHp });
            }
            // A monster still queued behind the fight has not been modelled yet.
            for (const name of (state.sacred?.enemyQueue || [])) {
                const key = clean(name);
                if (!key || list.some(entry => entry.name === key)) continue;
                const data = window.WorldData?.enemies?.[key] || {};
                const scale = 1 + Math.max(0, (Number(state.player?.level) || 1) - 1) * 0.15;
                const maxHp = Math.max(1, Math.floor((Number(data.hp) || 12) * scale));
                list.push({ name: key, hp: maxHp, maxHp });
            }
            return list;
        }
    };

    const Say = {
        /** How a monster's health reads: "snow reindeer 18 of 36". */
        foe(entry) {
            return `${entry.name} ${Math.max(0, Math.round(entry.hp))} of ${Math.round(entry.maxHp || entry.hp)}`;
        },

        /** Is this combatant badly hurt, and worth a sentence? */
        low(who) {
            const hp = Number(who?.hp) || 0;
            const maxHp = Number(who?.maxHp) || 0;
            return hp > 0 && maxHp > 0 && hp / maxHp < LOW;
        },

        /**
         * What the fight looks like after a monster has fallen.
         *
         * <p>Only facts: who is still standing and with how much health, and then
         * the hero and any companion who is badly hurt. Never the fight's name or
         * its rules — that was the lecture the owner asked to stop.
         */
        afterDefeat(game) {
            const state = game?.state;
            if (!state?.inCombat) return '';
            const round = Round.number(game);
            if (state.__hpSaidInRound === round) return '';

            const standing = Foes.standing(state);
            if (!standing.length) return '';

            const parts = [];
            if (standing.length === 1) parts.push(`${Say.foe(standing[0])} health.`);
            else parts.push(`${standing.length} still standing: ${standing.map(entry => Say.foe(entry)).join(', ')}.`);

            const player = state.player;
            if (Say.low(player)) parts.push(`You are at ${Math.max(0, Math.round(player.hp))} of ${Math.round(player.maxHp)} health.`);
            for (const companion of (state.companions || [])) {
                if (!companion || (companion.hp ?? 0) <= 0) continue;
                if (Say.low(companion)) parts.push(`${companion.name} is at ${Math.max(0, Math.round(companion.hp))} of ${Math.round(companion.maxHp)} health.`);
            }

            state.__hpSaidInRound = round;
            const line = parts.join(' ');
            try { game.addNarrative?.(line, 'combat'); } catch { /* no log */ }
            return line;
        }
    };

    /**
     * The same blow, said twice.
     *
     * <p>When the professional timeline is on, it narrates the monster's swing and
     * the base game narrates it again a line later — "… hits you for 5 damage." and
     * "… hits you for 5 damage!". One blow is one sentence. Only the two halves of
     * that pair are folded (adjacent, within a moment, identical but for the mark
     * at the end); a second monster falling with the same name is its own news and
     * is left alone.
     */
    const Echoes = {
        last: { text: '', at: 0 },
        isBlow: line => /(?:hits you for|attacks but you dodge|braces its defenses|also hits .+ for)/i.test(line),
        normalise: line => clean(line).toLowerCase().replace(/[!.,;:]+$/g, '').replace(/\s+/g, ' '),
        /** Should this line be said, or has it just been said? */
        keep(line, now = Date.now()) {
            const text = clean(line);
            if (!this.isBlow(text)) { this.last = { text: '', at: 0 }; return true; }
            const key = this.normalise(text);
            const echo = key && key === this.last.text && now - this.last.at < 800;
            this.last = { text: key, at: now };
            return !echo;
        }
    };

    const Turn = {
        /**
         * The rest of a round, whoever began it.
         *
         * <p>Companions first, monsters last, each once. Used after a spell, where
         * the base game used to skip the companions entirely.
         */
        async finish(game) {
            const state = game?.state;
            if (!state?.inCombat) return;
            try { await game.companionTurn?.(); } catch { /* a companion turn of its own */ }
            if (!state.inCombat) return;
            const enemy = state.enemy;
            if (enemy && enemy.hp > 0) {
                try { await game.enemyAttack?.(); } catch { /* the fight has moved on */ }
            }
        }
    };

    const Install = {
        install() {
            const game = Game();
            if (!game || game.combatRoundInstalled) return false;
            game.combatRoundInstalled = true;

            // A new fight is a new count. A promotion inside a fight is not.
            const oldStart = game.startCombat?.bind(game);
            if (oldStart) {
                game.startCombat = function (name, queued) {
                    const was = !!this.state?.inCombat;
                    const answer = oldStart(name, queued);
                    if (!was && !queued) Round.reset(this);
                    return answer;
                };
            }

            // The hero's action opens the round — whichever door it comes through:
            // the game's own methods, the quick-action buttons, or a spell cast
            // straight from the spell system (Shock, healing, opening doors).
            const spellSystem = window.GameSpellSystem;
            if (spellSystem && !spellSystem.__roundWrapped) {
                const wrapped = new Proxy(spellSystem, {
                    get(target, property) {
                        const value = target[property];
                        if (typeof value !== 'function' || !/^cast[A-Z]/.test(String(property))) return value;
                        return function (...args) {
                            const game = args[0] || Game();
                            if (game?.state?.inCombat) Round.begin(game);
                            return value.apply(target, args);
                        };
                    }
                });
                Object.defineProperty(wrapped, '__roundWrapped', { value: true, enumerable: false });
                window.GameSpellSystem = wrapped;
            }

            for (const method of ['playerAttack', 'castSpell', 'defend', 'castQuickHeal', 'castQuickMulti']) {
                const base = game[method]?.bind(game);
                if (!base) continue;
                game[method] = function (...args) {
                    if (this.state?.inCombat) Round.begin(this);
                    return base(...args);
                };
            }

            // A spell is the hero's action, so the order holds for spells too:
            // the hero's words, then the companions', then the monster's. The base
            // game casts, then sends the monster in — and, when the spell kills,
            // never gives the companions their turn at all. So the monster's turn
            // is held while the spell resolves, and the round is finished in order
            // afterwards. A cast that did nothing (no mana, a wrong word) holds
            // nothing and gives nobody a turn.
            const plainCast = game.castSpell?.bind(game);
            if (plainCast) {
                game.castSpell = function (...args) {
                    const state = this.state;
                    if (!state?.inCombat) return plainCast(...args);

                    const before = state.enemy;
                    const hpBefore = Number(before?.hp);
                    state.__deferMonster = true;
                    state.__deferredMonster = false;

                    let answer;
                    try { answer = plainCast(...args); } catch (error) { state.__deferMonster = false; throw error; }

                    const settle = () => {
                        const deferred = !!state.__deferredMonster;
                        state.__deferMonster = false;
                        state.__deferredMonster = false;
                        const acted = deferred
                            || state.enemy !== before
                            || Number(state.enemy?.hp) !== hpBefore;
                        if (!acted || !state.inCombat) return;
                        return this.combatSequence(async () => {
                            if (!state.inCombat) return;
                            try { await this.companionTurn?.(); } catch { /* a companion turn of its own */ }
                            if (!state.inCombat) return;
                            const enemy = state.enemy;
                            if (deferred && enemy && enemy.hp > 0) {
                                try { await this.enemyAttack?.(); } catch { /* the fight has moved on */ }
                            }
                        });
                    };
                    try {
                        const chain = this.combatSequence(async () => { await Promise.resolve(answer); settle(); });
                        if (chain && typeof chain.catch === 'function') chain.catch(() => { state.__deferMonster = false; });
                    } catch { settle(); }
                    return answer;
                };
            }

            // One blow, one sentence. Two roads lead to the log — `addNarrative()`
            // and `emitGameEvent()`, which the professional timeline uses — and the
            // same gate has to sit on both, or each road carries half the echo.
            const oldSay = game.addNarrative?.bind(game);
            if (oldSay) {
                game.addNarrative = function (text, type) {
                    if (!Echoes.keep(text)) return undefined;
                    return oldSay(text, type);
                };
            }
            const oldEvent = game.emitGameEvent?.bind(game);
            if (oldEvent) {
                game.emitGameEvent = function (text, type, options) {
                    if (!Echoes.keep(text)) return Promise.resolve(false);
                    return oldEvent(text, type, options);
                };
            }

            // One action each: a monster that has already acted cannot act again
            // in the same round, however many paths reach for it.
            const oldAttack = game.enemyAttack?.bind(game);
            if (oldAttack) {
                game.enemyAttack = function (...args) {
                    // A spell still resolving: the monster's turn waits its place.
                    if (this.state?.__deferMonster) { this.state.__deferredMonster = true; return undefined; }
                    const enemy = this.state?.enemy;
                    if (enemy && Round.spent(enemy, this)) return undefined;
                    Round.take(enemy, this);
                    return oldAttack(...args);
                };
            }

            // Companions, the same way. `Companions.act()` is the one place every
            // companion turn goes through, including the second wind in 7.98.
            const base = window.Companions;
            if (base && typeof base.act === 'function' && !base.roundInstalled) {
                const act = base.act.bind(base);
                base.act = function (target, companion) {
                    if (companion && Round.spent(companion, target)) return null;
                    Round.take(companion, target);
                    return act(target, companion);
                };
                base.roundInstalled = true;
            }

            // After a kill: the monsters still standing say how they are, and so
            // does anyone on the hero's side who is badly hurt.
            const oldDefeated = game.enemyDefeated?.bind(game);
            if (oldDefeated) {
                game.enemyDefeated = function (...args) {
                    const answer = oldDefeated(...args);
                    const settle = () => { try { Say.afterDefeat(this); } catch { /* no log */ } };
                    if (answer && typeof answer.then === 'function') return answer.then(result => { settle(); return result; }, error => { settle(); throw error; });
                    settle();
                    return answer;
                };
            }

            try { window.Narration?.pattern?.(TRANSLATIONS); } catch { /* narration is optional */ }
            return true;
        }
    };

    /** The new lines in Telugu and Hindi, so a fight is followed in either. */
    const TRANSLATIONS = [
        [/^(\d+) still standing: (.+)\.$/,
            'ఇంకా $1 మంది నిలబడి ఉన్నారు: $2.',
            'अभी भी $1 खड़े हैं: $2।'],
        [/^(\d+) of (\d+) health\.$/,
            '$1 / $2 ఆరోగ్యం.',
            '$1 / $2 स्वास्थ्य।'],
        [/^You are at (\d+) of (\d+) health\.$/,
            'మీ ఆరోగ్యం $1 / $2.',
            'आपका स्वास्थ्य $1 / $2 है।'],
        [/^(.+) is at (\d+) of (\d+) health\.$/,
            '$1 ఆరోగ్యం $2 / $3.',
            '$1 का स्वास्थ्य $2 / $3 है।']
    ];

    window.CombatRound = { Round, Foes, Say, Echoes, Turn, LOW, install: () => Install.install() };

    const begin = () => Install.install();
    if (window.Game) begin();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    let tries = 0;
    const retry = () => {
        if (window.Game && !window.Game.combatRoundInstalled) Install.install();
        if (window.Game?.combatRoundInstalled) return;
        if (++tries > 60) return;
        setTimeout(retry, 250);
    };
    setTimeout(retry, 250);
})();
