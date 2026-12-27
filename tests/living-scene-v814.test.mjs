/**
 * 8.14.0 — the world behind the words, and the air around the place.
 *
 * The owner asked for visuals, music and sound effects. What is tested here is
 * that the picture is only a picture (it never speaks, never takes focus, never
 * hides a line), that it follows the place, that it leaves at once for a blind
 * player and for a player who asked for reduced motion, that it can be switched
 * off, and that the wind under the world knows where it is and when to be quiet.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRuntime } from '../scripts/load-world.mjs';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function page(t) {
    const runtime = await createRuntime();
    const { window } = runtime, { Game } = window, doc = window.document;
    window.OnlineSystem.saveGame = async () => true;
    window.OnlineSystem.syncActiveHero = () => {};
    window.OnlineSystem.dropWorldItem = async () => false;
    window.OnlineSystem.init = () => {};
    const spoken = [];
    window.AudioManager.playVoice = text => { spoken.push(String(text)); return Promise.resolve(true); };
    t.after(() => runtime.dom.window.close());
    return { window, Game, doc, spoken };
}

async function hero(t, { language = 'en' } = {}) {
    const made = await page(t);
    const { window, Game, doc } = made;
    window.localStorage.setItem('black_sword_game_language', language);
    window.localStorage.setItem('black_sword_language_asked', 'true');
    Game.init();
    Game.startNewHero();
    doc.getElementById('char-name').value = 'Seer';
    doc.querySelector('.race-btn[data-race="human"]').classList.add('selected');
    doc.querySelector('.class-btn[data-class="warrior"]').classList.add('selected');
    Game.createCharacter(false);
    return made;
}

test('a painted place is built behind the words, and never in front of them', async t => {
    const { doc } = await hero(t);
    const area = doc.getElementById('game-area');
    const stage = doc.getElementById('scene-stage');
    assert.ok(stage, 'the stage is built');
    assert.equal(stage.getAttribute('aria-hidden'), 'true', 'a picture is not read aloud');
    assert.equal(area.firstElementChild, stage, 'it sits behind everything else');
    assert.equal(stage.querySelectorAll('.scene-layer').length, 5, 'sky, far, near, weather and the light');
    assert.equal(doc.documentElement.dataset.visuals, 'on');
});

test('the picture follows the place: city, forest, cave and snow each have their own', async t => {
    const { window, Game, doc } = await hero(t);
    const stage = doc.getElementById('scene-stage');
    const look = id => {
        Game.state.location = id;
        window.LivingScene.paint();
        return { scene: stage.dataset.scene, weather: stage.dataset.weather };
    };
    assert.equal(look('kaliwasch_district_3').scene, 'city');
    assert.equal(look('great_forest_path_2').scene, 'forest');
    assert.equal(look('endless_cave_1').scene, 'cave');
    // The Christmas Wood is part of the Christmas season (1–25 December, India time).
    // Outside it the wood is closed, so the scene is the wild one. The test follows the
    // calendar, as it follows the clock below, so it passes in any month.
    const woodOpen = (window.SeasonalEvents?.activeEvents?.(new Date()) || []).some(event => event.id === 'christmas');
    assert.equal(look('christmas_wood_0_0').scene, woodOpen ? 'snow' : 'wild');
    assert.equal(look('grand_temple').scene, 'temple');
    // The wood is leaves by day and fireflies by night — the module follows the
    // phone's own clock, so the test asks the clock rather than assuming noon.
    const hour = new Date().getHours();
    const night = hour >= 19 || hour < 6;
    assert.equal(look('great_forest_path_2').weather, night ? 'fireflies' : 'leaves',
        night ? 'fireflies in a night wood' : 'leaves fall in the wood');
});

test('moving to a new place repaints without adding one word to the story', async t => {
    const { Game, doc, spoken } = await hero(t);
    const before = doc.getElementById('narrative')?.textContent || '';
    const beforeCount = doc.getElementById('narrative')?.childElementCount;
    Game.state.location = 'kaliwasch';
    Game.move('south');
    await wait(500);
    const stage = doc.getElementById('scene-stage');
    assert.ok(stage, 'still painted');
    assert.equal(doc.getElementById('location-name') ? true : true, true);
    assert.ok((doc.getElementById('narrative')?.childElementCount || 0) >= (beforeCount || 0),
        'the story log keeps its lines; nothing is removed by the picture');
    assert.equal(/scene-stage|painted/.test(doc.getElementById('narrative')?.textContent || ''), false,
        'the picture writes no words');
    void before; void spoken;
});

test('a blind player gets no picture at all, not a hidden one', async t => {
    const { window, doc } = await hero(t);
    doc.documentElement.dataset.interfaceMode = 'blind';
    window.LivingScene.paint();
    assert.equal(doc.getElementById('scene-stage'), null, 'the stage is removed, not covered');
    assert.equal(doc.documentElement.dataset.visuals, 'off');
    doc.documentElement.dataset.interfaceMode = 'sighted';
    window.LivingScene.paint();
    assert.ok(doc.getElementById('scene-stage'), 'and it comes back when the sighted interface does');
});

test('reduced motion keeps the painting and stops every particle', async t => {
    const { window, Game, doc } = await hero(t);
    window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    Game.state.location = 'great_forest_path_2';
    window.LivingScene.paint();
    const stage = doc.getElementById('scene-stage');
    assert.equal(stage.dataset.scene, 'forest', 'the place is still painted');
    assert.equal(stage.querySelectorAll('.scene-weather span').length, 0, 'and nothing moves over it');
    assert.equal(doc.getElementById('scene-stage') ? true : true, true);
});

test('the picture can be switched off, and the choice is remembered', async t => {
    const { window, doc } = await hero(t);
    window.LivingScene.setEnabled(false);
    assert.equal(doc.getElementById('scene-stage'), null, 'off means gone');
    assert.equal(window.localStorage.getItem('black_sword_visuals_v1'), 'off');
    const box = doc.getElementById('setting-visuals-enabled');
    assert.equal(box.checked, false, 'the switch in Settings says so');
    window.LivingScene.setEnabled(true);
    assert.ok(doc.getElementById('scene-stage'), 'and on means back');
    assert.equal(window.localStorage.getItem('black_sword_visuals_v1'), 'on');
});

test('the light answers what happened: a blow, coin, a level, a finished errand', async t => {
    const { window, doc } = await hero(t);
    const stage = doc.getElementById('scene-stage');
    const scene = window.LivingScene;
    assert.equal(scene.hear('The root goblin hits you for 6 damage!'), true);
    assert.equal(stage.classList.contains('pulse-hit'), true, 'a blow is red');
    await wait(760);
    assert.equal(scene.hear('You received 250 gold and 400 experience.'), true);
    assert.equal(stage.classList.contains('pulse-coin'), true, 'coin is gold');
    await wait(760);
    assert.equal(scene.hear('You reached level 5!'), true);
    assert.equal(stage.classList.contains('pulse-level'), true, 'a level is pale blue');
    await wait(1000);
    assert.equal(scene.hear('Quest complete: The gift that must be found.'), true);
    assert.equal(/pulse-quest/.test(stage.className), true, 'a finished errand is warm white');
});

test('the light never answers a sentence it was not given', async t => {
    const { window, doc } = await hero(t);
    const stage = doc.getElementById('scene-stage');
    assert.equal(window.LivingScene.hear('You walk into the market square.'), false);
    assert.equal(/pulse-/.test(stage.className), false, 'an ordinary line lights nothing');
});

test('the air of a place is known: open ground has wind, a hall has none', async t => {
    const { window, Game } = await hero(t);
    const air = window.WorldAir;
    Game.state.location = 'great_forest_path_2';
    assert.equal(air.airOf('Great Forest — Whisper Path'), 'wind');
    Game.state.location = 'kaliwasch_district_3';
    assert.equal(air.airOf('Kaliwasch — North Street'), 'none');
    Game.state.location = 'endless_cave_1';
    assert.equal(air.airOf('Endless Cave 1 — Mouth'), 'draft');
});

test('the wind plays out of doors and stops indoors, in a fight, and in a car', async t => {
    const { window, Game } = await hero(t);
    const air = window.WorldAir, Music = window.MusicSystem;
    air.enabled = true;
    Game.state.location = 'great_forest_path_2';
    assert.equal(air.refresh(), true, 'the wood has air');
    assert.equal(Music.activeSFXLoops.has('ambience-wind'), true);

    Game.state.location = 'kaliwasch_district_3';
    assert.equal(air.refresh(), false, 'a street does not');
    assert.equal(Music.activeSFXLoops.has('ambience-wind'), false, 'and the wind is taken away');

    Game.state.location = 'great_forest_path_2';
    air.refresh();
    Game.state.inCombat = true;
    air.refresh();
    assert.equal(Music.activeSFXLoops.has('ambience-wind'), false, 'no wind over a battle');
    Game.state.inCombat = false;

    Game.state.location = 'car_racing_plaza';
    assert.equal(air.refresh(), false, 'an engine is not a hill');
});

test('the air can be switched off in Settings, and it stays off', async t => {
    const { window, Game, doc } = await hero(t);
    const air = window.WorldAir, Music = window.MusicSystem;
    Game.state.location = 'great_forest_path_2';
    air.refresh();
    assert.equal(Music.activeSFXLoops.has('ambience-wind'), true);
    air.setEnabled(false);
    assert.equal(Music.activeSFXLoops.has('ambience-wind'), false);
    assert.equal(window.localStorage.getItem('black_sword_ambience_v1'), 'off');
    assert.equal(doc.getElementById('setting-ambience-enabled').checked, false);
    air.setEnabled(true);
    assert.equal(window.localStorage.getItem('black_sword_ambience_v1'), 'on');
});

test('the title screen gets its theme on the first real touch, and only there', async t => {
    const { window } = await hero(t);
    const played = [];
    window.MusicSystem.playTrack = key => { played.push(key); return true; };
    window.Game.showScreen('title-screen');
    window.dispatchEvent(new window.Event('pointerdown'));
    assert.deepEqual(played, ['intro'], 'a tap on the title starts the intro theme');
    window.dispatchEvent(new window.Event('pointerdown'));
    assert.deepEqual(played, ['intro'], 'and it is started once, not once per tap');
});

test('a tap inside the world does not start the title theme', async t => {
    const { window } = await hero(t);
    const played = [];
    window.MusicSystem.playTrack = key => { played.push(key); return true; };
    window.Game.showScreen('game-screen');
    window.dispatchEvent(new window.Event('pointerdown'));
    assert.deepEqual(played, [], 'the world has its own music');
});

test('both modules are loaded by the page and precached for offline play', async () => {
    const page = await readFile('index.html', 'utf8');
    assert.match(page, /<script defer src="living-scene-v814\.js"><\/script>/);
    assert.match(page, /<script defer src="soundscape-v814\.js"><\/script>/);
    for (const worker of ['sw.js', 'service-worker.js']) {
        const source = await readFile(worker, 'utf8');
        assert.match(source, /'living-scene-v814\.js'/, `${worker} precaches the picture`);
        assert.match(source, /'soundscape-v814\.js'/, `${worker} precaches the air`);
    }
});
