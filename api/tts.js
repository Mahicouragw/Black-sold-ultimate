/**
 * Synthetic character voices — serverless TTS endpoint.
 *
 * Every NPC has a voice of its own. The browser sends the exact words the
 * player can read plus the character's voice, and this endpoint returns spoken
 * audio from a neural voice service. The provider key stays on the server; it
 * is never sent to the browser and never appears in a response.
 *
 * PROVIDERS (the first configured one wins):
 *   COQUI_TTS_URL        -> Coqui TTS, run by us (free, open source; the
 *                           AI4Bharat Indic models speak Telugu and Hindi)
 *   GEMINI_API_KEY       -> Gemini TTS (prebuilt voices: Kore, Puck, Charon…)
 *   GOOGLE_TTS_API_KEY   -> Google Cloud Text-to-Speech (Neural2/Studio)
 *   ELEVENLABS_API_KEY   -> ElevenLabs (ELEVENLABS_VOICE_ID default voice,
 *                           optional ELEVENLABS_VOICE_MAP JSON {name: voiceId})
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

/** Gemini prebuilt voices used by the game. */
const GEMINI_VOICES = [
    'Kore', 'Puck', 'Charon', 'Fenrir', 'Aoede', 'Leda', 'Orus', 'Zephyr',
    'Callirrhoe', 'Autonoe', 'Enceladus', 'Iapetus', 'Umbriel', 'Algieba',
    'Despina', 'Erinome', 'Algenib', 'Rasalgethi', 'Laomedeia', 'Achernar',
    'Alnilam', 'Schedar', 'Gacrux', 'Pulcherrima', 'Achird', 'Zubenelgenubi',
    'Vindemiatrix', 'Sadachbia', 'Sadaltager', 'Sulafat'
];

/** Google Cloud TTS voices: our palette name -> a real Cloud voice name. */
const CLOUD_VOICES = {
    Kore: 'en-IN-Neural2-A', Puck: 'en-IN-Neural2-B', Charon: 'en-IN-Neural2-C',
    Fenrir: 'en-IN-Wavenet-D', Aoede: 'en-IN-Wavenet-A', Leda: 'en-GB-Neural2-A',
    Orus: 'en-GB-Neural2-B', Zephyr: 'en-GB-Neural2-C', Callirrhoe: 'en-US-Neural2-D',
    Autonoe: 'en-US-Neural2-F', Enceladus: 'en-US-Neural2-J', Iapetus: 'en-AU-Neural2-A',
    Umbriel: 'en-AU-Neural2-B', Algieba: 'en-GB-Wavenet-D', Despina: 'en-US-Wavenet-H',
    Erinome: 'en-US-Wavenet-K', Algenib: 'en-GB-Wavenet-F', Rasalgethi: 'en-IN-Wavenet-B',
    Laomedeia: 'en-IN-Wavenet-C', Achernar: 'en-US-Studio-M', Alnilam: 'en-US-Studio-O',
    Schedar: 'en-GB-Studio-B', Gacrux: 'en-GB-Studio-C'
};

const reasonFor = failure => failure?.status === 429 ? 'tts-quota'
    : [401, 403].includes(failure?.status) ? 'tts-auth-failed'
    : 'tts-unavailable';

const pickGeminiVoice = voice => GEMINI_VOICES.includes(voice) ? voice : 'Kore';
const pickCloudVoice = voice => CLOUD_VOICES[voice] || 'en-IN-Neural2-A';

/** BCP-47 tag Google expects for each game language. Unknown means English. */
const CLOUD_LANGUAGE = { en: 'en-IN', te: 'te-IN', hi: 'hi-IN' };

/**
 * Google's voice for a game language. Telugu and Hindi have Standard voices
 * (A-D); the letter follows the character's English voice, so a character keeps
 * the same letter in every language.
 */
function cloudVoiceFor(voice, language) {
    const english = pickCloudVoice(voice);
    if (language === 'te' || language === 'hi') {
        return `${CLOUD_LANGUAGE[language]}-Standard-${english.slice(-1)}`;
    }
    return english;
}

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

function elevenVoiceMap() {
    try {
        const map = JSON.parse(process.env.ELEVENLABS_VOICE_MAP || '{}');
        return map && typeof map === 'object' ? map : {};
    } catch { return {}; }
}

/** Wrap 16-bit mono PCM in a WAV container the browser can play. */
function pcmToWav(pcm, sampleRate = 24000) {
    const header = Buffer.alloc(44);
    header.write('RIFF', 0);
    header.writeUInt32LE(36 + pcm.length, 4);
    header.write('WAVE', 8);
    header.write('fmt ', 12);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20);
    header.writeUInt16LE(1, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(sampleRate * 2, 28);
    header.writeUInt16LE(2, 32);
    header.writeUInt16LE(16, 34);
    header.write('data', 36);
    header.writeUInt32LE(pcm.length, 40);
    return Buffer.concat([header, pcm]);
}

function rateFor(ip, now) {
    for (const [key, times] of RATE) if (!times.length || now - times.at(-1) >= 60000) RATE.delete(key);
    const bucket = (RATE.get(ip) || []).filter(t => now - t < 60000);
    bucket.push(now);
    RATE.set(ip, bucket);
    return bucket.length <= RATE_LIMIT;
}

/**
 * Gemini TTS model names move on, so try the configured one first and then the
 * other speech models. A retired model id must not silence the whole cast.
 */
const GEMINI_TTS_MODELS = [
    process.env.GEMINI_TTS_MODEL,
    'gemini-2.5-flash-preview-tts',
    'gemini-2.5-pro-preview-tts',
    'gemini-2.0-flash-preview-tts'
].filter(Boolean);

async function geminiSpeech(text, voice) {
    let lastError = null;
    for (const model of [...new Set(GEMINI_TTS_MODELS)]) {
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=` +
            encodeURIComponent(process.env.GEMINI_API_KEY), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text }] }],
                generationConfig: {
                    responseModalities: ['AUDIO'],
                    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: pickGeminiVoice(voice) } } }
                }
            }),
            signal: AbortSignal.timeout(20000)
        });
        if (!response.ok) {
            const status = response.status;
            lastError = Object.assign(new Error(`gemini tts ${status}`), { status });
            // A bad or unpaid key will fail the same way on every model.
            if (status === 401 || status === 403 || status === 429) throw lastError;
            continue;
        }
        const data = await response.json();
        const inline = data.candidates?.[0]?.content?.parts?.find(part => part.inlineData)?.inlineData;
        if (!inline?.data) {
            lastError = new Error('gemini tts empty');
            continue;
        }
        const bytes = Buffer.from(inline.data, 'base64');
        const mime = inline.mimeType || '';
        if (mime.startsWith('audio/wav') || mime.startsWith('audio/mpeg')) {
            return { audio: bytes, type: mime.split(';')[0], model };
        }
        const rate = Number(mime.match(/rate=(\d+)/)?.[1] || 24000);
        return { audio: pcmToWav(bytes, rate), type: 'audio/wav', model };
    }
    throw lastError || new Error('gemini tts unavailable');
}

async function cloudSpeech(text, voice, language = 'en') {
    const languageCode = CLOUD_LANGUAGE[language] || CLOUD_LANGUAGE.en;
    // The key travels in a header, never in the URL, so it cannot reach a log.
    const response = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': process.env.GOOGLE_TTS_API_KEY },
        body: JSON.stringify({
            input: { text },
            voice: { languageCode, name: cloudVoiceFor(voice, language) },
            audioConfig: { audioEncoding: 'MP3', speakingRate: 1, pitch: 0 }
        }),
        signal: AbortSignal.timeout(20000)
    });
    if (!response.ok) {
        // The status is kept, so a rejected key is reported as a key problem.
        const failure = new Error(`cloud tts ${response.status}`);
        failure.status = response.status;
        throw failure;
    }
    const data = await response.json();
    if (!data.audioContent) throw new Error('cloud tts empty');
    return { audio: Buffer.from(data.audioContent, 'base64'), type: 'audio/mpeg' };
}

async function elevenSpeech(text, voice) {
    const id = elevenVoiceMap()[voice] || process.env.ELEVENLABS_VOICE_ID;
    if (!id) throw new Error('elevenlabs voice missing');
    const response = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(id)}?output_format=mp3_44100_128`, {
        method: 'POST',
        headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
            text,
            model_id: process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2',
            voice_settings: { stability: 0.4, similarity_boost: 0.75, style: 0.15, use_speaker_boost: true }
        }),
        signal: AbortSignal.timeout(25000)
    });
    if (!response.ok) {
        const failure = new Error(`elevenlabs ${response.status}`);
        failure.status = response.status;
        throw failure;
    }
    const audio = Buffer.from(await response.arrayBuffer());
    if (!audio.length) throw new Error('elevenlabs empty');
    return { audio, type: 'audio/mpeg' };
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
        if (process.env.GEMINI_API_KEY) listed.push({ name: 'gemini', model: GEMINI_TTS_MODELS[0] });
        if (process.env.GOOGLE_TTS_API_KEY) listed.push({ name: 'google' });
        if (process.env.ELEVENLABS_API_KEY) listed.push({ name: 'elevenlabs' });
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
        if (process.env.GEMINI_API_KEY) calls.push(['gemini', geminiSpeech]);
        if (process.env.GOOGLE_TTS_API_KEY) calls.push(['google', cloudSpeech]);
        if (process.env.ELEVENLABS_API_KEY) calls.push(['elevenlabs', elevenSpeech]);
        let failure = null;
        for (const [name, call] of calls) {
            try {
                const { audio, model } = await call('Hello.', 'Kore');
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
    const language = String(body.language || '').replace(/[^A-Za-z-]/g, '').slice(0, 12);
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
    if (process.env.GEMINI_API_KEY) providers.push(['gemini', geminiSpeech]);
    if (process.env.GOOGLE_TTS_API_KEY) providers.push(['google', (line, name) => cloudSpeech(line, name, String(language).slice(0, 2).toLowerCase())]);
    if (process.env.ELEVENLABS_API_KEY) providers.push(['elevenlabs', elevenSpeech]);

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
