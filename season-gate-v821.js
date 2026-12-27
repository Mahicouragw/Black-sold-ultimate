/**
 * 8.21.0 — Christmas is a December thing.
 *
 * <p>The Christmas quick actions were on the game screen all year, and typing
 * \"christmas\" in July still opened the fair. This file is the one switch that
 * decides whether Christmas is on screen:
 *
 *   - the window is `SeasonalEvents` (1–31 December, India time), so the
 *     \"Starlight Watch\" and \"Six Nights\" events are the only Christmas days;
 *   - outside it, every element marked `data-season=\"christmas\"` is hidden, and
 *     a typed Christmas word is answered in one honest sentence instead of
 *     opening a season that is not there;
 *   - the story is not deleted. The 12 Lights of Candles and every door's
 *     progress stay in the save, and come back with December.
 *
 * <p>If the season module is missing, Christmas stays closed: the safe answer.
 */
(() => {
    'use strict';

    const CLOSED_LINE = 'Christmas is not open right now. It returns on 1 December, India time.';
    /** The words that mean the Christmas season, typed or spoken. */
    const WORDS = /\b(christmas|advent|santa|carols?|starlight fair|candle bells?|reindeer|frost[- ]prowler|wrapped parcel|twelfth night|six nights)\b/i;
    const EVENTS = new Set(['christmas', 'twelfthnight']);
    const RECHECK_MS = 60000;

    /** True while the Christmas season is open. Closed when the calendar is missing. */
    function christmasOpen(date = new Date()) {
        const seasons = window.SeasonalEvents;
        if (!seasons || typeof seasons.activeEvents !== 'function') return false;
        try { return seasons.activeEvents(date).some(event => EVENTS.has(event.id)); }
        catch { return false; }
    }

    /** Show or hide every Christmas element on the page to match the season. */
    function paint(isOpen = christmasOpen()) {
        const root = document.documentElement;
        root.dataset.christmas = isOpen ? 'on' : 'off';
        document.querySelectorAll('[data-season=\"christmas\"]').forEach(element => {
            element.hidden = !isOpen;
        });
        return isOpen;
    }

    /** Refuse a typed or spoken Christmas command while the season is closed. */
    function guardCommands() {
        const game = window.Game;
        if (!game || typeof game.processCommand !== 'function' || game.processCommand._seasonGate) return false;
        const original = game.processCommand;
        const gated = function (raw, ...rest) {
            if (!christmasOpen() && WORDS.test(String(raw || ''))) {
                this.addNarrative?.(CLOSED_LINE, 'system');
                return undefined;
            }
            return original.call(this, raw, ...rest);
        };
        gated._seasonGate = true;
        game.processCommand = gated;
        return true;
    }

    window.SeasonGate = { christmasOpen, paint, guardCommands, CLOSED_LINE };

    const begin = () => {
        paint();
        // The game object is made by game.js; wait for it rather than assume.
        if (!guardCommands()) {
            let tries = 0;
            const timer = setInterval(() => {
                if (guardCommands() || ++tries > 50) clearInterval(timer);
            }, 200);
        }
        setInterval(() => paint(), RECHECK_MS);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) paint(); });
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin, { once: true });
    else begin();
})();
