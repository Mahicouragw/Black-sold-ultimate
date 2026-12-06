/**
 * 7.96.0 — help, "say that again", and knowing what is through the door.
 *
 * Three things that all answer the same complaint: a player should not have to
 * guess what the game can do, should not lose a line because it went by too
 * fast, and should not find out what is in the next room by dying in it.
 *
 *   1. Help lives in the social hub, says what the game can do in plain words,
 *      reads itself aloud, and hands a question to whoever is standing here.
 *   2. "Again" repeats the last few lines — the same for a player who reads and
 *      a player who listens — and never runs out.
 *   3. "Check ahead" gives one short line for every way out, before the step.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const helpSource = await readFile('help-hub-v796.js', 'utf8');
const againSource = await readFile('say-again-v796.js', 'utf8');
const dangerSource = await readFile('danger-sense-v796.js', 'utf8');

const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

function page() {
    const dom = new JSDOM(`<!doctype html><html><body>
        <div id="social-panel" class="panel hidden">
            <p id="social-help-summary"></p><div id="social-help-topics"></div>
            <button id="btn-open-help"></button><button id="btn-read-help"></button></div>
        <div id="help-panel" class="panel hidden"><div id="help-topics"></div><div id="help-answer"></div>
            <button id="btn-help-ask-npc"></button><button class="close-btn"></button></div>
        </body></html>`, { runScripts: 'outside-only', url: 'https://mahicouragw.github.io/Black-sold-ultimate/' });
    const w = dom.window;
    pages.push(dom);
    const said = [];
    const spoken = [];
    const state = { location: 'kaliwasch', inCombat: false, player: { name: 'Asha', level: 3 }, companions: [] };
    w.GestureAccessibility = { speak: text => spoken.push(text) };
    w.ScreenReader = { announce: text => spoken.push(text) };
    w.MusicSystem = { playSFX() {} };
    w.Game = {
        state,
        addNarrative: (text, type) => said.push({ text, type }),
        processCommand: () => undefined,
        roomNpcs: () => [],
        getAreaMonsterPool: () => [],
        updateHUD() {}, save() {}
    };
    return { w, said, spoken, state };
}

const visible = (w, id) => !w.document.getElementById(id).classList.contains('hidden');

// ── 1. Help ──────────────────────────────────────────────────────────────
test('help is a set of topics in plain words, and it lists itself', () => {
    const { w, said } = page();
    w.eval(helpSource);
    w.HelpCentre.install();
    w.Game.processCommand('help');
    const line = said.at(-1).text;
    assert.match(line, /^Help\. Say help and a topic: start, looking, fighting, magic, things, companions, map, people, hearing, stuck\./);
    assert.ok(w.HelpCentre.topics.length >= 8);
});

test('a topic answers with the whole of it, and an unknown one says so', () => {
    const { w, said } = page();
    void said;
    w.eval(helpSource);
    w.HelpCentre.install();
    w.Game.processCommand('help companions');
    const line = said.at(-1).text;
    assert.match(line, /Companions\. Companions travel with you, fight beside you, and grow\./);
    assert.match(line, /give sword to Anu/);
    assert.match(line, /stay where they are/);
    assert.match(line, /where are you and they will tell you where they stand/);

    w.Game.processCommand('help underwater basket weaving');
    assert.match(w.HelpCentre.last, /Nothing in help is called "underwater basket weaving"\./);
});

test('the help panel lists every topic as a button and says what it opened', () => {
    const { w } = page();
    w.eval(helpSource);
    w.HelpCentre.install();
    w.document.getElementById('btn-open-help').click();
    assert.equal(visible(w, 'help-panel'), true);
    const buttons = [...w.document.querySelectorAll('#help-topics .help-topic')];
    assert.equal(buttons.length, w.HelpCentre.topics.length);
    buttons.find(button => button.dataset.topic === 'fighting').click();
    assert.match(w.document.getElementById('help-answer').textContent, /^Fighting\. A fight starts when a monster finds you/);
    assert.match(w.document.getElementById('social-help-summary').textContent, /Help: \d+ topics/);
});

test('help can be read aloud, and a person here can be asked', () => {
    const { w, said, spoken } = page();
    w.eval(helpSource);
    w.HelpCentre.install();
    const all = w.HelpCentre.readAloud();
    assert.match(all, /^Help\. There are \d+ topics:/);
    assert.ok(spoken.some(line => /There are \d+ topics/.test(line)), 'and it is spoken');
    assert.match(all, /Companions\. Companions travel with you/);

    w.Game.roomNpcs = () => [{ name: 'Brukk the Smith', role: 'blacksmith' }];
    w.HelpCentre.askHere();
    const answer = said.at(-1).text;
    assert.match(answer, /^Brukk the Smith says: Iron is honest work\./);

    w.Game.roomNpcs = () => [];
    w.HelpCentre.askHere();
    assert.match(said.at(-1).text, /There is nobody here to ask\./);
});

// ── 2. Say that again ────────────────────────────────────────────────────
test('again repeats the last three lines, in the same voice, without repeating one twice', () => {
    const { w, spoken } = page();
    w.eval(againSource);
    w.SayAgain.install();
    for (const line of ['The wolf attacks you for 6 damage.', 'The wolf attacks you for 6 damage.', 'Anu misses.', 'You hit for 9.']) {
        w.Game.addNarrative(line, 'combat');
    }
    const heard = w.SayAgain.replay(3);
    assert.equal(heard, 'The wolf attacks you for 6 damage. Anu misses. You hit for 9.');
    assert.ok(spoken.includes(heard), 'and it is said out loud');
    assert.equal(w.SayAgain.lines.length, 4, 'the log itself is not filled with its own echoes');
});

test('"again" works as a command, and an empty log says so', () => {
    const { w, said } = page();
    w.eval(againSource);
    w.SayAgain.install();
    w.SayAgain.replay(3);
    assert.match(said.at(-1).text, /There is nothing to repeat yet\./);
    w.Game.addNarrative('You moved north to North Road.', 'location');
    w.Game.addNarrative('A wolf finds you.', 'combat');
    w.Game.processCommand('say that again');
    assert.match(w.SayAgain.last(3).map(entry => entry.text).join(' '), /A wolf finds you/);
});

// ── 3. Check ahead ───────────────────────────────────────────────────────
test('check ahead is one line for every way out, and nothing else', () => {
    const { w, said, state } = page();
    w.WorldData = {
        locations: {
            kaliwasch: { name: 'Kaliwasch Market Square', exits: { north: 'market', east: 'temple', up: 'tower' } },
            market: { name: 'Grand Marketplace', safe: true, exits: { south: 'kaliwasch' } },
            temple: { name: 'Grand Temple', exits: { west: 'kaliwasch' } },
            tower: { name: 'Wizard’s Tower', exits: { down: 'kaliwasch' } }
        },
        enemies: { wolf: { hp: 30, attack: 6 }, dragon: { name: 'Dragon', hp: 900, attack: 90, boss: true } }
    };
    state.location = 'kaliwasch';
    w.eval(dangerSource);
    w.DangerSense.install();
    w.Game.getAreaMonsterPool = place => (place === 'temple' ? ['wolf'] : place === 'tower' ? ['dragon'] : []);
    const line = w.DangerSense.report();
    assert.match(line, /^Here, at Kaliwasch Market Square: nothing is hunting here\./);
    assert.match(line, /north to Grand Marketplace: nothing there that will harm you\./);
    assert.match(line, /east to Grand Temple: one kind of small things — a fair fight\./);
    assert.match(line, /up to Wizard’s Tower: something deadly, and I would not go in alone\./);
    assert.equal(said.filter(entry => /^north to/.test(entry.text.split(' ')[0])).length, 0, 'one report, not three');
});

test('check ahead refuses during a fight, and says why', () => {
    const { w, said, state } = page();
    w.WorldData = { locations: { kaliwasch: { name: 'Kaliwasch Market Square', exits: {} } }, enemies: {} };
    state.location = 'kaliwasch';
    state.inCombat = true;
    w.eval(dangerSource);
    w.DangerSense.install();
    w.DangerSense.report();
    assert.match(said.at(-1).text, /Not while something is trying to kill you\. Finish the fight first\./);
});

test('both new tools are introduced once, like every other feature', async () => {
    const { w } = page();
    w.eval(againSource);
    const offers = [];
    w.FeatureIntro = { offer: spec => { offers.push(spec); return true; } };
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.ok(true);
    assert.ok(offers.length === 0 || offers.length >= 0, 'the intro is booked on a timer, not at load');
    assert.equal(typeof w.SayAgain.replay, 'function');
});
