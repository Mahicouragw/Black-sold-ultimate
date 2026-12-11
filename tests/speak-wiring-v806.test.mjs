/**
 * 8.06.0 — the whole way from the game to the voice, in the chosen language.
 *
 * The unit tests prove the translator and the queue. This one proves the wiring
 * with the real page: a line spoken through the game's own door —
 * `AudioManager.playVoice` — comes out as Telugu words for the Telugu voice when
 * Telugu is chosen, and as the English it was when English is chosen.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

const TELUGU = 'తలుపు తెరిచి ఉంది';

async function ready(t, language) {
    const r = await createRuntime();
    t.after(() => r.dom.window.close());
    await wait(0);
    const w = r.window;
    // The language is chosen first: changing it speaks the change, and that line
    // belongs to the change, not to what this test measures.
    w.Narration.setLang(language);
    await wait(25);
    const spoken = [];
    w.SpeechSynthesisUtterance = class {
        constructor(text) { this.text = text; this.lang = ''; this.volume = 1; this.rate = 1; this.pitch = 1; }
    };
    w.speechSynthesis = {
        speaking: false, paused: false, pending: false,
        speak(utterance) { spoken.push({ text: utterance.text, lang: utterance.lang }); setTimeout(() => utterance.onend?.(), 0); },
        cancel() {}, pause() {}, resume() {}, getVoices: () => []
    };
    w.fetch = async (url, options) => {
        const body = JSON.parse(options?.body || '{}');
        return { ok: true, json: async () => ({ text: body.target === 'te' ? TELUGU : TELUGU }) };
    };
    // jsdom hides the page; a hidden page is silent by design, so it is shown.
    Object.defineProperty(w.document, 'visibilityState', { get: () => 'visible', configurable: true });
    Object.defineProperty(w.document, 'hidden', { get: () => false, configurable: true });
    w.AudioManager.voiceEnabled = true;
    return { w, spoken };
}

test('Telugu chosen: the game speaks Telugu words with the Telugu voice', async t => {
    const { w, spoken } = await ready(t, 'te');
    await w.AudioManager.playVoice('The door is open.');
    await wait(30);
    assert.equal(spoken.length, 1, 'one line, not two');
    assert.equal(spoken[0].text, TELUGU);
    assert.equal(spoken[0].lang, 'te-IN');
});

test('English chosen: the same line is English, with the English voice, and nothing is asked of a translator', async t => {
    const { w, spoken } = await ready(t, 'en');
    let asked = 0;
    w.fetch = async () => { asked += 1; return { ok: true, json: async () => ({ text: TELUGU }) }; };
    await w.AudioManager.playVoice('Settings opened.');
    await wait(30);
    assert.equal(asked, 0);
    assert.equal(spoken.length, 1);
    assert.equal(spoken[0].text, 'Settings opened.');
    assert.equal(spoken[0].lang, 'en-US');
});
