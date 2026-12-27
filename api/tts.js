/**
 * Synthetic character voices — serverless TTS endpoint.
 *
 * Every NPC has a voice of its own. The browser sends the exact words the
 * player can read plus the character's voice, and this endpoint returns spoken
 * audio from a neural voice service. The provider key stays on the server; it
 * is never sent to the browser and never appears in a response.
 *
 * PROVIDERS (the first configured one wins). Telugu only: the game speaks
 * Telugu, so only the Telugu-capable services are used, and every line is sent
 * as Telugu whatever the caller asks for:
 *   COQUI_TTS_URL        -> Coqui TTS, run by us (free, open source; the
 *                           AI4Bharat Indic Telugu model)
 *   GOOGLE_TTS_API_KEY   -> Google Cloud Text-to-Speech, te-IN voices
 *
 * With no key configured it answers 503 tts-not-configured, and the game falls
 * back to the device voice it already has — nothing goes silent.
 */

const RATE = new Map();
// Audio already spoken for one voice and one sentence: free quota is small, so
// a repeated line (a greeting, a direction) must never be paid for twice.
const SPOKEN = new Map();
const SPOKEN_MAX = 48;
const RATE_LIMIT = 30;          // requests per minute per IP
const MAX_TEXT = 500;

const CLOUD_VOICES = {
    Kore: 'te-IN-Standard-A',
    Puck: 'te-IN-Standard-B',
    Charon: 'te-IN-Standard-C',
    Fenrir: 'te-IN-Standard-D',
    Aoede: 'te-IN-Standard-A',
    Leda: 'te-IN-Standard-B',
    Orus: 'te-IN-Standard-C',
    Zephyr: 'te-IN-Standard-D',
    Callirrhoe: 'te-IN-Standard-A',
    Autonoe: 'te-IN-Standard-B',
    Enceladus: 'te-IN-Standard-C',
    Iapetus: 'te-IN-Standard-D',
    Umbriel: 'te-IN-Standard-A',
    Algieba: 'te-IN-Standard-B',
    Despina: 'te-IN-Standard-C',
    Erinome: 'te-IN-Standard-D',
    Algenib: 'te-IN-Standard-A',
    Rasalgethi: 'te-IN-Standard-B',
    Laomedeia: 'te-IN-Standard-C',
    Achernar: 'te-IN-Standard-D',
    Alnilam: 'te-IN-Standard-A',
    Schedar: 'te-IN-Standard-B',
    Gacrux: 'te-IN-Standard-C'
};

const reasonFor = failure => failure?.status === 429 ? 'tts-quota'
    : [401, 403].includes(failure?.status) ? 'tts-auth-failed'
    : 'tts-unavailable';

const pickCloudVoice = voice => CLOUD_VOICES[voice] || 'te-IN-Standard-A';

/**
 * 8.19.0 — Coqui TTS ("cookie TTS"), the free one.
 *
 * Coqui TTS is an open-source speech engine (MPL-2.0) that runs on a machine of
 * our own instead of a paid service: its AI4Bharat Indic models speak Telugu and
 * Hindi, and XTTS can speak in a voice copied from a short sample. The game asks
 * this endpoint, this endpoint asks the Coqui server, and the phone hears a
 * character's own voice.
 *
 * The Coqui server is started by whoever runs the game (one command, in
 * `ANDROID_RELEASE.md`), and this file never assumes more than its standard
 * `GET /api/tts?text=…&speaker_id=…&language_id=…` shape.
 *
 * Nothing secret is ever returned: the address of the server is not a secret, but
 * the key, if one is set, never leaves the environment.
 */
const COQUI_TIMEOUT = Number(process.env.COQUI_TTS_TIMEOUT_MS) || 25000;

function coquiBase() {
    return String(process.env.COQUI_TTS_URL || '').trim().replace(/\/+$/, '');
}

function coquiVoiceMap() {
    try {
        const map = JSON.parse(process.env.COQUI_VOICE_MAP || '{}');
        return map && typeof map === 'object' ? map : {};
    } catch { return {}; }
}

function coquiLanguageMap() {
    try {
        const map = JSON.parse(process.env.COQUI_LANGUAGE_MAP || '{}');
        return map && typeof map === 'object' ? map : {};
    } catch { return {}; }
}

/** Coqui's own server takes the text and a speaker in the query string. */
async function coquiSpeech(text, voice, language = '') {
    const base = coquiBase();
    if (!base) throw new Error('coqui not configured');
    const speaker = coquiVoiceMap()[voice] || process.env.COQUI_SPEAKER || '';
    const lang = coquiLanguageMap()[language] || coquiLanguageMap()[String(language).slice(0, 2)] || '';
    const url = new URL(`${base}/api/tts`);
    url.searchParams.set('text', text);
    if (speaker) url.searchParams.set('speaker_id', speaker);
    if (lang) url.searchParams.set('language_id', lang);
    const headers = {};
    if (process.env.COQUI_TTS_KEY) headers.Authorization = `Bearer ${process.env.COQUI_TTS_KEY}`;
    const response = await fetch(url.toString(), { headers, signal: AbortSignal.timeout(COQUI_TIMEOUT) });
    if (!response.ok) {
        const failure = new Error(`coqui ${response.status}`);
        failure.status = response.status;
        throw failure;
    }
    const audio = Buffer.from(await response.arrayBuffer());
    if (!audio.length) throw new Error('coqui empty');
    const type = String(response.headers?.get?.('content-type') || 'audio/wav').split(';')[0].trim();
    return { audio, type: /^audio\//.test(type) ? type : 'audio/wav', model: speaker || 'coqui' };
}

function rateFor(ip, now) {
    for (const [key, times] of RATE) if (!times.length || now - times.at(-1) >= 60000) RATE.delete(key);
    const bucket = (RATE.get(ip) || []).filter(t => now - t < 60000);
    bucket.push(now);
    RATE.set(ip, bucket);
    return bucket.length <= RATE_LIMIT;
}

/** Google Cloud Text-to-Speech, Telugu (te-IN) only. */
async function cloudSpeech(text, voice) {
    const response = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': process.env.GOOGLE_TTS_API_KEY },
        body: JSON.stringify({
            input: { text },
            voice: { languageCode: 'te-IN', name: pickCloudVoice(voice) },
            audioConfig: { audioEncoding: 'MP3', speakingRate: 1, pitch: 0 }
        }),
        signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) {
        const failure = new Error(`cloud tts ${response.status}`);
        failure.status = response.status;
        throw failure;
    }
    const data = await response.json();
    if (!data.audioContent) throw new Error('cloud tts empty');
    return { audio: Buffer.from(data.audioContent, 'base64'), type: 'audio/mpeg' };
}

module.exports = async function handler(req, res) {
    const origin = req.headers?.origin;
    if (origin === 'https://mahicouragw.github.io' || origin === 'https://black-sold-ultimate.vercel.app') {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        if (req.method === 'OPTIONS') {
            res.setHeader('Access-Control-Allow-Methods', 'POST');
            res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
            res.statusCode = 204;
            return res.end();
        }
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    // A browser can open /api/tts directly to see whether a voice service is
    // configured. No key, secret or account detail is ever returned.
    if (req.method === 'GET') {
        const listed = [];
        if (coquiBase()) listed.push({ name: 'coqui', free: true, model: process.env.COQUI_SPEAKER || 'default' });
        if (process.env.GOOGLE_TTS_API_KEY) listed.push({ name: 'google' });
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');

        // ?probe=1 speaks two words and reports only whether the key works, so a
        // deployment can be checked end to end without exposing audio or secrets.
        const wantsProbe = new URL(req.url || '/', 'http://localhost').searchParams.get('probe');
        if (!wantsProbe) return res.end(JSON.stringify({ configured: listed.length > 0, providers: listed }));

        const ip = (req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0];
        if (!rateFor(ip, Date.now())) {
            res.statusCode = 429;
            return res.end(JSON.stringify({ configured: listed.length > 0, ok: false, error: 'rate limited' }));
        }
        const calls = [];
        if (coquiBase()) calls.push(['coqui', (text, voice) => coquiSpeech(text, voice, '')]);
        if (process.env.GOOGLE_TTS_API_KEY) calls.push(['google', cloudSpeech]);
        let failure = null;
        for (const [name, call] of calls) {
            try {
                const { audio, model } = await call('నమస్కారం.', 'Kore');
                return res.end(JSON.stringify({
                    configured: true, ok: true, provider: name, model: model || null, bytes: audio.length, providers: listed
                }));
            } catch (error) {
                console.warn(`TTS probe ${name} failed: ${error.message}`);
                failure = { provider: name, status: error.status || 0 };
            }
        }
        return res.end(JSON.stringify({
            configured: calls.length > 0, ok: false,
            error: calls.length ? reasonFor(failure) : 'tts-not-configured',
            provider: failure?.provider || null, providers: listed
        }));
    }
    if (req.method !== 'POST') {
        res.statusCode = 405;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.end(JSON.stringify({ error: 'POST required' }));
    }

    const body = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : (req.body || {});
    const text = String(body.text || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
    const voice = String(body.voice || '').replace(/[^A-Za-z]/g, '').slice(0, 30);
    // 8.19.0 — which language the line is in. Coqui's Indic models are one
    // language each, and the mapping is the operator's, not the caller's, so an
    // unknown value simply means "the server's own language".
    // 8.21.1 — Telugu only. Whatever a caller asks for, the line is spoken in Telugu.
    const language = 'te';
    if (!text) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.end(JSON.stringify({ error: 'text required' }));
    }

    const ip = (req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0];
    if (!rateFor(ip, Date.now())) {
        res.statusCode = 429;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.end(JSON.stringify({ error: 'rate limited' }));
    }

    const providers = [];
    // The free one goes first: a server we run costs nothing per sentence.
    if (coquiBase()) providers.push(['coqui', (line, name) => coquiSpeech(line, name, language)]);
    if (process.env.GOOGLE_TTS_API_KEY) providers.push(['google', cloudSpeech]);

    if (!providers.length) {
        res.statusCode = 503;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.end(JSON.stringify({ error: 'tts-not-configured' }));
    }

    const memoKey = `${voice || 'default'}|${language || 'any'}|${text}`;
    const memo = SPOKEN.get(memoKey);
    if (memo) {
        res.statusCode = 200;
        res.setHeader('Content-Type', memo.type);
        res.setHeader('X-Voice-Provider', memo.provider);
        res.setHeader('X-Voice-Name', voice || 'default');
        if (memo.model) res.setHeader('X-Voice-Model', memo.model);
        res.setHeader('X-Voice-Cache', 'hit');
        return res.end(memo.audio);
    }

    let failure = null;
    for (const [name, call] of providers) {
        try {
            const { audio, type, model } = await call(text, voice);
            SPOKEN.set(memoKey, { audio, type, model, provider: name });
            if (SPOKEN.size > SPOKEN_MAX) SPOKEN.delete(SPOKEN.keys().next().value);
            res.statusCode = 200;
            res.setHeader('Content-Type', type);
            res.setHeader('X-Voice-Provider', name);
            res.setHeader('X-Voice-Name', voice || 'default');
            if (model) res.setHeader('X-Voice-Model', model);
            return res.end(audio);
        } catch (error) {
            console.warn(`TTS provider ${name} unavailable: ${error.message}`);
            failure = { provider: name, status: error.status || 0, message: error.message };
        }
    }

    res.statusCode = 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (failure?.status === 429) res.setHeader('Retry-After', '1800');
    return res.end(JSON.stringify({ error: reasonFor(failure), provider: failure?.provider || null }));
};
