/**
 * 8.21.1 — the game speaks Telugu only.
 *
 * Every speech path must choose te-IN, never an English or Hindi voice, and the
 * server must never call a Gemini or ElevenLabs service.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

const SPEECH_FILES = [
    'native-tts-v782.js', 'npc-voices.js', 'music.js', 'narration-v755.js',
    'speak-selected-v806.js', 'voice-install-v818.js', 'online.js', 'bell-book-v803.js',
    'voice-artifacts-maps.js', 'voice-native-v791.js', 'language-first-v811.js',
    'movement-voice-v813.js', 'api/tts.js'
];
// Locale voice tags only (the short codes en/hi are also translation or word-table keys).
const NON_TELUGU_TAG = /['"`](en|hi)-(IN|US|GB|ES|FR|DE)['"`]/;

async function ready(t) {
    const r = await createRuntime(); t.after(() => r.dom.window.close());
    await wait(0);
    return r.window;
}

test('the narrator is Telugu, whatever is asked of it', async t => {
    const w = await ready(t);
    assert.equal(w.Narration.lang(), 'te');
    assert.equal(w.Narration.tagFor('Hello, traveller.'), 'te-IN');
    w.Narration.setLang('en');
    assert.equal(w.Narration.lang(), 'te', 'English is not a choice any more');
    assert.equal(w.Narration.tagFor('Hello, traveller.'), 'te-IN');
});

test('the speak-selected voice is Telugu, and its language is Telugu', async t => {
    const w = await ready(t);
    assert.equal(w.SayLanguage.voice(), 'te-IN');
});

test('the audio queue speaks in Telugu and the character voices ask for Telugu', async t => {
    const w = await ready(t);
    assert.equal(w.AudioManager.speechLanguage(), 'te-IN');
    assert.equal(w.CharacterVoices.language(), 'te');
});

test('the game-language setting offers Telugu and nothing else', async t => {
    const w = await ready(t);
    const options = [...w.document.querySelectorAll('#game-language option')].map(o => o.value);
    assert.deepEqual(options, ['te']);
    const voiceOptions = [...w.document.querySelectorAll('#voice-command-language option')].map(o => o.value);
    assert.deepEqual(voiceOptions, ['te-IN']);
});

test('no speech file names an English or Hindi voice', async () => {
    for (const file of SPEECH_FILES) {
        const source = await readFile(file, 'utf8');
        const hit = source.match(NON_TELUGU_TAG);
        assert.equal(hit, null, `${file} names a non-Telugu voice: ${hit?.[0]}`);
    }
});

test('a Telugu voice command is translated to its game word', async t => {
    const w = await ready(t);
    assert.equal(w.VoiceCommands.translate('ఉత్తరం'), 'north');
    assert.equal(w.VoiceCommands.translate('దాడి చేయి'), 'attack చేయి');
});

test('the phone speech engine never falls back to the device default language', async () => {
    const java = await readFile('android/app/src/main/java/com/blacksword/ultimate/SpeechPlugin.java', 'utf8');
    assert.doesNotMatch(java, /Locale\.getDefault\(\)/, 'no fallback to the phone language');
    assert.match(java, /"te-IN"/, 'Telugu is the default');
});

test('the server never calls Gemini or ElevenLabs', async () => {
    const source = await readFile('api/tts.js', 'utf8');
    assert.doesNotMatch(source, /gemini|elevenlabs/i);
    assert.match(source, /te-IN/);
});
