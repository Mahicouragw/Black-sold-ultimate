/**
 * 7.84.0 — one hero per account, and gestures that really reach the buttons.
 *
 * Four promises are checked here, all of them things the owner hit in play:
 *
 *   1. Signing in never makes a second hero. A hero is only created for an
 *      account that has none, and the name it takes is a name nobody holds.
 *   2. A panel's buttons can be reached and pressed with swipes alone: swipe
 *      down reads them one at a time, double tap presses the one being read.
 *      Reading the whole panel out loud on every swipe was the bug.
 *   3. A password belongs to an account. A guest is never shown the box, and a
 *      Google account is offered one once with an equal Later button.
 *   4. The social hub carries the inventory and the game's own actions.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

async function ready(t) {
    const r = await createRuntime();
    t.after(() => r.dom.window.close());
    await wait(0);
    const w = r.window, G = w.Game;
    w.OnlineSystem.saveGame = async () => true;
    w.OnlineSystem.syncActiveHero = () => {};
    w.OnlineSystem.dropWorldItem = async () => false;
    G.startNewHero();
    w.document.getElementById('char-name').value = 'Walker';
    w.document.querySelector('[data-race="human"]').classList.add('selected');
    w.document.querySelector('[data-class="warrior"]').classList.add('selected');
    G.createCharacter(false);
    w.InterfaceMode.apply('blind');
    w.AudioManager.endBattle = async () => {};
    const api = w.GestureAccessibility;
    api.UI.close();
    G.closePanels();
    return { ...r, ...api, G, w, api };
}

const evt = (id, x, y) => ({
    pointerId: id, clientX: x, clientY: y, pointerType: 'touch', button: 0,
    preventDefault() {}, currentTarget: { setPointerCapture() {} }
});

async function swipe(api, from, to, waitMs = 380) {
    api.Gestures.down(evt(1, from.x, from.y));
    api.Gestures.move(evt(1, to.x, to.y));
    api.Gestures.up(evt(1, to.x, to.y));
    await wait(waitMs);
}

// With narration off the gesture layer hands its lines to the screen-reader
// region, which is what a player with TalkBack hears.
const spoken = w => w.ScreenReader?.last || w.document.getElementById('sr-announcer')?.textContent || '';

// ── 1. One account, one hero ────────────────────────────────────────────────
test('a second automatic hero is refused: signing in restores, it never creates', async t => {
    const { G, w } = await ready(t);
    const before = Object.keys(G.getRoster().heroes);
    assert.equal(before.length, 1, 'the account starts with the hero just created');
    const made = G.autoCreateHero('Walker');
    assert.equal(made, null, 'no second hero is made for an account that has one');
    assert.deepEqual(Object.keys(G.getRoster().heroes), before, 'the roster is untouched');
    assert.equal(w.Game.state.player.name, 'Walker', 'the existing hero is still the one in play');
});

test('an automatic hero is stamped with its owner and its save time', async t => {
    const { G } = await ready(t);
    const roster = G.getRoster();
    const hero = roster.heroes[roster.activeHeroId];
    assert.equal(roster.owner, G.ownerTag());
    assert.equal(hero.owner, G.ownerTag(), 'the hero belongs to the account, not to the device');
    assert.ok(Number(hero.savedAt) > 0, 'the cloud can tell which copy is newer');
});

// ── 2. Panels are usable with swipes ────────────────────────────────────────
test('swipe down reads a panel control, double tap presses it', async t => {
    const { UI, api, w } = await ready(t);
    const panel = w.document.getElementById('settings-panel');
    panel.classList.remove('hidden');
    await swipe(api, { x: 100, y: 40 }, { x: 100, y: 140 });   // swipe down
    const list = UI.panelFocus?.list || [];
    assert.ok(list.length, 'the panel controls were collected');
    assert.equal(UI.panelFocus.index, 0, 'the reading starts at the first control');
    assert.match(UI.describePanelControl(list[0]), /Double tap to/, 'the player is told how to use it');
    assert.ok(w.ScreenReader.history.some(line => /1 of \d+/.test(line)),
        'the position was read out through the screen-reader region');
    assert.match(spoken(w), /Settings|control|Double tap/i, 'something was read out for the panel');
    let pressed = 0;
    list[0].el.addEventListener('click', () => { pressed++; });
    UI.handle('double');
    await wait(30);
    assert.equal(pressed, 1, 'double tap really presses the control under the reading');
    panel.classList.add('hidden');
});

test('swiping again moves to the next control, and swipe left closes the panel', async t => {
    const { UI, api, w } = await ready(t);
    const panel = w.document.getElementById('settings-panel');
    panel.classList.remove('hidden');
    const controls = UI.panelControls(panel);
    assert.ok(controls.length > 2, 'the settings panel has several controls');
    UI.handle('down');
    const firstLabel = spoken(w);
    UI.handle('down');
    const secondLabel = spoken(w);
    assert.notEqual(firstLabel, secondLabel, 'each swipe moves the reading on');
    assert.match(secondLabel, /2 of \d+/, 'the position is spoken');
    UI.handle('left');
    assert.equal(panel.classList.contains('hidden'), true, 'swipe left closes the panel');
});

test('a text box in a panel can be opened and typed into by gesture', async t => {
    const { UI, w } = await ready(t);
    const panel = w.document.getElementById('settings-panel');
    panel.classList.remove('hidden');
    const input = w.document.getElementById('settings-pin-input');
    UI.panelFocus = { panel, list: [{ el: input, label: 'Recovery PIN' }], index: 0 };
    UI.activatePanelControl(panel);
    assert.equal(w.document.activeElement, input, 'the keyboard is put where the player can type');
    panel.classList.add('hidden');
});

// ── 3. A password belongs to an account ────────────────────────────────────
test('a guest is never shown the password box', async t => {
    const { w } = await ready(t);
    const O = w.OnlineSystem;
    O.linked = false;
    O.user = null;
    O.profile = null;
    O.updateIndicators();
    assert.equal(w.document.getElementById('settings-pin-box').hidden, true, 'no box for a guest');
    assert.equal(O.maybeOfferPassword(), false, 'and no offer either');
});

test('a Google account without a password is asked once, and Later is remembered', async t => {
    const { w } = await ready(t);
    const O = w.OnlineSystem;
    O.linked = true;
    O.user = { id: 'uid-mahi', displayName: 'Mahi' };
    O.profile = { display_name: 'Mahi', has_pin: false };
    w.localStorage.clear();
    assert.equal(O.maybeOfferPassword(), true, 'the offer appears');
    const panel = w.document.getElementById('password-offer');
    assert.equal(panel.classList.contains('hidden'), false);
    w.document.getElementById('password-offer-later').click();
    assert.equal(panel.classList.contains('hidden'), true, 'Later closes it');
    assert.equal(O.maybeOfferPassword(), false, 'and it is not asked again on this account');
    w.localStorage.clear();
});

test('the offer is not made to an account that already has a password', async t => {
    const { w } = await ready(t);
    const O = w.OnlineSystem;
    O.linked = true;
    O.user = { id: 'uid-asha', displayName: 'Asha' };
    O.profile = { display_name: 'Asha', has_pin: true };
    w.localStorage.clear();
    assert.equal(O.maybeOfferPassword(), false);
    assert.equal(w.document.getElementById('password-offer').classList.contains('hidden'), true);
});

// ── 4. The hub carries the bag and the game's actions ──────────────────────
test('the social hub opens the inventory and the game actions', async t => {
    const { UI } = await ready(t);
    UI.hub();
    const labels = UI.menu.choices.map(c => c.label);
    assert.ok(labels.includes('Inventory'), 'the bag is reachable from the hub');
    assert.ok(labels.includes('Game actions'), 'so is everything the game itself does');
});

test('game actions reaches settings, narrator settings, spells and the season', async t => {
    const { UI } = await ready(t);
    UI.gameActions();
    const labels = UI.menu.choices.map(c => c.label);
    for (const wanted of ['Settings, sound and account', 'Narrator settings', 'Magic and healing', 'Inventory', 'Quests and hints']) {
        assert.ok(labels.includes(wanted), `${wanted} is in the list`);
    }
    UI.menu.choices.find(c => c.label === 'Narrator settings').run();
    assert.match(UI.menu.title, /Narrator|settings/i, 'the narrator panel really opens');
});

// ── 5. The device holds one hero per name too ──────────────────────────────
test('Manage Heroes never lists the same name twice', async t => {
    const { G } = await ready(t);
    const roster = G.getRoster();
    const id = roster.activeHeroId;
    roster.heroes.guest_abc_x_copy = { ...roster.heroes[id], player: { ...roster.heroes[id].player, level: 1, xp: 0 }, savedAt: 1 };
    roster.heroes.guest_abc_y_copy = { ...roster.heroes[id], player: { ...roster.heroes[id].player, name: ' walker ', level: 2, xp: 0 }, savedAt: 2 };
    const tidied = G.storeRoster(roster);
    const names = Object.values(tidied.heroes).map(hero => String(hero.player.name).trim().toLowerCase());
    assert.equal(names.length, new Set(names).size, 'one slot per name');
    assert.equal(names.length, 1, 'the two copies were the same hero');
    assert.equal(Object.values(tidied.heroes)[0].player.level, 2, 'the furthest copy is kept, whatever the name is typed like');
    assert.equal(tidied.activeHeroId, Object.keys(tidied.heroes)[0], 'and it stays the active hero');
});

test('heroes with different names are all kept', async t => {
    const { G } = await ready(t);
    const roster = G.getRoster();
    const id = roster.activeHeroId;
    roster.heroes.second = { ...roster.heroes[id], player: { ...roster.heroes[id].player, name: 'Rowan' } };
    const tidied = G.storeRoster(roster);
    assert.equal(Object.keys(tidied.heroes).length, 2, 'two different heroes stay two heroes');
});
