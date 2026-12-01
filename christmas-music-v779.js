/**
 * 7.79.0 — real Christmas music, thirteen of them, and they are heard.
 *
 * Christmas City carried `music: 'CHRISTMAS'`, so the context was right — but
 * the CHRISTMAS pool pointed at five of the game's ordinary fantasy recordings
 * (two winter choirs, the inn and two town themes). Walking through the city
 * therefore sounded exactly like walking through any other town. Nothing in the
 * pool was a Christmas piece.
 *
 * This file gives the season thirteen tracks of its own, `christmas-music-1` to
 * `christmas-music-13`. Each one starts on a recording the game already owns, so
 * the city is never silent, and each one is a row in the Sound Studio with the
 * kind set to **music**: the owner publishes a real instrumental recording under
 * that name and every player hears it from their next start-up. Nothing here is
 * generated, and no outside link is called at run time — the recordings live in
 * the game's own storage once they are published.
 *
 * The rotation is always random, never a straight run down the list, and never
 * the same track twice in a row.
 */
(() => {
    'use strict';

    const w = window;
    const system = w.MusicSystem;
    if (!system || !system.music || !system.playlists) return;

    /** Thirteen tracks: enough variety that the season does not repeat itself. */
    const COUNT = 13;

    /**
     * What each track is meant to be. `about` is what the studio prints and what
     * the owner searches a free library with; the placeholder recording is only
     * there so the city has music before a real one is published.
     */
    const TRACKS = [
        { name: 'Sleigh bells and strings', about: 'bells in front of a warm string section, brisk, no singing', terms: 'christmas instrumental sleigh bells strings, carol instrumental', placeholder: 'Fantasy-Choir-1.mp3' },
        { name: 'Silent night, strings only', about: 'slow and quiet, a single line of strings, the calm one', terms: 'silent night instrumental strings, calm christmas carol', placeholder: 'Fantasy-Choir-2.mp3' },
        { name: 'Hearth and harp', about: 'a harp picking a carol by the fire, close and small', terms: 'christmas harp instrumental, cozy carol harp', placeholder: 'inn.mp3' },
        { name: 'Market square brass', about: 'brass quartet in a cold square, cheerful and a little loud', terms: 'christmas brass quartet instrumental, carol brass band', placeholder: 'town-theme-rpg.mp3' },
        { name: 'The long walk home', about: 'piano and low strings, walking pace, snow underfoot', terms: 'christmas piano instrumental walking, winter piano strings', placeholder: 'town.mp3' },
        { name: 'Snowfall waltz', about: 'three-four time, celesta and strings, light as falling snow', terms: 'christmas waltz instrumental celesta, snow waltz', placeholder: 'Fantasy-Choir-3.mp3' },
        { name: 'Bells in the tower', about: 'church bells over a quiet orchestra, the midnight one', terms: 'christmas bells orchestra instrumental, midnight bells', placeholder: 'Fantasy-Choir-1.mp3' },
        { name: 'Gingerbread kitchen', about: 'pizzicato strings and woodwind, something being baked', terms: 'christmas pizzicato instrumental playful, bakery carol', placeholder: 'town-theme-rpg.mp3' },
        { name: 'Frozen river', about: 'sustained strings and a lonely flute, wide and cold', terms: 'winter instrumental flute strings cold, frozen river music', placeholder: 'Fantasy-Choir-3.mp3' },
        { name: 'The carol singers', about: 'a small choir humming a carol, no words, mid-tempo', terms: 'christmas choir humming instrumental, carol singers ooh', placeholder: 'Fantasy-Choir-2.mp3' },
        { name: 'Candlelight procession', about: 'a slow march, low brass and bells, candles moving through the street', terms: 'christmas procession instrumental brass bells, advent march', placeholder: 'inn.mp3' },
        { name: 'First snow', about: 'music box and soft strings, the first flakes of the season', terms: 'christmas music box instrumental, first snow piano', placeholder: 'town.mp3' },
        { name: 'The last night of the year', about: 'full strings, warm and final, the tune that ends the season', terms: 'new year instrumental strings warm, christmas finale orchestral', placeholder: 'Fantasy-Choir-1.mp3' }
    ];

    const KEYS = [];

    for (let index = 1; index <= COUNT; index += 1) {
        const row = TRACKS[(index - 1) % TRACKS.length];
        const key = `christmas-music-${index}`;
        KEYS.push(key);
        // A published recording replaces only the source; the name and the words
        // the studio shows stay the same, so the owner always publishes onto the
        // row the game is actually going to play.
        system.music[key] = {
            src: `assets/audio/music/${row.placeholder}`,
            title: `Christmas ${index} — ${row.name}`,
            christmas: true
        };
    }

    // The season's whole rotation. Nothing else may slip into it, and nothing
    // from the ordinary world is in it any more.
    system.playlists.CHRISTMAS = KEYS.slice();

    /**
     * Christmas places always play the Christmas rotation, whether the location
     * was built with a music key or not — the gift shop, the crier's corner and
     * the Advent doors were never given one.
     */
    const WINTER_ID = /(^starlight_|^christmas_|^advent_|^twelfth_|^carol_|^midwinter_|christmas|advent_calendar)/i;
    // "Adventurers Guild" must not count as Advent: the word is asked for on its own.
    const WINTER_NAME = /christmas|winter fair|\badvent\b|twelfth night/i;

    function isChristmasPlace(locId, loc = null) {
        const id = String(locId || '');
        if (!id) return false;
        const place = loc || w.WorldData?.locations?.[id] || {};
        const music = String(place.music || '').toUpperCase();
        const context = String(place.musicContext || '').toUpperCase();
        if (music === 'CHRISTMAS' || context === 'CHRISTMAS') return true;
        if (/christmas city/i.test(String(place.region || ''))) return true;
        if (WINTER_ID.test(id)) return true;
        return WINTER_NAME.test(String(place.name || ''));
    }

    /* ─────────────────── the rotation is random, always ─────────────────── */

    const originalNextTrack = system.nextTrack.bind(system);
    system.nextTrack = function nextTrack(context) {
        let normalized = null;
        try { normalized = this.normalizeContext(context); } catch { normalized = null; }
        if (normalized !== 'CHRISTMAS' || this.settings?.shuffle) return originalNextTrack(context);
        // The player may have turned shuffle off for the rest of the world. The
        // Christmas rotation is random regardless, and the setting is restored
        // immediately afterwards so nothing else is affected.
        const before = this.settings.shuffle;
        this.settings.shuffle = true;
        try { return originalNextTrack(context); }
        finally { this.settings.shuffle = before; }
    };

    /* ─────────────────── the places that ask for it ─────────────────── */

    const Game = w.Game;
    if (Game) {
        const originalMusic = typeof Game.getLocationMusic === 'function'
            ? Game.getLocationMusic.bind(Game)
            : function () { return this.state?.location ? w.WorldData?.locations?.[this.state.location]?.music : null; };

        Game.getLocationMusic = function getLocationMusic() {
            try {
                if (isChristmasPlace(this.state?.location)) return 'CHRISTMAS';
            } catch { /* fall through to the world's own answer */ }
            const answer = originalMusic();
            return answer || 'tavern';
        };

        // Arriving somewhere used to start the location's own music key and
        // ignore the season. The city's places are re-checked here, so a hero
        // walking into the fair hears carols on the first step, not the town
        // theme until the next battle ends.
        if (typeof Game.enterLocation === 'function' && !Game.enterLocation.__christmasMusic) {
            const originalEnter = Game.enterLocation.bind(Game);
            const enterLocation = function enterLocation(locId, ...rest) {
                const result = originalEnter(locId, ...rest);
                try {
                    if (isChristmasPlace(locId)) {
                        system.play('CHRISTMAS');
                        // say what is playing, once, the first time in a session
                        if (!w.ChristmasMusic.announced.has(locId)) {
                            w.ChristmasMusic.announced.add(locId);
                            const playing = system.music[system.currentKey || system.currentTrack]?.title;
                            if (playing) this.addNarrative?.(`🎄 ${playing}.`, 'system');
                        }
                    }
                } catch { /* music never blocks a step */ }
                return result;
            };
            enterLocation.__christmasMusic = true;
            Game.enterLocation = enterLocation;
        }
    }

    w.ChristmasMusic = {
        count: KEYS.length,
        keys: KEYS.slice(),
        tracks: () => KEYS.map(key => ({ key, ...system.music[key] })),
        isChristmasPlace,
        context: 'CHRISTMAS',
        /** The name of whatever is playing now, for the HUD or a test. */
        nowPlaying() {
            const key = system.currentKey || system.currentTrack;
            return key && system.music[key] ? { key, ...system.music[key] } : null;
        },
        /** Force a fresh random pick; used when the season opens. */
        refresh() {
            try { system.playlistState?.delete?.('CHRISTMAS'); } catch { /* older engine */ }
            return system.play('CHRISTMAS');
        },
        announced: new Set()
    };

    /** Published recordings arrive after this file; re-apply them to the new keys. */
    try { w.CustomAudio?.reload?.({ announce: false }); } catch { /* nothing published yet */ }
})();
