/* 8.06.0 — the voice follows the chosen language, for every line.
 *
 * The owner's report: with Telugu chosen, some lines came out in English. The
 * game already had Telugu and Hindi for most of its own lines, and the voice
 * engine already picked a Telugu or Hindi voice when it was handed Telugu or
 * Hindi words. Two things were missing.
 *
 * First, a line with no authored translation was spoken as the English it was,
 * so the machine chose an English voice. Here such a line is translated before
 * it is spoken — on the phone itself when the browser offers its own
 * translation model, otherwise through the game's own translation door — and
 * the result is remembered, so a line is translated once and never again.
 *
 * Second, the labels on the way in (Continue with Google, Close, Cancel) were
 * English whatever the language, because they never went through the narrator.
 * They are given their own three shapes here and painted in place.
 *
 * Nothing is spoken in a language the words are not in: if a translation cannot
 * be had at all, the line stays in English and is read by the English voice.
 * A wrong-language voice reading the wrong-language words is worse than an
 * honest English line.
 */
(() => {
    'use strict';

    const LANGS = { en: 'en-US', te: 'te-IN', hi: 'hi-IN' };
    const CACHE_KEY = 'bsu_say_cache_v806';
    const ENDPOINT = 'https://black-sold-ultimate.vercel.app/api/translate';
    const MAX_CACHE = 240;

    const clean = value => String(value == null ? '' : value).trim();

    const chosen = () => {
        let value = '';
        try { value = clean(window.Narration?.lang?.()); } catch { /* no narrator */ }
        if (!value) { try { value = clean(localStorage.getItem('black_sword_game_language')); } catch { /* private mode */ } }
        value = value.slice(0, 2).toLowerCase();
        return LANGS[value] ? value : 'en';
    };

    /** Which script these words are written in, or '' when they are Latin. */
    const scriptOf = text => {
        const value = String(text || '');
        if (/[\u0C00-\u0C7F]/.test(value)) return 'te';
        if (/[\u0900-\u097F]/.test(value)) return 'hi';
        return '';
    };

    /** The voice for these words: their own script when they have one. */
    const voiceFor = (text, fallback) => LANGS[scriptOf(text)] || LANGS[fallback] || 'en-US';

    /* ---------- what has already been translated ---------- */

    let store = {};
    const load = () => {
        if (Object.keys(store).length) return store;
        try { store = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {}; } catch { store = {}; }
        return store;
    };
    const save = () => {
        const keys = Object.keys(store);
        if (keys.length > MAX_CACHE) for (const key of keys.slice(0, keys.length - MAX_CACHE)) delete store[key];
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(store)); } catch { /* full or private */ }
    };
    const remembered = (lang, text) => load()[`${lang}\u0001${text}`] || '';
    const remember = (lang, text, said) => {
        if (!said || said === text) return '';
        load()[`${lang}\u0001${text}`] = said;
        save();
        return said;
    };

    /* ---------- the translation itself ---------- */

    const pending = new Map();
    const offline = new Map();

    const onDevice = async (text, target) => {
        const api = window.Translator;
        if (!api || typeof api.create !== 'function') return '';
        try {
            const pair = `en|${target}`;
            if (!translators.has(pair)) {
                const ready = await api.availability?.({ sourceLanguage: 'en', targetLanguage: target });
                if (ready === 'unavailable') return '';
                translators.set(pair, await api.create({ sourceLanguage: 'en', targetLanguage: target }));
            }
            const said = clean(await translators.get(pair)?.translate?.(text));
            return said;
        } catch { return ''; }
    };
    const translators = new Map();

    // Two refusals in a row mean the road is down, not that this one line is
    // untranslatable: nothing else is asked for a minute, so a walk through the
    // forest does not wait 2.5 s per line on a phone with no signal.
    let strikes = 0;
    let roadDown = 0;

    const overTheWire = async (text, target) => {
        const key = `${target}|${text}`;
        if (roadDown && Date.now() < roadDown) return '';
        if (offline.has(key) && Date.now() - offline.get(key) < 120000) return '';
        const miss = () => {
            offline.set(key, Date.now());
            strikes += 1;
            if (strikes >= 2) roadDown = Date.now() + 60000;
            return '';
        };
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        try {
            const response = await fetch(ENDPOINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: text.slice(0, 450), source: 'en', target }),
                signal: controller.signal
            });
            if (!response.ok) return miss();
            const data = await response.json();
            const said = clean(data?.text);
            // The door answers with the same words when it could not translate.
            if (!said || said === text || !scriptOf(said)) return miss();
            strikes = 0;
            roadDown = 0;
            return said;
        } catch {
            return miss();
        } finally { clearTimeout(timer); }
    };

    /** One line, in the chosen language, or in its own words when that fails. */
    const line = text => {
        const value = String(text || '');
        const target = chosen();
        if (!value.trim() || target === 'en') return Promise.resolve(value);
        // Words already in the chosen language are said as they are: nothing is
        // sent away, and nothing comes back changed.
        if (scriptOf(value) === target) return Promise.resolve(value);
        // A line the narrator already knows in this language needs no trip: it
        // was written in Telugu or Hindi by hand, and hand-written is kept.
        try {
            const known = window.Narration?.localize?.(value);
            if (known && known !== value) return Promise.resolve(known);
        } catch { /* no narrator */ }
        const done = remembered(target, value);
        if (done) return Promise.resolve(done);
        const key = `${target}\u0001${value}`;
        if (pending.has(key)) return pending.get(key);
        const job = (async () => {
            const said = (await onDevice(value, target)) || (await overTheWire(value, target));
            if (!said) { fallbacks += 1; return value; }
            return remember(target, value, said) || value;
        })();
        pending.set(key, job);
        job.finally(() => pending.delete(key));
        return job;
    };

    let fallbacks = 0;

    /* ---------- every spoken line goes through here ---------- */

    let installed = false;
    const install = () => {
        const engine = window.AudioManager;
        if (!engine || typeof engine.enqueueAudioEvent !== 'function' || installed) return installed;
        const inner = engine.enqueueAudioEvent;
        installed = true;
        // One line at a time, in the order the game said them: a later line may
        // never start before an earlier one just because its words were quicker
        // to translate.
        let queue = Promise.resolve();
        engine.enqueueAudioEvent = function (event, ...rest) {
            const target = chosen();
            if (target === 'en' || !event || typeof event.text !== 'string' || !event.text.trim()) {
                return inner.call(engine, event, ...rest);
            }
            // 8.10.0 — when the game said it, not when the words arrived.
            //
            // The queue below translates one line at a time; ten lines in a fight
            // meant the tenth waited seven seconds for its turn, and by then the
            // fight was over. Its translation was fresh, so the old rule — "drop
            // what waited more than three seconds" — never saw it as old. Now the
            // moment the game spoke travels with the line, and a line whose moment
            // has passed is dropped before it is even translated.
            const saidAt = Number(event.enqueuedAt) || Date.now();
            const critical = event.priority === 'critical';
            const job = queue.then(async () => {
                if (!critical && Date.now() - saidAt > 3000) return false;
                const said = await line(event.text);
                const script = scriptOf(said);
                // Telugu or Hindi words take their own voice. English words left
                // untranslated keep English: a Telugu voice reading English is
                // worse than an honest English line.
                const language = script ? LANGS[script] : event.language;
                const words = script ? said : event.text;
                if (!critical && Date.now() - saidAt > 3000) return false;
                return inner.call(engine, { ...event, text: words, language, enqueuedAt: saidAt }, ...rest);
            });
            queue = job.then(() => undefined, () => undefined);
            return job;
        };
        return true;
    };

    /* ---------- the labels on the way in ---------- */

    const CHROME = {
        'Continue with Google': ['గూగుల్‌తో కొనసాగించు', 'गूगल के साथ जारी रखें'],
        'Sign in with Google': ['గూగుల్‌తో సైన్ ఇన్', 'गूगल से साइन इन'],
        'Close': ['మూసివేయి', 'बंद करें'],
        'Cancel': ['రద్దు', 'రद्द करें'],
        'Not now': ['ఇప్పుడు కాదు', 'अभी नहीं'],
        'Sign in': ['సైన్ ఇన్', 'साइन इन'],
        'Sign out': ['సైన్ అవుట్', 'साइन आउट'],
        'Continue': ['కొనసాగించు', 'जारी रखें'],
        'Back': ['వెనుకకు', 'पीछे'],
        'Done': ['పూర్తయింది', 'हो गया'],
        'Skip': ['దాటవేయి', 'छोड़ें'],
        'Settings': ['సెట్టింగ్‌లు', 'सेटिंग्स'],
        'Help': ['సహాయం', 'मदद'],
        'Send': ['పంపు', 'भेजें']
    };

    const LANGS_INDEX = { en: 0, te: 1, hi: 2 };
    const labelOf = english => {
        const row = CHROME[english];
        if (!row) return '';
        const target = chosen();
        const index = LANGS_INDEX[target] || 0;
        return index === 0 ? english : row[index - 1];
    };

    // Every word run that was replaced, with the words it had in English, so
    // switching back to English restores the page exactly.
    const ENGLISH = new Map();

    const paintOne = element => {
        if (!element?.childNodes) return;
        for (const node of element.childNodes) {
            if (node.nodeType !== 3) continue;
            const current = clean(node.nodeValue);
            if (!current) continue;
            if (!ENGLISH.has(node)) ENGLISH.set(node, current);
            const english = ENGLISH.get(node);
            const bare = english.replace(/^[^\p{L}]+/u, '').trim();
            const wanted = labelOf(bare);
            if (!wanted) continue;
            const prefix = english.slice(0, english.length - bare.length);
            const next = ` ${prefix}${wanted}`;
            if (node.nodeValue !== next) node.nodeValue = next;
        }
    };

    const targets = root => {
        const list = [];
        if (root?.nodeType === 1 && root.matches?.('button, .close-btn, [role="button"]')) list.push(root);
        for (const element of root?.querySelectorAll?.('button, .close-btn, [role="button"], #btn-google-signin, #btn-settings-google-signin') || []) list.push(element);
        return list;
    };

    const paint = (root = document) => {
        // In English there is nothing to paint, and touching the page would only
        // move the words around for no reason.
        if (chosen() === 'en') return;
        for (const element of targets(root)) paintOne(element);
    };

    /** Put the English back, then paint whatever language is chosen now. */
    const repaint = () => {
        const english = chosen() === 'en';
        for (const [node, words] of ENGLISH) {
            if (english && node.isConnected) node.nodeValue = ` ${words}`;
        }
        paint();
    };

    const start = () => {
        install();
        paint();
        const select = document.getElementById('game-language');
        if (select && !select.dataset.sayLanguage) {
            select.dataset.sayLanguage = '1';
            select.addEventListener('change', () => setTimeout(repaint, 0));
        }
        if (!document.__sayLanguageWatch && document.body) {
            document.__sayLanguageWatch = true;
            const watcher = new MutationObserver(records => {
                for (const record of records) {
                    for (const node of record.addedNodes || []) {
                        if (node.nodeType === 1) paint(node);
                    }
                }
            });
            watcher.observe(document.body, { childList: true, subtree: true });
        }
    };

    window.SayLanguage = {
        lang: chosen,
        voice: voiceFor,
        line,
        translate: line,
        label: labelOf,
        paint,
        repaint,
        /** How many lines had to stay in English because no translation came. */
        get missed() { return fallbacks; },
        /** Speak one authored line — used by the story, which has its own player. */
        async speak(text, channel = 'narration') {
            const said = await line(text);
            const language = scriptOf(said) ? voiceFor(said, chosen()) : 'en-US';
            try {
                return await window.AudioManager?.playVoice?.(said, { channel, priority: 'high', language });
            } catch { return false; }
        }
    };

    start();
    document.addEventListener('DOMContentLoaded', start);
    window.addEventListener('load', start);
})();
