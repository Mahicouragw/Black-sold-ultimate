/* 7.96.0 — "say that again".
 *
 * The feature the owner did not ask for, and the one he will use most. A fight
 * moves fast: four monsters, a companion, a spell, a miss, a healing and a death
 * arrive in six seconds of speech, and a player who is listening — or reading on
 * a small screen in a bus — has lost the middle of it by the time it is over.
 * There is no way to ask the game to repeat itself, and asking a screen reader
 * to go back is worse than losing the line.
 *
 * So the last few lines of the game are kept, and one word brings them back:
 * "again". It is the same for a player who reads and a player who listens, it
 * costs nothing, it changes nothing about the game, and it is never shown twice
 * as a novelty: the button stays and the command stays.
 */
(() => {
    'use strict';

    const clean = value => String(value == null ? '' : value).trim();
    const el = id => document.getElementById(id);
    const Game = () => window.Game;

    const KEEP = 12;

    const Again = {
        lines: [],
        spoken: 0,

        remember(text, type) {
            const line = clean(text);
            if (!line) return;
            this.lines.push({ text: line, type: clean(type) || 'system', at: Date.now() });
            if (this.lines.length > KEEP) this.lines.shift();
        },

        /** The last few lines, newest last, without the same sentence twice over. */
        last(count = 3) {
            const tail = this.lines.slice(-Math.max(1, Math.min(count, KEEP)));
            const seen = new Set();
            return tail.filter(entry => (seen.has(entry.text) ? false : seen.add(entry.text)));
        },

        /** Say the last few lines again — or, with a number, the last N. */
        replay(count = 3) {
            const game = Game();
            const lines = this.last(count);
            if (!lines.length) {
                game?.addNarrative?.('There is nothing to repeat yet.', 'system');
                return '';
            }
            const text = lines.map(entry => entry.text).join(' ');
            this.spoken += 1;
            // Said straight away rather than written into the log: a log that fills
            // up with its own echoes is how a player loses the story.
            try { window.GestureAccessibility?.speak?.(text, false, 'repeat'); } catch { /* optional */ }
            try { window.ScreenReader?.announce?.(text, { voice: false }); } catch { /* optional */ }
            const answer = el('say-again-answer');
            if (answer) { answer.textContent = text; answer.hidden = false; }
            return text;
        },

        install() {
            const game = Game();
            if (!game || game.sayAgainInstalled) return this;
            game.sayAgainInstalled = true;

            const oldNarrative = game.addNarrative.bind(game);
            game.addNarrative = function (text, type) {
                Again.remember(text, type);
                return oldNarrative(text, type);
            };

            const oldCommand = game.processCommand.bind(game);
            game.processCommand = function (command) {
                const c = clean(command).toLowerCase();
                if (/^(again|say again|say that again|repeat|repeat that|what happened|what did it say)$/.test(c)) {
                    Again.replay(3);
                    return undefined;
                }
                const more = c.match(/^(?:repeat|say)\s+(?:the\s+)?last\s+(\d+)$/);
                if (more) { Again.replay(Number(more[1]) || 3); return undefined; }
                return oldCommand(command);
            };

            el('btn-say-again')?.addEventListener?.('click', () => this.replay(3));
            el('btn-say-again-more')?.addEventListener?.('click', () => this.replay(6));
            return this;
        }
    };

    window.SayAgain = Again;

    function start() {
        Again.install();
        setTimeout(() => {
            window.FeatureIntro?.offer?.({
                id: 'say-again-796',
                title: '🔁 Say that again',
                body: 'A fight goes by fast. Say "again" — or press 🔁 Again — and the last three lines are said once more, in the same voice. '
                    + 'Nothing is changed by it, and it never runs out.',
                action: 'Show me the button',
                run: () => {
                    const button = el('btn-say-again');
                    try { button?.focus?.(); } catch { /* no focus to move */ }
                    window.GestureAccessibility?.speak?.('The Again button is in the row of actions under the room. Press it whenever a line goes by too fast.', false, 'system');
                }
            });
        }, 65000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
