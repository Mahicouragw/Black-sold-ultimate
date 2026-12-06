/* 7.95.0 — the hero from before you signed in.
 *
 * A player can play for days without an account: no Google, no chat, a hero on
 * this phone and nothing else. Then they sign in, usually to use chat or the
 * social hub — and the old game quietly moved the hero they had been playing
 * onto the new account, or quietly did not, and never said which. Either way the
 * player was not asked about their own hero.
 *
 * Now they are asked, in these words, once, with three ways to answer:
 *
 *     A hero from this phone
 *     You have been playing as Veera the Bold, level 7, without an account.
 *     Do you want to carry that hero onto this Google account?
 *
 *       [ Merge my hero ]  [ Keep them apart ]  [ Close ]
 *
 * Merge asks the server and reports what actually happened. The server refuses
 * when the Google account already has heroes of its own — it will not throw a
 * hero away — and the panel then says so plainly instead of claiming success.
 *
 * Keep them apart is remembered for this account, so the question is asked once
 * and not every opening. Close answers nothing: the question waits for the next
 * opening, which is what "close" means everywhere else.
 */
(() => {
    'use strict';

    const ANSWER_KEY = 'bsu_hero_merge_answer_v1';
    const clean = value => String(value == null ? '' : value).trim();
    const el = id => document.getElementById(id);

    const answers = () => {
        try { const raw = JSON.parse(localStorage.getItem(ANSWER_KEY) || '{}'); return raw && typeof raw === 'object' ? raw : {}; } catch { return {}; }
    };
    const remember = (who, answer) => {
        try {
            const all = answers();
            all[who] = answer;
            localStorage.setItem(ANSWER_KEY, JSON.stringify(all));
        } catch { /* private mode: the question is simply asked again */ }
    };

    const online = () => window.OnlineSystem;
    const who = () => clean(online()?.user?.id);

    /** The hero on this phone, from the game's own save. */
    function localHero() {
        const player = window.Game?.state?.player;
        if (!player) return null;
        return { name: clean(player.name) || 'your hero', level: Math.max(1, Number(player.level) || 1) };
    }

    const HeroMerge = {
        open: false,
        shown: 0,

        /** Is there a question to ask right now? */
        ready() {
            const auth = online()?.auth;
            if (!auth || typeof auth.guestMergePending !== 'function') return false;
            if (!auth.guestMergePending()) return false;
            const them = who();
            if (!them) return false;
            if (answers()[them] === 'keep') return false;      // already answered
            return Boolean(localHero());
        },

        /** Put the question, once. */
        offer() {
            if (!this.ready()) return false;
            const hero = localHero();
            const panel = el('hero-merge-panel');
            const text = el('hero-merge-text');
            if (text) {
                text.textContent = `You have been playing as ${hero.name}, level ${hero.level}, without an account. `
                    + 'Do you want to carry that hero onto this Google account? Your newer hero will not be changed if you say no.';
            }
            // The three answers are written here as well as in the page, so the
            // wording a player reads is the wording this file promises.
            const merge = el('btn-hero-merge');
            if (merge) merge.textContent = `Merge ${hero.name}`;
            const keep = el('btn-hero-keep');
            if (keep) keep.textContent = 'Keep them apart';
            const close = el('btn-hero-close');
            if (close) close.textContent = 'Close';
            if (!panel) return false;
            panel.classList.remove('hidden');
            this.open = true;
            this.shown += 1;
            this.say('A hero from this phone. ' + (text?.textContent || ''));
            try { merge?.focus?.(); } catch { /* no focus to move */ }
            return true;
        },

        close() {
            const panel = el('hero-merge-panel');
            if (panel) panel.classList.add('hidden');
            this.open = false;
        },

        say(line) {
            try { window.GestureAccessibility?.speak?.(line, true, 'system'); } catch { /* the narrator is optional */ }
        },

        note(line) {
            try { window.Game?.addNarrative?.(line, 'system'); } catch { /* no log yet */ }
            this.say(line);
        },

        /** The player said yes. Report what the server actually did. */
        async merge() {
            const panel = el('hero-merge-panel');
            const button = el('btn-hero-merge');
            if (button) button.disabled = true;
            let result = { moved: false, reason: 'unreachable' };
            try { result = await online().auth.mergeGuestHero(); } catch { /* reported below */ }
            if (panel) panel.classList.add('hidden');
            this.open = false;
            if (button) button.disabled = false;

            if (result?.moved === true) {
                this.note(`Your hero has been carried over. From now on it belongs to this Google account, on any phone.`);
                return true;
            }
            if (result?.reason === 'account-has-heroes') {
                this.note('This Google account already has a hero of its own, so nothing was moved. '
                    + 'The hero on this phone is still here, and still yours.');
                remember(who(), 'keep');
                return false;
            }
            this.note('The hero could not be carried over just now. Nothing has been changed, and the game will offer again next time.');
            return false;
        },

        /** The player said no. Remember it for this account, and say what stays true. */
        keepApart() {
            try { online()?.auth?.keepHeroesApart?.(); } catch { /* nothing to clear */ }
            const them = who();
            if (them) remember(them, 'keep');
            const panel = el('hero-merge-panel');
            if (panel) panel.classList.add('hidden');
            this.open = false;
            this.note('They will stay apart. The hero on this phone is untouched, and you can sign in again whenever you like.');
            return true;
        },

        wire() {
            const merge = el('btn-hero-merge');
            const keep = el('btn-hero-keep');
            const close = el('btn-hero-close');
            merge?.addEventListener?.('click', () => { void this.merge(); });
            keep?.addEventListener?.('click', () => { this.keepApart(); });
            close?.addEventListener?.('click', () => { this.close(); });
            return this;
        },

        /**
         * Watch for a sign-in. The question is put a moment after the sign-in has
         * settled, so it does not land on top of the welcome.
         */
        start() {
            this.wire();
            let tries = 0;
            const look = () => {
                if (this.ready()) { this.offer(); return; }
                if (++tries > 120) return;
                setTimeout(look, 500);
            };
            setTimeout(look, 1200);
            return this;
        }
    };

    window.HeroMerge = HeroMerge;

    const begin = () => HeroMerge.start();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
})();
