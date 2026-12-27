/**
 * Synthetic per-character voices.
 *
 * The NPC speaks with a neural voice of its own (server-side TTS), not the
 * phone's TalkBack voice, and falls back to the device voice only when no
 * service is configured or the request fails.
 *
 * Telugu only: the server asks Coqui first (our own server), then Google
 * te-IN. No Gemini and no ElevenLabs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

const require = createRequire(import.meta.url);
const TTS_HANDLER = require('../api/tts.js');

const KEYS = ['COQUI_TTS_URL', 'COQUI_TTS_KEY', 'COQUI_SPEAKER', 'COQUI_VOICE_MAP', 'COQUI_LANGUAGE_MAP',
    'GOOGLE_TTS_API_KEY', 'GEMINI_API_KEY', 'ELEVENLABS_API_KEY', 'ELEVENLABS_VOICE_ID'];

let ipCounter = 0;
function nextIp() { ipCounter += 1; return `10.7.${Math.floor(ipCounter / 250)}.${ipCounter % 250}`; }

function ttsCall(body, headers = {}) {
    const res = {
        statusCode: 200, body: null, headers: {},
        setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
        end(chunk) { this.body = chunk; return chunk; }
    };
    return TTS_HANDLER({ method: 'POST', headers, socket: { remoteAddress: nextIp() }, body: JSON.stringify(body) }, res)
        .then(() => res);
}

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

const wavBytes = (n = 1200) => Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(n, 1)]);
const COQUI = 'http://coqui.test:5002';

/** A fetch stub that answers Coqui and Google differently, and records every call. */
function stubProviders(t, { coqui, google }) {
    const calls = [];
    global.fetch = async (url, options = {}) => {
        const href = String(url);
        calls.push({ url: href, options });
        if (href.startsWith(COQUI)) return coqui(href);
        if (href.includes('texttospeech.googleapis.com')) return google(href, options);
        throw new Error(`unexpected request: ${href}`);
    };
    return calls;
}
const coquiOk = () => ({
    ok: true, status: 200,
    headers: { get: () => 'audio/wav' },
    arrayBuffer: async () => wavBytes()
});
const googleOk = () => ({
    ok: true, status: 200,
    json: async () => ({ audioContent: Buffer.alloc(1200, 5).toString('base64') })
});

test('with no voice service the endpoint says so instead of pretending', async t => {
    withEnv(t, {});
    const res = await ttsCall({ text: 'Well met.', voice: 'Kore' });
    assert.equal(res.statusCode, 503);
    assert.equal(JSON.parse(res.body).error, 'tts-not-configured');
});

test('Coqui speaks first, in Telugu, and returns a playable WAV', async t => {
    withEnv(t, { COQUI_TTS_URL: COQUI, COQUI_LANGUAGE_MAP: '{"te":"te"}', GOOGLE_TTS_API_KEY: 'g-key' });
    const calls = stubProviders(t, { coqui: coquiOk, google: googleOk });
    const res = await ttsCall({ text: 'The road north is quiet.', voice: 'Puck' });
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['content-type'], 'audio/wav');
    assert.equal(res.headers['x-voice-provider'], 'coqui');
    assert.equal(res.body.subarray(0, 4).toString(), 'RIFF');
    const coquiCall = calls.find(c => c.url.startsWith(COQUI));
    assert.ok(coquiCall, 'Coqui was asked');
    assert.equal(new URL(coquiCall.url).searchParams.get('language_id'), 'te');
    assert.equal(calls.some(c => c.url.includes('texttospeech')), false, 'Google was not needed');
});

test('an unknown voice falls back to a real Telugu Google voice instead of failing', async t => {
    withEnv(t, { GOOGLE_TTS_API_KEY: 'g-key' });
    const calls = stubProviders(t, { coqui: coquiOk, google: googleOk });
    const res = await ttsCall({ text: 'Hello there.', voice: '<script>' });
    assert.equal(res.statusCode, 200);
    const sent = JSON.parse(calls.find(c => c.url.includes('texttospeech')).options.body);
    assert.equal(sent.voice.languageCode, 'te-IN');
    assert.match(sent.voice.name, /^te-IN-/, 'a Telugu voice was used');
});

test('if Coqui is down, Google te-IN answers', async t => {
    withEnv(t, { COQUI_TTS_URL: COQUI, GOOGLE_TTS_API_KEY: 'good' });
    const calls = stubProviders(t, {
        coqui: () => ({ ok: false, status: 500, headers: { get: () => '' }, arrayBuffer: async () => new ArrayBuffer(0) }),
        google: googleOk
    });
    const res = await ttsCall({ text: 'Snow is falling.', voice: 'Kore' });
    assert.equal(res.statusCode, 200);
    assert.equal(res.headers['content-type'], 'audio/mpeg');
    assert.equal(res.headers['x-voice-provider'], 'google');
    assert.equal(calls[0].url.startsWith(COQUI), true, 'Coqui was tried first');
});

test('Telugu is forced: a caller asking for English still gets the Telugu voice', async t => {
    withEnv(t, { COQUI_TTS_URL: COQUI, COQUI_LANGUAGE_MAP: '{"te":"te","en":"en"}', GOOGLE_TTS_API_KEY: 'g-key' });
    const calls = stubProviders(t, { coqui: coquiOk, google: googleOk });
    const res = await ttsCall({ text: 'Well met, adventurer.', voice: 'Kore', language: 'en-US' });
    assert.equal(res.statusCode, 200);
    assert.equal(new URL(calls[0].url).searchParams.get('language_id'), 'te');
});

test('no Gemini or ElevenLabs request is ever made', async t => {
    withEnv(t, { COQUI_TTS_URL: COQUI, GOOGLE_TTS_API_KEY: 'g-key', GEMINI_API_KEY: 'gem', ELEVENLABS_API_KEY: 'el' });
    const calls = stubProviders(t, {
        coqui: () => ({ ok: false, status: 503, headers: { get: () => '' }, arrayBuffer: async () => new ArrayBuffer(0) }),
        google: googleOk
    });
    await ttsCall({ text: 'The gate is open.', voice: 'Leda' });
    assert.ok(calls.length >= 2);
    for (const call of calls) {
        assert.doesNotMatch(call.url, /generativelanguage|elevenlabs|gemini/i);
    }
});

test('empty text is refused', async t => {
    withEnv(t, { GOOGLE_TTS_API_KEY: 'g-key' });
    const res = await ttsCall({ text: '   ', voice: 'Kore' });
    assert.equal(res.statusCode, 400);
});

/* ── Client side ─────────────────────────────────────────────────────────── */

async function ready(t) {
    const r = await createRuntime(); t.after(() => r.dom.window.close());
    await wait(0);
    return r.window;
}

test('every character is assigned one of the synthetic voices, stably', async t => {
    const w = await ready(t);
    const names = ['Tavern Keeper Greta', 'Merchant Aldric', 'Crier Bell', 'Captain Marcus',
        'Keeper Maren', 'Cooper Bram', 'Temple Priest', 'Royal Steward', 'Palace Chaplain'];
    const voices = names.map(name => w.CharacterVoices.neuralVoice(name));
    for (const voice of voices) assert.match(voice, /^[A-Z][a-z]+$/);
    assert.equal(new Set(voices).size >= 6, true, 'the cast does not all share one voice');
    assert.equal(w.CharacterVoices.neuralVoice('Crier Bell'), w.CharacterVoices.neuralVoice('Crier Bell'), 'stable per character');
});

test('an NPC speaks with neural audio when the service answers', async t => {
    const w = await ready(t);
    const played = [];
    w.CharacterVoices.neuralAvailable = true;
    w.CharacterVoices.neuralRetryAt = 0;
    w.fetch = async (url, options) => {
        const body = JSON.parse(options.body);
        assert.match(body.voice, /^[A-Z][a-z]+$/);
        return { ok: true, status: 200, blob: async () => new w.Blob([new Uint8Array(2000)]) };
    };
    const OriginalAudio = w.Audio;
    w.URL.createObjectURL = () => 'blob:test-voice';
    w.URL.revokeObjectURL = () => {};
    w.Audio = class {
        constructor(src) { this.src = src; played.push(src); }
        addEventListener() {}
        play() { setTimeout(() => this.onended?.(), 0); return Promise.resolve(); }
        pause() {}
    };
    const ok = await w.CharacterVoices.speak('Tavern Keeper Greta', 'Care for an ale, adventurer?');
    w.Audio = OriginalAudio;
    assert.equal(ok, true);
    assert.equal(w.CharacterVoices.lastEngine, 'neural');
    assert.equal(played.length, 1, 'the synthetic recording was played');
});

test('with no voice service the NPC still speaks, in the device voice', async t => {
    const w = await ready(t);
    w.CharacterVoices.neuralAvailable = true;
    w.CharacterVoices.neuralRetryAt = 0;
    w.fetch = async () => ({ ok: false, status: 503, blob: async () => null });
    const queued = [];
    w.AudioManager.enqueueAudioEvent = options => { queued.push(options); return Promise.resolve(true); };
    const ok = await w.CharacterVoices.speak('Merchant Aldric', 'Welcome to my shop, traveler!');
    assert.equal(ok, true);
    assert.equal(w.CharacterVoices.lastEngine, 'device');
    assert.equal(queued.length, 1);
    assert.equal(queued[0].character, true, 'still the character channel, not narration');
    assert.equal(queued[0].text, 'Welcome to my shop, traveler!', 'and the exact words on screen');
    assert.equal(w.CharacterVoices.neuralAvailable, false, 'a 503 is not retried on every line');
});

test('a failed neural request retries later instead of hammering the service', async t => {
    const w = await ready(t);
    w.CharacterVoices.neuralAvailable = true;
    w.CharacterVoices.neuralRetryAt = 0;
    let calls = 0;
    w.fetch = async () => { calls++; throw new Error('offline'); };
    w.AudioManager.enqueueAudioEvent = () => Promise.resolve(true);
    await w.CharacterVoices.speak('Crier Bell', 'Hear the news!');
    await w.CharacterVoices.speak('Crier Bell', 'One door each night.');
    assert.equal(calls, 1, 'the second line goes straight to the device voice');
    assert.ok(w.CharacterVoices.neuralRetryAt > Date.now());
});

test('long text is split into several short voice requests', async t => {
    const w = await ready(t);
    w.CharacterVoices.neuralAvailable = true;
    w.CharacterVoices.neuralRetryAt = 0;
    w.CharacterVoices.speechCache.clear();
    const bodies = [];
    w.fetch = async (url, options) => {
        bodies.push(JSON.parse(options.body).text);
        return { ok: true, status: 200, blob: async () => new w.Blob([new Uint8Array(2000)]) };
    };
    w.URL.createObjectURL = () => 'blob:test';
    w.URL.revokeObjectURL = () => {};
    w.Audio = class { constructor() {} addEventListener() {} play() { setTimeout(() => this.onended?.(), 0); return Promise.resolve(); } pause() {} };
    const long = 'The road north is quiet tonight. ' .repeat(20).trim();
    const ok = await w.CharacterVoices.speakNeural('Cooper Bram', long);
    assert.equal(ok, true);
    assert.ok(bodies.length >= 2, 'the story was read in several pieces');
    for (const part of bodies) assert.ok(part.length <= 450, 'each piece stays under the cap');
});

test('voice status reports the voice service truthfully', async t => {
    const w = await ready(t);
    const G = w.Game;
    G.state.player = { name: 'Tester', gold: 1, hp: 10, maxHp: 10, mp: 1, maxMp: 1, level: 1, inventory: [], spells: [] };
    G.state.location = 'kaliwasch';
    const said = [];
    G.emitGameEvent = (text) => { said.push(text); return Promise.resolve(true); };
    w.CharacterVoices.diagnose = async () => ({ reachable: true, configured: true, providers: [{ name: 'coqui' }] });
    w.AiNpc.lastCall = { provider: 'openrouter', ai: true, ms: 900, at: new Date() };
    await w.AiNpc.reportStatus(G);
    assert.match(said[0], /openrouter/);
    assert.match(said[0], /voice service is configured with coqui/i);

    w.CharacterVoices.diagnose = async () => ({ reachable: true, configured: false, providers: [] });
    await w.AiNpc.reportStatus(G);
    assert.match(said.at(-1), /no voice key is configured/i);
});

test('voice test speaks a sample line in the character voice', async t => {
    const w = await ready(t);
    const G = w.Game;
    G.state.player = { name: 'Tester', gold: 1, hp: 10, maxHp: 10, mp: 1, maxMp: 1, level: 1, inventory: [], spells: [] };
    G.state.location = 'kaliwasch';
    w.WorldData.npcs.kaliwasch = [{ name: 'Merchant Aldric', role: 'shopkeeper', dialog: [] }];
    const spoken = [];
    const original = w.CharacterVoices.speak;
    w.CharacterVoices.speak = (name, text) => { spoken.push({ name, text }); return Promise.resolve(true); };
    G.processCommand('voice test');
    w.CharacterVoices.speak = original;
    assert.equal(spoken.length, 1);
    assert.equal(spoken[0].name, 'Merchant Aldric');
    assert.match(spoken[0].text, /This is my voice/);
});

/* ── Diagnostics and resilience ──────────────────────────────────────────── */

function getCall() {
    const res = { statusCode: 200, body: null, headers: {}, setHeader(n, v) { this.headers[n.toLowerCase()] = v; }, end(b) { this.body = b; return b; } };
    return TTS_HANDLER({ method: 'GET', headers: {}, socket: { remoteAddress: nextIp() } }, res).then(() => res);
}

test('the endpoint can be checked in a browser without leaking any key', async t => {
    withEnv(t, {});
    const empty = await getCall();
    assert.equal(empty.statusCode, 200);
    assert.deepEqual(JSON.parse(empty.body), { configured: false, providers: [] });

    process.env.COQUI_TTS_URL = COQUI;
    process.env.GOOGLE_TTS_API_KEY = 'g-secret-key';
    const ready = await getCall();
    const body = JSON.parse(ready.body);
    assert.equal(body.configured, true);
    assert.deepEqual(body.providers.map(p => p.name), ['coqui', 'google']);
    assert.doesNotMatch(ready.body, /g-secret-key/, 'the key never appears');
});

test('a rejected Google key is reported as a key problem, not a silent failure', async t => {
    withEnv(t, { GOOGLE_TTS_API_KEY: 'bad-key' });
    global.fetch = async () => ({ ok: false, status: 401, json: async () => ({}) });
    const res = await ttsCall({ text: 'Hello.', voice: 'Kore' });
    assert.equal(res.statusCode, 502);
    assert.equal(JSON.parse(res.body).error, 'tts-auth-failed');
});

test('the same sentence is never paid for twice on the server', async t => {
    withEnv(t, { GOOGLE_TTS_API_KEY: 'g-key' });
    let calls = 0;
    global.fetch = async () => { calls += 1; return googleOk(); };
    const first = await ttsCall({ text: 'The market opens at dawn, friend.', voice: 'Leda' });
    const second = await ttsCall({ text: 'The market opens at dawn, friend.', voice: 'Leda' });
    assert.equal(calls, 1, 'the second sentence came from the server cache');
    assert.equal(second.headers['x-voice-cache'], 'hit');
    assert.equal(first.statusCode, 200);
});

test('the same sentence is fetched once and reused', async t => {
    const w = await ready(t);
    w.CharacterVoices.neuralAvailable = true;
    w.CharacterVoices.neuralRetryAt = 0;
    w.CharacterVoices.speechCache.clear();
    let calls = 0;
    w.fetch = async () => { calls += 1; return { ok: true, status: 200, json: async () => ({ configured: true, providers: [] }), blob: async () => new w.Blob([new Uint8Array(2000)]) }; };
    await w.CharacterVoices.cachedSpeech('Crier Bell', 'Hear the news of the night!');
    await w.CharacterVoices.cachedSpeech('Crier Bell', 'Hear the news of the night!');
    assert.equal(calls, 1, 'the second request came from the cache');
});


test('a used-up quota pauses voices and comes back later, without going silent', async t => {
    const w = await ready(t);
    w.CharacterVoices.neuralAvailable = true;
    w.CharacterVoices.neuralRetryAt = 0;
    w.CharacterVoices.speechCache.clear();
    w.fetch = async () => ({ ok: false, status: 502, json: async () => ({ error: 'tts-quota' }) });
    const before = Date.now();
    const blob = await w.CharacterVoices.fetchSpeech('Leda', 'A line nobody has said before.');
    assert.equal(blob, null);
    assert.equal(w.CharacterVoices.neuralAvailable, true, 'quota is temporary, not a broken key');
    assert.ok(w.CharacterVoices.neuralRetryAt - before >= 29 * 60000, 'it waits about half an hour');
    assert.equal(w.CharacterVoices.lastError, 'tts-quota');
});

test('a rejected key stops the retries for the whole session', async t => {
    const w = await ready(t);
    w.CharacterVoices.neuralAvailable = true;
    w.CharacterVoices.neuralRetryAt = 0;
    w.fetch = async () => ({ ok: false, status: 502, json: async () => ({ error: 'tts-auth-failed' }) });
    assert.equal(await w.CharacterVoices.fetchSpeech('Leda', 'Anything at all.'), null);
    assert.equal(w.CharacterVoices.neuralAvailable, false);
});

test('a sentence heard once is kept on disk, even after a reload', async t => {
    const w = await ready(t);
    w.CharacterVoices.speechCache.clear();
    w.CharacterVoices.neuralAvailable = true;
    w.CharacterVoices.neuralRetryAt = 0;
    let calls = 0;
    w.fetch = async () => { calls += 1; return { ok: true, json: async () => ({}), blob: async () => new w.Blob([new Uint8Array(2000)]) }; };
    const disk = new Map();
    w.Response = class { constructor(blob) { this.blobData = blob; } };
    w.caches = { open: async () => ({ match: async url => disk.get(url), put: async (url, response) => { disk.set(url, { blob: async () => response.blobData }); } }) };
    const line = 'Mind the ice on the north road tonight.';
    await w.CharacterVoices.cachedSpeech('Leda', line);
    assert.equal(disk.size, 1, 'the audio was written to the browser cache');
    w.CharacterVoices.speechCache.clear();   // simulate a fresh page load
    const again = await w.CharacterVoices.cachedSpeech('Leda', line);
    assert.equal(calls, 1, 'the reloaded page reused the stored audio');
    assert.ok(again.size > 0);
});
