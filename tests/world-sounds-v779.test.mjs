import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

/* 7.79.0 — the moments that used to happen in silence now have a cue of their
 * own: stairs, chests, a door that will not open, armour on and off, a quest
 * closing, and a night at the inn. Each is played by a real action. */

async function runtime(t) {
    const r = await createRuntime();
    t.after(() => r.dom.window.close());
    await wait(0);
    const w = r.window, G = w.Game;
    const heard = [];
    w.MusicSystem.playSFX = cue => { heard.push(cue); return true; };
    w.dispatchEvent(new w.Event('DOMContentLoaded'));
    for (let attempt = 0; attempt < 60 && !w.WorldSounds; attempt += 1) await wait(50);
    G.startNewHero();
    w.document.getElementById('char-name').value = 'Sound Walker';
    w.document.querySelector('.race-btn[data-race="human"]').classList.add('selected');
    w.document.querySelector('.class-btn[data-class="warrior"]').classList.add('selected');
    G.createCharacter(false);
    G.state.inventory.length = 0;
    G.save = () => true;
    G.updateHUD = () => {};
    heard.length = 0;
    return { w, G, heard, sounds: w.WorldSounds };
}

test('the new world cues are catalogue rows of their own, each with a recording', async t => {
    const { w, sounds } = await runtime(t);
    assert.ok(sounds, 'the world sounds module is installed');
    assert.equal(sounds.cues.slice().sort().join(','), [
        'chest-locked', 'chest-open', 'door-locked', 'equip-item', 'inn-rest',
        'quest-complete', 'stairs-down', 'stairs-up', 'unequip-item'
    ].join(','));
    const library = w.SoundLibrary;
    const section = library.sections.find(entry => entry.id === 'world');
    assert.ok(section, 'they sit together in the studio');
    assert.equal(section.cues.length, 9);
    for (const row of section.cues) {
        assert.ok(w.MusicSystem.sfx[row.cue]?.length, `${row.cue} has a recording`);
        assert.equal(Boolean(row.music), false, `${row.cue} is an effect, not a track`);
        assert.ok(row.terms && row.about.length > 15, `${row.cue} can be searched and understood`);
    }
    assert.ok(library.search('chest').some(row => row.cue === 'chest-open'));
    assert.ok(library.search('stairs').some(row => row.cue === 'stairs-up'));
});

test('stairs sound like stairs, up and down', async t => {
    const { w, G, heard } = await runtime(t);
    const locId = Object.keys(w.WorldData.locations).find(id => w.WorldData.locations[id].exits?.up);
    assert.ok(locId, 'a place with stairs up exists');
    G.state.location = locId;
    heard.length = 0;
    G.move('up');
    // The step arrives on the game's own movement timer; wait for the cue
    // rather than for a guessed number of milliseconds.
    for (let attempt = 0; attempt < 80 && !heard.includes('stairs-up'); attempt += 1) await wait(50);
    assert.ok(heard.includes('stairs-up'), `going up made its sound (${heard.join(', ')})`);

    const downId = Object.keys(w.WorldData.locations).find(id => w.WorldData.locations[id].exits?.down);
    if (downId) {
        G.state.location = downId;
        heard.length = 0;
        G.move('down');
        for (let attempt = 0; attempt < 80 && !heard.includes('stairs-down'); attempt += 1) await wait(50);
        assert.ok(heard.includes('stairs-down'), 'and going down has its own');
    }
});

test('a chest opening and a chest that will not open sound different', async t => {
    const { w, G, heard } = await runtime(t);
    const chests = w.WorldChests;
    assert.ok(chests, 'the chest system is loaded');
    // CHESTS is keyed by the room it stands in.
    const rooms = Object.keys(chests.CHESTS || {});
    const lockedRoom = rooms.find(room => chests.CHESTS[room].locked);
    const openRoom = rooms.find(room => !chests.CHESTS[room].locked);
    if (!openRoom) return;
    G.state.worldChests = G.state.worldChests || {};
    // Walk to each room so the chest is the one being opened.
    const goTo = room => { G.state.location = room; };

    if (lockedRoom) {
        goTo(lockedRoom);
        heard.length = 0;
        chests.openChest(lockedRoom);
        await wait(0);
        assert.ok(heard.includes('chest-locked'), 'a locked chest rattles and stays shut');
    }

    goTo(openRoom);
    heard.length = 0;
    chests.openChest(openRoom);
    await wait(0);
    assert.ok(heard.includes('chest-open'), 'an opened chest lifts its lid');
});

test('a door that stays shut because the key is missing', async t => {
    const { w, G, heard } = await runtime(t);
    // A private house door whose key the hero does not carry: the one refusal
    // path that used to be silent.
    const door = Object.keys(w.WorldData.locations).find(id => {
        const loc = w.WorldData.locations[id];
        return loc?.privateOwnerDoor && !loc?.exits?.up && !w.Game.state.housing?.houses?.[loc.privateOwnerDoor];
    }) || Object.keys(w.WorldData.locations).find(id => {
        const loc = w.WorldData.locations[id];
        return loc?.privateOwnerDoor && !loc?.exits?.up;
    });
    if (!door) return; // no house doors in this build
    G.state.location = door;
    heard.length = 0;
    G.openPhysicalDoor();
    await wait(0);
    assert.ok(heard.includes('door-locked'), `a door that will not open says so (${heard.join(', ')})`);
});

test('armour on and off, a quest closing, a night at the inn', async t => {
    const { w, G, heard } = await runtime(t);
    // A piece of armour the hero is not already wearing, so equipping it is a real change.
    G.state.inventory.push({ id: 'bronze cuirass', name: 'Bronze Cuirass', type: 'armor', defense: 7, quantity: 1 });

    w.WorldSounds.install(); // a later file may have rebuilt equipItem
    heard.length = 0;
    G.equipItem('bronze cuirass');
    await wait(0);
    assert.ok(heard.includes('equip-item'), 'equipping is heard');

    w.WorldSounds.install();
    heard.length = 0;
    if (typeof G.unequipItem === 'function') {
        G.unequipItem('bronze cuirass');
        await wait(0);
        assert.ok(heard.includes('unequip-item'), 'and taking it off again');
    }

    heard.length = 0;
    G.state.player.xp = 0;
    G.completeQuest({ id: 'sound-test-quest', name: 'A Quiet Errand', reward: { xp: 5, gold: 0 }, epilogue: 'The errand is finished.' });
    await wait(0);
    assert.ok(heard.includes('quest-complete'), 'a quest closing has its own note rather than borrowing the level-up sound');
    assert.ok(!heard.includes('levelup'), 'the level-up sound is not used for a quest');

    heard.length = 0;
    // The tavern of the city the hero is standing in: resting is only allowed there.
    const tavern = G.currentCityDefinition?.()?.targets?.tavern;
    if (tavern) {
        G.state.location = tavern;
        G.state.player.gold = 50;
        G.state.player.hp = 1;
        G.restAtTavern();
        await wait(0);
        assert.ok(heard.includes('inn-rest'), `a night at the inn is heard (${heard.join(', ')})`);
    }
});
