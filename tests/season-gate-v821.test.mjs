// 8.21.0 — Christmas is shown only in December, and hidden everywhere else.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const root = new URL('../', import.meta.url);
const read = name => readFile(new URL(name, root), 'utf8');

/** The real seasonal calendar, loaded the way the page loads it. */
function calendarWindow() {
    const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', url: 'https://game.test/' });
    const w = dom.window;
    const stub = new Proxy({ state: { flags: {} } }, {
        get: (t, k) => (k in t ? t[k] : (typeof k === 'string' && k.startsWith('_') ? undefined : () => undefined)),
        set: (t, k, v) => { t[k] = v; return true; }
    });
    w.Game = stub;
    w.GameBoot = { whenReady() {} };
    return { dom, w };
}

test('the calendar opens Christmas on 1 December and closes it before January', async () => {
    const { dom, w } = calendarWindow();
    try {
        w.eval(await read('seasonal-events-v729.js'));
        const ids = iso => w.SeasonalEvents.activeEvents(new Date(iso)).map(e => e.id);
        assert.ok(!ids('2026-11-30T12:00:00+05:30').includes('christmas'), 'not open on 30 November');
        assert.ok(ids('2026-12-01T12:00:00+05:30').includes('christmas'), 'open on 1 December');
        assert.ok(ids('2026-12-26T12:00:00+05:30').includes('twelfthnight'), 'the six nights are December too');
        assert.ok(ids('2026-12-31T12:00:00+05:30').includes('twelfthnight'), 'still open on 31 December');
        assert.ok(!ids('2027-01-05T12:00:00+05:30').some(id => id === 'christmas' || id === 'twelfthnight'), 'closed in January');
        assert.ok(!ids('2026-07-10T12:00:00+05:30').some(id => id === 'christmas' || id === 'twelfthnight'), 'closed in July');
    } finally { dom.window.close(); }
});

/** The gate itself, with the calendar replaced so each test chooses the season. */
async function gatePage({ open }) {
    const dom = new JSDOM(`<!doctype html><html><body>
        <button id="fair" data-season="christmas" data-cmd="christmas">Christmas fair guide</button>
        <button id="chess" data-cmd="play chess">Play chess</button>
        <div id="story-list" data-season="christmas"></div>
    </body></html>`, { runScripts: 'outside-only', url: 'https://game.test/' });
    const w = dom.window;
    const said = [];
    const commands = [];
    w.Game = {
        state: {},
        addNarrative(text) { said.push(text); },
        processCommand(raw) { commands.push(raw); }
    };
    w.SeasonalEvents = { activeEvents: () => (open ? [{ id: 'christmas' }] : []) };
    w.eval(await read('season-gate-v821.js'));
    return { dom, w, said, commands };
}

test('outside the season the Christmas controls are hidden, and the rest is not', async () => {
    const { dom, w } = await gatePage({ open: false });
    try {
        assert.equal(w.document.documentElement.dataset.christmas, 'off');
        assert.equal(w.document.getElementById('fair').hidden, true, 'the Christmas button is hidden');
        assert.equal(w.document.getElementById('chess').hidden, false, 'an ordinary button stays');
    } finally { dom.window.close(); }
});

test('in the season the Christmas controls come back', async () => {
    const { dom, w } = await gatePage({ open: true });
    try {
        assert.equal(w.document.documentElement.dataset.christmas, 'on');
        assert.equal(w.document.getElementById('fair').hidden, false);
    } finally { dom.window.close(); }
});

test('a typed Christmas command is answered in one honest line outside the season', async () => {
    const { dom, w, said, commands } = await gatePage({ open: false });
    try {
        w.Game.processCommand('christmas');
        w.Game.processCommand('walk to the advent gate');
        w.Game.processCommand('north');
        assert.deepEqual(commands, ['north'], 'the Christmas words never reach the game');
        assert.equal(said.length, 2);
        assert.match(said[0], /returns on 1 December/);
    } finally { dom.window.close(); }
});

test('inside the season a Christmas command goes through to the game', async () => {
    const { dom, w, commands } = await gatePage({ open: true });
    try {
        w.Game.processCommand('christmas');
        assert.deepEqual(commands, ['christmas']);
    } finally { dom.window.close(); }
});

test('the page hides Christmas before any script runs, and loads the gate after the calendar', async () => {
    const html = await read('index.html');
    assert.match(html, /html:not\(\[data-christmas="on"\]\) \[data-season="christmas"\]/, 'a CSS guard is in the head');
    const calendar = html.indexOf('seasonal-events-v729.js');
    const gate = html.indexOf('season-gate-v821.js');
    assert.ok(calendar > 0 && gate > calendar, 'the gate loads after the calendar it reads');
});

test('every Christmas quick action on the home screen is marked', async () => {
    const dom = new JSDOM(await read('index.html'));
    try {
        const d = dom.window.document;
        const christmasButtons = [...d.querySelectorAll('[data-cmd^="christmas"]')];
        assert.ok(christmasButtons.length >= 10, 'the Christmas actions are on the page');
        for (const button of christmasButtons) {
            assert.ok(button.closest('[data-season="christmas"]'), `${button.dataset.cmd} is marked`);
        }
        // Ordinary controls and the story list stay visible all year.
        assert.equal(d.querySelector('#admin-story-list').closest('[data-season="christmas"]'), null);
    } finally { dom.window.close(); }
});

test('the service worker caches the new gate, under a new cache version', async () => {
    for (const file of ['sw.js', 'service-worker.js']) {
        const text = await read(file);
        assert.match(text, /season-gate-v821\.js/, `${file} precaches the gate`);
        assert.doesNotMatch(text, /black-sword-v8\.20\.0/, `${file} is on the new cache version`);
    }
});
