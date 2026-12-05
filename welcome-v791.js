/* 7.91.0 — the words a player hears when the game opens.
 *
 * What used to happen: an old hero's badges were judged before the hero's own
 * ledger had been read back from the save. Every badge therefore looked newly
 * earned, and the game read out a list of achievements — and paid for them again
 * — on every single start. The ledger fix lives in `hunt-achievements-v20.js`.
 *
 * What happens now, and nothing else:
 *
 *     Welcome back, Mahi. You are at Aurora City — Market Square.
 *     You can go north, east and up. Two things are waiting for you.
 *
 * The line is built from what is actually true at that moment: the hero's name,
 * the place they are standing in, the ways out of it, and anything waiting for
 * them. A part with nothing true behind it is left out rather than guessed.
 */
(() => {
    'use strict';

    const clean = value => String(value == null ? '' : value).trim();
    const el = id => document.getElementById(id);

    /** "north, east and up" — the way a person says it. */
    const listing = items => {
        if (!items.length) return '';
        if (items.length === 1) return items[0];
        return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
    };

    const directions = () => {
        const game = window.Game;
        const place = window.WorldData?.locations?.[game?.state?.location];
        if (!place?.exits) return '';
        const order = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'up', 'down'];
        return listing(order.filter(direction => place.exits[direction]));
    };

    const waiting = () => {
        const items = window.Notifications?.items;
        return Array.isArray(items) ? items.length : 0;
    };

    /** The whole greeting, from facts only. */
    function greeting() {
        const game = window.Game;
        const player = game?.state?.player;
        if (!player) return '';
        const parts = [];
        const name = clean(player.name);
        parts.push(name ? `Welcome back, ${name}.` : 'Welcome back.');

        const place = clean(window.WorldData?.locations?.[game.state.location]?.name);
        if (place) parts.push(`You are at ${place}.`);

        const ways = directions();
        if (ways) parts.push(`You can go ${ways}.`);
        else parts.push('There is no way out of this place just now.');

        const count = waiting();
        if (count === 1) parts.push('One thing is waiting for you.');
        else if (count > 1) parts.push(`${count} things are waiting for you.`);

        return parts.join(' ');
    }

    const Welcome = {
        last: '',
        say(text) {
            if (!text) return;
            this.last = text;
            try { window.Game?.addNarrative?.(text, 'system'); } catch { /* no log yet */ }
            // The log is read aloud by a screen reader; the narrator says it too for
            // a player who plays with the phone against their ear.
            try { window.GestureAccessibility?.speak?.(text, true, 'system'); } catch { /* optional */ }
        },
        build: greeting
    };

    window.Welcome = Welcome;

    let greeted = false;

    const afterResume = () => {
        if (greeted) return;              // one greeting per opening, never two
        greeted = true;
        Welcome.say(greeting());
    };

    const wire = () => {
        const game = window.Game;
        if (!game || typeof game.continueGame !== 'function' || typeof game.look !== 'function') return false;
        const oldContinue = game.continueGame.bind(game);
        const oldLook = game.look.bind(game);
        let pendingGreeting = false;

        game.continueGame = function () {
            const loaded = oldContinue();
            if (loaded === false) return loaded;      // nothing was restored: no welcome
            pendingGreeting = true;
            return loaded;
        };

        // The greeting is said before the room describes itself, so a player hears
        // where they are in the order a person would say it: hello, then the room.
        game.look = function () {
            if (pendingGreeting) {
                pendingGreeting = false;
                afterResume();
            }
            return oldLook();
        };
        return true;
    };

    // The game's own script may be parsed after this one, and a cached page can
    // reach here before it. Waiting for it is cheaper than guessing at the order.
    if (!wire()) {
        document.addEventListener('DOMContentLoaded', wire, { once: true });
        let tries = 0;
        const retry = () => {
            if (wire()) return;
            if (++tries > 40) return;
            setTimeout(retry, 250);
        };
        setTimeout(retry, 250);
    }
})();
