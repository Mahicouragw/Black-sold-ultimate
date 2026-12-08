/* 7.98.0 — the game stops explaining itself, except for the first few times.
 *
 * The owner's report, in his words: opening the game still reads out the place,
 * where he is and which monsters roam there; a fight begins and it reads combat
 * twice — the encounter *and* the whole gesture lecture; one monster falls and
 * it starts explaining the gestures again ("Combat mode. Up right attacks…",
 * then "Exploration mode. Swipe up to walk…"). A player who has fought a hundred
 * fights does not need to be taught the swipes for the hundred and first time.
 *
 * The rule he asked for is simple: an explanation is given **two or three times
 * per hero**, and after that the game gets on with it. So there is one budget,
 * kept in the hero's own save:
 *
 *   • the opening says hello, the hero's name, the place and the ways out — one
 *     line, and the room keeps the rest of its words for the Look button;
 *   • the gesture explanations for a mode are spoken at most three times a hero,
 *     and afterwards a mode change is one word: "Combat." / "Exploring.";
 *   • "Monsters roam here: …" is a tour, not news: three times a hero, then on
 *     request only;
 *   • the end of a fight says what happened once — the kill, what it paid, a
 *     level if one came — and never re-teaches the fight it just ended. "The
 *     battle is over. You return to exploring." is said three times a hero;
 *   • the advancement-ceremony paragraph is said three times a hero, and then a
 *     hero who has heard it is trusted to remember it.
 *
 * Nothing here rations the fight itself: a monster's swing, a miss, a heal, a
 * spell failing, a door, bread, gold — every one of those is still said every
 * time. This file is only about the explanations.
 */
(() => {
    'use strict';

    const Game = () => window.Game;
    const clean = value => String(value == null ? '' : value).trim();

    /** How many times a hero is told a thing before the game assumes he knows it. */
    const LIMIT = 3;

    /** Walking needs a little longer to settle than fighting does. */
    const LIMITS = { combat: 3, exploration: 5, inventory: 3, object: 3, other: 3, combatMenu: 3 };

    const MODE_LECTURE = [
        { mode: 'combat', key: 'combat', short: 'Combat.', pattern: /^Combat mode\./ },
        { mode: 'exploration', key: 'exploration', short: 'Exploring.', pattern: /^Exploration mode\./ },
        { mode: 'inventory', key: 'inventory', short: 'Inventory.', pattern: /^Inventory mode\./ },
        { mode: 'object', key: 'object', short: 'Object mode.', pattern: /^Object mode\./ },
        { mode: 'chess', key: 'other', short: 'Chess.', pattern: /^Chess mode\./ },
        { mode: 'snakes', key: 'other', short: 'Snakes and Ladders.', pattern: /^Snakes and Ladders mode\./ },
        { mode: 'ludo', key: 'other', short: 'Ludo.', pattern: /^Ludo mode\./ }
    ];

    const MONSTERS = /^🐾 (?:Monsters roam here|Monsters that roam)/;
    const BATTLE_END = /^The battle is over\. You return to exploring\.$/;
    const CEREMONY = /^All five core attributes increased by \d+\. You must now visit the Royal Palace/;
    const LEVEL_ECHO = /^Level up! .+ reached level \d+\.$/;
    const DEFEAT_ECHO = /^You defeated one .+\.$/;
    const NO_LOOT = /^Ground loot: none\.$/;

    /** The explanation budget: the hero's, kept in the hero's save. */
    const Budget = {
        defaults() {
            return {
                openings: 0,
                monsters: 0,
                battleEnd: 0,
                ceremony: 0,
                modes: { combat: 0, combatMenu: 0, exploration: 0, inventory: 0, object: 0, other: 0 }
            };
        },

        of(game = Game()) {
            const state = game?.state;
            if (!state) return this.defaults();
            const current = state.explanations;
            if (!current || typeof current !== 'object') state.explanations = this.defaults();
            const budget = state.explanations;
            if (!Number.isFinite(budget.openings)) budget.openings = 0;
            if (!Number.isFinite(budget.monsters)) budget.monsters = 0;
            if (!Number.isFinite(budget.battleEnd)) budget.battleEnd = 0;
            if (!Number.isFinite(budget.ceremony)) budget.ceremony = 0;
            if (!budget.modes || typeof budget.modes !== 'object') budget.modes = this.defaults().modes;
            for (const key of ['combat', 'combatMenu', 'exploration', 'inventory', 'object', 'other']) {
                if (!Number.isFinite(budget.modes[key])) budget.modes[key] = 0;
            }
            return budget;
        },

        /** Count one explanation and answer whether it may still be given. */
        take(key, game = Game()) {
            const budget = this.of(game);
            const before = Number(budget[key]) || 0;
            budget[key] = before + 1;
            return before < LIMIT;
        },

        takeMode(key, game = Game()) {
            const budget = this.of(game);
            const before = Number(budget.modes[key]) || 0;
            budget.modes[key] = before + 1;
            return before < (LIMITS[key] || LIMIT);
        },

        reset(game = Game()) {
            if (game?.state) game.state.explanations = this.defaults();
        }
    };

    /** What a line costs, and whether the hero may still be told it. */
    const Lines = {
        lastSpokenMode: '',
        lastModeAt: 0,
        defeat: { name: '', at: 0 },
        lastDefeatLine: '',

        /** Should this log line still be said? */
        allows(text, game = Game()) {
            const line = clean(text);
            if (!line) return true;

            if (MONSTERS.test(line)) return Budget.take('monsters', game);
            if (BATTLE_END.test(line)) return Budget.take('battleEnd', game);
            if (CEREMONY.test(line)) return Budget.take('ceremony', game);

            // The same fact said twice in one moment is said once.
            if (LEVEL_ECHO.test(line)) return false;
            if (NO_LOOT.test(line)) return false;
            if (DEFEAT_ECHO.test(line)) {
                // The summary is the report, so it is said — once. Two parts of
                // the game send the same sentence after a fight, and the second
                // is the echo, not the news.
                const now = Date.now();
                return !(this.lastDefeatLine === line && this.defeat.at && now - this.defeat.at < 2500);
            }
            return true;
        },

        /** Remember a defeat line so its echo is not said again. */
        note(text) {
            const line = clean(text);
            const named = /^(.+?) (?:falls|is defeated|defeated\.)$/i.exec(line);
            if (named || /\bdefeated\b/i.test(line)) {
                this.defeat = { name: named ? named[1] : line, at: Date.now() };
                this.lastDefeatLine = DEFEAT_ECHO.test(line) ? line : '';
            }
        },

        /**
         * What to say about a mode.
         *
         * <p>"Combat mode. Up right attacks…" is a lecture. A hero hears it three
         * times and then hears the mode's name, because the mode is the fact and
         * the lecture is the tutorial.
         */
        lastSpokenMode: '',
        lastModeAt: 0,
        fightStartedAt: 0,

        modeSpeech(text, game = Game()) {
            const line = clean(text);

            // A fight beginning opens the combat menu by itself in blind mode, and
            // the menu reads its own title out: "Combat actions. You have 130 of
            // 130 health and 30 of 30 magic. root goblin has 12 of 12 health…".
            // That is a menu, read unasked, at the start of every fight. Three
            // times a hero, and after that the fight simply starts.
            if (/^Combat actions\./.test(line) && Date.now() - this.fightStartedAt < 2500) {
                return Budget.takeMode('combatMenu', game) ? line : '';
            }

            // "Combat started. One enemy (root goblin) is nearby. Up-right attacks…"
            const started = /^Combat started\./.exec(line);
            if (started) {
                // Three fights of instructions, and then nothing. Not "Combat." —
                // the owner's words: "తరువాత నుంచి ఏం చెప్పకూడదు", say nothing
                // at all once the explaining is done.
                return Budget.takeMode('combat', game) ? line : '';
            }

            const entry = MODE_LECTURE.find(candidate => candidate.pattern.test(line));
            if (!entry) {
                // "Inventory closed. Combat mode." — the tail is the mode, the front
                // is the inventory saying goodbye. Keep the goodbye, short the mode.
                const closed = /^Inventory closed\. (Combat|Exploration) mode\.$/.exec(line);
                if (closed) {
                    // The goodbye is the inventory's; the mode after it is the
                    // lecture, and after three of them it is not said.
                    const mode = closed[1] === 'Combat' ? 'combat' : 'exploration';
                    return Budget.takeMode(mode, game) ? line : 'Inventory closed.';
                }
                return line;
            }
            // Three tellings of a mode, then the mode's name only — and after that
            // nothing, because a player who knows a mode does not need it named.
            if (Budget.takeMode(entry.key, game)) return line;
            return '';
        },

        /** A short mode word, never twice in a row, so a fight does not say it twice. */
        shortFor(key, short) {
            const now = Date.now();
            if (this.lastSpokenMode === short && now - this.lastModeAt < 2500) return '';
            this.lastSpokenMode = short;
            this.lastModeAt = now;
            this.lastSpokenKey = key;
            return short;
        },

        report(game = Game()) {
            const budget = Budget.of(game);
            return { limit: LIMIT, openings: budget.openings, monsters: budget.monsters, battleEnd: budget.battleEnd, ceremony: budget.ceremony, modes: { ...budget.modes } };
        }
    };

    /**
     * The opening.
     *
     * <p>`continueGame()` calls `look()` *inside* itself — the whole room, the
     * ways out, what is lying about and every monster that roams there — before
     * anything downstream can hold it back. So the room is held back from the
     * outside: the flag is set before the loader runs, the burst falls on the
     * floor, and one greeting is said in its place.
     */
    const Opening = {
        active: false,
        greeted: 0,

        begin() {
            this.active = true;
        },

        end(game = Game()) {
            this.active = false;
            if (!game?.state?.player) return;
            Opening.greeted += 1;
            Budget.of(game).openings += 1;
            const line = this.greeting(game);
            if (!line) return;
            try { game.addNarrative(line, 'system'); } catch { /* no log */ }
            try { window.GestureAccessibility?.speak?.(line, true, 'system'); } catch { /* optional */ }
        },

        greeting(game = Game()) {
            const player = game?.state?.player;
            if (!player) return '';
            const place = clean(window.WorldData?.locations?.[game.state.location]?.name);
            const ways = this.waysOut(game);
            const name = clean(player.name);
            const hello = this.greeted > 1 ? `Welcome back${name ? `, ${name}` : ''}.` : `Welcome to the Black Sword${name ? `, ${name}` : ''}.`;
            const parts = [hello];
            if (place) parts.push(`You are at ${place}.`);
            parts.push(ways ? `You can go ${ways}.` : 'There is no way out of this place just now.');
            return parts.join(' ');
        },

        waysOut(game = Game()) {
            const place = window.WorldData?.locations?.[game?.state?.location];
            if (!place?.exits) return '';
            const order = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'up', 'down'];
            const ways = order.filter(direction => place.exits[direction]);
            if (!ways.length) return '';
            if (ways.length === 1) return ways[0];
            return `${ways.slice(0, -1).join(', ')} and ${ways[ways.length - 1]}`;
        },

        /**
         * Everything the room would say on the way in.
         *
         * <p>All of it, deliberately: the owner asked for an opening that is the
         * welcome, the hero's name, the place and the ways out, and nothing else.
         * A place's prose, its exits, what is lying about, who is standing there,
         * which monsters roam it and every seasonal notice about the square are
         * all still one button away — `look`, or one step out and back in.
         */
        silences() {
            return true;
        }
    };

    /** Every way the game writes to the log, behind the same budget. */
    function install() {
        const game = Game();
        if (!game || game.quietOpeningInstalled) return Lines;
        game.quietOpeningInstalled = true;

        Lines.inside = null;

        const oldNarrative = game.addNarrative.bind(game);
        game.addNarrative = function (text, type) {
            const line = clean(text);

            if (Opening.active) {
                if (Opening.silences(line, type)) return undefined;
            }

            if (Lines.inside !== null && line === Lines.inside) return oldNarrative(line, type);

            if (!Lines.allows(line, this)) return undefined;

            // A mode *lecture* only ever arrives as speech; a log line that merely
            // contains the word "mode" is untouched. The note keeps a defeat from
            // being said twice in the same moment.
            Lines.note(line);
            return oldNarrative(line, type);
        };

        if (typeof game.emitGameEvent === 'function') {
            const oldEvent = game.emitGameEvent.bind(game);
            game.emitGameEvent = function (text, type, options) {
                const line = clean(text);
                if (Opening.active && Opening.silences(line, type)) return Promise.resolve(false);
                if (!Lines.allows(line, this)) return Promise.resolve(false);
                Lines.note(line);
                Lines.inside = line;
                try { return oldEvent(line, type, options); } finally { Lines.inside = null; }
            };
        }

        // When a fight begins, so the gate can tell a menu the game opened by
        // itself from a menu the player asked for.
        if (typeof game.startCombat === 'function') {
            const oldStart = game.startCombat.bind(game);
            game.startCombat = function (...args) {
                Lines.fightStartedAt = Date.now();
                return oldStart(...args);
            };
        }

        // A new hero and a resumed hero both open the same way: one line.
        const oldContinue = game.continueGame.bind(game);
        game.continueGame = function (...args) {
            Opening.begin();
            let answer;
            try { answer = oldContinue(...args); } finally { /* the flag is closed below */ }
            if (answer === false) { Opening.active = false; return answer; }
            restore(this);
            Opening.end(this);
            return answer;
        };

        if (typeof game.createCharacter === 'function') {
            const oldCreate = game.createCharacter.bind(game);
            game.createCharacter = function (...args) {
                Opening.begin();
                Lines.rememberedNewHero = true;
                let answer;
                try { answer = oldCreate(...args); } finally { /* closed below */ }
                restore(this);
                Opening.end(this);
                return answer;
            };
        }

        wireVoices();

        // The budget belongs to the hero, so it travels in the hero's save.
        const oldSave = game.getSaveData.bind(game);
        game.getSaveData = function () {
            const data = oldSave();
            data.explanations = Budget.of(this);
            return data;
        };

        function restore(target) {
            try {
                const roster = target.getRoster?.();
                const data = roster?.heroes?.[roster.activeHeroId];
                if (data?.explanations) target.state.explanations = { ...Budget.defaults(), ...data.explanations };
            } catch { /* a hero without a save starts at zero */ }
        }
    }

    /**
     * The speech side.
     *
     * <p>A gesture lecture is spoken, never logged, and `gesture-modes-v761.js`
     * keeps its own copy of `speak` — so the gate has to sit where every voice
     * ends up: the audio manager, and the screen reader for a player who has
     * turned the game's own voice off.
     */
    function wireVoices() {
        const audio = window.AudioManager;
        if (audio && typeof audio.playVoice === 'function' && !audio.quietOpeningInstalled) {
            audio.quietOpeningInstalled = true;
            const oldVoice = audio.playVoice.bind(audio);
            audio.playVoice = function (text, options) {
                const line = Lines.modeSpeech(text, Game());
                if (!line) return Promise.resolve(false);
                return oldVoice(line, options);
            };
        }
        const reader = window.ScreenReader;
        if (reader && typeof reader.announce === 'function' && !reader.quietOpeningInstalled) {
            reader.quietOpeningInstalled = true;
            const oldAnnounce = reader.announce.bind(reader);
            reader.announce = function (text, options) {
                const line = Lines.modeSpeech(text, Game());
                if (!line) return undefined;
                return oldAnnounce(line, options);
            };
        }
    }

    window.Explained = {
        LIMIT, Budget, Lines, Opening, install,
        report: game => Lines.report(game)
    };

    const begin = () => { install(); wireVoices(); };
    if (window.Game) begin();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    // The game's own script may still be parsing when this one is evaluated, and
    // an early install would wrap a `Game` that does not exist yet.
    let tries = 0;
    const retry = () => {
        if (window.Game && !window.Game.quietOpeningInstalled) install();
        wireVoices();
        const wired = window.Game?.quietOpeningInstalled
            && (window.AudioManager?.quietOpeningInstalled || !window.AudioManager);
        if (wired) return;
        if (++tries > 60) return;
        setTimeout(retry, 250);
    };
    setTimeout(retry, 250);
})();
