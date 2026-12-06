/**
 * 7.91.0 — what the game says when it opens, where the badges live, and the two
 * permissions a player should be asked about.
 *
 * The owner's report, in one sentence: opening the game read out a list of
 * achievements every time, and what he wanted to hear was "welcome back, hero
 * name, the place, the ways out, and anything waiting".
 *
 * The cause was not the wording. A hero's badges are restored with the hero, but
 * they were being judged *before* that restore: the ledger was empty, so every
 * badge looked newly earned — announced every start, and paid for again every
 * start. So this file pins, in order:
 *
 *   1. nothing unlocks before the hero's own ledger is back; once it is back, a
 *      genuinely new badge still unlocks and still pays;
 *   2. the greeting is built from facts only — name, place, ways out, waiting
 *      things — is said once, and is not said at all when nothing was restored;
 *   3. the badges are shown in the social hub, with a count and a read-aloud;
 *   4. the phone is asked for notifications once, at the first opening, and for
 *      the microphone only when the player taps the voice button.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const achievementsSource = await readFile('hunt-achievements-v20.js', 'utf8');
const hubSource = await readFile('achievements-social-v791.js', 'utf8');
const welcomeSource = await readFile('welcome-v791.js', 'utf8');
const notifySource = await readFile('notifications-v790.js', 'utf8');
const nativeVoice = await readFile('voice-native-v791.js', 'utf8');
const page = await readFile('index.html', 'utf8');
const manifest = await readFile('android/app/src/main/AndroidManifest.xml', 'utf8');
const speechPlugin = await readFile('android/app/src/main/java/com/blacksword/ultimate/SpeechInputPlugin.java', 'utf8');
const activity = await readFile('android/app/src/main/java/com/blacksword/ultimate/MainActivity.java', 'utf8');

const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));
const settle = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));

const SAVE_KEY = 'black_sword_ultimate_save';

/** A game small enough to reason about, with the hooks the modules wrap. */
function game({ saved = null, hero = { name: 'Mahi', level: 3, gold: 100 }, location = 'aurora_city', notifications = [] } = {}) {
    const dom = new JSDOM(`<!doctype html><html><body>
        <div id="narrative" role="log" aria-live="polite"></div>
        <div id="social-panel" class="panel hidden"><h3>Hub</h3>
            <p id="social-achievements-summary"></p><div id="social-achievements"></div>
            <button id="btn-read-achievements"></button></div>
        <div id="location-name"></div>
        </body></html>`, { runScripts: 'outside-only', url: 'https://mahicouragw.github.io/Black-sold-ultimate/' });
    const w = dom.window;
    pages.push(dom);

    const said = [];
    const spoken = [];
    const state = {
        saveKey: SAVE_KEY,
        activeHeroId: 'hero_1',
        location,
        player: null,
        achievements: [],
        achievementStats: { arenaWinsTotal: 0 },
        kills: 30,
        slainEnemies: {},
        completedQuests: [],
        visited: ['kaliwasch'],
        quests: []
    };
    if (saved) w.localStorage.setItem(SAVE_KEY, JSON.stringify(saved));

    const game = {
        state,
        addNarrative: (text, kind) => said.push({ text, kind }),
        save() {
            const data = this.getSaveData();
            w.localStorage.setItem(this.state.saveKey, JSON.stringify(data));
        },
        getSaveData() {
            return { player: this.state.player, achievements: this.state.achievements, achievementStats: this.state.achievementStats, kills: this.state.kills };
        },
        continueGame() {
            if (!saved) return false;
            this.state.player = { ...saved.player };
            return true;
        },
        enemyDefeated: async () => {},
        enterLocation() {},
        look() { this.addNarrative('A cold wind comes down the street.', 'location'); },
        processCommand() {},
        areaClearedInfo: () => false
    };
    w.Game = game;
    w.WorldData = {
        locations: {
            aurora_city: { name: 'Aurora City — Market Square', description: 'Stalls.', exits: { north: 'gate', east: 'docks', up: 'tower' } },
            kaliwasch: { name: 'Kaliwasch Village', description: 'Hearth smoke.', exits: { south: 'road' } }
        },
        quests: [{ id: 'q1' }],
        items: {}
    };
    w.MusicSystem = { playSFX() {}, playTrack() {} };
    w.GestureAccessibility = { speak: (text) => spoken.push(text) };
    w.Notifications = { items: notifications };
    return { dom, w, game, said, spoken, save: saved };
}

// ── 1. The ledger comes back before anything is judged ────────────────────
test('opening an old hero announces no achievement and pays nothing again', async () => {
    const world = game({
        hero: { name: 'Mahi', level: 3, gold: 100 },
        saved: { player: { name: 'Mahi', level: 3, gold: 100 }, kills: 30, achievements: ['first-blood', 'hunter'], achievementStats: { arenaWinsTotal: 0 } }
    });
    world.w.eval(achievementsSource);
    assert.equal(world.said.length, 0, 'nothing was judged at load time at all');

    world.game.continueGame();
    await settle(20);
    assert.equal(world.said.length, 0, 'the badges that were already held are not read out again');
    assert.equal(world.game.state.player.gold, 100, 'and no gold is paid twice');
});

test('a badge that is genuinely new still unlocks and still pays, after the restore', async () => {
    const world = game({
        hero: { name: 'Mahi', level: 3, gold: 100 },
        saved: { player: { name: 'Mahi', level: 3, gold: 100 }, kills: 30, achievements: ['first-blood'], achievementStats: { arenaWinsTotal: 0 } }
    });
    world.w.eval(achievementsSource);
    world.game.continueGame();
    await settle(20);
    const unlock = world.said.find(entry => /Achievement unlocked/.test(entry.text));
    assert.ok(unlock, 'the newly earned badge is announced');
    assert.match(unlock.text, /Hunter/);
    assert.equal(world.game.state.player.gold, 100 + 450, 'and its gold is paid once');
    assert.deepEqual([...world.game.state.achievements].sort(), ['first-blood', 'hunter']);
});

test('a brand new hero begins earning at the moment of their first save', async () => {
    const world = game();
    world.w.eval(achievementsSource);
    assert.equal(world.game.achievementsRestored(), false, 'nothing to judge before a hero exists');
    world.game.state.player = { name: 'Nova', level: 1, gold: 50 };
    world.game.save();
    assert.equal(world.game.achievementsRestored(), true, 'the first save opens the ledger');
    const unlock = world.said.find(entry => /Achievement unlocked/.test(entry.text));
    assert.ok(unlock, 'and the first badge is earned straight away');
});

test('the badge list is readable by the panel', async () => {
    const world = game({ saved: { player: { name: 'Mahi', level: 3, gold: 100 }, achievements: [], achievementStats: {} } });
    world.w.eval(achievementsSource);
    const list = world.game.achievementList();
    assert.ok(Array.isArray(list) && list.length >= 10);
    assert.ok(list.every(entry => entry.id && entry.name && entry.desc));
});

// ── 2. The greeting ──────────────────────────────────────────────────────
test('the greeting is the hero, the place, the ways out and what is waiting', async () => {
    const world = game({
        saved: { player: { name: 'Mahi', level: 3, gold: 100 }, achievements: [], achievementStats: {} },
        notifications: [{ id: 'a' }, { id: 'b' }]
    });
    world.w.eval(welcomeSource);
    world.game.continueGame();
    world.game.look();
    const greeting = world.said[0].text;
    assert.equal(greeting,
        'Welcome to the Black Sword, Mahi. You are at Aurora City — Market Square. You can go north, east and up. 2 things are waiting for you.');
    assert.deepEqual(world.spoken, [greeting], 'and it is said out loud, once');
});

test('the opening says the opening, and the room holds its tongue', async () => {
    const world = game({ saved: { player: { name: 'Mahi', level: 3, gold: 100 }, achievements: [], achievementStats: {} } });
    world.w.eval(welcomeSource);
    world.game.continueGame();
    world.game.look();
    assert.equal(world.said.length, 1, 'one line, not five');
    assert.match(world.said[0].text, /^Welcome to the Black Sword, Mahi\./);
    const log = world.w.document.getElementById('narrative').textContent;
    assert.doesNotMatch(log, /A cold wind comes down the street/, 'the room does not describe itself over the greeting');
    assert.doesNotMatch(log, /Available directions/, 'the ways out are said once, in the greeting');
    assert.doesNotMatch(log, /Monsters roam here/, 'a list of every monster is not part of being told hello');
    // The room has not gone anywhere: the very next look describes it in full.
    world.game.look();
    assert.match(world.said[1].text, /A cold wind comes down the street/);
});

test('no restored hero means no welcome, and nothing is invented about the place', async () => {
    const nothing = game();
    nothing.w.eval(welcomeSource);
    nothing.game.continueGame();          // returns false: nothing was restored
    nothing.game.look();
    assert.equal(nothing.said[0].text, 'A cold wind comes down the street.', 'only the room speaks');
    assert.equal(nothing.spoken.length, 0);

    const noExits = game({ saved: { player: { name: 'Mahi', level: 3, gold: 100 }, achievements: [], achievementStats: {} } });
    noExits.w.WorldData.locations.aurora_city.exits = {};
    noExits.w.eval(welcomeSource);
    noExits.game.continueGame();
    noExits.game.look();
    assert.match(noExits.said[0].text, /There is no way out of this place just now\./);
    assert.ok(!/things are waiting/.test(noExits.said[0].text), 'nothing waiting means the part is left out');
});

// ── 3. The badges belong in the social hub ───────────────────────────────
test('the social hub carries the badges, with a count and a read-aloud', async () => {
    const world = game({
        saved: { player: { name: 'Mahi', level: 3, gold: 100 }, achievements: ['first-blood', 'hunter'], achievementStats: {} }
    });
    world.w.eval(achievementsSource);
    world.game.continueGame();
    world.w.eval(hubSource);
    await settle(20);
    assert.match(world.w.document.getElementById('social-achievements-summary').textContent, /2 of \d+ earned/);
    const rows = world.w.document.querySelectorAll('#social-achievements .shop-row');
    assert.ok(rows.length >= 10, 'every badge is listed');
    assert.match(world.w.document.getElementById('social-achievements').textContent, /🏆 Hunter/);
    assert.match(world.w.document.getElementById('social-achievements').textContent, /🔒/);

    world.w.document.getElementById('btn-read-achievements').click();
    assert.ok(world.spoken.some(line => /You have earned 2 of/.test(line)), 'the button reads them aloud');
});

test('the page has the badge section, and the two new modules are loaded once each', () => {
    assert.match(page, /id="social-achievements"/);
    assert.match(page, /id="btn-read-achievements"/);
    assert.match(page, /<h4>🏆 Achievements<\/h4>/);
    assert.equal(page.split('achievements-social-v791.js').length - 1, 1);
    assert.equal(page.split('welcome-v791.js').length - 1, 1);
    assert.equal(page.split('voice-native-v791.js').length - 1, 1);
});

// ── 4. The two permissions asked when they are needed ────────────────────
test('the phone is asked about notifications once, at the first opening', () => {
    assert.match(notifySource, /const ASKED = 'bsu_notifications_asked_v1'/);
    assert.match(notifySource, /async firstRunAsk\(\)/);
    assert.match(notifySource, /setTimeout\(\(\) => \{ void this\.firstRunAsk\(\); \}, 3500\)/,
        'asked after the game has opened, not on top of it');
    assert.match(notifySource, /if \(alreadyAsked\) return;/, 'and never asked again');
    assert.match(notifySource, /localStorage\.setItem\(ASKED, '1'\)/, 'either answer is remembered');
});

test('the microphone is asked for when the voice button is tapped, and never at start-up', () => {
    assert.match(speechPlugin, /@Permission\(alias = "microphone", strings = \{ Manifest\.permission\.RECORD_AUDIO \}\)/);
    assert.match(speechPlugin, /if \(getPermissionState\("microphone"\) != PermissionState\.GRANTED\) \{\s*requestPermissionForAlias\("microphone", call, "microphoneCallback"\)/);
    assert.match(speechPlugin, /SpeechRecognizer\.createSpeechRecognizer/, 'the phone listens, not the page');
    assert.match(manifest, /android\.permission\.RECORD_AUDIO/);
    assert.match(manifest, /android\.speech\.RecognitionService/, 'the recogniser is visible on Android 11 and later');
    assert.match(activity, /registerPlugin\(SpeechInputPlugin\.class\)/);
    assert.ok(!/requestPermissionForAlias\("microphone"[^]*status\(PluginCall/.test(speechPlugin), 'nothing asks for the microphone on its own');
});

test('the voice button uses the phone inside the app and the browser elsewhere', () => {
    assert.match(nativeVoice, /window\.Capacitor\?\.Plugins\?\.SpeechInput/);
    assert.match(nativeVoice, /service\.start\(\{ language: commands\.language \|\| 'en-IN' \}\)/);
    assert.match(nativeVoice, /const command = commands\.translate\(text\)/, 'the same translation as before');
    assert.match(nativeVoice, /Game\?\.processCommand\?\.\(command\)/, 'and the same command path');
    assert.match(nativeVoice, /answer\?\.refused/, 'a refusal is answered in words');
    assert.ok(!/requestPermission/.test(nativeVoice), 'the page cannot ask for the microphone itself');
});

test('a refusal never leaves the player with a dead button', () => {
    assert.match(speechPlugin, /The phone has not allowed the microphone for this game yet\./);
    assert.match(nativeVoice, /typed command box still works/);
});

// ── Plain words on the screen ────────────────────────────────────────────
test('nothing technical reaches a player in the new blocks', () => {
    const hub = page.slice(page.indexOf('<h4>🏆 Achievements</h4>'), page.indexOf('btn-read-achievements') + 200);
    const text = hub.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ');
    assert.ok(!/json|token|api|server|endpoint|plugin|permission_/i.test(text));
    // The sentences a player hears are sentences: real words, ending in a full stop,
    // with none of the machinery that produced them showing through.
    const sentences = [...speechPlugin.matchAll(/"([A-Z][^"]{20,}\.)"/g), ...nativeVoice.matchAll(/'([A-Z][^']{20,}\.)'/g)]
        .map(match => match[1]);
    assert.ok(sentences.length >= 4, 'the player-facing sentences were found');
    for (const sentence of sentences) {
        assert.ok(!/http|json|exception|null\b|0x/i.test(sentence), `plain words only: ${sentence}`);
    }
});
