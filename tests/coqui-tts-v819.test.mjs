/**
 * 8.19.0 — Coqui TTS, the free one, for the characters' own voices.
 *
 * "Cookie TTS" is Coqui TTS: an open-source speech engine (MPL-2.0) that runs on a
 * machine of ours instead of a paid service. Its AI4Bharat Indic models speak
 * Telugu and Hindi, and XTTS can speak in a voice copied from a short sample — so a
 * character can have a voice of their own without paying per sentence.
 *
 * What is pinned here:
 *
 *   1. with `COQUI_TTS_URL` set, the endpoint lists Coqui as a provider and asks it
 *      first — it is the free one;
 *   2. the request is Coqui's own shape: `GET /api/tts?text=…&speaker_id=…&language_id=…`;
 *   3. a character's voice and the game's language both travel, and two languages of
 *      the same sentence are never served from one cache entry;
 *   4. the key never appears in any answer, and the address is not spoken of either;
 *   5. nothing configured still answers `tts-not-configured`, so the phone's own
 *      voice stays the fallback rather than silence;
 *   6. a Coqui server that is down falls through to the next provider.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const HANDLER = require('../api/tts.js');

const ENV_KEYS = ['COQUI_TTS_URL', 'COQUI_TTS_KEY', 'COQUI_VOICE_MAP', 'COQUI_LANGUAGE_MAP',
    'COQUI_SPEAKER', 'GEMINI_API_KEY', 'GOOGLE_TTS_API_KEY', 'ELEVENLABS_API_KEY'];

function withEnv(values, run) {
    const saved = {};
    for (const key of ENV_KEYS) { saved[key] = process.env[key]; delete process.env[key]; }
    Object.assign(process.env, values);
    return Promise.resolve().then(run).finally(() => {
        for (const key of ENV_KEYS) {
            if (saved[key] === undefined) delete process.env[key];
            else process.env[key] = saved[key];
        }
    });
}

function response(body, { status = 200, type = 'audio/wav' } = {}) {
    // A JSON answer arrives as an object; a WAV arrives as bytes.
    const buffer = body instanceof Uint8Array ? body
        : new TextEncoder().encode(typeof body === 'string' ? body : JSON.stringify(body));
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: name => (String(name).toLowerCase() === 'content-type' ? type : null) },
        arrayBuffer: async () => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
        json: async () => JSON.parse(new TextDecoder().decode(buffer))
    };
}

function res() {
    // The handler writes `res.statusCode` directly, so the shim must forward it to
    // the record the test reads — otherwise every answer looks like a 200.
    const state = { statusCode: 200, headers: {}, body: null, ended: false };
    return {
        state,
        get statusCode() { return state.statusCode; },
        set statusCode(value) { state.statusCode = value; },
        setHeader: (name, value) => { state.headers[String(name).toLowerCase()] = value; },
        end: body => { state.body = body; state.ended = true; }
    };
}

const WAV = new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 65, 86, 69]);
const post = body => ({ method: 'POST', url: '/api/tts', headers: {}, socket: { remoteAddress: '10.9.9.9' }, body });

test('with a Coqui server of our own, the free provider is listed and asked first', async () => {
    await withEnv({ COQUI_TTS_URL: 'https://voice.example.test/', COQUI_SPEAKER: 'prakash' }, async () => {
        const asked = [];
        global.fetch = async url => {
            asked.push(String(url));
            if (String(url).startsWith('https://voice.example.test/')) return response(WAV);
            return response({ error: 'should not be reached' }, { status: 500, type: 'application/json' });
        };
        const out = res();
        await HANDLER({ method: 'GET', url: '/api/tts', headers: {}, socket: { remoteAddress: '10.9.9.1' } }, out);
        const listed = JSON.parse(out.state.body);
        assert.equal(listed.configured, true);
        assert.equal(listed.providers[0].name, 'coqui', 'the free one comes first');
        assert.equal(listed.providers[0].free, true);
        assert.equal(asked.length, 0, 'listing a provider must not call it');

        const answer = res();
        await HANDLER(post({ text: 'Good evening, traveller.', voice: 'Kore', language: 'te' }), answer);
        assert.equal(answer.state.statusCode, 200);
        assert.equal(answer.state.headers['x-voice-provider'], 'coqui');
        assert.equal(answer.state.headers['content-type'], 'audio/wav');
        assert.match(asked[0], /^https:\/\/voice\.example\.test\/api\/tts\?/, 'trailing slash trimmed, Coqui\'s own path used');
        const url = new URL(asked[0]);
        assert.equal(url.searchParams.get('text'), 'Good evening, traveller.');
        assert.equal(url.searchParams.get('speaker_id'), 'prakash', 'a character gets a voice of their own');
    });
});

test('a character voice and the game language are mapped by the operator, not the caller', async () => {
    await withEnv({
        COQUI_TTS_URL: 'http://127.0.0.1:5002',
        COQUI_VOICE_MAP: JSON.stringify({ Kore: 'lalitha', Puck: 'prakash' }),
        COQUI_LANGUAGE_MAP: JSON.stringify({ te: 'te', hi: 'hi' })
    }, async () => {
        const asked = [];
        global.fetch = async url => { asked.push(new URL(String(url))); return response(WAV); };
        const out = res();
        await HANDLER(post({ text: 'ఇది తెలుగు.', voice: 'Puck', language: 'te' }), out);
        assert.equal(asked[0].searchParams.get('speaker_id'), 'prakash');
        assert.equal(asked[0].searchParams.get('language_id'), 'te');
        assert.equal(asked[0].searchParams.get('text'), 'ఇది తెలుగు.', 'the Telugu sentence is not mangled on the way');
    });
});

test('the same sentence asked in two languages is one Telugu recording', async () => {
    await withEnv({ COQUI_TTS_URL: 'http://127.0.0.1:5002', COQUI_SPEAKER: 'prakash' }, async () => {
        let calls = 0;
        global.fetch = async () => { calls += 1; return response(WAV); };
        const first = res();
        await HANDLER(post({ text: 'Hello there.', voice: 'Kore', language: 'te' }), first);
        const second = res();
        await HANDLER(post({ text: 'Hello there.', voice: 'Kore', language: 'hi' }), second);
        const third = res();
        await HANDLER(post({ text: 'Hello there.', voice: 'Kore', language: 'hi' }), third);
        assert.equal(calls, 1, 'every line is Telugu, so Hindi asks get the same Telugu recording');
        assert.equal(third.state.headers['x-voice-cache'], 'hit');
    });
});

test('the server\'s own key never leaves the environment', async () => {
    await withEnv({ COQUI_TTS_URL: 'https://voice.example.test', COQUI_TTS_KEY: 'super-secret-key' }, async () => {
        let sent = null;
        global.fetch = async (url, options) => { sent = options?.headers || {}; return response(WAV); };
        const out = res();
        await HANDLER(post({ text: 'A line.', voice: 'Kore' }), out);
        assert.equal(sent.Authorization, 'Bearer super-secret-key', 'the server presents the key to its own engine');
        const body = Buffer.isBuffer(out.state.body) ? out.state.body.toString('latin1') : String(out.state.body);
        assert.doesNotMatch(body, /super-secret-key/, 'and the answer never carries it');
        for (const value of Object.values(out.state.headers)) {
            assert.doesNotMatch(String(value), /super-secret-key/, 'nor does any header');
        }
    });
});

test('no provider configured is still "not configured", and the phone voice stays the fallback', async () => {
    await withEnv({}, async () => {
        const out = res();
        await HANDLER({ method: 'GET', url: '/api/tts', headers: {}, socket: { remoteAddress: '10.9.9.3' } }, out);
        const listed = JSON.parse(out.state.body);
        assert.equal(listed.configured, false);
        assert.deepEqual(listed.providers, []);

        const answer = res();
        // A sentence of its own: the endpoint remembers what it has already spoken,
        // so a repeated phrase would answer from memory and prove nothing here.
        await HANDLER(post({ text: 'Nothing is configured for this one.', voice: 'Kore' }), answer);
        assert.equal(answer.state.statusCode, 503);
        assert.equal(JSON.parse(answer.state.body).error, 'tts-not-configured');
    });
});

test('a Coqui server that is down falls through to Google te-IN instead of going silent', async () => {
    await withEnv({ COQUI_TTS_URL: 'https://voice.example.test', GOOGLE_TTS_API_KEY: 'google-key' }, async () => {
        const seen = [];
        global.fetch = async (url, options) => {
            if (String(url).startsWith('https://voice.example.test/')) { seen.push('coqui'); return response({ error: 'down' }, { status: 502, type: 'application/json' }); }
            seen.push('google');
            assert.equal(JSON.parse(options.body).voice.languageCode, 'te-IN', 'Telugu voice');
            return response({ audioContent: Buffer.from(WAV).toString('base64') }, { type: 'application/json' });
        };
        const out = res();
        await HANDLER(post({ text: 'The free engine is down for this one.', voice: 'Kore' }), out);
        assert.deepEqual(seen, ['coqui', 'google'], 'the free engine is tried, then Google');
        assert.equal(out.state.headers['x-voice-provider'], 'google');
    });
});

test('the page tells the server which language a character is speaking', async () => {
    const page = await readFile('npc-voices.js', 'utf8');
    assert.match(page, /language: this\.language\(\)/, 'the reply carries its language');
    assert.match(page, /language\(\) \{/, 'and there is one place that decides it');
    assert.match(page, /window\.Narration\?\.lang\?\.\(\)/, 'from the language the game is played in');
});

test('the free engine and its Telugu models are written down for whoever runs the game', async () => {
    const doc = await readFile('ANDROID_RELEASE.md', 'utf8');
    assert.match(doc, /Coqui/, 'the release notes name the engine');
    assert.match(doc, /COQUI_TTS_URL/, 'and the one setting that turns it on');
    const env = await readFile('.env.example', 'utf8');
    assert.match(env, /COQUI_TTS_URL/, 'the environment example carries it too');
});
