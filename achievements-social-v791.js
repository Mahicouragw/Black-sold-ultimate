/* 7.91.0 — the badges belong in the social hub.
 *
 * Achievements used to live in one place only: a paragraph in the story log,
 * read out at the worst possible moment. A player who wanted to see how far they
 * had come had to type "achievements" and listen to fifteen lines of text.
 *
 * The social hub is where a player already looks for the things that belong to
 * their account — friends, messages, companions — so the badges are shown there,
 * as a list they can move through, with a count at the top and a button that
 * reads them aloud. Nothing is announced on its own at start-up; a badge is only
 * ever mentioned at the moment it is earned.
 */
(() => {
    'use strict';

    const el = id => document.getElementById(id);
    const clean = value => String(value == null ? '' : value).trim();

    const AchievementHub = {
        /** Everything the game knows, or an empty list before the game is up. */
        list() {
            try {
                return Array.isArray(window.Game?.achievementList?.()) ? window.Game.achievementList() : [];
            } catch { return []; }
        },

        earned() {
            const got = window.Game?.state?.achievements;
            return Array.isArray(got) ? got : [];
        },

        /** "3 of 15 earned." */
        summary() {
            const all = this.list();
            const got = this.earned();
            if (!all.length) return 'Achievements appear once your hero is in the world.';
            const earned = all.filter(achievement => got.includes(achievement.id)).length;
            return `${earned} of ${all.length} earned. Each one pays gold the moment you earn it.`;
        },

        speech() {
            const all = this.list();
            const got = this.earned();
            const earned = all.filter(achievement => got.includes(achievement.id));
            const locked = all.filter(achievement => !got.includes(achievement.id));
            if (!all.length) return 'There are no achievements to read yet.';
            const parts = [`You have earned ${earned.length} of ${all.length} achievements.`];
            if (earned.length) parts.push(`Earned: ${earned.map(a => a.name).join('. ')}.`);
            if (locked.length) parts.push(`Still to earn: ${locked.map(a => a.name).join('. ')}.`);
            return parts.join(' ');
        },

        render() {
            const box = el('social-achievements');
            const summary = el('social-achievements-summary');
            if (summary) summary.textContent = this.summary();
            if (!box) return;
            box.innerHTML = '';
            const all = this.list();
            if (!all.length) {
                const line = document.createElement('p');
                line.className = 'muted';
                line.textContent = 'Achievements appear once your hero is in the world.';
                box.appendChild(line);
                return;
            }
            const got = this.earned();
            all.forEach(achievement => {
                const earned = got.includes(achievement.id);
                const row = document.createElement('div');
                row.className = 'shop-row';
                const text = document.createElement('span');
                const strong = document.createElement('strong');
                strong.textContent = `${earned ? '🏆' : '🔒'} ${achievement.name}`;
                text.append(strong, document.createTextNode(` — ${clean(achievement.desc)}`));
                const reward = document.createElement('span');
                reward.className = 'muted';
                reward.textContent = earned ? 'Earned' : `${achievement.gold} gold when earned`;
                row.append(text, reward);
                box.appendChild(row);
            });
        },

        speakAll() {
            const text = this.speech();
            try { window.Game?.addNarrative?.(text, 'treasure'); } catch { /* no log */ }
            try { window.GestureAccessibility?.speak?.(text, true, 'treasure'); } catch { /* optional */ }
            return text;
        },

        wire() {
            this.render();
            el('btn-read-achievements')?.addEventListener('click', () => this.speakAll());
            const panel = el('social-panel');
            if (panel && typeof MutationObserver === 'function') {
                new MutationObserver(() => {
                    if (!panel.classList.contains('hidden')) this.render();
                }).observe(panel, { attributes: true, attributeFilter: ['class'] });
            }
            // A badge earned while the hub is open appears at once.
            if (typeof window.addEventListener === 'function') {
                window.addEventListener('game-ready', () => this.render(), { once: true });
            }
            setInterval(() => { if (panel && !panel.classList.contains('hidden')) this.render(); }, 4000);
        }
    };

    window.AchievementHub = AchievementHub;

    const begin = () => {
        if (!document.getElementById) return;
        AchievementHub.wire();
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
})();
