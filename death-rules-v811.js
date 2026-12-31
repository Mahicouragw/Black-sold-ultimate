/**
 * 8.11.0 — the Arko rule of death.
 *
 * <p>The owner's rule, in his words: an Arko hero survives death at the temple; a
 * hero who is not Arko is gone for good, and their name is unclaimed again.
 *
 * <p>Before this, every hero was carried to the Grand Temple and revived by
 * Auralis at the cost of a quarter of the carried items. Death had no weight, and
 * a name stayed claimed by a hero who would never be played again.
 *
 * <p>What this module does, and nothing else:
 *   · an Arko hero (mode `archo`) dies as before: the spirit is called to the
 *     Grand Temple, and `pray revive` there brings the body back;
 *   · any other hero dies once. The hero is marked fallen in the roster, cannot
 *     be played or revived, and the name is released on the server so it can be
 *     claimed by a new adventure.
 *
 * <p>The text is plain on purpose. A player who has just lost a hero should be
 * told three things and no more: what happened, what cannot be undone, and what
 * they can do next.
 */
(() => {
    'use strict';

    const ARKO = 'archo';
    const TEMPLE = 'grand_temple';

    const game = () => window.Game;
    const tell = (text, type = 'system') => {
        try {
            const G = game();
            if (!G) return;
            if (G.emitGameEvent) { G.emitGameEvent(text, type, { critical: true }); return; }
            G.addNarrative?.(text, type);
        } catch { /* narration is optional */ }
    };

    const isArko = player => String(player?.mode || '') === ARKO;

    /** Whether this hero has died for good. */
    const isFallen = player => Boolean(player?.dead && !isArko(player));

    /**
     * Release the name a fallen hero was holding. The server owns the claim; if it
     * cannot be reached the local flag stays, and the next sign-in releases it
     * again, so a name is never held by a hero who cannot return.
     */
    async function releaseName(heroId, player) {
        if (!heroId || player?.nameReleased) return player?.nameReleased || false;
        try {
            await window.OnlineSystem?.releaseHeroName?.(heroId);
            player.nameReleased = true;
        } catch { /* try again next time */ }
        return Boolean(player?.nameReleased);
    }

    /** The one place that decides what a death means. */
    function markDeath(G) {
        const p = G.state?.player;
        if (!p) return { arko: false, fallen: false };
        if (isArko(p)) {
            // 8.24.0 — the temple keeps its own. The hero wakes in the Grand Temple
            // at once, with full health and full magic, and loses one carried item.
            p.permadead = false;
            p.dead = false;
            p.pendingTempleRevival = false;
            G.state.inCombat = false;
            G.state.enemy = null;
            G.state.location = TEMPLE;
            if (typeof G.restoreAtTemple === 'function') G.restoreAtTemple();
            else { p.pendingTempleRevival = true; p.hp = 0; p.mp = 0; }
            return { arko: true, fallen: false };
        }
        // Not Arko: this is the end of the hero, not of the account.
        p.hp = 0;
        p.mp = 0;
        p.dead = true;
        p.permadead = true;
        p.pendingTempleRevival = false;
        p.deathAt = Date.now();
        G.state.inCombat = false;
        G.state.enemy = null;
        return { arko: false, fallen: true };
    }

    const install = () => {
        const G = game();
        if (!G || G.deathRulesInstalled) return false;
        G.deathRulesInstalled = true;

        const oldGameOver = G.gameOver?.bind(G);
        G.gameOver = function (...args) {
            const p = this.state?.player;
            if (!p) return oldGameOver?.(...args);
            const verdict = markDeath(this);

            if (verdict.arko) {
                // The hero is already back in the temple (markDeath restored them).
                try { this.updateHUD?.(); this.updateContextActions?.(); this.save?.(); } catch { /* keep the screen alive */ }
                return undefined;
            }

            // A hero who is not Arko is gone. The roster keeps the record, so the
            // player can see what they lost and why the name is free.
            tell(`${p.name} has fallen, and this time no temple calls the spirit back. The hero is gone for good. The name ${p.name} is unclaimed, and a new hero may carry it.`, 'combat');
            try { window.MusicSystem?.playSFX?.('death'); } catch { /* silent */ }
            const heroId = this.state.activeHeroId;
            void releaseName(heroId, p);
            try { this.save?.(); this.saveActiveHeroLocally?.(); } catch { /* the roster may be gone */ }
            window.OnlineSystem?.saveGame?.(this.getRoster?.() || {});

            const screen = document.getElementById('gameover-screen');
            const stats = document.getElementById('final-stats');
            if (stats) {
                stats.innerHTML = `
                    <p>${escapeText(p.name)} died at level ${Number(p.level) || 1}.</p>
                    <p>The hero's story is finished. Nothing can be undone.</p>
                    <p>The name ${escapeText(p.name)} is unclaimed: a new adventure may use it.</p>
                    <p>Enemies slain: ${Number(this.state.kills) || 0} • Quests completed: ${(this.state.completedQuests || []).length}</p>`;
            }
            const button = screen?.querySelector('.menu-btn');
            if (button) {
                button.disabled = false;
                button.textContent = 'Begin a new adventure';
                button.onclick = () => {
                    this.showScreen?.('title-screen');
                    this.startNewHero?.();
                };
            }
            this.showScreen?.('gameover-screen');
            return undefined;
        };

        // A fallen hero cannot be revived, in any of the ways the game offers.
        const refuseIfFallen = (name, fallback) => function (...args) {
            const p = this.state?.player;
            if (isFallen(p)) {
                tell(`${p.name} is gone for good. Only an Arko hero returns to the temple. Begin a new adventure, or play another hero.`, 'combat');
                return undefined;
            }
            return fallback?.apply(this, args);
        };
        const oldRevive = G.reviveHero;
        if (typeof oldRevive === 'function') G.reviveHero = refuseIfFallen('reviveHero', oldRevive);
        const oldDivine = G.divineRevive;
        if (typeof oldDivine === 'function') G.divineRevive = refuseIfFallen('divineRevive', oldDivine);
        // The forest rescue is the other way back: it restores health at the
        // temple after a defeat. It belongs to the same rule and refuses the same
        // heroes, or a fallen hero would quietly come back through it.
        const oldRescue = G.performTempleRescue;
        if (typeof oldRescue === 'function') G.performTempleRescue = refuseIfFallen('performTempleRescue', oldRescue);

        // Loading a fallen hero from the roster explains itself instead of opening
        // a game the player cannot continue.
        const oldPlay = G.playHero;
        if (typeof oldPlay === 'function') {
            G.playHero = function (id) {
                const roster = this.getRoster?.();
                const data = roster?.heroes?.[id];
                if (isFallen(data?.player)) {
                    tell(`${data.player.name} is gone for good. Their name is free; begin a new adventure to use it.`, 'combat');
                    return false;
                }
                return oldPlay.call(this, id);
            };
        }

        // The roster says the truth about a fallen hero.
        const oldRoster = G.showHeroRoster;
        if (typeof oldRoster === 'function') {
            G.showHeroRoster = function (...args) {
                const answer = oldRoster.apply(this, args);
                try { markRosterCards(this.getRoster?.() || {}); } catch { /* cosmetic */ }
                return answer;
            };
        }
        return true;
    };

    function escapeText(value) {
        return String(value ?? '').replace(/[&<>"']/g, ch => (
            { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
        ));
    }

    /** A fallen hero reads "Fallen", and the name is shown as free. */
    function markRosterCards(roster) {
        const container = document.getElementById('hero-roster');
        if (!container) return;
        const cards = [...container.querySelectorAll('.hero-card')];
        const rows = Object.entries(roster.heroes || {});
        cards.forEach((card, index) => {
            const data = rows[index]?.[1];
            if (!data || !isFallen(data.player)) return;
            card.classList.add('hero-fallen');
            const name = data.player.name || 'this hero';
            const line = document.createElement('p');
            line.className = 'system';
            line.textContent = `Fallen. ${name} is gone for good, and the name is unclaimed.`;
            card.appendChild(line);
            card.querySelectorAll('button').forEach(button => {
                if (/walk spirit to temple/i.test(button.textContent || '')) {
                    button.textContent = 'Fallen — name free';
                    button.disabled = true;
                }
            });
        });
    }

    window.ArkoDeathRules = {
        ARKO,
        isArko,
        isFallen,
        markDeath: () => markDeath(game()),
        install,
        releaseName
    };

    const begin = () => install();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    window.addEventListener('load', begin);
})();
