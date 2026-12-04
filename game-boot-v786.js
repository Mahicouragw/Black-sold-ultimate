/* 7.86.0 — one place where a feature waits for the world to exist.
 *
 * Fourteen feature files carried the same little engine of their own:
 *
 *     let tries = 0;
 *     const timer = setInterval(() => { if (bind() || ++tries > 50) clearInterval(timer); }, 100);
 *
 * A timer that wakes every hundred milliseconds to ask "is the game there yet?"
 * is not part of the game: it exists because of the order the files happen to be
 * written in. It also outlives the page that needed it, and two of them ran their
 * work eighty times over for no reason at all.
 *
 * The page already fires one event when every script has run. This helper runs
 * the work now if it can, otherwise once on that event, and then forgets about it.
 */
(() => {
    'use strict';

    const DEFAULT_TIMEOUT = 8000;

    /**
     * Run `work` now, or once when the page has finished loading.
     *
     * @param {() => (boolean|void)} work returns false when the world is not there yet
     * @param {{timeoutMs?: number}} [options]
     * @returns {boolean} true when it has already run
     */
    function whenReady(work, options = {}) {
        if (typeof work !== 'function') return false;

        let settled = false;

        /** A back/forward-cache return is the only page show worth acting on. */
        const restored = event => { if (event.persisted) attempt(); };

        const forget = () => {
            if (settled) return;
            settled = true;
            window.removeEventListener('game-ready', attempt);
            window.removeEventListener('pageshow', restored);
            clearTimeout(deadline);
        };

        const attempt = () => {
            if (settled) return true;
            let done = false;
            try {
                done = work() !== false;
            } catch (error) {
                // A feature that throws must not stop the rest of the world.
                console.warn('A feature could not start:', error?.message || error);
                done = true;
            }
            if (done) forget();
            return done;
        };

        const deadline = setTimeout(forget, options.timeoutMs || DEFAULT_TIMEOUT);

        if (attempt()) return true;
        window.addEventListener('game-ready', attempt);
        // Coming back to a page from the back/forward cache is the other moment
        // the world can be complete again. An ordinary page show is just loading.
        window.addEventListener('pageshow', restored);
        return false;
    }

    // `load` comes after every other script's own DOMContentLoaded work, so a
    // feature that wraps something another file also wraps still gets the last
    // word — which is what the old ten-second ticker was really for.
    const announce = () => window.dispatchEvent(new Event('game-ready'));
    if (document.readyState === 'complete') queueMicrotask(announce);
    else window.addEventListener('load', announce, { once: true });

    window.GameBoot = { whenReady };
})();
