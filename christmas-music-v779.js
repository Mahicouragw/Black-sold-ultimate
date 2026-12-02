/**
 * 7.79.2 — fifteen real Christmas instrumentals, heard all over Christmas City.
 *
 * Christmas City carried `music: 'CHRISTMAS'`, so the context was right — but
 * the CHRISTMAS pool pointed at five of the game's ordinary fantasy recordings
 * (two winter choirs, the inn and two town themes). Walking through the city
 * therefore sounded exactly like walking through any other town.
 *
 * This file gives the season fifteen instrumental Christmas recordings of its
 * own, `christmas-music-1` to `christmas-music-15` — carols played on guitar,
 * piano, bells and strings, with no singing. They ship with the game (see
 * AUDIO_CREDITS.md), so the city is never tuned to the ordinary town theme, and
 * each one is a row in the Sound Studio: the owner can publish a different
 * recording under that name and every player hears it from the next start-up.
 *
 * The rotation is always random, never a straight run down the list, and never
 * the same track twice in a row — even if the player turned shuffle off for the
 * rest of the world.
 */
(() => {
    'use strict';

    const w = window;
    const system = w.MusicSystem;
    if (!system || !system.music || !system.playlists) return;

    /** The fifteen tracks. */
    const TRACKS = [
        { file: 'christmas-away-in-a-manger.mp3', name: 'Away in a Manger', about: 'gentle guitar and bells, the lullaby carol', terms: 'away in a manger instrumental, christmas lullaby guitar' },
        { file: 'christmas-hark-the-herald.mp3', name: 'Hark! the Herald Angels Sing', about: 'bright brass and strings, the herald carol', terms: 'hark the herald angels sing instrumental, christmas brass carol' },
        { file: 'christmas-i-saw-three-ships.mp3', name: 'I Saw Three Ships', about: 'a skipping folk tune, fiddles and hand percussion', terms: 'i saw three ships instrumental, english carol folk' },
        { file: 'christmas-joy-to-the-world.mp3', name: 'Joy to the World', about: 'full and triumphant, strings leading the tune', terms: 'joy to the world instrumental, christmas strings triumphant' },
        { file: 'christmas-noel.mp3', name: 'Noel', about: 'a quiet piano reading of the first noel', terms: 'the first noel instrumental piano, christmas piano carol' },
        { file: 'christmas-we-wish-you-merry-christmas.mp3', name: 'We Wish You a Merry Christmas', about: 'warm and close, the carol sung without words', terms: 'we wish you a merry christmas instrumental, carol instrumental' },
        { file: 'christmas-angels-we-have-heard.mp3', name: 'Angels We Have Heard on High', about: 'the long gloria held over strings and bells', terms: 'angels we have heard on high instrumental, gloria carol' },
        { file: 'christmas-deck-the-halls.ogg', name: 'Deck the Halls', about: 'a brisk dance, harp and woodwind', terms: 'deck the halls instrumental, christmas dance carol' },
        { file: 'christmas-jingle-bells.ogg', name: 'Jingle Bells', about: 'sleigh bells at a walking pace, calm rather than rushed', terms: 'jingle bells instrumental calm, sleigh bells christmas' },
        { file: 'christmas-o-christmas-tree.ogg', name: 'O Christmas Tree', about: 'a warm mid-tempo reading, strings and bells', terms: 'o christmas tree instrumental, o tannenbaum instrumental' },
        { file: 'christmas-o-holy-night.ogg', name: 'O Holy Night', about: 'slow and wide, the midnight carol', terms: 'o holy night instrumental, christmas midnight carol' },
        { file: 'christmas-o-little-town-of-bethlehem.ogg', name: 'O Little Town of Bethlehem', about: 'small and still, a music box in the snow', terms: 'o little town of bethlehem instrumental, quiet christmas carol' },
        { file: 'christmas-silent-night.ogg', name: 'Silent Night', about: 'slow and quiet, a single line of melody, the calm one', terms: 'silent night instrumental, calm christmas carol' },
        { file: 'christmas-sugar-plum-fairy.ogg', name: 'Dance of the Sugar Plum Fairy', about: 'celesta and strings, three-four time, light as falling snow', terms: 'dance of the sugar plum fairy instrumental, nutcracker celesta' },
        { file: 'christmas-up-on-the-housetop.mp3', name: 'Up on the Housetop', about: 'pizzicato strings and woodwind, something being wrapped', terms: 'up on the housetop instrumental, playful christmas carol' }
    ];

    const KEYS = [];

    TRACKS.forEach((row, index) => {
        const key = `christmas-music-${index + 1}`;
        KEYS.push(key);
        // A published recording replaces only the source; the name and the words
        // the studio shows stay the same, so the owner always publishes onto the
        // row the game is actually going to play.
        system.music[key] = {
            src: `assets/audio/music/${row.file}`,
            title: `Christmas ${index + 1} — ${row.name}`,
            christmas: true
        };
    });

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
    const WINTER_REGION = /christmas|winter fair|twelfth night/i;

    function isChristmasPlace(locId, loc = null) {
        const id = String(locId || '');
        if (!id) return false;
        const place = loc || w.WorldData?.locations?.[id] || {};
        const music = String(place.music || '').toUpperCase();
        const context = String(place.musicContext || '').toUpperCase();
        if (music === 'CHRISTMAS' || context === 'CHRISTMAS') return true;
        if (WINTER_REGION.test(String(place.region || ''))) return true;
        if (WINTER_ID.test(id)) return true;
        return WINTER_NAME.test(String(place.name || ''));
    }

    /* ─────────────────── the rotation is random, always ─────────────────── */

    const originalNextTrack = system.nextTrack.bind(system);
    system.nextTrack = function nextTrack(context) {
        let normalized = null;
        try { normalized = this.normalizeContext(context); } catch { normalized = null; }
        if (normalized !== 'CHRISTMAS' || !this.settings || this.settings.shuffle) return originalNextTrack(context);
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
            // `play` returns early when the context is already playing, so ask the
            // playlist engine to force a new track instead of silently keeping it.
            if (typeof system.selectContextPlaylist === 'function') {
                return system.selectContextPlaylist('CHRISTMAS', { force: true });
            }
            return system.play('CHRISTMAS');
        },
        announced: new Set()
    };

    /**
     * If the studio already holds the owner's published cues (a warm reload),
     * re-apply them so a recorded carol replaces the shipped source on these
     * new keys. A cold start is handled by CustomAudio's own load after this.
     */
    try {
        const published = w.CustomAudio?.status?.().cues;
        if (Array.isArray(published) && published.length) w.CustomAudio.apply(published);
    } catch { /* nothing published yet */ }
})();
