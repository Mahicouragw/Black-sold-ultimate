/* 7.96.0 — the game stops repeating itself.
 *
 * The owner's report, in his words: four monsters are met, one is beaten, and
 * the game announces the encounter all over again — "you encounter three
 * monsters" — and then the monster's action, and then again. A player who is
 * listening to the game gets the same news three times while the fight moves on
 * underneath it, and the news is not the fight.
 *
 * So there is a budget for the lines that only ever tell a player something once:
 *
 *   • the arrival line of a battle ("You encountered …") is said in full for the
 *     first three battles a hero ever fights, and after that only as a short
 *     line — "Battle: Forest Wolf, Bandit and Cave Bat." The word "encounter" and
 *     the whole frame around it stop being repeated;
 *   • meeting something on the road, outside a fight, is said five times a hero
 *     and then not again;
 *   • a line that is word for word the one just said is never said twice;
 *   • and a monster's action is reported once per round, not once per module
 *     that noticed it.
 *
 * The counts live in the hero's own save, so they follow the hero and not the
 * page. The visible log loses these lines too, because the log is what a screen
 * reader is reading out.
 */
(() => {
    'use strict';

    const Game = () => window.Game;
    const clean = value => String(value == null ? '' : value).trim();

    /** How many times a hero hears the full arrival line of a battle. */
    const BATTLES_IN_FULL = 3;
    /** And how many times a hero hears about meeting something on the road. */
    const ROAD_IN_FULL = 5;
    
    const ENCOUNTER = [
        /^You encounter(?:ed)?\b/i,
        /^A group of \d+ monsters? surrounds you!?$/i,
        /^You encounter \d+ monsters?:/i,
        /^\d+ monsters? (appear|surround)/i
    ];
    /**
     * Is this line something a monster did?
     *
     * <p>Written as a function rather than one long pattern, because a monster's
     * name can be one word or three and a pattern that guesses at capitals misses
     * "The Forest Wolf". A swing is a swing if it names one of these verbs and is
     * not the hero's own turn.
     */
    const SWING = /\b(attacks?|hits?|strikes?|bites?|claws?|slashes?|lunges?|charges?|stings?|burns?|freezes?|spits?|roars?|howls?)\b/i;
    const monsterSwing = line => !/^you\b/i.test(line) && SWING.test(line) && !/^(your|you)\b/i.test(line);

    const Speech = {
        previous: '',               // the last line actually said
        inside: null,               // the line an event already decided on

        /** The hero's budget, kept in the hero's save. */
        budget() {
            const state = Game()?.state;
            if (!state) return { battles: 0, explores: 0 };
            state.combatVoice = state.combatVoice && typeof state.combatVoice === 'object' ? state.combatVoice : { battles: 0, explores: 0 };
            if (!Number.isFinite(state.combatVoice.battles)) state.combatVoice.battles = 0;
            if (!Number.isFinite(state.combatVoice.explores)) state.combatVoice.explores = 0;
            return state.combatVoice;
        },

        inBattle() {
            const state = Game()?.state;
            return Boolean(state?.inCombat && state?.enemy);
        },

        /** "You encountered a wolf, a bat and a bandit." → "Battle: a wolf, a bat and a bandit." */
        shorten(text) {
            const line = clean(text);
            const after = line
                .replace(/^You encountered?\s+/i, '')
                .replace(/^You encounter\s+\d+ monsters?:\s*/i, '')
                .replace(/^A group of \d+ monsters? surrounds you!?$/i, '')
                .replace(/[.!]\s*$/, '');
            if (!after) return 'Battle.';
            return `Battle: ${after}.`;
        },

        /**
         * Decide what a player actually hears.
         *
         * @returns {string|null} the line to say, possibly shortened, or null when
         *                        this line has already been said enough.
         */
        decide(text, type) {
            const line = clean(text);
            if (!line) return null;

            const isEncounter = ENCOUNTER.some(pattern => pattern.test(line));
            const isCombat = type === 'combat' || monsterSwing(line);
            // The same monster swing twice in a row is one swing: two parts of the
            // game noticing the same hit. A different swing — or the same swing after
            // something else has been said — is heard.
            if (isCombat && monsterSwing(line) && line === this.previous) return null;
            if (isCombat) this.previous = line;

            // Nothing else about a fight is rationed. Walking, doors, bread, gold, a
            // spell failing, a companion missing, the same monster hitting twice on
            // two separate turns — every one of those is said, every time.
            if (!isEncounter) return line;

            const budget = this.budget();
            if (this.inBattle()) {
                budget.battles += 1;
                if (budget.battles <= BATTLES_IN_FULL) return line;
                const short = this.shorten(line);
                this.previous = short;
                return short;
            }
            budget.explores += 1;
            return budget.explores <= ROAD_IN_FULL ? line : null;
        },

        /** What a test (and the settings screen) can ask about. */
        report() {
            const budget = this.budget();
            return { battles: budget.battles, explores: budget.explores, inFull: BATTLES_IN_FULL, onRoad: ROAD_IN_FULL };
        }
    };

    /** Every way the game speaks, wrapped in the same decision. */
    function install() {
        const game = Game();
        if (!game || game.battleVoiceInstalled) return Speech;
        game.battleVoiceInstalled = true;

        const oldNarrative = game.addNarrative.bind(game);
        game.addNarrative = function (text, type) {
            // An event decides once and then hands its line down to the log; the log
            // must not decide a second time about the same sentence.
            if (Speech.inside !== null && clean(text) === Speech.inside) return oldNarrative(text, type);
            const line = Speech.decide(text, type);
            if (line === null) return undefined;
            return oldNarrative(line, type);
        };

        if (typeof game.emitGameEvent === 'function') {
            const oldEvent = game.emitGameEvent.bind(game);
            game.emitGameEvent = function (text, type, options) {
                const line = Speech.decide(text, type);
                if (line === null) return Promise.resolve(false);
                Speech.inside = line;
                try { return oldEvent(line, type, options); } finally { Speech.inside = null; }
            };
        }

        // The counts belong to the hero, so they travel in the hero's save.
        const oldSave = game.getSaveData.bind(game);
        game.getSaveData = function () {
            const data = oldSave();
            data.combatVoice = Speech.budget();
            return data;
        };
        const oldContinue = game.continueGame.bind(game);
        game.continueGame = function () {
            const answer = oldContinue();
            const state = this.state;
            try {
                const roster = this.getRoster?.();
                const data = roster?.heroes?.[roster.activeHeroId];
                if (data?.combatVoice) state.combatVoice = data.combatVoice;
            } catch { /* a hero without a save simply starts at zero */ }
            Speech.previous = '';
            return answer;
        };
        const oldNew = game.startNewHero?.bind(game);
        if (oldNew) {
            game.startNewHero = function (...args) {
                const answer = oldNew(...args);
                this.state.combatVoice = { battles: 0, explores: 0 };
                Speech.previous = '';
                return answer;
            };
        }
        return Speech;
    }

    window.BattleVoice = Speech;
    window.BattleVoice.install = install;

    const begin = () => install();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
})();
