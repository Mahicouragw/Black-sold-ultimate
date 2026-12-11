/* 8.07.0 — the words on the page follow the chosen language, not only the voice.
 *
 * The owner's report: with Telugu chosen, decorating the Christmas tree and a
 * handful of other acts were still English. The voice had already been taught
 * to speak the chosen language (8.06.0), but the game writes a line into the
 * log and the phone reads that line aloud as it stands — so an English line
 * meant an English sentence in a Telugu game, whatever the voice engine knew.
 *
 * Here every line the game writes into the log is translated before it is
 * written, when it has no Telugu or Hindi of its own. The line is written once:
 * nothing English is put down and corrected a moment later, because a reader
 * would hear both.
 *
 * A line is never held for long. Its translation is asked for the moment the
 * line is offered, several lines are asked for side by side, and each one waits
 * at most seven tenths of a second for its answer. When the answer is late, the
 * line is written in English at once: an English line now is better than a
 * Telugu line late. The lines stay in the order the game said them.
 */
(() => {
    'use strict';

    const WAIT_MS = 700;
    const PARALLEL = 8;

    const lang = () => String(window.Narration?.lang?.() || 'en').slice(0, 2).toLowerCase();

    /** True when the words are English rather than Telugu or Hindi. */
    const isLatin = text => /[A-Za-z]{3}/.test(text) && !/[\u0C00-\u0C7F\u0900-\u097F]/.test(text);

    const queue = [];
    let running = false;
    let write = null;

    /** The translated line, or the line itself, whichever comes first. */
    const settle = text => new Promise(resolve => {
        let done = false;
        const finish = value => { if (!done) { done = true; resolve(value); } };
        try {
            Promise.resolve(window.SayLanguage.line(text)).then(said => finish(said || text), () => finish(text));
        } catch { finish(text); }
        setTimeout(() => finish(text), WAIT_MS);
    });

    const pump = async () => {
        if (running || !write) return;
        running = true;
        try {
            while (queue.length) {
                const job = queue.shift();
                const said = await job.said;
                try { write.call(job.game, said, job.type); } catch { /* the log is gone */ }
            }
        } finally { running = false; }
    };

    const start = () => {
        const game = window.Game;
        if (!game || typeof game.addNarrative !== 'function' || game.__narrateLanguage) return;
        game.__narrateLanguage = true;
        write = game.addNarrative;
        game.addNarrative = function (text, type) {
            const chosen = lang();
            if (chosen === 'en' || typeof text !== 'string' || !isLatin(text) || !window.SayLanguage?.line) {
                return write.call(this, text, type);
            }
            // Asked for now, so a burst of lines is translated side by side rather
            // than one after another. A very long queue is left in English: the
            // translation door is not something to hammer.
            const said = queue.length < PARALLEL ? settle(text) : Promise.resolve(text);
            queue.push({ game: this, text, type, said });
            void pump();
            return undefined;
        };
    };

    /**
     * The Game Hall speaks through one door, `HallPlay.say()`, and writes what it
     * says into a live region the phone reads aloud. Translating there means the
     * board is announced in the chosen language too — the invitation, the roll,
     * the position, "waiting for an answer" — without ever writing a line twice.
     */
    const wrapHall = () => {
        const hall = window.HallPlay;
        if (!hall || typeof hall.say !== 'function' || hall.__narrateLanguage) return;
        hall.__narrateLanguage = true;
        const inner = hall.say;
        hall.say = async function (text, options) {
            const chosen = lang();
            if (chosen === 'en' || typeof text !== 'string' || !isLatin(text) || !window.SayLanguage?.line) {
                return inner.call(this, text, options);
            }
            return inner.call(this, await settle(text), options);
        };
    };

    const begin = () => { start(); wrapHall(); };

    begin();
    document.addEventListener('DOMContentLoaded', begin);
    window.addEventListener('load', begin);
    // The hall is a module and may arrive after this file; one more look costs nothing.
    setTimeout(begin, 1200);
})();
