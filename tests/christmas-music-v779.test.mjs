import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

/* 7.79.0 — Christmas music that is actually Christmas music.
 *
 * The season used to borrow five of the game's ordinary fantasy tracks, so the
 * city sounded like every other town. Now fifteen real instrumental carols of its
 * own, each a studio row the owner can replace with another recording, played in
 * a random rotation that never repeats a track twice in a row.
 */

async function runtime(t) {
    const r = await createRuntime();
    t.after(() => r.dom.window.close());
    await wait(0);
    const w = r.window;
    return { w, G: w.Game, system: w.MusicSystem, music: w.ChristmasMusic };
}

test('the season has fifteen real tracks of its own, and nothing borrowed', async t => {
    const { w, system, music } = await runtime(t);
    assert.ok(music, 'the Christmas music module is installed');
    assert.equal(music.count, 15);
    assert.equal(music.keys.length, 15);
    assert.equal(new Set(music.keys).size, 15, 'every key is distinct');

    for (const key of music.keys) {
        const track = system.music[key];
        assert.ok(track, `${key} is a real music track`);
        assert.ok(track.src && /christmas-/.test(track.src), `${key} points at its own Christmas recording`);
        assert.ok(existsSync(String(track.src).replace(/^\.?\//, '')), `${key} points at ${track.src}, which exists`);
        assert.match(track.title || '', /Christmas/, `${key} is named as a Christmas track`);
    }

    assert.deepEqual(system.playlists.CHRISTMAS.slice().sort(), music.keys.slice().sort(), 'the CHRISTMAS pool is exactly those fifteen');
    for (const borrowed of ['temple', 'palace', 'inn', 'town', 'epicExplore']) {
        assert.equal(system.playlists.CHRISTMAS.includes(borrowed), false, `the ordinary track ${borrowed} is no longer in the Christmas pool`);
    }
});

test('walking into a Christmas place plays a Christmas track, not the town theme', async t => {
    const { w, G, system } = await runtime(t);
    // The season's rooms exist all year in some builds and only in December in
    // others, so this asks the behaviour rather than the calendar: a place that
    // is Christmas by its own data must start the Christmas rotation.
    const city = Object.keys(w.WorldData.locations).find(id => id.startsWith('starlight_'));
    const place = city || 'season_test_square';
    if (!city) {
        w.WorldData.locations[place] = {
            id: place, name: 'Season Test Square', region: 'Christmas City',
            description: 'A square with a tree in it.', exits: {}, music: 'CHRISTMAS', features: [], items: []
        };
    }

    const played = [];
    const original = system.play.bind(system);
    system.play = context => { played.push(system.normalizeContext(context)); return original(context); };

    G.enterLocation(place);
    assert.ok(played.includes('CHRISTMAS'), 'arriving asks for the Christmas rotation');
    const track = system.music[system.currentKey] || null;
    if (track) assert.match(track.title, /Christmas/);
});

test('every winter place asks for the Christmas rotation, the rest of the world does not', async t => {
    const { w, G, music } = await runtime(t);
    const ids = Object.keys(w.WorldData.locations);
    const winter = ids.filter(id => music.isChristmasPlace(id));
    // Whatever the build ships, the Christmas City is always recognised.
    assert.ok(winter.length >= 10 || ids.every(id => !id.startsWith('starlight_')), `the Christmas places were found: ${winter.length}`);
    assert.ok(winter.every(id => /starlight_|christmas|advent|twelfth/i.test(id) || /christmas/i.test(w.WorldData.locations[id].name || '')));

    const forest = ids.find(id => /forest/.test(id));
    if (forest) assert.equal(music.isChristmasPlace(forest), false, 'the forest keeps its own music');

    // Positive and negative, independent of which rooms the build creates.
    w.WorldData.locations.season_test_glade = {
        id: 'season_test_glade', name: 'Advent Glade', description: 'Snow under the firs.',
        exits: {}, music: 'CITY', features: [], items: []
    };
    G.state.location = 'season_test_glade';
    assert.equal(G.getLocationMusic.call(G), 'CHRISTMAS', 'a place named for Advent is a Christmas place');
    if (winter.length) {
        G.state.location = winter[0];
        assert.equal(G.getLocationMusic.call(G), 'CHRISTMAS', 'the hero in a winter place is answered with the season');
    }
    if (forest) {
        G.state.location = forest;
        assert.notEqual(G.getLocationMusic.call(G), 'CHRISTMAS', 'and the ordinary world is left alone');
    }
});

test('the rotation is random, covers the list, and never repeats twice in a row', async t => {
    const { w, system } = await runtime(t);
    system.settings.shuffle = false; // the player turned shuffle off for the world
    const picks = [];
    for (let index = 0; index < 60; index += 1) {
        const key = system.nextTrack('CHRISTMAS');
        assert.ok(key, 'a track was chosen');
        picks.push(key);
    }
    assert.equal(system.settings.shuffle, false, 'the world setting is left as the player had it');

    const kinds = new Set(picks);
    assert.ok(kinds.size >= 12, `the rotation reaches most of the fifteen (saw ${kinds.size})`);
    for (let index = 1; index < picks.length; index += 1) {
        assert.notEqual(picks[index], picks[index - 1], `no track twice in a row (${picks[index - 1]} then ${picks[index]})`);
    }
    for (const key of picks) assert.ok(w.ChristmasMusic.keys.includes(key), `${key} belongs to the season`);
});

test('the studio lists all fifteen as music, with the words to search a library', async t => {
    const { w, system } = await runtime(t);
    const library = w.SoundLibrary;
    const section = library.sections.find(entry => entry.id === 'christmas-music');
    assert.ok(section, 'the Christmas music section exists');
    assert.equal(section.cues.length, 15);
    const rows = library.all().filter(row => row.section === 'christmas-music');
    for (const row of rows) {
        assert.ok(row.music, `${row.cue} is marked as music, not an effect`);
        assert.equal(Boolean(system.music[row.cue]), true, `${row.cue} is a music key the engine can replace`);
        assert.equal(system.sfx[row.cue], undefined, `${row.cue} was not registered as a sound effect`);
        assert.ok(row.terms && row.terms.split(',').length >= 2, `${row.cue} has search words`);
        assert.ok(row.about.length > 20, `${row.cue} says what to look for`);
    }
    assert.ok(library.search('christmas').some(row => row.section === 'christmas-music'), 'searching "christmas" finds them');
    assert.ok(library.search('ships').some(row => row.cue === 'christmas-music-3'), 'searching "ships" finds the folk one');
});

test('a published recording replaces the track it was published on', async t => {
    const { w, system } = await runtime(t);
    const before = system.music['christmas-music-4'].src;
    const untouched = system.music['christmas-music-5'].src;
    const applied = w.CustomAudio.apply([
        { cue: 'christmas-music-4', kind: 'music', url: 'https://example.test/market-brass.mp3' }
    ]);
    assert.ok(applied.includes('christmas-music-4'));
    assert.equal(system.music['christmas-music-4'].src, 'https://example.test/market-brass.mp3');
    assert.notEqual(system.music['christmas-music-4'].src, before);
    assert.equal(system.music['christmas-music-5'].src, untouched, 'only the published row changed');
});
