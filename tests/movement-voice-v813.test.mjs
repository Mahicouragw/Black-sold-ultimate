/**
 * 8.13.0 — walking is heard, in the language chosen, with the place and the ways out.
 *
 * The owner's report: going south said "Going South" and nothing else — no place,
 * no directions, and the directions switch in Settings changed nothing.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRuntime } from '../scripts/load-world.mjs';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function page(t, { language = 'te', directions = true } = {}) {
    const runtime = await createRuntime();
    const { window } = runtime, { Game } = window, doc = window.document;
    window.OnlineSystem.saveGame = async () => true;
    window.OnlineSystem.syncActiveHero = () => {};
    window.OnlineSystem.dropWorldItem = async () => false;
    window.OnlineSystem.init = () => {};
    window.localStorage.setItem('black_sword_game_language', language);
    window.localStorage.setItem('black_sword_language_asked', 'true');
    Game.init();
    Game.startNewHero();
    doc.getElementById('char-name').value = 'Walker';
    doc.querySelector('.race-btn[data-race="human"]').classList.add('selected');
    doc.querySelector('.class-btn[data-class="warrior"]').classList.add('selected');
    Game.createCharacter(false);
    window.Narration?.setLang?.(language, { announce: false });
    const spoken = [];
    window.AudioManager.playVoice = text => { spoken.push(String(text)); return Promise.resolve(true); };
    window.AudioManager.enqueueAudioEvent = event => { if (event?.text) spoken.push(String(event.text)); return Promise.resolve(true); };
    const settings = window.GestureAccessibility?.settings;
    if (settings) { settings.narration = true; settings.directions = directions; window.GestureAccessibility.persist?.(); }
    if (window.GestureAccessibility?.UI) window.GestureAccessibility.UI.walking = false;
    t.after(() => runtime.dom.window.close());
    return { window, Game, doc, spoken, settings };
}

/** Walk, and hand back only what the walk itself said. */
async function walkTo(game, spoken, direction) {
    const before = spoken.length;
    game.move(direction);
    await wait(700); // the step itself takes 320 ms; the arrival comes after it
    return spoken.slice(before).join(' | ');
}

test('a step south is spoken with the place and the ways out, in Telugu', async t => {
    const { Game, spoken } = await page(t);
    Game.state.location = 'kaliwasch';
    const said = (await walkTo(Game, spoken, 'south')).split(' | ');
    const line = said.find(text => /చేరుకున్నారు/.test(text)) || '';
    assert.ok(line, 'the arrival is spoken');
    assert.match(line, /దక్షిణం/, 'the direction is a Telugu word, not "South"');
    assert.match(line, /కాళీవాష్ — దక్షిణ వీధి/, 'the place is named, in Telugu');
    assert.equal(line.includes('Kaliwasch — South Street'), false, 'and not left in English');
    assert.match(line, /వెళ్లగల దిక్కులు/, 'the ways out are read');
    assert.equal(/doorway smells|Nothing here will harm you/.test(line), false,
        'the room description is a line of its own, not glued into the sentence');
});

test('the room is still described, after the arrival, as its own line', async t => {
    const { Game, spoken } = await page(t);
    Game.state.location = 'kaliwasch';
    await walkTo(Game, spoken, 'south');
    await wait(80);
    assert.equal(spoken.some(line => /doorway smells|A road through|is a busy street|Sounds of|market/i.test(line)), true,
        'a place seen for the first time still tells him what is here');
});

test('with the directions switch off the place is still said, and the exits are not', async t => {
    const { Game, spoken } = await page(t, { directions: false });
    Game.state.location = 'kaliwasch';
    const line = await walkTo(Game, spoken, 'south');
    assert.match(line, /చేరుకున్నారు/, 'the place is still announced');
    assert.equal(/వెళ్లగల దిక్కులు|దిక్కులు:/.test(line), false, 'the exits are left out when asked to be left out');
});

test('coming back to a place still says a sentence, never a bare name', async t => {
    const { Game, spoken } = await page(t);
    Game.state.location = 'kaliwasch';
    await walkTo(Game, spoken, 'south');
    await wait(80);
    const back = await walkTo(Game, spoken, 'north');
    assert.match(back, /చేరుకున్నారు|వెళి/, 'a revisit is a sentence too');
    assert.equal(/^Kaliwasch[^.]*$/.test(back.trim()), false, 'never only the name');
});

test('English still reads as English', async t => {
    const { Game, spoken } = await page(t, { language: 'en' });
    Game.state.location = 'kaliwasch';
    const line = await walkTo(Game, spoken, 'south');
    assert.match(line, /You moved south to Kaliwasch — South Street/, 'the English sentence is the one it always was');
    assert.match(line, /You can go/, 'and the exits are there when the switch is on');
});

test('a location line is never swallowed by an active walk', async () => {
    const source = await readFile('gesture-accessibility.js', 'utf8');
    assert.equal(/UI\.walking && \(type === 'location'/.test(source), false,
        'the player who is walking still hears where they are');
    assert.match(source, /UI\.walking && \/\^Available directions:/);
});

test('the log reader is not told a line has been spoken when it is the one speaking', async () => {
    const source = await readFile('stabilization-v7211.js', 'utf8');
    assert.match(source, /if\(!window\.NarrativeReader\?\.active\)\{this\._audioNarrationHandled=true;/,
        'the flag is set only when the event speaks for itself');
    const movement = await readFile('game.js', 'utf8');
    assert.match(movement, /const announceExits = UI\?\.announceDirections\?\.\(\) !== false;/,
        'the Settings switch decides, not the feet');
});

test('the places a new hero walks first have their own Telugu and Hindi names', async t => {
    const { window } = await page(t);
    const MV = window.MovementVoice;
    assert.ok(MV, 'the movement language module is loaded');
    assert.equal(MV.placeName('West Forest', 'te'), 'పడమటి అడవి');
    assert.equal(MV.placeName('West Forest', 'hi'), 'पश्चिमी वन');
    assert.equal(MV.placeName('Kaliwasch', 'en'), 'Kaliwasch', 'English is left alone');
    assert.equal(MV.placeName('Nowhere At All', 'te'), 'Nowhere At All', 'an unknown place keeps its own name');
    assert.equal(MV.placeName('Kaliwasch — South Street', 'te'), 'కాళీవాష్ — దక్షిణ వీధి', 'a city street is said whole');
    assert.equal(MV.placeName('Aurora City — Temple Road', 'te'), 'ఆరోరా నగరం — దేవాలయ రోడ్డు');
    const said = MV.sentence({ direction: 'south', place: 'Kaliwasch', exits: ['north', 'east'], lang: 'te', revisit: true });
    assert.match(said, /దక్షిణం/);
    assert.match(said, /కాళీవాష్/);
    assert.match(said, /ఉత్తరం/);
});

test('every city street in the world can be said in Telugu', async t => {
    const { window } = await page(t);
    const MV = window.MovementVoice;
    const roads = Object.values(window.WorldData.locations)
        .filter(loc => /^(Kaliwasch|Aurora City|Ironspire City|Seabreeze City) — /.test(loc.name));
    assert.ok(roads.length > 150, 'the world really has city roads');
    const unsaid = roads.filter(loc => MV.placeName(loc.name, 'te') === loc.name).map(loc => loc.name);
    assert.deepEqual([...new Set(unsaid)].slice(0, 8), [], 'no city road is left in English');
});

test('Settings has one button that says a movement sentence in the chosen language', async t => {
    const { doc, spoken } = await page(t);
    const button = doc.getElementById('btn-test-narrator-language');
    assert.ok(button, 'the button exists');
    assert.match(button.textContent, /Test the narrator/);
    button.click();
    await wait(40);
    const said = spoken.join(' | ');
    assert.match(said, /చేరుకున్నారు/, 'it speaks a real Telugu movement sentence');
    assert.match(said, /వెళ్లగల దిక్కులు/, 'with the ways out, so he can hear the whole thing');
});

test('a place never describes itself as a fragment', async t => {
    const { window } = await page(t);
    const broken = Object.entries(window.WorldData.locations)
        .filter(([, loc]) => /^[a-z]/.test(loc.description || '') || /(?<=[a-z])\. [a-z]/.test(loc.description || ''));
    assert.deepEqual(broken.map(([id]) => id).slice(0, 5), [], 'no place starts mid-sentence');
});
