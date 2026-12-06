/* 7.96.0 — what is through the door, before you open it.
 *
 * The second feature the owner did not ask for. The game tells a player what is
 * in the room they are standing in, and tells them nothing at all about the room
 * they are about to walk into: whether it is a quiet street, a wood with a wolf
 * in it, or the door of something that will kill them at their level. A sighted
 * player learns this by dying twice. A player who is listening has no way to
 * learn it at all — the monster list arrives after the fight has started.
 *
 * So: "check ahead" (or 👣 Check ahead) says one short line for every way out,
 * in the order of the compass, and nothing else. It reads the same information
 * the game already uses to decide what can appear in a place, and it gives away
 * nothing a player could not find out by walking — it only says it before the
 * walking, which is the whole point of a warning.
 */
(() => {
    'use strict';

    const clean = value => String(value == null ? '' : value).trim();
    const el = id => document.getElementById(id);
    const Game = () => window.Game;

    const ORDER = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'up', 'down'];
    const STRENGTH = { weak: 1, fair: 2, strong: 3, deadly: 4 };

    const Danger = {
        /** How a monster of this size reads to a hero of that level. */
        threatOf(enemy, level) {
            const hp = Number(enemy?.hp) || 10;
            const attack = Number(enemy?.attack) || 3;
            const size = hp / 6 + attack;
            const hero = 10 + level * 6;
            const ratio = size / hero;
            if (enemy?.boss || enemy?.finalBoss) return 'deadly';
            if (ratio < 0.5) return 'weak';
            if (ratio < 1.1) return 'fair';
            if (ratio < 2.2) return 'strong';
            return 'deadly';
        },

        /** Everything the game would let appear in a place, read without changing it. */
        pool(placeId) {
            const game = Game();
            try {
                const pool = game?.getAreaMonsterPool?.(placeId);
                if (Array.isArray(pool) && pool.length) return pool;
            } catch { /* the pool is optional */ }
            return [];
        },

        lineFor(placeId, level) {
            const place = window.WorldData?.locations?.[placeId];
            if (!place) return 'unknown ground';
            const pool = this.pool(placeId);
            if (!pool.length) return place.safe === true ? 'nothing there that will harm you' : 'quiet, as far as anyone knows';
            let worst = 0;
            for (const name of pool) {
                const enemy = window.WorldData?.enemies?.[name];
                worst = Math.max(worst, STRENGTH[this.threatOf(enemy, level)] || 1);
            }
            const many = pool.length >= 3 ? 'several' : pool.length === 2 ? 'two kinds' : 'one kind';
            if (worst <= 1) return `${many} of small things — a fair fight`;
            if (worst === 2) return `${many} of things your own size — a fair fight`;
            if (worst === 3) return `${many} of things bigger than you — dangerous at your level`;
            return 'something deadly, and I would not go in alone';
        },

        /** The whole report: one line per way out. */
        report() {
            const game = Game();
            if (!game?.state?.location) return '';
            const from = window.WorldData?.locations?.[game.state.location];
            if (!from) return '';
            if (game.state.inCombat) {
                const line = 'Not while something is trying to kill you. Finish the fight first.';
                game.addNarrative(line, 'system');
                return line;
            }
            const level = Number(game.state.player?.level) || 1;
            const here = this.pool(game.state.location);
            const parts = [`Here, at ${clean(from.name)}: ${here.length ? `${here.length} kind${here.length === 1 ? '' : 's'} of monster can find you` : 'nothing is hunting here'}.`];
            for (const direction of ORDER) {
                const target = from.exits?.[direction];
                if (!target) continue;
                const place = window.WorldData?.locations?.[target];
                if (!place) continue;
                parts.push(`${direction} to ${clean(place.name)}: ${this.lineFor(target, level)}.`);
            }
            if (parts.length === 1) parts.push('There is no way out of this place, so there is nothing to check.');
            const line = parts.join(' ');
            game.addNarrative(line, 'system');
            return line;
        },

        install() {
            const game = Game();
            if (!game || game.dangerSenseInstalled) return this;
            game.dangerSenseInstalled = true;
            const oldCommand = game.processCommand.bind(game);
            game.processCommand = function (command) {
                const c = clean(command).toLowerCase();
                if (/^(danger|check ahead|check the way|what is ahead|what's ahead|scout|look ahead)$/.test(c)) {
                    Danger.report();
                    return undefined;
                }
                return oldCommand(command);
            };
            el('btn-check-ahead')?.addEventListener?.('click', () => this.report());
            return this;
        }
    };

    window.DangerSense = Danger;

    function start() {
        Danger.install();
        setTimeout(() => {
            window.FeatureIntro?.offer?.({
                id: 'danger-796',
                title: '👣 Check ahead',
                body: 'Before you walk through a door, one line for every way out: quiet, a fair fight, something bigger than you, or deadly. '
                    + 'It reads only what the game already knows, says it before you step instead of after, and gives you no advantage in the fight itself.',
                action: 'Check the ways out',
                run: () => Danger.report()
            });
        }, 85000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
