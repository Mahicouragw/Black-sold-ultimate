/* 7.95.0 — the realm map: every place your feet have been.
 *
 * The idea the game did not have. In a world of more than two thousand places,
 * walking is how everything is found — and nothing kept count. A player could
 * cross the Great Forest four times and have no way of knowing whether they had
 * ever stood in Fern Trail, or whether there was a path behind the waterfall at
 * all.
 *
 * So a place remembers the first time you stand in it:
 *
 *   • the first time, one short line, and a small chime:
 *         "A new place: Fern Trail. 37 of 2173 found."
 *   • for ever after, the number is in the map panel, and nothing is said.
 *
 * It is fair: no gold, no experience, no advantage in a fight. It is the same
 * for a player who reads and a player who listens — the line is written in the
 * story log and spoken with the narrator, and the panel has a button that reads
 * the whole thing out. And it gives the game something it lacked: a reason to
 * keep walking, and a record of how far you have walked.
 *
 * The record lives on this device, which is the truth of it: nothing is sent
 * anywhere, and nothing about where a player has wandered leaves their phone.
 */
(() => {
    'use strict';

    const KEY = 'bsu_places_found_v1';
    const el = id => document.getElementById(id);
    const clean = value => String(value == null ? '' : value).trim();
    const NAMES = {};

    const read = () => {
        try { const raw = JSON.parse(localStorage.getItem(KEY) || '{}'); return raw && typeof raw === 'object' ? raw : {}; } catch { return {}; }
    };
    const write = all => {
        try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private mode: the map forgets, play is unaffected */ }
    };

    const RealmMap = {
        found: read(),
        /**
         * The opening looks are quiet.
         *
         * <p>The greeting's look and the look that comes with making a hero are part
         * of being told hello, and the owner asked for the opening to say exactly
         * four things. A place is still written down during them; it is only the
         * announcement that waits until the player has actually walked somewhere.
         */
        quiet: 2,
        last: null,
        announced: 0,

        total() {
            const places = window.WorldData?.locations;
            return places ? Object.keys(places).length : 0;
        },

        count() { return Object.keys(this.found).length; },

        /** Places, newest first, as names. */
        recent(limit = 12) {
            return Object.entries(this.found)
                .sort((a, b) => (b[1] || 0) - (a[1] || 0))
                .slice(0, limit)
                .map(([id]) => clean(window.WorldData?.locations?.[id]?.name) || NAMES[id] || id);
        },

        has(id) { return Boolean(this.found[id]); },

        /**
         * Write a place down, the first time only.
         *
         * @returns {boolean} true when this is a place the player had never stood in.
         */
        record(id) {
            const key = clean(id);
            if (!key || this.found[key]) return false;
            // Arrival order, not the clock: two places found in the same second are
            // still two places, and the newer one is the newer one.
            if (!this.seq) this.seq = Object.values(this.found).reduce((max, value) => Math.max(max, Number(value) || 0), 0);
            this.seq += 1;
            this.found[key] = this.seq;
            write(this.found);
            return true;
        },

        /** One short line and a chime, and only ever for a genuinely new place. */
        announce(name) {
            const total = this.total();
            const line = total > 1
                ? `A new place: ${name}. ${this.count()} of ${total} found.`
                : `A new place: ${name}.`;
            try { window.Game?.addNarrative?.(line, 'system'); } catch { /* no log yet */ }
            try { window.GestureAccessibility?.speak?.(line, true, 'system'); } catch { /* the narrator is optional */ }
            try { window.MusicSystem?.playSFX?.('pickup', { channel: 'ui' }); } catch { /* silence is fine */ }
            this.announced += 1;
            return line;
        },

        /** The panel: how far you have come, and the last places you came to. */
        open() {
            const panel = el('realm-map-panel');
            if (!panel) return false;
            const total = this.total();
            const count = this.count();
            const summary = el('realm-map-summary');
            const list = el('realm-map-list');
            if (summary) {
                summary.textContent = count === 0
                    ? 'You have not written a place down yet. Walk anywhere and it will be here.'
                    : `${count} of ${total} places found. Nothing is ever lost once it is written here.`;
            }
            if (list) {
                const places = this.recent(20);
                list.innerHTML = '';
                for (const name of places) {
                    const row = document.createElement('div');
                    row.className = 'realm-map-row';
                    row.textContent = name;
                    list.appendChild(row);
                }
                if (!places.length) {
                    const empty = document.createElement('div');
                    empty.className = 'realm-map-row';
                    empty.textContent = 'Nothing yet.';
                    list.appendChild(empty);
                }
            }
            panel.classList.remove('hidden');
            return true;
        },

        close() {
            const panel = el('realm-map-panel');
            if (panel) panel.classList.add('hidden');
        },

        /** The whole panel in one spoken paragraph, for a player who is listening. */
        readAloud() {
            const total = this.total();
            const count = this.count();
            const places = this.recent(8);
            const line = count === 0
                ? 'The map is empty. Every place you walk into will be written here.'
                : `${count} of ${total} places found. The last ones were ${places.join(', ')}.`;
            try { window.GestureAccessibility?.speak?.(line, true, 'system'); } catch { /* optional */ }
            return line;
        },

        /**
         * Watch for arrivals.
         *
         * <p>The game draws every room through one function, so wrapping it is the
         * same as standing in the doorway. The first look of a session is the
         * greeting, and the greeting is allowed to be short — nothing is announced
         * over it, though the place is still written down.
         */
        start() {
            const game = window.Game;
            if (!game || typeof game.look !== 'function' || game.realmMapHooked) return this;
            const oldLook = game.look.bind(game);
            game.realmMapHooked = true;
            game.look = (...args) => {
                const quiet = this.quiet > 0;
                if (quiet) this.quiet -= 1;
                const answer = oldLook(...args);
                const here = clean(game.state?.location);
                const place = window.WorldData?.locations?.[here];
                if (here && place) {
                    const fresh = this.record(here);
                    const arrived = this.last !== null && here !== this.last;
                    if (fresh && arrived && !quiet && clean(place.name)) this.announce(clean(place.name));
                    this.last = here;
                }
                return answer;
            };
            el('btn-open-realm-map')?.addEventListener?.('click', () => this.open());
            el('realm-map-panel')?.querySelector?.('.close-btn')?.addEventListener?.('click', () => this.close());
            el('btn-read-realm-map')?.addEventListener?.('click', () => this.readAloud());
            return this;
        }
    };

    window.RealmMap = RealmMap;

    const begin = () => {
        RealmMap.start();
        // The map introduces itself once, and then belongs to the player.
        setTimeout(() => {
            window.FeatureIntro?.offer?.({
                id: 'realm-map-795',
                title: '🗺️ The realm map',
                body: 'Every place you walk into is written down the first time you stand in it: one short line and a small chime. '
                    + 'The map keeps the count for as long as you play. Nothing about it is spent — walk as far as you like.',
                action: 'Show me the map',
                run: () => window.RealmMap.open()
            });
        }, 4000);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
})();
