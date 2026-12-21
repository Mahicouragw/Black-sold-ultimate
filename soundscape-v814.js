/**
 * 8.14.0 — the sound of being somewhere.
 *
 * <p>The owner asked for music and sound effects. The game already owns 131
 * effect cues and 34 music tracks, and a place always has a theme; what was
 * missing was two things a picture needs to feel alive:
 *
 *   1. **A theme before the world.** The title screen was silent. Now the first
 *      real touch on that screen starts the intro theme — a tap, a key, a finger,
 *      never a script, so the browser is never asked to play into an empty room.
 *   2. **Air around the place.** In the open — forest, snow, plains, mountain,
 *      desert, wild — a low wind bed plays under the music, and a cave has its
 *      own low draught. It stops in a fight, indoors, in a car, and when sound
 *      effects are switched off. It is quiet (a tenth of the effect volume) and
 *      it can be switched off in Settings, where the choice is remembered.
 *
 * <p>Nothing here speaks and nothing here changes a voice. No new recording is
 * invented: the wind is the shipped `haunted-wind` recording, pitched down and
 * looped; the title theme is the shipped intro track.
 */
(() => {
    'use strict';

    const doc = document;
    const w = window;
    const AMBIENCE_STORE = 'black_sword_ambience_v1';
    const LOOP_ID = 'ambience-wind';

    /** The kinds of place that have air moving through them. */
    const OUTDOOR = /forest|wood|grove|thicket|copse|wilds|moonwood|thorn|plain|pasture|field|meadow|mountain|peak|ridge|cliff|desert|sand|dune|waste|snow|frost|winter|christmas|ice|ribbon|wild/i;
    const INDOOR = /cave|cavern|tunnel|mine|depths|crypt|catacomb|dungeon|temple|shrine|chapel|sanctum|palace|castle|keep|inn|tavern|shop|house|room|hall|guild|tomb/i;

    const Air = {
        enabled: true,
        playing: false,

        audio() { return w.MusicSystem || w.AudioManager; },

        /** Where the hero is, and how the air moves there. */
        airOf(place) {
            const text = String(place || '');
            if (!text) return 'none';
            if (INDOOR.test(text)) return 'draft';
            if (OUTDOOR.test(text)) return 'wind';
            return 'none';
        },

        current() {
            const id = w.Game?.state?.location;
            const place = w.WorldData?.locations?.[id];
            return `${place?.region || ''} ${place?.name || ''} ${id || ''}`;
        },

        allowed() {
            if (!this.enabled) return false;
            const system = this.audio();
            if (!system || system.sfxEnabled === false) return false;
            if (w.Game?.state?.inCombat) return false;
            // A car has an engine; a racetrack is not a windy hill.
            if (/^car_|^race_/.test(String(w.Game?.state?.location || ''))) return false;
            if (doc.visibilityState === 'hidden') return false;
            return true;
        },

        start(kind) {
            if (kind === 'none' || !this.allowed()) { this.stop(); return false; }
            const system = this.audio();
            if (!system?.startSFXLoop) return false;
            const level = kind === 'draft' ? 0.06 : 0.1;
            const rate = kind === 'draft' ? 0.62 : 0.85;
            const handle = system.startSFXLoop(LOOP_ID, 'haunted-wind', { volume: level, playbackRate: rate });
            this.playing = Boolean(handle);
            return this.playing;
        },

        stop() {
            if (!this.playing) return false;
            const system = this.audio();
            try { system?.stopSFXLoop?.(LOOP_ID); } catch { /* already gone */ }
            this.playing = false;
            return true;
        },

        /** Called whenever the world moves under the hero. */
        refresh() {
            return this.start(this.airOf(this.current()));
        },

        setEnabled(on) {
            this.enabled = Boolean(on);
            try { w.localStorage?.setItem(AMBIENCE_STORE, this.enabled ? 'on' : 'off'); } catch { /* nothing kept */ }
            const box = doc.getElementById('setting-ambience-enabled');
            if (box) box.checked = this.enabled;
            if (!this.enabled) this.stop();
            else this.refresh();
            return this.enabled;
        }
    };

    /* ── wiring ─────────────────────────────────────────────────────────────── */

    const titleTheme = () => {
        let played = false;
        const types = ['pointerdown', 'touchstart', 'keydown'];
        const detach = () => { for (const type of types) w.removeEventListener(type, start); };
        const start = () => {
            if (played) return;
            // Only on the title screen: a tap inside the world has its own music.
            if (doc.querySelector('.screen.active')?.id !== 'title-screen') return;
            const system = w.MusicSystem;
            if (!system?.playTrack) return;
            played = true;
            detach();
            try { system.playTrack('intro'); } catch { /* a silent title is not a broken title */ }
        };
        for (const type of types) w.addEventListener(type, start, { passive: true });
    };

    const watchWorld = () => {
        const game = w.Game;
        if (game && typeof game.enterLocation === 'function' && !game.__soundscape) {
            game.__soundscape = true;
            const older = game.enterLocation.bind(game);
            game.enterLocation = function (id, seen) {
                const answer = older(id, seen);
                try { Air.refresh(); } catch { /* air is not worth a broken move */ }
                return answer;
            };
        }
        for (const [name, stopIt] of [['startCombat', true], ['endCombat', false]]) {
            const fn = game?.[name];
            if (typeof fn !== 'function' || fn.__soundscape) continue;
            game[name] = function (...args) {
                const answer = fn.apply(this, args);
                try { if (stopIt) Air.stop(); else Air.refresh(); } catch { /* ignore */ }
                return answer;
            };
            game[name].__soundscape = true;
        }
        doc.addEventListener('visibilitychange', () => {
            try { Air.refresh(); } catch { /* ignore */ }
        });
    };

    const begin = () => {
        try { Air.enabled = w.localStorage?.getItem(AMBIENCE_STORE) !== 'off'; } catch { Air.enabled = true; }
        const box = doc.getElementById('setting-ambience-enabled');
        if (box) {
            box.checked = Air.enabled;
            box.addEventListener('change', () => Air.setEnabled(box.checked));
        }
        titleTheme();
        watchWorld();
        return Air;
    };

    w.WorldAir = Air;
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', begin, { once: true });
    else begin();
})();
