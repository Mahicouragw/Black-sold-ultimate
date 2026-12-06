/* 7.95.0 — one panel per feature, offered once.
 *
 * Every feature the game gains arrives with a panel that says what it is and
 * what it is for, and every player is shown that panel exactly once. Afterwards
 * the feature is theirs to use as often as they like — the panel is the only
 * thing that runs out, never the feature.
 *
 * The rule is kept here rather than in each feature, so a feature cannot forget
 * it: FeatureIntro.offer() answers true the first time a player meets a feature
 * and false for ever after, on this account. Nothing is shown twice, not after a
 * reload, not after signing out and back in.
 *
 * A feature that is added later only has to say:
 *
 *     window.FeatureIntro.offer({
 *         id: 'guild-bell-796',
 *         title: '🔔 The guild bell',
 *         body: 'A bell you can ring …',
 *         action: 'Ring it for me',
 *         run: () => window.GuildBell.open()
 *     });
 */
(() => {
    'use strict';

    const KEY = 'bsu_feature_intro_v1';
    const el = id => document.getElementById(id);
    const clean = value => String(value == null ? '' : value).trim();

    const read = () => {
        try { const raw = JSON.parse(localStorage.getItem(KEY) || '{}'); return raw && typeof raw === 'object' ? raw : {}; } catch { return {}; }
    };
    const write = all => {
        try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private mode: a re-offer is harmless */ }
    };

    /** Whose panel is it: the signed-in account, or this device's guest. */
    function owner() {
        const online = window.OnlineSystem;
        const id = clean(online?.user?.id);
        if (id && !online?.user?.isAnonymous) return 'u:' + id;
        const guest = clean(online?.guestKey?.()) || clean(localStorage.getItem('black_sword_guest_key'));
        return guest ? 'g:' + guest.slice(-24) : 'device';
    }

    const queue = [];
    let showing = null;

    const FeatureIntro = {
        shown: [],
        offered: 0,

        owner,

        /** Has this player already met this feature? */
        seen(id) {
            const mine = read()[owner()];
            return Array.isArray(mine) && mine.includes(String(id));
        },

        /** Mark a feature as met, without showing anything. */
        mark(id) {
            const all = read();
            const key = owner();
            const mine = Array.isArray(all[key]) ? all[key] : [];
            if (!mine.includes(String(id))) { mine.push(String(id)); all[key] = mine; write(all); }
            return this;
        },

        /**
         * Offer a feature's panel. First meeting only.
         *
         * @returns {boolean} true when the panel was queued for this player now.
         */
        offer(spec) {
            const id = clean(spec?.id);
            if (!id || !clean(spec?.title)) return false;
            if (this.seen(id)) return false;
            if (queue.some(entry => entry.id === id) || showing?.id === id) return false;
            queue.push({ ...spec, id });
            this.offered += 1;
            this.pump();
            return true;
        },

        pump() {
            if (showing || !queue.length) return;
            const spec = queue.shift();
            showing = spec;
            this.mark(spec.id);            // met once: never offered again, even if closed
            const panel = el('feature-intro-panel');
            if (!panel) { showing = null; return; }
            const title = el('feature-intro-title');
            const body = el('feature-intro-body');
            const tryButton = el('btn-feature-try');
            if (title) title.textContent = clean(spec.title);
            if (body) body.textContent = clean(spec.body);
            if (tryButton) {
                tryButton.textContent = clean(spec.action) || 'Show me';
                tryButton.classList.toggle('hidden', typeof spec.run !== 'function');
            }
            panel.classList.remove('hidden');
            this.shown.push(spec.id);
            this.say(`${clean(spec.title)}. ${clean(spec.body)}`);
            try { tryButton?.focus?.(); } catch { /* no focus to move */ }
        },

        close() {
            const panel = el('feature-intro-panel');
            if (panel) panel.classList.add('hidden');
            showing = null;
            setTimeout(() => this.pump(), 60);
        },

        run() {
            const spec = showing;
            this.close();
            try { spec?.run?.(); } catch (error) { console.warn('The feature did not open:', error?.message || error); }
            return true;
        },

        say(line) {
            try { window.GestureAccessibility?.speak?.(line, true, 'system'); } catch { /* the narrator is optional */ }
        },

        wire() {
            el('btn-feature-try')?.addEventListener?.('click', () => this.run());
            el('btn-feature-close')?.addEventListener?.('click', () => this.close());
            return this;
        }
    };

    window.FeatureIntro = FeatureIntro;

    const begin = () => FeatureIntro.wire();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
})();
