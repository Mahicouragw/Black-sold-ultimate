/**
 * 7.78.0 — the bag verbs the player types: "drop", "throw", "take loot",
 * "loot".
 *
 * The game had two implementations of dropping. The inventory screen's Throw
 * button deleted the item outright; the older, kinder one put it on the ground.
 * The ground version was never reached, because later files replaced the
 * command router and only the button survived, so "drop bread" did nothing at
 * all and no drop sound could ever be heard.
 *
 * This file installs the outermost layer of the command chain — after every
 * other file has had its turn — and gives the four bag verbs back. They call the
 * same functions the buttons call, so what is typed and what is pressed agree.
 */
(() => {
    'use strict';

    const install = () => {
        const Game = window.Game;
        if (!Game || typeof Game.processCommand !== 'function') return false;
        if (Game.processCommand.__bagVerbs) return true;

        const previous = Game.processCommand.bind(Game);
        const command = function (raw) {
            const text = String(raw || '').toLowerCase().trim();
            const game = this?.state ? this : Game;

            if (text === 'loot' || text === 'ground loot' || text === 'check loot') {
                if (typeof game.showStorage === 'function') { game.showStorage(); return; }
            }
            if (/^take (?:all )?loot$/.test(text) || text === 'pick up everything') {
                if (typeof game.takeAllLoot === 'function') { game.takeAllLoot(); return; }
            }
            const drop = text.match(/^(?:drop|throw)\s+(.+)$/);
            if (drop && typeof game.throwItem === 'function') { game.throwItem(drop[1].trim()); return; }
            const take = text.match(/^take loot\s+(.+)$/);
            if (take && typeof game.takeLoot === 'function') { game.takeLoot(take[1].trim()); return; }

            return previous(raw);
        };
        command.__bagVerbs = true;
        Game.processCommand = command;
        return true;
    };

    install();
    if (typeof document !== 'undefined') {
        document.addEventListener('DOMContentLoaded', install, { once: true });
        // A few later files rebuild the router from their own timers.
        let tries = 0;
        const ticker = setInterval(() => { install(); if (++tries > 80) clearInterval(ticker); }, 120);
    }
    window.BagVerbs = { install };
})();
