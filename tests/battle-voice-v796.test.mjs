/**
 * 7.96.0 — the game stops repeating itself.
 *
 * The owner's report: four monsters are met, one is killed, and the game
 * announces the encounter again — "you encounter three monsters" — and then the
 * monster's action, and the player hears the same news three times while the
 * fight moves on underneath it.
 *
 * These tests pin the budget:
 *
 *   1. the arrival line of a battle is heard in full for the first three battles
 *      a hero fights, and afterwards only as one short line — never the whole
 *      frame again;
 *   2. meeting something on the road is heard five times a hero and then not;
 *   3. a line that is word for word the line just spoken is not spoken twice;
 *   4. and nothing else in the game is rationed: walking, doors, bread, gold.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const voiceSource = await readFile('battle-voice-v796.js', 'utf8');

const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

function world({ inCombat = false } = {}) {
    const dom = new JSDOM('<!doctype html><html><body><div id="narrative"></div></body></html>', {
        runScripts: 'outside-only', url: 'https://mahicouragw.github.io/Black-sold-ultimate/'
    });
    const w = dom.window;
    pages.push(dom);

    const said = [];
    const events = [];
    const state = { inCombat, enemy: inCombat ? { name: 'Forest Wolf', hp: 20, maxHp: 20 } : null, combatVoice: { battles: 0, explores: 0 } };
    w.Game = {
        state,
        addNarrative(text, type) { said.push({ text, type }); },
        emitGameEvent(text, type) { events.push({ text, type }); return Promise.resolve(true); },
        getSaveData() { return { player: { name: 'Asha' }, combatVoice: this.state.combatVoice }; },
        getRoster() { return { heroes: {}, activeHeroId: 'h1' }; },
        continueGame() { return true; },
        startNewHero() { return true; }
    };
    w.eval(voiceSource);
    w.BattleVoice.install();
    return { w, said, events, state };
}

const ENCOUNTER = 'You encountered a Forest Wolf and two Cave Bats.';

test('the arrival line of a battle is said in full three times, and then once, shortly', () => {
    const { w, said, state } = world({ inCombat: true });
    for (let battle = 1; battle <= 5; battle++) {
        // A new battle, a new set of words — the same frame every time.
        w.Game.addNarrative(`You encountered ${['a Forest Wolf', 'a Bandit', 'a Cave Bat', 'a Hill Troll', 'a Wild Boar'][battle - 1]} and two Cave Bats.`, 'combat');
    }
    const lines = said.map(entry => entry.text);
    assert.equal(lines[0], 'You encountered a Forest Wolf and two Cave Bats.', 'the first battle is heard in full');
    assert.match(lines[1], /^You encountered/);
    assert.match(lines[2], /^You encountered/);
    assert.match(lines[3], /^Battle: a Hill Troll and two Cave Bats\.$/, 'the fourth is one short line');
    assert.match(lines[4], /^Battle: a Wild Boar and two Cave Bats\.$/);
    assert.equal(state.combatVoice.battles, 5, 'and the budget knows how many battles this hero has fought');
    assert.equal(lines.filter(line => /^You encountered/.test(line)).length, 3);
});

test('meeting something on the road is said five times, and then not at all', () => {
    const { w, said } = world({ inCombat: false });
    for (let time = 1; time <= 8; time++) w.Game.addNarrative(`You encounter a wandering ${['wolf', 'bear', 'boar', 'fox', 'stag', 'hare', 'goat', 'owl'][time - 1]}.`, 'combat');
    assert.equal(said.length, 5, 'five road meetings reach the player');
    assert.match(said.at(-1).text, /wandering stag/, 'the fifth is the last one said');
});

test('one swing reported twice is said once; two swings are said twice', () => {
    const { w, said } = world({ inCombat: true });
    w.Game.addNarrative('The Forest Wolf attacks you for 6 damage.', 'combat');
    w.Game.addNarrative('The Forest Wolf attacks you for 6 damage.', 'combat');
    w.Game.addNarrative('The Forest Wolf attacks you for 9 damage.', 'combat');
    assert.deepEqual(said.map(entry => entry.text), [
        'The Forest Wolf attacks you for 6 damage.',
        'The Forest Wolf attacks you for 9 damage.'
    ], 'the doubled report is one report, a different swing is heard');

    // A monster that really hits twice running is heard twice, because something
    // else is said between the two hits.
    said.length = 0;
    w.Game.addNarrative('The Forest Wolf bites you for 4 damage.', 'combat');
    w.Game.addNarrative('You hit the Forest Wolf for 12 damage.', 'combat');
    w.Game.addNarrative('The Forest Wolf bites you for 4 damage.', 'combat');
    assert.equal(said.length, 3, 'two real bites, two announcements');
});

test('an event decides once: the log under it is not rationed again, and a repeated event is', async () => {
    const { w, events, said } = world({ inCombat: true });
    await w.Game.emitGameEvent('You encountered a Forest Wolf and a Cave Bat.', 'combat');
    w.Game.addNarrative('You encountered a Forest Wolf and a Cave Bat.', 'combat');   // the log under it
    assert.equal(events.length, 1);
    assert.equal(said.length, 1, 'the same sentence is not written twice by two paths');
    assert.equal(said[0].text, 'You encountered a Forest Wolf and a Cave Bat.');
});

test('nothing else in the game is rationed', () => {
    const { w, said } = world({ inCombat: false });
    for (let time = 0; time < 4; time++) {
        w.Game.addNarrative('You moved north to Kaliwasch Market Square.', 'location');
        w.Game.addNarrative('You cannot carry any more.', 'system');
    }
    assert.equal(said.length, 8, 'walking and refusals are always said');
});

test('the budget belongs to the hero and travels in the hero save', () => {
    const { w, said, state } = world({ inCombat: true });
    for (let battle = 0; battle < 4; battle++) w.Game.addNarrative(`You encountered thing number ${battle + 1}.`, 'combat');
    const saved = w.Game.getSaveData();
    assert.deepEqual({ ...saved.combatVoice }, { battles: 4, explores: 0 }, 'the count is in the save, not in the page');

    // A new hero starts with the whole budget again.
    state.combatVoice = { battles: 4, explores: 0 };
    w.Game.startNewHero();
    assert.deepEqual({ ...state.combatVoice }, { battles: 0, explores: 0 });
    said.length = 0;
    w.Game.addNarrative('You encountered a Forest Wolf and a Cave Bat.', 'combat');
    assert.equal(said[0].text, 'You encountered a Forest Wolf and a Cave Bat.', 'a new hero hears it in full again');
});
