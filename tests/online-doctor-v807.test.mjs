/**
 * 8.07.0 — which part of the online game is not answering.
 *
 * The owner could not play Ludo, Snakes & Ladders, Carrom or Blackjack with
 * another player, and the hall answered with one sentence for every cause:
 * "not available in this version". Three things have to answer for a shared
 * match — the online home, the games room, and a Google sign-in — and this
 * walks them in order.
 *
 * What is pinned here:
 *
 *   1. each part is asked, in order, and named;
 *   2. the verdict stops at the first part that is missing, and says the fix;
 *   3. a guest is told the sign-in is what a shared match needs;
 *   4. the games room is actually asked with this hero's name, not just pinged;
 *   5. the game's own configuration points at a real games room.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile('online-doctor-v807.js', 'utf8');
const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

const DATA_URL = 'https://example.test/functions/v1/bsu-data';
const GAME_URL = 'https://example.test/functions/v1/bsu-game';

function page({ home = { ok: true, database: true }, room = { ok: true, service: 'bsu-game', database: true }, signedIn = true, poll = { ok: true, players: [] } } = {}) {
    const dom = new JSDOM(`<!doctype html><html><body>
        <button id="btn-online-doctor" type="button"></button>
        <ul id="online-doctor-out"></ul>
        <p id="settings-online-status"></p>
        </body></html>`, { runScripts: 'outside-only', url: 'https://localhost/' });
    const w = dom.window;
    pages.push(dom);
    const calls = { fetch: [], poll: [], spoken: [] };

    w.BLACK_SWORD_BACKEND_CONFIG = { dataUrl: DATA_URL, gameServerUrl: GAME_URL };
    w.firebase = { auth: () => ({ currentUser: signedIn ? { uid: 'me' } : null }) };
    w.Game = { state: { player: { name: 'Asha' } } };
    w.Narration = { lang: () => 'en' };
    w.Notifications = { say: text => calls.spoken.push(text) };
    w.BSUServer = {
        url: GAME_URL,
        call: async (action, args) => { calls.poll.push({ action, args }); return poll; }
    };
    w.fetch = async url => {
        calls.fetch.push(String(url));
        const body = String(url) === DATA_URL ? home : room;
        return { ok: Boolean(body), json: async () => body };
    };
    w.eval(source);
    return { w, calls };
}

const lines = w => w.OnlineDoctor.lines.map(line => line.text).join(' | ');

test('every part answers: the hall, the sign-in and a real hello from the games room', async () => {
    const { w, calls } = page();
    const report = await w.OnlineDoctor.run();
    assert.equal(report.lines.length, 4);
    assert.equal(report.lines.filter(line => line.level === 'bad').length, 0);
    assert.match(report.verdict, /Every part answers/);
    const asked = JSON.parse(JSON.stringify(calls.poll));
    assert.deepEqual(asked, [{ action: 'hall_poll', args: { name: 'Asha' } }], 'the games room is asked in this hero\'s name');
});

test('an online home that does not answer stops everything, and is named first', async () => {
    const { w } = page({ home: { ok: false } });
    const report = await w.OnlineDoctor.run();
    assert.match(lines(w), /The online home does not answer/);
    assert.match(report.verdict, /online home has to be switched on/);
});

test('a guest is told the sign-in is what a shared match needs', async () => {
    const { w, calls } = page({ signedIn: false });
    const report = await w.OnlineDoctor.run();
    assert.match(lines(w), /not signed in with Google/);
    assert.match(report.verdict, /sign in with Google from the title screen/);
    assert.equal(calls.poll.length, 0, 'a guest is not sent to the games room');
});

test('a games room that does not answer says games against the computer still work', async () => {
    const { w } = page({ room: { ok: false } });
    const report = await w.OnlineDoctor.run();
    assert.match(lines(w), /games room does not answer/);
    assert.match(lines(w), /against the computer work/);
    assert.match(report.verdict, /games room has to be switched on/);
});

test('a games room that answers but will not take this hero says so in its own words', async () => {
    const { w } = page({ poll: { ok: false, error: 'unknown_hero' } });
    const report = await w.OnlineDoctor.run();
    assert.match(lines(w), /would not take this hero/);
    assert.match(lines(w), /unknown hero/);
    assert.doesNotMatch(report.verdict, /Every part answers/);
});

test('the technical names are never spoken to a player', async () => {
    const { w } = page({ home: { ok: false }, room: { ok: false }, signedIn: false });
    await w.OnlineDoctor.run();
    const said = `${lines(w)} ${w.OnlineDoctor.verdict}`;
    assert.doesNotMatch(said, /bsu-|sql|table|function|supabase|http/i);
});

test('the button runs the doctor and speaks one verdict', async () => {
    const { w, calls } = page();
    w.document.getElementById('btn-online-doctor').click();
    await new Promise(resolve => setTimeout(resolve, 60));
    assert.ok(w.document.querySelectorAll('#online-doctor-out .notice-step').length >= 3);
    assert.equal(calls.spoken.length, 1);
});

test('the game itself is configured with a games room address', async () => {
    const config = await readFile('backend-config.js', 'utf8');
    const match = /gameServerUrl:\s*'([^']*)'/.exec(config);
    assert.ok(match, 'the configuration names a games room address');
    assert.match(match[1], /^https:\/\/[^/]+\/functions\/v1\/bsu-game$/, 'and it is the games room, not an empty string');
});
