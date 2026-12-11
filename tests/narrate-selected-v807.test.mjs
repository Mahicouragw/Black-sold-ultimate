/**
 * 8.07.0 — the words on the page follow the chosen language, not only the voice.
 *
 * With Telugu chosen the owner still heard English while decorating the
 * Christmas tree. The voice had been taught the chosen language; the log had
 * not, and the phone reads the log aloud as it stands.
 *
 * What is pinned here:
 *
 *   1. an English line is translated before it is written, and written once;
 *   2. a line already in Telugu, or an authored Telugu line, is written as it is;
 *   3. a translation that does not come in time is replaced by the English line —
 *      late is worse than English;
 *   4. a backlog never holds every line up;
 *   5. with English chosen nothing is asked and nothing waits.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile('narrate-selected-v807.js', 'utf8');
const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

const TELUGU = 'క్రిస్మస్ చెట్టుకు అలంకారం వేశావు';

function page({ language = 'te', translation = TELUGU, slow = false } = {}) {
    const dom = new JSDOM('<!doctype html><html><body><div id="narrative"></div></body></html>', {
        runScripts: 'outside-only', url: 'https://localhost/'
    });
    const w = dom.window;
    pages.push(dom);
    const written = [];
    const log = w.document.getElementById('narrative');
    w.gameLanguage = language;
    w.Narration = { lang: () => w.gameLanguage, localize: text => text };
    w.SayLanguage = {
        line: text => (slow
            ? new Promise(resolve => setTimeout(() => resolve(translation), 1200))
            : Promise.resolve(translation))
    };
    w.Game = {
        addNarrative(text, type) {
            written.push({ text, type });
            const p = w.document.createElement('p');
            p.textContent = text;
            p.className = type || 'system';
            log.appendChild(p);
        }
    };
    w.eval(source);
    return { w, written, log };
}

test('with Telugu chosen an English line is written in Telugu, once', async () => {
    const { w, written } = page();
    w.Game.addNarrative('You hang the lights on the Christmas tree.', 'npc');
    await new Promise(resolve => setTimeout(resolve, 60));
    assert.deepEqual(JSON.parse(JSON.stringify(written)), [{ text: TELUGU, type: 'npc' }]);
    assert.equal(w.document.getElementById('narrative').textContent, TELUGU, 'and nothing English is left behind');
});

test('a line already in Telugu is written as it stands, with no asking', async () => {
    const { w, written } = page();
    let asked = 0;
    w.SayLanguage.line = () => { asked += 1; return Promise.resolve('should not happen'); };
    w.Game.addNarrative(TELUGU, 'npc');
    await new Promise(resolve => setTimeout(resolve, 30));
    assert.equal(asked, 0);
    assert.equal(written[0].text, TELUGU);
});

test('with English chosen nothing is asked and nothing waits', async () => {
    const { w, written } = page({ language: 'en' });
    let asked = 0;
    w.SayLanguage.line = () => { asked += 1; return Promise.resolve('x'); };
    w.Game.addNarrative('The door is open.', 'system');
    assert.equal(written.length, 1, 'written at once, not queued');
    assert.equal(written[0].text, 'The door is open.');
    assert.equal(asked, 0);
});

test('a translation that does not come in time is replaced by the English line', async () => {
    const { w, written } = page({ slow: true });
    w.Game.addNarrative('You water the tree.', 'system');
    await new Promise(resolve => setTimeout(resolve, 900));
    assert.equal(written.length, 1, 'still one line');
    assert.equal(written[0].text, 'You water the tree.', 'English now rather than Telugu late');
});

test('several lines keep their order, and a burst is translated side by side', async () => {
    const { w, written } = page({ translation: TELUGU });
    for (const line of ['First line.', 'Second line.', 'Third line.', 'Fourth line.', 'Fifth line.']) {
        w.Game.addNarrative(line, 'system');
    }
    await new Promise(resolve => setTimeout(resolve, 80));
    assert.deepEqual(JSON.parse(JSON.stringify(written)).map(entry => entry.text),
        [TELUGU, TELUGU, TELUGU, TELUGU, TELUGU], 'a burst is translated together, not one after another');
});

test('a burst of slow translations still goes out in one breath, in order', async () => {
    const { w, written } = page({ slow: true });
    for (const line of ['First line.', 'Second line.', 'Third line.']) w.Game.addNarrative(line, 'system');
    await new Promise(resolve => setTimeout(resolve, 900));
    assert.deepEqual(JSON.parse(JSON.stringify(written)).map(entry => entry.text),
        ['First line.', 'Second line.', 'Third line.'], 'English now rather than Telugu late, and in order');
});

test('a page too early in its life still writes its lines', async () => {
    const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', url: 'https://localhost/' });
    pages.push(dom);
    const w = dom.window;
    const written = [];
    w.Game = { addNarrative: (text, type) => written.push({ text, type }) };
    w.Narration = { lang: () => 'te' };
    w.eval(source);
    w.Game.addNarrative('No translator yet.', 'system');
    await new Promise(resolve => setTimeout(resolve, 30));
    assert.equal(written[0].text, 'No translator yet.', 'an English line, but written');
});

test('the Game Hall is announced in the chosen language too', async () => {
    const { w } = page();
    const said = [];
    w.HallPlay = { say: async (text, options) => { said.push({ text, options }); return true; } };
    w.eval(source);
    w.eval(source); // a second load must not wrap twice
    await w.HallPlay.say('Ravi: invited, waiting for an answer', { wait: false });
    assert.equal(said.length, 1, 'the hall speaks once');
    assert.equal(said[0].text, TELUGU);
    assert.deepEqual(JSON.parse(JSON.stringify(said[0].options)), { wait: false });
});
