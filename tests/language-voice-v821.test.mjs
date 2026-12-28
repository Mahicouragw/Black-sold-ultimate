/**
 * 8.21.2 — the game's language setting reaches the voice service.
 *
 * Telugu players hear a Telugu voice, English players an English one, and a
 * rejected Google key is reported as a key problem instead of a silent failure.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const TTS_HANDLER = require('../api/tts.js');

const KEYS = ['COQUI_TTS_URL', 'COQUI_TTS_KEY', 'COQUI_SPEAKER', 'COQUI_VOICE_MAP', 'COQUI_LANGUAGE_MAP',
    'GOOGLE_TTS_API_KEY', 'GEMINI_API_KEY', 'ELEVENLABS_API_KEY', 'ELEVENLABS_VOICE_ID'];
let ipCounter = 0;
const nextIp = () => { ipCounter += 1; return `10.8.${Math.floor(ipCounter / 250)}.${ipCounter % 250}`; };

function withEnv(t, values) {
    const saved = Object.fromEntries(KEYS.map(key => [key, process.env[key]]));
    const savedFetch = global.fetch;
    for (const key of KEYS) delete process.env[key];
    Object.assign(process.env, values);
    t.after(() => {
        for (const key of KEYS) {
            if (saved[key] === undefined) delete process.env[key]; else process.env[key] = saved[key];
        }
        global.fetch = savedFetch;
    });
}

function post(body) {
    const res = {
        statusCode: 200, body: null, headers: {},
        setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
        end(chunk) { this.body = chunk; return chunk; }
    };
    return TTS_HANDLER({ method: 'POST', headers: {}, socket: { remoteAddress: nextIp() }, body: JSON.stringify(body) }, res)
        .then(() => res);
}

const googleOk = () => ({ ok: true, status: 200, json: async () => ({ audioContent: Buffer.alloc(800, 4).toString('base64') }) });

test('a Telugu line is spoken with a Telugu Google voice', async t => {
    withEnv(t, { GOOGLE_TTS_API_KEY: 'g-key' });
    let sent = null;
    global.fetch = async (url, options) => { sent = JSON.parse(options.body); return googleOk(); };
    const res = await post({ text: 'నమస్కారం, ప్రయాణికుడా.', voice: 'Kore', language: 'te' });
    assert.equal(res.statusCode, 200);
    assert.equal(sent.voice.languageCode, 'te-IN');
    assert.match(sent.voice.name, /^te-IN-Standard-[A-D]$/);
});

test('an English line is spoken with an English voice, never Telugu', async t => {
    withEnv(t, { GOOGLE_TTS_API_KEY: 'g-key' });
    let sent = null;
    global.fetch = async (url, options) => { sent = JSON.parse(options.body); return googleOk(); };
    const res = await post({ text: 'Well met, traveller.', voice: 'Kore', language: 'en' });
    assert.equal(res.statusCode, 200);
    assert.equal(sent.voice.languageCode, 'en-IN');
    assert.match(sent.voice.name, /^en-IN-/);
});

test('a region tag such as te-IN is read as Telugu', async t => {
    withEnv(t, { GOOGLE_TTS_API_KEY: 'g-key' });
    let sent = null;
    global.fetch = async (url, options) => { sent = JSON.parse(options.body); return googleOk(); };
    await post({ text: 'Good morning, friend.', voice: 'Leda', language: 'te-IN' });
    assert.equal(sent.voice.languageCode, 'te-IN');
});

test('a rejected Google key is reported as a key problem, not a silent failure', async t => {
    withEnv(t, { GOOGLE_TTS_API_KEY: 'bad-key' });
    let url = '';
    global.fetch = async u => { url = String(u); return { ok: false, status: 401, json: async () => ({}) }; };
    const res = await post({ text: 'Hello there.', voice: 'Kore', language: 'en' });
    assert.equal(res.statusCode, 502);
    assert.equal(JSON.parse(res.body).error, 'tts-auth-failed');
    assert.doesNotMatch(url, /bad-key/, 'the key is not in the URL');
});
