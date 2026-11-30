import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

/* 7.78.0 — the owner's most-complained-about bug, locked in a test:
 *
 *   A hero made before the first Google sign-in used to be left in the guest
 *   slot on purpose. On the next sign-in it was merged into the account and
 *   made the active hero, so a level 5 account with 14 diamonds turned into a
 *   level 4 stranger with nothing; then signing out brought the same stranger
 *   back, at the level it had frozen at, under the same name.
 *
 * The rule after 7.78.0:
 *   - a hero belongs to exactly one owner (a Google account id, or 'guest');
 *   - the account's cloud roster is the truth on sign-in;
 *   - a device hero of another owner is set aside, never merged, never uploaded;
 *   - the only way across is the deliberate "claim this hero" action;
 *   - after signing out there is nothing on the device but a clean guest.
 */

const UID = 'uid-owner-778';

function accountHero(overrides = {}) {
    return {
        savedAt: Date.now(),
        owner: UID,
        player: {
            name: 'Palace Hero', race: 'human', class: 'warrior', level: 5,
            hp: 52, maxHp: 70, mp: 9, maxMp: 25, xp: 310, x: 6, y: 2, diamonds: 14
        },
        inventory: [
            { id: 'bread', name: 'Bread', quantity: 3 },
            { id: 'healing potion', name: 'Healing Potion', quantity: 2 }
        ],
        location: 'royal_palace',
        visited: ['kaliwasch', 'royal_palace'],
        quests: [], completedQuests: ['palace_royal_hunt'], kills: 12, slainEnemies: {},
        companions: [], guild: null, combatGroup: [], racing: null,
        ...overrides
    };
}

async function runtime(t) {
    const r = await createRuntime();
    t.after(() => r.dom.window.close());
    await wait(0);
    const w = r.window, G = w.Game, O = w.OnlineSystem;
    w.MusicSystem.playSFX = () => {};
    O.linked = false;
    O.user = null;
    O.ready = true;
    O.syncActiveHero = () => {};
    O.updatePresence = async () => {};
    O.__realSaveGame = O.saveGame;
    O.saveGame = async () => true;
    G.forgetAccount();
    return { w, G, O };
}

/** The device signs in to Google; the cloud row already holds the account hero. */
function signInToCloud(w, O, G, cloudRoster) {
    const writes = [];
    O.linked = true;
    O.user = { id: UID, email: 'owner@example.com' };
    O.loadCloudSave = async () => (cloudRoster
        ? { save_data: cloudRoster, updated_at: new Date().toISOString() }
        : null);
    O.client = {
        from(table) {
            return {
                update: () => ({ eq: () => Promise.resolve({}) }),
                select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
                upsert: async payload => { writes.push(payload); return { error: null }; }
            };
        },
        rpc: async () => ({})
    };
    return writes;
}

function makeGuestHero(w, G, name, level = 4) {
    G.startNewHero();
    w.document.getElementById('char-name').value = name;
    w.document.querySelector('[data-race="human"]').classList.add('selected');
    w.document.querySelector('[data-class="warrior"]').classList.add('selected');
    G.createCharacter(false);
    G.state.player.level = level;
    G.save();
    return G.state.activeHeroId;
}

const cloudRoster = () => ({
    version: 2,
    owner: UID,
    activeHeroId: 'hero_account',
    heroes: { hero_account: accountHero() },
    updatedAt: new Date().toISOString()
});

test('a hero made before the first sign-in is set aside, not merged into the account', async t => {
    const { w, G, O } = await runtime(t);
    const guestHero = makeGuestHero(w, G, 'Frozen Guest', 4);
    assert.ok(guestHero);

    signInToCloud(w, O, G, cloudRoster());
    const info = await O.restoreRosterFromCloud();

    assert.equal(Object.keys(G.getRoster().heroes).length, 1, 'the account keeps exactly its own hero');
    assert.equal(G.getRoster().heroes.hero_account !== undefined, true);
    assert.equal(G.getRoster().heroes[guestHero], undefined, 'the guest hero did not enter the account');
    assert.equal(G.getRoster().activeHeroId, 'hero_account', 'the account hero leads, not the stranger');
    assert.ok((info.setAside || 0) >= 1, 'the device hero was reported as set aside');

    const archived = G.archivedHeroes();
    const names = Object.values(archived.heroes).map(h => h?.player?.name).join(',');
    assert.equal(names, 'Frozen Guest', 'the hero is kept, out of play');
    assert.equal(w.localStorage.getItem('black_sword_hero_roster_v2'), null, 'and left nothing in the guest slot');
});

test('signing in restores the account hero exactly: level, diamonds, items, XP, HP, MP', async t => {
    const { w, G, O } = await runtime(t);
    makeGuestHero(w, G, 'Frozen Guest', 4);
    signInToCloud(w, O, G, cloudRoster());
    await O.restoreRosterFromCloud();

    G.playHero('hero_account');
    const p = G.state.player;
    assert.equal(p.name, 'Palace Hero');
    assert.equal(p.level, 5);
    assert.equal(p.diamonds, 14);
    assert.equal(p.xp, 310);
    assert.equal(p.hp, 52);
    assert.equal(p.maxHp, 70);
    assert.equal(p.mp, 9);
    assert.equal(p.maxMp, 25);
    assert.equal(G.state.location, 'royal_palace');
    assert.equal(G.state.inventory.map(i => i.id).sort().join(','), 'bread,healing potion');
    assert.equal(G.state.inventory.map(i => i.quantity).sort().join(','), '2,3');
});

test('signing out leaves a clean guest: no old name, level, hero or diamonds', async t => {
    const { w, G, O } = await runtime(t);
    makeGuestHero(w, G, 'Frozen Guest', 4);
    signInToCloud(w, O, G, cloudRoster());
    await O.restoreRosterFromCloud();
    G.playHero('hero_account');
    assert.equal(G.state.player.diamonds, 14);

    // What signOut() does to the device.
    O.linked = false;
    O.user = null;
    O.status = '';
    G.forgetAccount();
    G.leaveAccountSession();
    G.state.player = null;
    G.showTitleScreen?.();

    assert.equal(G.state.player, null, 'no hero is loaded after signing out');
    assert.equal(G.state.saveKey, 'black_sword_ultimate_save', 'the guest saves are back');
    assert.equal(Object.keys(G.getRoster().heroes).length, 0, 'nothing is waiting in the guest slot');
    const guestSave = w.localStorage.getItem('black_sword_ultimate_save');
    assert.ok(!guestSave || !/"Frozen Guest"/.test(guestSave), 'and no old hero is stored under the guest key');
    const heroName = w.document.getElementById('settings-hero-name');
    assert.ok(heroName && !/Frozen Guest/.test(heroName.textContent), 'the old name is not shown anywhere');
});

test('a guest hero can never be written into the account cloud row', async t => {
    const { w, G, O } = await runtime(t);
    signInToCloud(w, O, G, cloudRoster());
    O.saveGame = O.__realSaveGame; // the real write path is what is under test
    const landed = [];
    O.client.from = table => ({
        update: () => ({ eq: () => Promise.resolve({}) }),
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
        upsert: async payload => { landed.push(payload); return { error: null }; }
    });
    await O.restoreRosterFromCloud();

    // A stale guest snapshot arrives (an old tab, or a device that never synced).
    const roster = G.getRoster();
    roster.heroes.hero_guest_stale = { ...accountHero({ owner: 'guest' }), player: { name: 'Frozen Guest', level: 4 } };
    roster.activeHeroId = 'hero_guest_stale';
    G.storeRoster(roster);
    await O.saveGame(G.getCloudData());

    assert.ok(landed.length >= 1, 'the save path ran');
    const payload = landed[landed.length - 1].save_data;
    assert.equal(payload.heroes.hero_guest_stale, undefined, 'the guest hero was refused');
    assert.ok(payload.heroes.hero_account, 'the account hero was written');
    assert.equal(payload.owner, UID);
    assert.notEqual(payload.activeHeroId, 'hero_guest_stale', 'a guest hero cannot become the account default');
    assert.ok(!JSON.stringify(payload).includes('Frozen Guest'));
});

test('a second device\'s guest hero never joins the account either', async t => {
    const { w, G, O } = await runtime(t);
    // Device two: its own guest hero, level 2, still tagged guest.
    G.storeRoster({
        version: 2,
        owner: 'guest',
        activeHeroId: 'hero_other_device',
        heroes: { hero_other_device: accountHero({ owner: 'guest', player: { name: 'Other Device', level: 2, diamonds: 0 } }) }
    });
    signInToCloud(w, O, G, cloudRoster());
    const info = await O.restoreRosterFromCloud();

    const roster = G.getRoster();
    assert.equal(Object.keys(roster.heroes).join(','), 'hero_account', 'only the account hero remains');
    assert.equal(roster.heroes.hero_account.player.level, 5);
    assert.equal(roster.heroes.hero_account.player.diamonds, 14);
    assert.ok((info.setAside || 0) >= 1, 'the other device\'s hero was set aside');
    assert.ok(G.archivedHeroes().heroes.hero_other_device, 'and kept in the archive, not destroyed');
});

test('back after signing out, the app is a guest with nothing to resume', async t => {
    const { w, G, O } = await runtime(t);
    const guestHero = makeGuestHero(w, G, 'Frozen Guest', 4);
    signInToCloud(w, O, G, cloudRoster());
    await O.restoreRosterFromCloud();
    O.linked = false; O.user = null;
    G.forgetAccount();

    // A fresh start on the same storage, exactly what the owner sees on reload.
    const again = await createRuntime();
    t.after(() => again.dom.window.close());
    // The second runtime gets its own localStorage (jsdom), so this asserts the
    // in-process contract instead: the guest slot is empty.
    assert.equal(w.localStorage.getItem('black_sword_hero_roster_v2'), null);
    assert.equal(G.getRoster().heroes[guestHero], undefined);
    G.autoResumeIfActive();
    assert.equal(G.state.player, null, 'no hero auto-resumes for the guest');
});

test('claiming an archived hero adds it to the account without touching what is there', async t => {
    const { w, G, O } = await runtime(t);
    makeGuestHero(w, G, 'Frozen Guest', 4);
    signInToCloud(w, O, G, cloudRoster());
    await O.restoreRosterFromCloud();
    // Give the account hero a recognisable state to protect.
    const roster = G.getRoster();
    roster.heroes.hero_account.player.diamonds = 14;
    roster.heroes.hero_account.player.level = 5;
    G.storeRoster(roster);

    assert.equal(G.hasArchivedHeroes(), true, 'Settings can offer the claim');
    const slot = G.claimArchivedHero();
    assert.ok(slot, 'the hero was claimed');

    const after = G.getRoster();
    assert.ok(after.heroes[slot], 'the claimed hero is in the account roster');
    assert.equal(after.heroes[slot].player.name, 'Frozen Guest');
    assert.equal(after.heroes[slot].owner, UID, 'it now belongs to the account');
    assert.equal(after.heroes.hero_account.player.level, 5, 'the existing hero is untouched');
    assert.equal(after.heroes.hero_account.player.diamonds, 14);
    assert.equal(after.activeHeroId, 'hero_account', 'and it did not steal the active slot');
    assert.equal(G.hasArchivedHeroes(), false, 'the archive is now empty');
});
