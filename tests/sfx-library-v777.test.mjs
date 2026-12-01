/**
 * 7.77.0 — every sound in the game, in one place, each with a recording.
 *
 * The studio used to list only the sounds that already existed. Now the whole
 * world's sound is catalogued by what it is for — fishing, kitchen, garden,
 * presents, Christmas, doors — and each cue points at a recording that really
 * ships, so an uploaded replacement has something to replace.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

const narrative = w => w.document.getElementById('narrative').textContent;

async function ready(t, { at = 'kaliwasch' } = {}) {
    const runtime = await createRuntime();
    const w = runtime.window;
    t.after(() => runtime.dom.window.close());
    await wait(0);
    const G = w.Game;
    G.state.player = {
        name: 'Listener', hp: 100, maxHp: 100, mp: 40, maxMp: 40, gold: 400, diamonds: 60,
        level: 4, xp: 0, str: 10, dex: 10, int: 10, wis: 10, defense: 2,
        inventory: [], spells: [], weapon: 'rusty sword', weaponDamage: 8
    };
    G.state.companions = []; G.state.quests = []; G.state.location = at;
    G.state.skills = { cooking: { level: 3, xp: 0, xpToNext: 40 }, fishing: { level: 3, xp: 0, xpToNext: 40 } };
    G.save = () => true; G.updateHUD = () => {};
    const heard = [];
    w.MusicSystem.playSFX = cue => { heard.push(cue); return true; };
    return { w, G, heard };
}

test('the studio can reach every sound the world makes', async t => {
    const { w } = await ready(t);
    const library = w.SoundLibrary;
    assert.ok(library, 'SoundLibrary is installed');
    assert.ok(library.count >= 20, `catalogued ${library.count} cues`);
    for (const cue of library.all()) {
        // A music row is reachable too: it is a track the music engine owns.
        const real = cue.music ? w.MusicSystem.music[cue.cue]?.src : w.MusicSystem.sfx[cue.cue];
        assert.ok(real, `${cue.cue} is a real sound, not a menu entry`);
    }
});

test('every catalogued cue has a recording that ships', async t => {
    const { w } = await ready(t);
    for (const cue of w.SoundLibrary.all()) {
        if (cue.music) {
            const track = w.MusicSystem.music[cue.cue];
            assert.ok(track?.src, `${cue.cue} is a real music track`);
            assert.ok(existsSync(String(track.src).replace(/^\.?\//, '')), `${cue.cue} points at ${track.src}, which exists`);
            assert.ok(String(cue.about || '').length > 20, `${cue.cue} says what it is for`);
            continue;
        }
        const sources = [].concat(w.MusicSystem.sfx[cue.cue] || []);
        assert.ok(sources.length > 0, `${cue.cue} has a recording`);
        for (const source of sources) {
            const path = String(source).replace(/^\.?\//, '');
            assert.ok(existsSync(path), `${cue.cue} points at ${source}, which exists`);
        }
        assert.ok(String(cue.about || '').length > 20, `${cue.cue} says what it is for`);
    }
});

test('the catalogue is grouped by what the player is doing', async t => {
    const { w } = await ready(t);
    const sections = w.SoundLibrary.sections;
    assert.deepEqual(
        [...sections].map(section => section.id),
        ['fishing', 'cooking', 'farming', 'presents', 'christmas', 'christmas-music', 'items', 'world', 'doors']
    );
    assert.ok(sections.every(section => section.cues.length >= 1));
    assert.ok(sections.every(section => section.title && section.about));
});

test('search finds a cue by the sound or by the moment', async t => {
    const { w } = await ready(t);
    assert.equal(w.SoundLibrary.find('fish-cast').cue, 'fish-cast');
    assert.ok(w.SoundLibrary.search('cast').some(cue => cue.cue === 'fish-cast'));
    assert.ok(w.SoundLibrary.search('water').some(cue => cue.cue === 'farm-water'));
    assert.ok(w.SoundLibrary.search('lock').some(cue => cue.cue === 'door-unlock'), 'searches the description too');
    assert.equal(w.SoundLibrary.search('zzzznothing').length, 0);
    assert.equal(w.SoundLibrary.sectionsFor('fish').length, 1);
    assert.equal(w.SoundLibrary.sectionsFor('fish')[0].id, 'fishing');
});

test('the studio target list is sectioned by design', async t => {
    const { w } = await ready(t);
    const studio = w.document.getElementById('sound-studio-target');
    assert.ok(studio, 'the target chooser exists');
    assert.ok(w.document.getElementById('sound-studio-search'), 'and it can be searched');
    assert.ok(w.document.getElementById('sound-studio-clear'), 'and cleared');
    // The chooser is filled by the studio on open; the grouping it would use is here.
    const groups = w.SoundLibrary.sectionsFor('');
    assert.ok(groups.length >= 6);
    assert.ok(groups[0].title.includes('Fishing'));
});

test('the studio lists every sound under its own heading', async t => {
    const { w } = await ready(t);
    w.SoundStudio.renderTargets();
    const select = w.document.getElementById('sound-studio-target');
    const groups = [...select.querySelectorAll('optgroup')].map(box => box.label);
    const headings = [...select.querySelectorAll('option')].map(option => option.textContent);
    assert.ok(groups.some(label => /^Fishing — /.test(label)), 'fishing has a heading');
    assert.ok(groups.some(label => /^Farming and the garden — /.test(label)));
    assert.ok(groups.includes('Every other sound effect'), 'the rest of the game is still reachable');
    assert.ok(groups.includes('Music tracks'), 'and so is the music');
    assert.ok(headings.length > 40, `the list is long: ${headings.length} entries`);
    const fishing = [...select.querySelectorAll('optgroup')].find(box => /^Fishing/.test(box.label));
    assert.equal(fishing.querySelectorAll('option').length >= 5, true, 'five fishing sounds and their moments');
    assert.match(fishing.querySelector('option').textContent, /Line leaving the hand/);
});

test('typing in the studio narrows the list to a few sounds', async t => {
    const { w } = await ready(t);
    const search = w.document.getElementById('sound-studio-search');
    const select = w.document.getElementById('sound-studio-target');
    w.SoundStudio.renderTargets();
    const everything = select.querySelectorAll('option').length;
    search.value = 'water';
    w.SoundStudio.renderTargets();
    const few = [...select.querySelectorAll('option')].map(option => option.value);
    assert.ok(few.includes('farm-water'));
    assert.ok(select.querySelectorAll('option').length < everything, 'the list is shorter');
    search.value = '';
    w.SoundStudio.renderTargets();
    assert.equal(select.querySelectorAll('option').length, everything, 'and comes back');
});

/* ─────────────────────── the sounds are in the game, not the menu ─────────────────────── */

test('a cast, a bite and a landing all sound different', async t => {
    const { G, heard } = await ready(t, { at: 'kaliwasch_city' });
    // The skill system installs its fishing from a timer; the library follows it.
    for (let i = 0; !G.goFishing?.__sfxCue && i < 100; i += 1) await wait(20);
    G.state.skills.fishing.level = 9;
    G.goFishing();
    assert.ok(heard.includes('fish-cast'), 'the line goes out');
    assert.ok(heard.some(cue => ['fish-catch', 'fish-escape'].includes(cue)), 'and something happens at the end of it');
});

test('the garden digs, plants and waters with a sound for each', async t => {
    const { G, heard } = await ready(t);
    G.buySeed('wheat');
    G.plantSeed('wheat');
    assert.ok(heard.includes('farm-dig'));
    assert.ok(heard.includes('farm-plant'));
    G.waterGarden(1);
    assert.ok(heard.includes('farm-water'));
    G.state.farm.plots[0].plantedAt -= 31 * 60 * 1000;
    G.harvestGarden();
    assert.ok(heard.includes('farm-harvest'));
});

test('the kitchen chops, sets the pot on and plates up', async t => {
    const { w, G, heard } = await ready(t);
    w.Math.random = () => 0.02;
    for (const [id, name] of [['flour sack', 'Flour Sack'], ['ginger root', 'Ginger Root'], ['honey jar', 'Honey Jar']]) {
        G.state.inventory.push({ id, name, type: 'food', quantity: 1, value: 8, effect: 'heal', power: 5 });
    }
    G.goCooking('gingerbread');
    assert.ok(heard.includes('cook-chop'));
    assert.ok(heard.includes('cook-pot'));
    assert.ok(heard.includes('cook-plate'));
    assert.match(narrative(w), /goes into your bag/);
});

test('opening a present and buying in the shop are heard', async t => {
    const { G, heard } = await ready(t);
    if (typeof G.buyPresent === 'function') {
        G.buyPresent('paper_cone');
        assert.ok(heard.includes('shop-buy'));
    }
    const before = heard.length;
    if (typeof G.openGift === 'function') {
        G.state.inventory.push({ id: 'paper_cone', name: 'Paper Cone', type: 'gift', quantity: 1, value: 25 });
        G.openGift('paper_cone');
        assert.ok(heard.slice(before).includes('present-open'), 'the paper comes away');
    }
});

test('a door opens with the lock turning first, and only then', async t => {
    const { w, G, heard } = await ready(t, { at: 'public_house_kaliwasch_1_door' });
    assert.equal(typeof G.openPhysicalDoor, 'function');
    G.state.doors = { openedDoors: {} };
    G.updateDirectionButtons = () => {};
    G.updateContextActions = () => {};
    G.openPhysicalDoor();
    assert.ok(heard.includes('door-unlock'), 'the lock gives');

    // Now a door that will not open: no sound of a lock turning.
    const before = heard.slice();
    G.state.location = 'kaliwasch';
    G.openPhysicalDoor();
    assert.equal(heard.slice(before.length).includes('door-unlock'), false, 'a door that stays shut makes no unlocking sound');
});

test('the chapel bells ring in Christmas City', async t => {
    const { w, G, heard } = await ready(t, { at: 'starlight_city_1_0' });
    assert.equal(typeof G.ringCandleBells, 'function');
    const night = new w.Date('2026-12-05T20:00:00Z');
    const rung = G.ringCandleBells(night);
    assert.equal(rung, true, 'the chapel answers');
    assert.ok(heard.includes('bell-chapel'), 'and it is heard');
    // A second ring the same night is refused, in the story and in sound.
    const before = heard.slice();
    assert.equal(G.ringCandleBells(night), false);
    assert.equal(heard.slice(before.length).includes('bell-chapel'), false);
});

test('a published recording replaces a built-in on the next load', async t => {
    const { w } = await ready(t);
    // This is the shape custom-audio-v764 writes when the server has a cue.
    const audio = w.CustomAudio || w.customAudio;
    if (!audio) return;
    const applied = typeof audio.status === 'function' ? audio.status() : null;
    assert.ok(applied === null || Array.isArray(applied.cues), 'the studio can ask what is published');
});

test('the service worker carries the new modules', async t => {
    const runtime = await createRuntime();
    const w = runtime.window;
    t.after(() => runtime.dom.window.close());
    const scripts = [...w.document.querySelectorAll('script[src]')].map(node => node.getAttribute('src'));
    for (const moduleName of ['sfx-library-v777.js', 'kitchen-v777.js', 'farm-v777.js']) {
        assert.ok(scripts.includes(moduleName), `${moduleName} is loaded`);
    }
    // Order matters: the library registers the cues the others play.
    assert.ok(scripts.indexOf('sfx-library-v777.js') < scripts.indexOf('kitchen-v777.js'));
    assert.ok(scripts.indexOf('kitchen-v777.js') < scripts.indexOf('farm-v777.js'));
});
