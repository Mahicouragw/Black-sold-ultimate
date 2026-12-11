/**
 * 8.06.0 — the voice follows the chosen language.
 *
 * With Telugu chosen the owner still heard English lines. The cause was never
 * the voice engine: it was that a line with no authored Telugu was handed over
 * as the English it was, so an English voice read it. Here such a line is
 * translated before it is spoken, once, and the result is remembered.
 *
 * What is pinned here:
 *
 *   1. Telugu chosen, English line: the voice is given Telugu words and the
 *      Telugu voice;
 *   2. the translation is asked for once and kept;
 *   3. a line that cannot be translated stays English and keeps the English
 *      voice — no Telugu voice reading English words;
 *   4. English chosen: nothing is asked for and nothing is changed;
 *   5. the labels on the way in (Close, Cancel, Continue with Google) are
 *      painted in the chosen language and put back in English.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile('speak-selected-v806.js', 'utf8');
const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

const TELUGU = 'ఇది తెలుగులో చెప్పిన మాట';
const HINDI = 'यह हिंदी में कही बात है';

function page({ language = 'te', answered = TELUGU, fails = false, authored = false } = {}) {
    const dom = new JSDOM(`<!doctype html><html><body>
        <select id="game-language"><option value="en">English</option><option value="te">Telugu</option><option value="hi">Hindi</option></select>
        <div id="google-login-panel"><h3>Sign in</h3>
            <button id="btn-google-signin" class="google-btn"><span class="google-mark" aria-hidden="true">G</span> Continue with Google</button>
            <button id="btn-close-google-login" class="menu-btn">Cancel</button>
        </div>
        <button class="menu-btn close-btn">Close</button>
        </body></html>`, { runScripts: 'outside-only', url: 'https://localhost/' });
    const w = dom.window;
    pages.push(dom);
    try { w.localStorage.clear(); } catch { /* private */ }
    try { w.localStorage.setItem('black_sword_game_language', language); } catch { /* private */ }
    const calls = { fetch: [], said: [] };

    w.gameLanguage = language;
    w.Narration = {
        lang: () => w.gameLanguage,
        localize: text => (authored ? 'అనువాదం ఇప్పటికే ఉంది' : text)
    };
    w.AudioManager = {
        enqueueAudioEvent(event) { calls.said.push({ ...event }); return Promise.resolve(true); }
    };
    w.fetch = async (url, options) => {
        calls.fetch.push(JSON.parse(options.body || '{}'));
        if (fails) throw new Error('offline');
        return { ok: true, json: async () => ({ text: answered }) };
    };

    w.eval(source);
    return { w, calls };
}

test('with Telugu chosen an English line is spoken in Telugu, by the Telugu voice', async () => {
    const { w, calls } = page();
    await w.SayLanguage.line('The road north is quiet today.');
    await w.AudioManager.enqueueAudioEvent({ text: 'The road north is quiet today.', priority: 'high' });
    const said = calls.said.at(-1);
    assert.equal(said.text, TELUGU);
    assert.equal(said.language, 'te-IN');
    assert.equal(said.priority, 'high', 'the rest of the line is left alone');
});

test('a line is translated once, then remembered even after a reload', async () => {
    const { w, calls } = page();
    await w.SayLanguage.line('A line said twice.');
    await w.SayLanguage.line('A line said twice.');
    assert.equal(calls.fetch.length, 1);
    // A second page with the same storage does not ask again.
    const second = page();
    second.w.localStorage.setItem('bsu_say_cache_v806', w.localStorage.getItem('bsu_say_cache_v806'));
    second.w.eval(source);
    assert.equal(await second.w.SayLanguage.line('A line said twice.'), TELUGU);
    assert.equal(second.calls.fetch.length, 0);
});

test('a line that cannot be translated stays English and keeps the English voice', async () => {
    const { w, calls } = page({ fails: true });
    await w.AudioManager.enqueueAudioEvent({ text: 'Nothing can be reached.' });
    const said = calls.said.at(-1);
    assert.equal(said.text, 'Nothing can be reached.');
    assert.notEqual(said.language, 'te-IN', 'no Telugu voice reads English words');
    assert.equal(w.SayLanguage.missed, 1);
});

test('a line the narrator already knows in Telugu is not sent away for translation', async () => {
    const { w, calls } = page({ authored: true });
    const said = await w.SayLanguage.line('The door is locked.');
    assert.equal(said, 'అనువాదం ఇప్పటికే ఉంది');
    assert.equal(calls.fetch.length, 0);
});

test('with English chosen nothing is asked for and nothing is changed', async () => {
    const { w, calls } = page({ language: 'en' });
    await w.AudioManager.enqueueAudioEvent({ text: 'Just English today.' });
    assert.equal(calls.fetch.length, 0);
    assert.equal(calls.said.at(-1).text, 'Just English today.');
    assert.equal(calls.said.at(-1).language, undefined);
});

test('lines are spoken in the order they were said, even when one translates faster', async () => {
    const { w, calls } = page();
    const first = w.AudioManager.enqueueAudioEvent({ text: 'First line.' });
    const second = w.AudioManager.enqueueAudioEvent({ text: 'Second line.' });
    await Promise.all([first, second]);
    assert.deepEqual(calls.said.map(entry => entry.text), [TELUGU, TELUGU]);
});

test('the way in is labelled in the chosen language, and English is put back', async () => {
    const { w } = page();
    const close = () => w.document.querySelector('.close-btn').textContent.trim();
    const cancel = () => w.document.getElementById('btn-close-google-login').textContent.trim();
    const google = () => w.document.getElementById('btn-google-signin').textContent.replace(/\s+/g, ' ').trim();
    assert.equal(close(), 'మూసివేయి');
    assert.equal(cancel(), 'రద్దు');
    assert.equal(google(), 'G గూగుల్‌తో కొనసాగించు');
    w.gameLanguage = 'en';
    w.SayLanguage.repaint();
    assert.equal(close(), 'Close');
    assert.equal(cancel(), 'Cancel');
    assert.equal(google(), 'G Continue with Google');
});

test('Hindi is Hindi: the same line, the Hindi voice', async () => {
    const { w, calls } = page({ language: 'hi', answered: HINDI });
    await w.AudioManager.enqueueAudioEvent({ text: 'The well is deep.' });
    assert.equal(calls.said.at(-1).text, HINDI);
    assert.equal(calls.said.at(-1).language, 'hi-IN');
});
