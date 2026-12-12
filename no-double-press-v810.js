/* 8.09.1 — a double press on a button must not open a panel.
 *
 * The owner's report, in his own words: when he double taps a button the text
 * narration panel opens by itself. He wants that gone.
 *
 * <p>7.99.0 tried to stop it and failed, and this file exists because of why it
 * failed: it looked at `event.detail` — the browser's own double-click counter.
 * A phone tap does not always set that counter, so on the phone the second press
 * looked exactly like a first one, the button ran twice, and whatever the button
 * opens (a panel, a sheet, the text commands) opened with it.
 *
 * <p>So the rule here is about time, not counters: two presses on the same
 * control inside half a second are one gesture. If the first of them opened a
 * panel, the gesture is undone — the panel closes again and the second press
 * never reaches the control. If the first press opened nothing, both presses are
 * left alone: a player who taps Attack twice quickly really does want two
 * attacks, and that is the game agreeing with him.
 *
 * <p>On the world, away from any control, the same timing means something else —
 * the player is asking for the words card — and that is passed to
 * `words-panel-v809.js`.
 */
(() => {
    'use strict';

    /** Two presses inside this many milliseconds are one gesture. */
    const TAP_MS = 500;
    const SLOP_PX = 44;

    const CONTROL = 'button, a, [role="button"], input, select, textarea, summary, [data-cmd], [aria-haspopup]';

    const isControl = target => {
        try { return Boolean(target?.closest?.(CONTROL)); } catch { return true; }
    };

    /** The gesture interface owns the double tap while it is on. */
    const gestureMode = () => {
        try {
            if (String(document.documentElement?.dataset?.interfaceMode || '') === 'blind') return true;
            if (String(window.InterfaceMode?.current || '') === 'blind') return true;
        } catch { /* a page without a document */ }
        return false;
    };

    const now = () => {
        try { return window.performance?.now?.() ?? Date.now(); } catch { return Date.now(); }
    };

    /** Every panel showing right now, by element. */
    const openPanels = () => {
        const found = new Set();
        for (const panel of document.querySelectorAll('.panel')) {
            if (panel.classList.contains('hidden')) continue;
            const style = panel.style || {};
            if (style.display === 'none' || style.visibility === 'hidden') continue;
            if (panel.getAttribute('aria-hidden') === 'true') continue;
            found.add(panel);
        }
        return found;
    };

    const Presses = {
        last: null,

        /** Remember what was showing before a press, so it can be put back. */
        before() {
            return openPanels();
        },

        /** Which panels this press opened, if any. */
        openedDuring(snapshot) {
            const later = openPanels();
            const fresh = [];
            for (const panel of later) if (!snapshot.has(panel)) fresh.push(panel);
            return fresh;
        },

        close(panels) {
            let closed = 0;
            for (const panel of panels) {
                if (!panel?.isConnected) continue;
                panel.classList.add('hidden');
                closed += 1;
            }
            return closed;
        },

        /** One press, from the capture phase, with the panels it may have opened. */
        record(event, snapshot, opened) {
            this.last = {
                target: event.target,
                control: isControl(event.target),
                at: now(),
                x: Number(event.clientX) || 0,
                y: Number(event.clientY) || 0,
                opened
            };
            return this.last;
        },

        /** Is this press the second half of the same gesture? */
        isSecond(event) {
            const last = this.last;
            if (!last) return false;
            if (now() - last.at > TAP_MS) return false;
            const target = event.target;
            const same = last.target === target
                || Boolean(last.target?.contains?.(target))
                || Boolean(target?.contains?.(last.target));
            if (!same) return false;
            const x = Number(event.clientX), y = Number(event.clientY);
            if (Number.isFinite(x) && Number.isFinite(y) && (last.x || last.y)) {
                if (Math.hypot(x - last.x, y - last.y) > SLOP_PX) return false;
            }
            return true;
        },

        reset() { this.last = null; }
    };

    const swallow = event => {
        try { event.preventDefault(); } catch { /* not cancelable */ }
        try { event.stopPropagation(); } catch { /* nothing to stop */ }
        try { event.stopImmediatePropagation?.(); } catch { /* nothing to stop */ }
    };

    function onPress(event) {
        if (gestureMode()) return;
        if (!event || event.type === 'click' && Number(event.detail) >= 2) return; // 7.99.0 has this one
        if (!isControl(event.target)) {
            // A panel's own background is not the world: pressing it twice must
            // never put the words card on top of it.
            if (event.target?.closest?.('.panel')) { Presses.reset(); return; }
            // The world, not a control: a quick second press asks for the words.
            if (Presses.isSecond(event)) {
                Presses.reset();
                try { window.WordsPanel?.Panel?.open?.(); } catch (error) { /* a page without it */ }
            } else {
                Presses.record(event, openPanels(), []);
            }
            return;
        }
        if (Presses.isSecond(event)) {
            const last = Presses.last;
            Presses.reset();
            if (last.opened.length) {
                // The first press opened a panel; together the two presses were one
                // gesture that should have done nothing. Put the screen back.
                Presses.close(last.opened);
                swallow(event);
            }
            return;
        }
        const snapshot = Presses.before();
        const record = Presses.record(event, snapshot, []);
        // Handlers run after this capture listener; a moment later the panels that
        // appeared are known, and they belong to this press.
        setTimeout(() => {
            if (Presses.last === record) record.opened = Presses.openedDuring(snapshot);
        }, 0);
    }

    const api = { TAP_MS, SLOP_PX, Presses, isControl, gestureMode, openPanels, onPress };
    window.NoDoublePress = api;

    document.addEventListener('click', onPress, true);
    document.addEventListener('pointerup', event => { if (!isControl(event.target)) onPress(event); }, true);
    document.addEventListener('keydown', event => { if (event.key === 'Escape') Presses.reset(); });
    window.addEventListener('blur', () => Presses.reset());
    document.addEventListener('visibilitychange', () => { if (document.hidden) Presses.reset(); });
})();
