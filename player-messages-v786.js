/* 7.86.0 — failures speak to a player, not to a log.
 *
 * A backend message is written for whoever built the backend: "new row violates
 * row-level security policy", "JWT expired", "Failed to fetch". A player cannot
 * act on any of it, and reading it makes the game feel broken rather than simply
 * busy. This turns a failure into one plain sentence that says what happened and
 * what to do next, keeps the technical text in the app's own log, and never
 * shows a stack, a status code or an internal name.
 */
(() => {
    'use strict';

    const DEFAULT = 'Something went wrong just now. Please try again in a moment.';

    /** The few situations that really differ from a player's point of view. */
    const RULES = [
        { test: /offline|no internet|failed to fetch|network ?error|networkrequestfailed|timeout|timed out|etimedout|econnrefused/i,
          text: 'The connection is not answering. Check your internet and try again.' },
        { test: /cancel/i, text: 'That was cancelled. Nothing has changed.' },
        // Google's own refusals come first: "this domain is not authorized" has
        // nothing to do with the player's account, and telling them to sign in
        // again would be wrong.
        { test: /unauthorized-domain|redirect_uri_mismatch|origin_mismatch|not authorized to run this operation|domain .* is not authorized/i,
          text: 'Google will not sign in from this address yet. Open the game at its usual address, or keep playing as a guest — your heroes are safe.' },
        { test: /operation-not-allowed|provider .* (is )?disabled|not enabled in this project/i,
          text: 'Google sign-in is not turned on for this game yet. Keep playing as a guest — your heroes are safe.' },
        { test: /jwt|token|session|unauthori[sz]ed|unauthenticated|not authenticated|permission|denied|rls|row-level|policy/i,
          text: 'This account is not allowed to do that. Sign in again and try once more.' },
        { test: /rate ?limit|too many|slow down|flood/i, text: 'That was a little too quick. Wait a moment and try again.' },
        { test: /expired/i, text: 'That has just expired. Try again to get a fresh one.' },
        { test: /duplicate|already (exists|taken|joined|took)|unique constraint/i, text: 'That already exists. Choose another name.' },
        { test: /not found|no rows|does not exist|missing/i, text: 'That could not be found. Check the name and try again.' },
        { test: /full|capacity|maximum|max_/i, text: 'That is full right now. Try again a little later.' },
        { test: /moderat|abusive|threat|harass|spam|links? not|banned|blocked/i, text: 'The game will not send that.' },
        { test: /schema|column|relation|constraint|syntax|json|rpc|function .* does not exist/i,
          text: 'That is not available just now. Please try again in a moment.' }
    ];

    /**
     * One plain sentence for a failure.
     *
     * @param {unknown} error whatever was thrown or returned by the game's client
     * @param {string} [fallback] a sentence written for this particular action
     */
    function forError(error, fallback = DEFAULT) {
        const raw = String(error?.message || error?.error_description || error || '');
        // The technical text belongs in the app's own log, never on the screen.
        if (raw) {
            try { console.warn('Online request failed:', raw); } catch { /* logging is optional */ }
        }
        const rule = RULES.find(entry => entry.test.test(raw));
        return rule ? rule.text : fallback;
    }

    /**
     * The same sentence, under the name a status area reads better with.
     */
    const forStatus = forError;

    /** True when the text reads like machinery rather than a sentence. */
    function looksTechnical(text) {
        const value = String(text || '');
        return /[{}[\]<>]|_error|\.(js|json|ts)\b|\bnull\b|\bundefined\b|\b\d{3}\b.*(status|code)|[A-Za-z]+Error\b/.test(value);
    }

    window.PlayerMessage = { error: forError, status: forStatus, looksTechnical, DEFAULT };
})();
