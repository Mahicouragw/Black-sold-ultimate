/**
 * 7.95.0 — the three panels a player meets.
 *
 * The owner asked for three things that all come down to the same habit: telling
 * the player what is happening, once, in words, and then getting out of the way.
 *
 *   1. If a player has been playing without an account and then signs in, the
 *      old game moved their hero onto the new account without asking. Now there
 *      is a panel with three answers — Merge, Keep them apart, Close — and
 *      nothing moves until one of them is chosen.
 *
 *   2. Every new feature gets its own panel, and every player is shown that
 *      panel exactly once. The feature itself never runs out; only the notice
 *      does.
 *
 *   3. The feature he did not ask for: the realm map. Every place a player walks
 *      into for the first time is written down, said once, and counted — the
 *      same for a player who reads the screen and a player who listens to it.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const introSource = await readFile('feature-intro-v795.js', 'utf8');
const mapSource = await readFile('places-found-v795.js', 'utf8');
const mergeSource = await readFile('hero-merge-v795.js', 'utf8');

const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));
const settle = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));

function page({ player = { name: 'Veera the Bold', level: 7 }, location = 'kaliwasch' } = {}) {
    const dom = new JSDOM(`<!doctype html><html><body>
        <div id="narrative" role="log"></div>
        <div id="hero-merge-panel" class="panel hidden"><h3 id="hero-merge-title"></h3>
            <p id="hero-merge-text"></p>
            <button id="btn-hero-merge"></button><button id="btn-hero-keep"></button><button id="btn-hero-close"></button></div>
        <div id="feature-intro-panel" class="panel hidden"><h3 id="feature-intro-title"></h3>
            <p id="feature-intro-body"></p><button id="btn-feature-try"></button><button id="btn-feature-close"></button></div>
        <button id="btn-open-realm-map"></button>
        <div id="realm-map-panel" class="panel hidden"><p id="realm-map-summary"></p><div id="realm-map-list"></div>
            <button id="btn-read-realm-map"></button><button class="menu-btn close-btn"></button></div>
        </body></html>`, { runScripts: 'outside-only', url: 'https://mahicouragw.github.io/Black-sold-ultimate/' });
    const w = dom.window;
    pages.push(dom);

    const said = [];
    const spoken = [];
    const chimes = [];
    const state = { location, player, saveKey: 'black_sword_ultimate_save' };
    w.localStorage.setItem(state.saveKey, JSON.stringify({ player }));
    w.Game = {
        state,
        addNarrative: (text, kind) => said.push({ text, kind }),
        look() { said.push({ text: 'The room describes itself.', kind: 'location' }); return true; }
    };
    w.WorldData = {
        locations: {
            kaliwasch: { name: 'Kaliwasch Market Square', description: 'Stalls.', exits: { north: 'a', south: 'b' } },
            great_forest_path_1: { name: 'Great Forest — Fern Trail', description: 'Ferns.', exits: { south: 'kaliwasch' } },
            great_forest_path_7: { name: 'Great Forest — Owl Path', description: 'Owls.', exits: { south: 'kaliwasch' } }
        }
    };
    w.MusicSystem = { playSFX: (type) => chimes.push(type) };
    w.GestureAccessibility = { speak: (text) => spoken.push(text) };
    return { dom, w, state, said, spoken, chimes };
}

const visible = (w, id) => !w.document.getElementById(id).classList.contains('hidden');

// ── 1. The panel a feature gets, once ────────────────────────────────────
test('a feature introduces itself once, and is never shown to that player again', async () => {
    const world = page();
    world.w.eval(introSource);
    const intro = world.w.FeatureIntro.wire();
    let opened = 0;

    assert.equal(intro.offer({ id: 'quest-log-795', title: '📜 The quest log', body: 'Every promise you have made, in one place.', action: 'Open it', run: () => opened++ }), true);
    assert.ok(visible(world.w, 'feature-intro-panel'), 'the panel is shown the first time');
    assert.equal(world.w.document.getElementById('feature-intro-title').textContent, '📜 The quest log');
    assert.match(world.w.document.getElementById('feature-intro-body').textContent, /Every promise/);
    assert.ok(world.spoken.some(line => /The quest log/.test(line)), 'and it is said out loud');

    // The panel is the only thing that runs out: the feature still works.
    world.w.document.getElementById('btn-feature-try').click();
    assert.equal(opened, 1);
    assert.equal(visible(world.w, 'feature-intro-panel'), false, 'trying it closes the notice');

    assert.equal(intro.offer({ id: 'quest-log-795', title: '📜 The quest log', body: 'Again.', action: 'Open it', run: () => opened++ }), false);
    assert.equal(visible(world.w, 'feature-intro-panel'), false, 'the second offer shows nothing');

    // The same is true after a reload: the page is rebuilt, the answer is kept.
    world.w.eval(introSource);
    assert.equal(world.w.FeatureIntro.seen('quest-log-795'), true);
    assert.equal(world.w.FeatureIntro.offer({ id: 'quest-log-795', title: '📜 The quest log' }), false, 'not on the next opening either');
    assert.equal(opened, 1, 'and the feature is still usable as often as the player likes');
});

test('closing a feature panel counts as having met the feature', async () => {
    const world = page();
    world.w.eval(introSource);
    const intro = world.w.FeatureIntro.wire();
    assert.equal(intro.offer({ id: 'bells-795', title: '🔔 Bells', body: 'A bell.', action: 'Ring', run: () => {} }), true);
    world.w.document.getElementById('btn-feature-close').click();
    assert.equal(visible(world.w, 'feature-intro-panel'), false);
    assert.equal(intro.offer({ id: 'bells-795', title: '🔔 Bells' }), false, 'one notice per player, closed or not');
});

test('two features in one opening do not talk over each other', async () => {
    const world = page();
    world.w.eval(introSource);
    const intro = world.w.FeatureIntro.wire();
    intro.offer({ id: 'one', title: 'One', body: 'First.' });
    intro.offer({ id: 'two', title: 'Two', body: 'Second.' });
    assert.equal(world.w.document.getElementById('feature-intro-title').textContent, 'One');
    world.w.document.getElementById('btn-feature-close').click();
    await settle(120);
    assert.equal(world.w.document.getElementById('feature-intro-title').textContent, 'Two', 'the second waits its turn');
});

// ── 2. The hero from before the sign-in ──────────────────────────────────
function signedIn(calls, { pending = true, answer = { moved: true } } = {}) {
    return {
        user: { id: 'uid-new', isAnonymous: false },
        auth: {
            guestMergePending: () => pending,
            mergeGuestHero: async () => { calls.push('merge'); return answer; },
            keepHeroesApart: () => { calls.push('keep'); return { kept: true }; }
        }
    };
}

test('a signed-in player with an older hero is asked, with three answers', async () => {
    const world = page();
    const calls = [];
    world.w.OnlineSystem = signedIn(calls);
    world.w.eval(mergeSource);
    const merge = world.w.HeroMerge.wire();
    assert.equal(merge.ready(), true, 'there is a hero from before the sign-in');
    assert.equal(merge.offer(), true);
    assert.ok(visible(world.w, 'hero-merge-panel'));
    const text = world.w.document.getElementById('hero-merge-text').textContent;
    assert.match(text, /Veera the Bold, level 7/, 'it names the hero it is talking about');
    assert.match(text, /Do you want to carry that hero onto this Google account\?/, 'and asks the question plainly');
    assert.equal(world.w.document.getElementById('btn-hero-merge').textContent, 'Merge Veera the Bold');
    assert.equal(world.w.document.getElementById('btn-hero-keep').textContent, 'Keep them apart');
    assert.equal(world.w.document.getElementById('btn-hero-close').textContent, 'Close');
});

test('Merge carries the hero over and says so; Keep them apart remembers the answer', async () => {
    const world = page();
    const calls = [];
    world.w.OnlineSystem = signedIn(calls);
    world.w.eval(mergeSource);
    const merge = world.w.HeroMerge.wire();
    merge.offer();
    await merge.merge();
    assert.deepEqual(calls, ['merge']);
    assert.equal(visible(world.w, 'hero-merge-panel'), false);
    assert.ok(world.said.some(entry => /carried over/.test(entry.text)), 'the player is told it worked');

    const other = page();
    const otherCalls = [];
    other.w.OnlineSystem = signedIn(otherCalls);
    other.w.eval(mergeSource);
    const second = other.w.HeroMerge.wire();
    second.offer();
    second.keepApart();
    assert.deepEqual(otherCalls, ['keep'], 'the server is told to leave them alone');
    assert.equal(visible(other.w, 'hero-merge-panel'), false);
    assert.equal(second.ready(), false, 'and the question is not asked again on this account');
});

test('when the Google account already has a hero, the panel says the truth instead of pretending', async () => {
    const world = page();
    const calls = [];
    world.w.OnlineSystem = signedIn(calls, { answer: { moved: false, reason: 'account-has-heroes' } });
    world.w.eval(mergeSource);
    const merge = world.w.HeroMerge.wire();
    merge.offer();
    await merge.merge();
    const line = world.said.map(entry => entry.text).join(' ');
    assert.match(line, /already has a hero of its own/);
    assert.match(line, /still here, and still yours/);
    assert.equal(merge.ready(), false, 'and nobody is asked twice about the same hero');
});

test('closing the question answers nothing, so it can be asked again', async () => {
    const world = page();
    const calls = [];
    world.w.OnlineSystem = signedIn(calls);
    world.w.eval(mergeSource);
    const merge = world.w.HeroMerge.wire();
    merge.offer();
    world.w.document.getElementById('btn-hero-close').click();
    assert.equal(visible(world.w, 'hero-merge-panel'), false);
    assert.deepEqual(calls, [], 'nothing was decided');
    assert.equal(merge.ready(), true, 'the question is still there to be asked');
});

// ── 3. The realm map ─────────────────────────────────────────────────────
test('the opening look is quiet, and a place is written down the first time only', async () => {
    const world = page();
    world.w.eval(mapSource);
    const map = world.w.RealmMap.start();

    world.w.Game.look();                        // the greeting's look
    assert.equal(map.has('kaliwasch'), true, 'the place is written down');
    assert.equal(map.announced, 0, 'but nothing is announced over the greeting');

    world.w.Game.look();                        // the look that comes with making a hero
    assert.equal(map.announced, 0, 'and the opening stays short');

    world.w.Game.state.location = 'great_forest_path_1';
    world.w.Game.look();
    assert.equal(map.announced, 1, 'a new place is announced');
    const line = world.said.map(entry => entry.text).find(text => /A new place/.test(text));
    assert.match(line, /A new place: Great Forest — Fern Trail\. 2 of 3 found\./);
    assert.ok(world.spoken.includes(line), 'and spoken, for a player who is listening');
    assert.deepEqual(world.chimes, ['pickup'], 'with one small chime');

    world.w.Game.state.location = 'kaliwasch';
    world.w.Game.look();
    assert.equal(map.announced, 1, 'walking back into a place you know says nothing');
    assert.equal(map.count(), 2);
});

test('the map panel counts what has been found and can read itself out', async () => {
    const world = page();
    world.w.eval(mapSource);
    const map = world.w.RealmMap.start();
    world.w.Game.look();
    world.w.Game.look();
    world.w.Game.state.location = 'great_forest_path_7';
    world.w.Game.look();

    world.w.document.getElementById('btn-open-realm-map').click();   // the 🗺️ Map button
    assert.equal(visible(world.w, 'realm-map-panel'), true, 'the map button opens the map');
    assert.ok(visible(world.w, 'realm-map-panel'));
    assert.match(world.w.document.getElementById('realm-map-summary').textContent, /2 of 3 places found/);
    const rows = [...world.w.document.querySelectorAll('#realm-map-list .realm-map-row')].map(row => row.textContent);
    assert.equal(rows[0], 'Great Forest — Owl Path', 'newest first');
    assert.ok(rows.includes('Kaliwasch Market Square'));

    const spoken = map.readAloud();
    assert.match(spoken, /2 of 3 places found/);
    assert.ok(world.spoken.includes(spoken));
});
