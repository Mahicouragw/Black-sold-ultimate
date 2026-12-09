/**
 * 8.05.0 — how a sighted player acts.
 *
 * The owner's question was the plain one: with a list of named buttons, how does
 * a person actually walk forward, turn, pull a lever, open a door? These tests
 * hold the pad, the turning, the one Interact control, the drawer that keeps the
 * long tail of buttons, the keyboard, the words — and the promise that a blind
 * player loses nothing.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile('field-controls-v805.js', 'utf8');
const page = await readFile('index.html', 'utf8');
const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

function world({ mode = 'sighted', facing = '', context = 'Open Door', inCombat = false } = {}) {
    const dom = new JSDOM(page.replace(/<script[^>]+src="[^"]+"[^>]*><\/script>/g, ''), {
        runScripts: 'outside-only',
        url: 'https://mahicouragw.github.io/Black-sold-ultimate/'
    });
    const w = dom.window;
    const d = w.document;
    pages.push(dom);
    if (mode) d.documentElement.dataset.interfaceMode = mode;

    const calls = [];
    const rows = {};
    w.Narration = {
        _lang: 'en',
        add(entries) { Object.assign(rows, entries); },
        has(key) { return Object.prototype.hasOwnProperty.call(rows, key); },
        lang() { return this._lang; },
        dir(direction) { return String(direction || ''); },
        t(key, params = {}) {
            const row = rows[key];
            if (!row) return key;
            const index = ['en', 'te', 'hi'].indexOf(this._lang);
            return String(row[index < 0 ? 0 : index]).replace(/\{(\w+)\}/g, (whole, name) => {
                if (name === 'dir') return String(params.dir || '');
                if (name === 'Dir') return String(params.dir || '').replace(/^./, c => c.toUpperCase());
                return params[name] == null ? '' : String(params[name]);
            });
        }
    };

    w.WorldData = {
        locations: {
            plaza: { name: 'Starlight Plaza', region: 'Christmas City', exits: { north: 'lane', east: 'market' } },
            lane: { name: 'Candy Cane Lane', region: 'Christmas City', exits: { west: 'plaza' } },
            market: { name: 'Starlight Market', region: 'Christmas City', exits: {} }
        }
    };
    w.Game = {
        state: { location: 'plaza', inCombat, player: { name: 'Asha', level: 3 }, facing },
        processCommand(command) { calls.push(['cmd', command]); return true; },
        addNarrative(text, type) { calls.push(['say', text, type]); },
        look() { calls.push(['look']); },
        save() {}
    };

    // The place's own action list, exactly where the game's own module puts it.
    const box = d.createElement('div');
    box.id = 'context-actions';
    if (context) {
        const button = d.createElement('button');
        button.type = 'button';
        button.textContent = context;
        button.addEventListener('click', () => calls.push(['context', context]));
        box.appendChild(button);
    }
    d.getElementById('game-screen').insertBefore(box, d.querySelector('.action-bar'));

    w.eval(source);
    return { w, d, calls, rows };
}

const click = (d, id) => d.getElementById(id).dispatchEvent(new d.defaultView.MouseEvent('click', { bubbles: true }));

// ── 1. Who gets the controls ───────────────────────────────────────────
test('a sighted player gets the pad, and a blind player gets nothing new at all', () => {
    const sighted = world();
    assert.ok(sighted.d.getElementById('skin-controls'), 'the pad is built');
    assert.ok(sighted.d.getElementById('btn-skin-interact'));

    const blind = world({ mode: 'blind' });
    assert.equal(blind.d.getElementById('skin-controls'), null, 'no pad in a spoken interface');
    assert.equal(blind.d.getElementById('skin-actions'), null, 'the action list is left where it was');
    assert.ok(blind.d.querySelectorAll('.action-bar .action-btn').length > 20, 'and its buttons are exactly where they were');
});

// ── 2. The four moves and the one hand ─────────────────────────────────
test('the pad offers forward, back, turn left, turn right and one Interact', () => {
    const { d } = world();
    assert.match(d.getElementById('btn-skin-forward').textContent, /Forward/);
    assert.match(d.getElementById('btn-skin-back').textContent, /Back/);
    assert.match(d.getElementById('btn-skin-left').textContent, /Turn left/);
    assert.match(d.getElementById('btn-skin-right').textContent, /Turn right/);
    assert.match(d.getElementById('btn-skin-interact').textContent, /Interact/);
    assert.equal(d.getElementById('skin-facing').textContent, 'Facing north');
    assert.equal(d.getElementById('skin-facing').getAttribute('aria-hidden'), 'true', 'it is a picture, not a second voice');
    for (const id of ['btn-skin-forward', 'btn-skin-back', 'btn-skin-left', 'btn-skin-right']) {
        assert.ok(d.getElementById(id).getAttribute('aria-label'), `${id} has a name a screen reader can say`);
    }
});

test('the long list of place buttons folds into one drawer, and the compass stays out of it', () => {
    const { d } = world();
    const drawer = d.getElementById('skin-actions');
    assert.ok(drawer, 'the drawer exists');
    assert.equal(drawer.tagName, 'DETAILS');
    assert.equal(drawer.open, false, 'it starts closed');
    assert.match(d.getElementById('skin-actions-summary').textContent, /^All actions \(\d+\)$/);
    assert.ok(drawer.querySelectorAll('.action-btn').length > 20, 'the buttons are inside it, not gone');
    assert.equal(d.querySelector('.action-bar > .dpad') !== null, true, 'the compass is still on the field');
    assert.equal(drawer.querySelector('.dpad'), null, 'and not buried in the drawer');
    assert.ok(d.querySelector('.action-bar > #skin-controls'), 'the pad sits above the drawer');
});

// ── 3. Walking and turning ─────────────────────────────────────────────
test('forward walks the way the hero faces, and back retreats', () => {
    const { d, calls, w } = world({ facing: 'east' });
    click(d, 'btn-skin-forward');
    assert.deepEqual(calls.at(-1), ['cmd', 'east']);
    click(d, 'btn-skin-back');
    assert.deepEqual(calls.at(-1), ['cmd', 'west']);
    assert.equal(w.Game.state.facing, 'east', 'walking does not turn the hero');
});

test('turning changes the facing, says what lies that way, and moves the chip', () => {
    const { d, calls, w } = world();
    click(d, 'btn-skin-right');
    assert.deepEqual(calls.at(-1), ['say', 'You turn to face east. East leads to Starlight Market.', 'system']);
    assert.equal(d.getElementById('skin-facing').textContent, 'Facing east');
    click(d, 'btn-skin-left');
    assert.equal(d.getElementById('skin-facing').textContent, 'Facing north');
    click(d, 'btn-skin-left');
    assert.match(calls.at(-1)[1], /^You turn to face west\. Nothing lies west of here\.$/, 'a quarter turn back is west');
    // A diagonal face turned out onto the next cardinal in the same direction.
    w.Game.state.facing = 'northeast';
    click(d, 'btn-skin-right');
    assert.match(calls.at(-1)[1], /^You turn to face east\. East leads to Starlight Market\.$/);
});

test('the hero keeps their facing across a reload', () => {
    const { w, d } = world({ facing: 'south' });
    assert.equal(d.getElementById('skin-facing').textContent, 'Facing south');
    click(d, 'btn-skin-forward');
    assert.deepEqual(w.Game.state.facing, 'south');
});

// ── 4. One Interact ────────────────────────────────────────────────────
test('Interact does the thing the place offers, and names it before it is pressed', () => {
    const { d, calls } = world({ context: 'Open Door' });
    assert.match(d.getElementById('btn-skin-interact').textContent, /Interact — Open Door/);
    assert.equal(d.getElementById('btn-skin-interact').getAttribute('aria-label'), 'Interact: Open Door');
    click(d, 'btn-skin-interact');
    assert.deepEqual(calls.at(-1), ['context', 'Open Door']);
});

test('with nothing to hand, Interact looks again rather than doing nothing', () => {
    const { d, calls } = world({ context: '' });
    assert.equal(d.getElementById('btn-skin-interact').textContent, 'Interact');
    click(d, 'btn-skin-interact');
    assert.deepEqual(calls.at(-1), ['look']);
});

test('in battle Interact takes the first blow, and a panel being read is never clicked through', () => {
    const fighting = world({ inCombat: true });
    fighting.d.getElementById('combat-actions').addEventListener('click', () => fighting.calls.push(['attack']));
    fighting.w.FieldControls.interact();
    assert.ok(fighting.calls.some(call => call[0] === 'attack'), 'the blow is taken');

    const reading = world();
    reading.d.getElementById('inventory-panel').classList.remove('hidden');
    reading.w.FieldControls.interact();
    assert.equal(reading.calls.some(call => call[0] === 'context'), false, 'a page being read is left alone');
});

// ── 5. The keyboard ────────────────────────────────────────────────────
test('arrow keys walk and turn for a sighted player, and the game’s own keys do not also fire', () => {
    const { w, d, calls } = world({ facing: 'east' });
    const seen = [];
    d.addEventListener('keydown', () => seen.push('game'));
    const press = (key, target = d.body) => target.dispatchEvent(new w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

    press('ArrowUp');
    assert.deepEqual(calls.at(-1), ['cmd', 'east'], 'up walks the way the hero faces');
    press('ArrowLeft');
    assert.match(calls.at(-1)[1], /You turn to face north/);
    press('ArrowDown');
    assert.deepEqual(calls.at(-1), ['cmd', 'south'], 'a quarter turn left from east faces north, so back is south');
    press('f');
    assert.deepEqual(calls.at(-1), ['context', 'Open Door']);
    assert.deepEqual(seen, [], 'the movement keys are handled once, not twice');
});

test('typing in a box is never read as a walk', () => {
    const { w, d, calls } = world();
    const input = d.getElementById('cmd-input');
    const before = calls.length;
    input.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'w', bubbles: true, cancelable: true }));
    assert.equal(calls.length, before, 'the letter belongs to the box');
});

test('a blind player keeps the keys the game gave them', () => {
    const { w, d, calls } = world({ mode: 'blind' });
    const seen = [];
    d.addEventListener('keydown', () => seen.push('game'));
    d.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'w', bubbles: true, cancelable: true }));
    assert.deepEqual(calls, [], 'nothing of the pad runs');
    assert.deepEqual(seen, ['game'], 'the key reaches the game exactly as before');
});

// ── 6. The words ───────────────────────────────────────────────────────
test('words work everywhere: forward, back, turn left, turn right, interact', () => {
    const { w, calls, d } = world({ facing: 'north' });
    w.Game.processCommand('forward');
    assert.deepEqual(calls.at(-1), ['cmd', 'north']);
    w.Game.processCommand('back');
    assert.deepEqual(calls.at(-1), ['cmd', 'south']);
    w.Game.processCommand('turn right');
    assert.match(calls.at(-1)[1], /^You turn to face east\./);
    w.Game.processCommand('interact');
    assert.deepEqual(calls.at(-1), ['context', 'Open Door']);
    assert.equal(d.getElementById('skin-facing').textContent, 'Facing east');
});

test('a word the field does not own is passed to the game untouched', () => {
    const { w, calls } = world();
    w.Game.processCommand('left');
    assert.deepEqual(calls.at(-1), ['cmd', 'left'], 'left still means what it always meant');
    w.Game.processCommand('inventory');
    assert.deepEqual(calls.at(-1), ['cmd', 'inventory']);
});

// ── 7. Taking it off ───────────────────────────────────────────────────
test('choosing the spoken interface puts every button back where it was', () => {
    const { w, d } = world();
    const bar = d.querySelector('.action-bar');
    assert.ok(d.getElementById('skin-actions'));
    const count = bar.querySelectorAll(':scope > .action-btn').length;

    d.documentElement.dataset.interfaceMode = 'blind';
    d.documentElement.dataset.skin = 'off';
    w.dispatchEvent(new w.CustomEvent('black-sword-interface-change', { detail: { mode: 'blind' } }));

    assert.equal(d.getElementById('skin-controls'), null, 'the pad is gone');
    assert.equal(d.getElementById('skin-actions'), null, 'the drawer is gone');
    assert.ok(bar.querySelectorAll(':scope > .action-btn').length > count, 'the buttons came back out');
    assert.ok(bar.querySelector('details'), 'and the place groups too');
});

// ── 8. Three languages, no second voice ────────────────────────────────
test('every new line exists in English, Telugu and Hindi', () => {
    const { rows } = world();
    const keys = Object.keys(rows).filter(key => key.startsWith('field.'));
    assert.ok(keys.length >= 10, 'the field has its own words');
    for (const key of keys) {
        assert.equal(rows[key].length, 3, `${key} is written in three languages`);
        for (const line of rows[key]) assert.ok(String(line).trim().length > 1, `${key} is not empty in a language`);
    }
    const telugu = rows['field.forward'][1];
    assert.match(telugu, /[\u0C00-\u0C7F]/, 'Telugu is really Telugu');
    const hindi = rows['field.forward'][2];
    assert.match(hindi, /[\u0900-\u097F]/, 'Hindi is really Hindi');
});

test('the pad follows the language the game is set to', () => {
    const { w, d } = world();
    w.Narration._lang = 'te';
    w.FieldControls.labels();
    assert.match(d.getElementById('btn-skin-forward').textContent, /[\u0C00-\u0C7F]/);
    assert.match(d.getElementById('skin-facing').textContent, /[\u0C00-\u0C7F]/);
    w.Narration._lang = 'hi';
    w.FieldControls.labels();
    assert.match(d.getElementById('btn-skin-interact').textContent, /[\u0900-\u097F]/);
});

test('nothing in the pad speaks on its own', () => {
    const { d } = world();
    const pad = d.getElementById('skin-controls');
    assert.equal(pad.querySelectorAll('[aria-live]').length, 0, 'no live region was added');
    assert.equal(d.getElementById('skin-facing').getAttribute('aria-hidden'), 'true');
    assert.equal(pad.querySelector('.skin-cross').getAttribute('role'), 'group');
});

// ── 9. Written down ────────────────────────────────────────────────────
test('the controls are written down in the game’s own help, in all three languages', () => {
    const { d, rows } = world();
    const box = d.getElementById('skin-controls-help');
    assert.ok(box, 'help carries the controls');
    assert.ok(d.getElementById('help-panel').contains(box), 'inside the help panel');
    assert.equal(box.tagName, 'DETAILS');
    assert.match(box.querySelector('summary').textContent, /Moving and acting/);
    assert.match(box.querySelector('p').textContent, /Forward .*Interact/);
    assert.equal(rows['field.helpBody'].length, 3);
    assert.match(rows['field.helpBody'][1], /[\u0C00-\u0C7F]/);
    assert.match(rows['field.helpBody'][2], /[\u0900-\u097F]/);
    assert.equal(box.querySelector('[aria-live]'), null, 'it is read when a player opens help, not shouted');
});

test('a blind player’s help never grows a page about controls they do not have', () => {
    const blind = world({ mode: 'blind' });
    assert.equal(blind.d.getElementById('skin-controls-help'), null);
});
