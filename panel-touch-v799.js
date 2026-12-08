/* 7.99.0 — a double tap means nothing to a sighted player.
 *
 * The owner's report: "కొన్ని ప్యానెల్స్ను నేను డబల్ ట్యాప్ క్లిక్ చేస్తుంటే టెక్స్ట్
 * నరేషన్ అనే ప్యానెల్ ఓపెన్ అవుతుంది" — a second tap on a panel opened the
 * narration panel by itself. His decision, in the same breath: "సైటెడ్ వాళ్ళు …
 * గేమ్ టాక్బ్యాక్ ఏం అవసరం ఉండదు" — sighted players play the game the way a game
 * is played, and the spoken gesture layer is for the players who need it.
 *
 * So: in the sighted interface the second press of a double press is swallowed
 * before any control sees it, and the browser's own double-click action on a
 * panel is cancelled. Nothing else changes — a fast player who presses Attack
 * twice on purpose still attacks twice, because those are two separate presses
 * (each with `detail` 1), not the two halves of one double click.
 *
 * In the gesture interface nothing here runs at all: a double tap there is the
 * gesture layer's own word for "choose", and it must keep working.
 */
(() => {
    'use strict';

    const blind = () => {
        try {
            if (String(document.documentElement?.dataset?.interfaceMode || '') === 'blind') return true;
            if (String(window.InterfaceMode?.current || '') === 'blind') return true;
        } catch { /* a page without a document */ }
        return false;
    };

    /** A control a player would expect to open something. */
    const meaningful = target => {
        try {
            if (!target) return false;
            // The control itself, or a control the press landed inside — never a
            // paragraph that merely sits on a panel.
            if (target.closest?.('button, a, [role="button"], [data-cmd], [aria-haspopup]')) return true;
            return !!target.classList?.contains?.('panel');
        } catch { return false; }
    };

    const Touches = {
        /** Was this the second half of a double press? */
        isSecondPress(event) {
            return Number(event?.detail) >= 2;
        },

        /** Swallow it before the control hears it. */
        swallow(event) {
            if (!event || blind()) return false;
            if (!this.isSecondPress(event)) return false;
            if (!meaningful(event.target)) return false;
            try { event.preventDefault(); } catch { /* not cancelable */ }
            try { event.stopPropagation(); } catch { /* no propagation */ }
            try { event.stopImmediatePropagation?.(); } catch { /* nothing to stop */ }
            return true;
        },

        bind() {
            if (Touches.bound) return;
            Touches.bound = true;
            // Capture phase: the control's own handler never sees it.
            document.addEventListener('click', event => { Touches.swallow(event); }, true);
            document.addEventListener('dblclick', event => {
                if (blind() || !meaningful(event.target)) return;
                try { event.preventDefault(); } catch { /* not cancelable */ }
                try { event.stopPropagation(); } catch { /* no propagation */ }
            }, true);
        }
    };

    window.PanelTouch = { Touches, blind };
    const begin = () => Touches.bind();
    begin();                                       // the page may already be parsed
    document.addEventListener('DOMContentLoaded', begin);
})();
