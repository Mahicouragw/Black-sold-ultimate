import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

/* 7.78.0 — the owner asked for the bag to have its own sounds: several ways of
 * picking something up, and three ways of putting it down (soft, clink, heavy).
 * Each one is a separate row in the studio, with its own search words, and each
 * is played by a real action rather than sitting in the catalogue unused. */

const PICKUPS = ['pickup-item-1', 'pickup-item-2', 'pickup-item-3', 'pickup-coin', 'pickup-quest'];
const DROPS = ['drop-soft', 'drop-clink', 'drop-heavy'];

async function runtime(t) {
    const r = await createRuntime();
    t.after(() => r.dom.window.close());
    await wait(0);
    const w = r.window, G = w.Game;
    const heard = [];
    w.MusicSystem.playSFX = cue => { heard.push(cue); return true; };
    // Let the sfx library wrap the game's actions against the spy. Wait for the
    // wrapper itself rather than for a guessed number of milliseconds, so a slow
    // machine cannot make this look like a missing sound.
    w.dispatchEvent(new w.Event('DOMContentLoaded'));
    for (let attempt = 0; attempt < 60 && !G.throwItem?.__sfxCue; attempt += 1) await wait(50);
    return { w, G, heard };
}

/** A hero who can carry things: throwItem touches the inventory screen. */
async function hero(t) {
    const kit = await runtime(t);
    const { w, G } = kit;
    G.startNewHero();
    w.document.getElementById('char-name').value = 'Sound Tester';
    w.document.querySelector('[data-race="human"]').classList.add('selected');
    w.document.querySelector('[data-class="warrior"]').classList.add('selected');
    G.createCharacter(false);
    G.state.inventory.length = 0;
    G.state.sacred = G.state.sacred || {};
    G.state.sacred.groundLoot = [];
    G.state.sacred.storage = G.state.sacred.storage || [];
    G.save();
    kit.heard.length = 0;
    return kit;
}

function give(G, id, name) {
    G.state.inventory.push({ id, name, description: '', weight: 1, quantity: 1 });
}

/** Put an item down, then pick the same item up: two sounds, one item. */
function roundTrip(G, heard, id, name) {
    give(G, id, name);
    G.throwItem(name);
    const drop = heard.filter(cue => cue.startsWith('drop-')).pop() || null;
    heard.length = 0;
    G.takeAllLoot();
    const pickup = heard.filter(cue => cue.startsWith('pickup-')).pop() || null;
    return { drop, pickup };
}

test('the studio lists every bag sound, each with its own words and a real file', async t => {
    const { w } = await runtime(t);
    const library = w.SoundLibrary;
    assert.ok(library, 'the sound library is loaded');
    const rows = library.all();
    for (const cue of [...PICKUPS, ...DROPS]) {
        const row = rows.find(entry => entry.cue === cue);
        assert.ok(row, `${cue} is a catalogue row of its own`);
        assert.ok(row.name && row.name.length > 3, `${cue} has a title`);
        assert.ok(row.about && row.about.length > 10, `${cue} explains itself`);
        assert.ok(row.terms && row.terms.split(',').length >= 2, `${cue} has search words`);
        assert.ok(row.files?.length, `${cue} has a starting recording`);
        for (const file of row.files) {
            const path = new URL(`../${file.replace(/^\.\//, '')}`, import.meta.url);
            assert.equal(existsSync(path), true, `${cue} points at a file that exists: ${file}`);
        }
    }
    const section = library.sections.find(entry => entry.id === 'items');
    assert.ok(section, 'they sit together in one studio section');
    assert.equal(section.cues.length, 8);
    const found = library.search('coin').map(row => row.cue);
    assert.ok(found.includes('pickup-coin'), 'searching "coin" finds the coin pickup');
    assert.ok(found.includes('drop-clink'), 'and the clink, which is where coins fall');
});

test('picking things up sounds like the thing being picked up', async t => {
    const { G, heard } = await hero(t);

    assert.equal(roundTrip(G, heard, 'bread', 'Bread').pickup, 'pickup-item-1', 'a loaf is soft');
    assert.equal(roundTrip(G, heard, 'iron mace', 'Iron Mace').pickup, 'pickup-item-2', 'iron rings');
    assert.equal(roundTrip(G, heard, 'old scroll', 'Old Scroll').pickup, 'pickup-item-3', 'paper is paper');
    assert.equal(roundTrip(G, heard, 'gold coins', 'Gold Coins').pickup, 'pickup-coin', 'coins are counted');
    assert.equal(roundTrip(G, heard, 'rune message', 'Rune Message').pickup, 'pickup-quest', 'a rune matters');
});

test('three ways of putting something down: soft, clink, heavy', async t => {
    const { G, heard } = await hero(t);

    assert.equal(roundTrip(G, heard, 'bread', 'Bread').drop, 'drop-soft', 'bread lands soft');
    assert.equal(roundTrip(G, heard, 'healing potion', 'Healing Potion').drop, 'drop-clink', 'a flask clinks');
    assert.equal(roundTrip(G, heard, 'iron mace', 'Iron Mace').drop, 'drop-heavy', 'an iron mace lands heavy');
});

test('saying "drop" is a real command, and the ground keeps the item', async t => {
    const { G, heard } = await hero(t);
    give(G, 'cheese wheel', 'Cheese Wheel');
    heard.length = 0;
    G.processCommand('drop cheese wheel');
    await wait(0);
    assert.ok(heard.includes('drop-soft'), 'the command makes the material sound');
    assert.ok((G.state.sacred?.groundLoot || []).some(item => /cheese/i.test(item.id)), 'and the item is on the ground');
    heard.length = 0;
    G.processCommand('take loot cheese wheel');
    await wait(0);
    assert.ok(heard.some(cue => cue.startsWith('pickup-')), 'taking it back makes a pickup sound');
});
