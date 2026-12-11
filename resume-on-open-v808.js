/**
 * 8.08.0 — opening the game puts the player back in the game.
 *
 * <p>The owner's complaint: every time he opens the game it asks again. The start
 * screen is for a player who has nothing open — a returning hero with a room on
 * the map belongs inside that room, looking at it, not behind a menu that offers
 * to continue a hero he never stopped playing.
 *
 * <p>`Game.autoResumeIfActive()` already knows how to resume, and it runs inside
 * `Game.init()`. It cannot always finish there: the online gate, a slow device
 * copy, or a module that loads late can leave it on the title. This module asks
 * once more, a moment later, when nothing else is happening — and only then.
 * It never speaks a room twice: `autoResumeIfActive()` is the one loader, and it
 * is only called while the title screen is still the visible screen.
 */
(function () {
    'use strict';

    /** How long to let sign-in and the save copy settle before asking again. */
    const SETTLE_MS = 1400;

    /** Is a panel covering the screen right now? A player reading one is left alone. */
    function panelOpen(doc) {
        const panels = doc.querySelectorAll('.panel:not(.hidden)');
        for (const panel of panels) {
            if (panel.getAttribute('aria-hidden') === 'true') continue;
            const style = panel.style || {};
            if (style.display === 'none' || style.visibility === 'hidden') continue;
            return true;
        }
        return false;
    }

    /** The title screen is the only screen this module may act on. */
    function onTitle(win) {
        const screen = win.Game?.state?.screen;
        if (screen && screen !== 'title-screen') return false;
        const title = win.document.getElementById('title-screen');
        if (!title) return false;
        return title.classList.contains('active') || title.classList.contains('screen');
    }

    /** Is there a hero with a room of its own to go back to? */
    function heroOpen(win) {
        const Game = win.Game;
        if (!Game?.getRoster) return false;
        let roster;
        try { roster = Game.getRoster(); } catch { return false; }
        const activeId = roster?.activeHeroId;
        const hero = activeId && roster.heroes?.[activeId];
        if (!hero) return false;
        const room = hero.location || hero.state?.location;
        return Boolean(room && win.WorldData?.locations?.[room]);
    }

    /**
     * Put the player back, once.
     *
     * @returns {boolean} true when the game screen is showing afterwards.
     */
    function resume(win = window, { force = false } = {}) {
        const Game = win.Game;
        if (!Game?.autoResumeIfActive) return false;
        if (win.__bsuResumeDone && !force) return false;
        if (Game.state?.screen === 'game-screen') return false;
        if (!onTitle(win)) return false;
        if (panelOpen(win.document)) return false;
        if (!heroOpen(win)) return false;
        win.__bsuResumeDone = true;
        try { Game.autoResumeIfActive(); } catch (error) {
            win.console?.warn?.('Resume did not finish:', error?.message || error);
            return false;
        }
        return Game.state?.screen === 'game-screen';
    }

    /**
     * Is this a page a player is really looking at?
     *
     * <p>A test drives the same scripts inside an automated DOM, where a timer
     * that fires a second and a half later lands in the middle of somebody else's
     * assertion. The timer is for a real page; the tests call `resume()` directly.
     */
    function realPage(win) {
        const agent = String(win.navigator?.userAgent || '');
        return agent !== '' && !/jsdom|node\.js|headless/i.test(agent);
    }

    /** Wait for the page to settle, then ask once. */
    function begin(win = window) {
        if (win.__bsuResumeScheduled) return;
        if (!realPage(win)) return;
        win.__bsuResumeScheduled = true;
        win.setTimeout(() => { resume(win); }, SETTLE_MS);
    }

    const api = { resume, begin, panelOpen, onTitle, heroOpen, realPage, SETTLE_MS };
    if (typeof window !== 'undefined') {
        window.ResumeOnOpen = api;
        if (window.document?.readyState === 'loading') {
            window.document.addEventListener('DOMContentLoaded', () => begin(window), { once: true });
        } else {
            begin(window);
        }
    }
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
