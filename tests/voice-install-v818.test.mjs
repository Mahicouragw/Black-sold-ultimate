/**
 * 8.18.0 — the voice that is not on the phone.
 *
 * "The Telugu voice does not speak, only the English one does." 8.16.0 stopped the
 * game from *choosing* an English voice for Telugu words, but Android keeps the
 * voices for each language in its own engine: a phone that never downloaded the
 * Telugu voice cannot say Telugu at all, and the native plugin used to answer that
 * by reading the sentence in the phone's own language — English. That is the sound
 * he heard.
 *
 * What is pinned here:
 *
 *   1. the app asks the phone, per language, whether that voice is installed;
 *   2. when it is missing, the settings card says so in his language and offers one
 *      button that opens the phone's own voice installer for that language;
 *   3. when it is there, the card says so and the button is gone;
 *   4. English chosen, or a browser rather than the app: no card at all;
 *   5. the check never speaks, never writes the story log, and never covers a control;
 *   6. the native plugin refuses to read another language's words in English.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile('voice-install-v818.js', 'utf8');
const nativeSource = await readFile('native-tts-v782.js', 'utf8');
const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

const TELUGU = /[\u0C00-\u0C7F]/;

function page({ status = 'available', lang = 'te', native = true, voices = 2, opened = 'install' } = {}) {
    const dom = new JSDOM(`<!doctype html><html><body>
        <section id="settings-panel">
            <div class="settings-card">
                <div class="stat-row"><span>Version</span><span id="settings-version">8.18.0</span></div>
            </div>
        </section>
        <div id="narrative"></div>
        </body></html>`, { runScripts: 'outside-only', url: 'https://localhost/' });
    const w = dom.window;
    pages.push(dom);
    const calls = { status: [], install: [], spoken: [], narrative: '' };

    const store = { black_sword_game_language: lang };
    w.localStorage.getItem = key => (key in store ? store[key] : null);
    w.localStorage.setItem = (key, value) => { store[key] = String(value); };

    w.Capacitor = native
        ? { isNativePlatform: () => true, platform: 'android', Plugins: {} }
        : { isNativePlatform: () => false, platform: 'web', Plugins: {} };
    if (native) {
        w.Capacitor.Plugins.Speech = {
            languageStatus: async args => { calls.status.push(args); return { status, available: status === 'available', voices, canInstall: status !== 'available', engine: 'com.google.android.tts' }; },
            installVoice: async args => { calls.install.push(args); return { opened }; }
        };
    }
    w.Narration = {
        lang: () => lang,
        add: rows => { w.__rows = { ...(w.__rows || {}), ...rows }; },
        t: (key, params = {}) => {
            const row = w.__rows?.[key];
            if (!row) return key;
            const column = ['en', 'te', 'hi'].indexOf(lang);
            return String(row[column < 0 ? 0 : column]).replace(/\{(\w+)\}/g, (whole, name) => (params[name] ?? ''));
        }
    };
    w.AudioManager = { playVoice: (text, options) => { calls.spoken.push({ text, options }); return Promise.resolve(true); } };

    w.eval(source);
    calls.narrative = w.document.getElementById('narrative').textContent;
    return { w, calls, box: () => w.document.getElementById('voice-install') };
}

const tick = () => new Promise(resolve => setTimeout(resolve, 30));

test('the phone is asked about the language the player chose', async () => {
    const { calls } = page({ status: 'available', lang: 'te' });
    await tick();
    assert.equal(calls.status.length, 1);
    assert.equal(calls.status[0].language, 'te-IN', 'Telugu, not the phone\'s default');

    const hindi = page({ status: 'missing-data', lang: 'hi' });
    await tick();
    assert.equal(hindi.calls.status[0].language, 'hi-IN');
});

test('a missing voice is a thing the player can see, in his own language, with one button', async () => {
    const { w, calls, box } = page({ status: 'missing-data', lang: 'te' });
    await tick();
    const element = box();
    assert.ok(element, 'the card exists inside the settings the game already has');
    assert.equal(element.hidden, false, 'a missing Telugu voice must not be silent news');
    const line = w.document.getElementById('voice-install-status').textContent;
    assert.match(line, TELUGU, 'the sentence is in Telugu');
    assert.match(line, /ఇన్‌స్టాల్/, 'and it says the voice is not installed');
    assert.doesNotMatch(line, /English/, 'it must not offer to read Telugu in English');

    const button = w.document.getElementById('btn-install-voice');
    assert.ok(button, 'one button, no menu to hunt through');
    assert.match(button.textContent, TELUGU);
    assert.equal(button.hidden, false);

    await w.VoiceInstall.install();
    assert.equal(calls.install.length, 1, 'one tap, one installer');
    assert.equal(calls.install[0].language, 'te-IN', 'the phone\'s own installer, for Telugu');
    assert.match(w.document.getElementById('voice-install-status').textContent, TELUGU);
});

test('a voice that is installed is said to be installed, and nothing is offered', async () => {
    const { w, box } = page({ status: 'available', lang: 'te' });
    await tick();
    assert.equal(box().hidden, false, 'the card still answers the question');
    assert.match(w.document.getElementById('voice-install-status').textContent, /ఇన్‌స్టాల్ అయింది/);
    assert.equal(w.document.getElementById('btn-install-voice').hidden, true, 'nothing to install, nothing to press');
});

test('coming back from the installer checks again, and only then reads a sample', async () => {
    let status = 'missing-data';
    const dom = new JSDOM('<!doctype html><html><body><section id="settings-panel"><div class="settings-card"></div></section></body></html>',
        { runScripts: 'outside-only', url: 'https://localhost/' });
    const w = dom.window;
    pages.push(dom);
    const spoken = [];
    w.localStorage.getItem = () => 'te';
    w.Capacitor = { isNativePlatform: () => true, platform: 'android', Plugins: { Speech: {
        languageStatus: async () => ({ status, available: status === 'available', voices: status === 'available' ? 3 : 0 }),
        installVoice: async () => ({ opened: 'install' })
    } } };
    w.Narration = { lang: () => 'te', add: () => {}, t: key => key };
    w.AudioManager = { playVoice: (text, options) => { spoken.push({ text, options }); return true; } };
    w.eval(source);
    await tick();
    assert.equal(w.VoiceInstall.ready, false);
    assert.equal(spoken.length, 0, 'a missing voice is never read out in another language');

    await w.VoiceInstall.install();
    status = 'available';                       // he installed it and came back
    const upgraded = await w.VoiceInstall.returned();
    assert.equal(upgraded, true);
    assert.equal(w.VoiceInstall.ready, true);
    assert.equal(spoken.length, 1, 'one sample, in the voice that is now there');
    assert.equal(spoken[0].options.language, 'te-IN');
    assert.match(spoken[0].text, TELUGU);
});

test('English, and the browser, get no card at all', async () => {
    const english = page({ status: 'missing-data', lang: 'en' });
    await tick();
    assert.equal(english.box().hidden, true, 'English is the engine\'s own language: nothing to install');

    const browser = page({ status: 'available', lang: 'te', native: false });
    await tick();
    assert.equal(browser.box().hidden, true);
    assert.equal(browser.calls.status.length, 0, 'a browser is not asked about a phone\'s voices');
});

test('the card says nothing into the story log, adds no modal, and speaks nothing by itself', async () => {
    const { w, calls } = page({ status: 'missing-data', lang: 'te' });
    await tick();
    assert.equal(calls.spoken.length, 0, 'the check never speaks');
    assert.equal(w.document.getElementById('narrative').textContent, '', 'the story log belongs to the story');
    assert.equal(w.document.querySelectorAll('[role="dialog"], [aria-modal], [autofocus]').length, 0);
    assert.ok(w.document.getElementById('btn-install-voice').closest('.settings-card'), 'it lives inside settings, over nothing');
});

test('the native plugin refuses to read Telugu in English', async () => {
    const java = await readFile('android/app/src/main/java/com/blacksword/ultimate/SpeechPlugin.java', 'utf8');
    assert.match(java, /isLanguageAvailable/);
    assert.match(java, /missingVoice/, 'the page is told the voice is missing');
    assert.match(java, /strictLanguage/, 'and the caller can insist on the language it asked for');
    assert.match(java, /ACTION_INSTALL_TTS_DATA/, 'the phone\'s own voice installer');
    assert.match(java, /public void languageStatus\(/, 'the app can ask what is installed');
    assert.match(java, /public void installVoice\(/, 'and install it');
    // The silent switch into the phone's language is now only for callers that do
    // not insist — the narrator does insist.
    assert.match(java, /if \(missing && strict\)/);
    assert.match(nativeSource, /strictLanguage: true/, 'the narrator is one of the callers that insists');
    assert.match(nativeSource, /bsu-voice-missing/, 'and it reports the gap instead of hiding it');
    assert.match(nativeSource, /missingFor/, 'so the card can ask');
});
