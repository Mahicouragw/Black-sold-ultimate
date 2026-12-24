/* 8.18.0 — the voice for the language he chose, installed from inside the game.
 *
 * The owner's report: "the Telugu voice does not speak, only the English one
 * does." 8.16.0 stopped the game from *choosing* an English voice for Telugu
 * words, but there is a second half nobody could fix in JavaScript: Android keeps
 * the voices for each language in its own speech engine, and a phone that has
 * never downloaded the Telugu voice simply cannot say Telugu. Until now the app
 * answered that by quietly reading the sentence in the phone's default language —
 * English — which is exactly what he heard.
 *
 * This file makes the missing voice a thing the player can see and fix:
 *
 *   1. it asks the phone what it has for the chosen language (`languageStatus`);
 *   2. if the voice is there, it says so, once, in Settings, and does nothing else;
 *   3. if it is missing, it says so in his own language and offers one button that
 *      opens Android's own voice installer for that language;
 *   4. when he comes back it checks again, and only when the voice is really there
 *      does it read a sample sentence — Telugu words in a Telugu voice, or nothing.
 *
 * It never speaks by itself, never writes into the story log, adds no overlay and
 * takes no focus: it is one paragraph and one button inside the settings card the
 * game already has.
 */
(() => {
    'use strict';
    if (typeof window === 'undefined' || window.VoiceInstall) return;

    const TAG = { te: 'te-IN', hi: 'hi-IN', en: 'en-US' };
    const LANG_NAME = { te: 'Telugu', hi: 'Hindi', en: 'English' };
    /** A language's name written in another language, so no sentence mixes two. */
    const NAMES = {
        te: { te: 'తెలుగు', hi: 'हिंदी', en: 'ఇంగ్లీష్' },
        hi: { te: 'तेलुगु', hi: 'हिंदी', en: 'अंग्रेज़ी' },
        en: { te: 'Telugu', hi: 'Hindi', en: 'English' }
    };

    const ROWS = {
        'voice.chosen': ['The voice for {language}', 'మీరు ఎంచుకున్న భాష వాయిస్ — {language}', 'आपकी चुनी भाषा की आवाज़ — {language}'],
        'voice.ready': ['The {language} voice is installed on this phone. The narrator speaks it.', 'ఈ ఫోన్‌లో {language} వాయిస్ ఇన్‌స్టాల్ అయింది. కథకుడు ఆ వాయిస్‌లోనే మాట్లాడతాడు.', 'इस फ़ोन में {language} की आवाज़ इंस्टॉल है। सुनाने वाला उसी में बोलता है।'],
        'voice.missing': ['The {language} voice is not installed yet, so the narrator stays silent instead of reading {language} in English. Install it once, here.', '{language} వాయిస్ ఇంకా ఇన్‌స్టాల్ కాలేదు. అందుకే కథకుడు {language} మాటలను ఇంగ్లీష్‌లో చదవకుండా మౌనంగా ఉంటాడు. ఇక్కడ ఒకసారి ఇన్‌స్టాల్ చేయండి.', '{language} की आवाज़ अभी इंस्टॉल नहीं है, इसलिए सुनाने वाला {language} को अंग्रेज़ी में पढ़ने के बजाय चुप रहता है। यहाँ एक बार इंस्टॉल करें।'],
        'voice.install': ['Install the {language} voice', '{language} వాయిస్ ఇన్‌స్టాల్ చేయి', '{language} की आवाज़ इंस्टॉल करें'],
        'voice.opened': ['The phone has opened its voice installer. Choose {language}, let it finish, then come back here.', 'ఫోన్ తన వాయిస్ ఇన్‌స్టాలర్ తెరిచింది. {language} ఎంచుకోండి, పూర్తయ్యాక ఇక్కడికి తిరిగి రండి.', 'फ़ोन ने अपना आवाज़ इंस्टॉलर खोल दिया है। {language} चुनें, पूरा होने पर यहाँ लौटें।'],
        'voice.noInstaller': ['This phone has no voice installer to open. Its settings were opened instead: look for text to speech, then {language}.', 'ఈ ఫోన్‌లో వాయిస్ ఇన్‌స్టాలర్ లేదు. దాని సెట్టింగ్‌లు తెరిచాయి: టెక్స్ట్ టు స్పీచ్, తర్వాత {language} చూడండి.', 'इस फ़ोन में आवाज़ इंस्टॉलर नहीं है। उसकी सेटिंग्स खुल गई हैं: टेक्स्ट टू स्पीच, फिर {language} देखें।'],
        'voice.notNative': ['Phone voices are installed in the app. In a browser the narrator uses the voices the browser has.', 'ఫోన్ వాయిస్‌లు యాప్‌లో ఇన్‌స్టాల్ అవుతాయి. బ్రౌజర్‌లో బ్రౌజర్‌కు ఉన్న వాయిస్‌లే వాడతాడు.', 'फ़ोन की आवाज़ें ऐप में इंस्टॉल होती हैं। ब्राउज़र में वही आवाज़ें चलती हैं जो ब्राउज़र के पास हैं।'],
        'voice.sample': [
            'The narrator now speaks Telugu. This is how the game will sound.',
            'కథకుడు ఇప్పుడు తెలుగులో మాట్లాడతాడు. ఆట ఇలా వినిపిస్తుంది.',
            'सुनाने वाला अब हिंदी में बोलता है। खेल ऐसा सुनाई देगा।'
        ]
    };
    try { window.Narration?.add?.(ROWS); } catch { /* no narrator in a bare page */ }

    const clean = value => String(value == null ? '' : value).trim();
    const chosen = () => {
        const lang = String(window.Narration?.lang?.() || 'en').slice(0, 2);
        return TAG[lang] ? lang : 'en';
    };
    const tagOf = lang => TAG[lang] || 'en-US';
    const nameOf = (lang, inLanguage = lang) => (NAMES[inLanguage] || NAMES.en)[lang] || LANG_NAME[lang] || 'English';

    /** The words, in the language chosen, by hand — the narrator may be silent. */
    const say = (key, lang) => {
        const row = ROWS[key];
        if (!row) return key;
        const column = ['en', 'te', 'hi'].indexOf(lang);
        return String(row[column < 0 ? 0 : column]).replace(/\{language\}/g, nameOf(lang, lang));
    };

    const el = id => document.getElementById(id);
    const speech = () => {
        const found = window.Capacitor?.Plugins?.Speech;
        return found && typeof found.languageStatus === 'function' ? found : null;
    };
    const native = () => Boolean(window.Capacitor?.isNativePlatform?.()) || window.Capacitor?.platform === 'android';

    const VoiceInstall = {
        /** The last answer from the phone, for the page and for the tests. */
        status: '',
        language: '',
        checked: false,
        installing: false,

        /** Ask the phone what it has for the chosen language. */
        async check() {
            const lang = chosen();
            this.language = lang;
            const plugin = speech();
            if (!plugin) { this.status = native() ? 'unavailable' : 'browser'; this.checked = true; this.paint(); return this.status; }
            try {
                const answer = await plugin.languageStatus({ language: tagOf(lang) });
                this.status = clean(answer?.status) || 'unknown';
                this.voices = Number(answer?.voices) || 0;
            } catch {
                this.status = 'unknown';
            }
            this.checked = true;
            this.paint();
            return this.status;
        },

        /** Whether the narrator can speak the chosen language on this phone. */
        get ready() { return this.status === 'available'; },

        /** The sentence in the card, in the chosen language. */
        text() {
            const lang = this.language || chosen();
            if (!native()) return say('voice.notNative', lang);
            if (this.status === 'available') return say('voice.ready', lang);
            return say('voice.missing', lang);
        },

        /** The line above the button: the language this card is about. */
        heading() {
            return say('voice.chosen', this.language || chosen());
        },

        enable() {
            const box = el('voice-install');
            const line = el('voice-install-status');
            const button = el('btn-install-voice');
            if (!box) return false;
            const lang = chosen();
            // English is the engine's own language on every phone; there is nothing
            // to install and nothing to explain.
            const wanted = native() && lang !== 'en';
            box.classList.toggle('hidden', !wanted);
            box.hidden = !wanted;
            if (!wanted) return false;
            const head = el('voice-install-heading');
            if (head) head.textContent = say('voice.chosen', lang);
            if (line) line.textContent = this.text();
            if (button) {
                const label = say('voice.install', lang).replace('{language}', nameOf(lang));
                button.textContent = label;
                button.setAttribute('aria-label', label);
                button.hidden = this.ready;
                button.classList.toggle('hidden', this.ready);
            }
            return true;
        },

        paint() { return this.enable(); },

        /**
         * One tap: the phone's own installer, for this language. When he comes back
         * the answer is checked again, and a sample is read only if the voice is
         * really there — never before, and never in another language.
         */
        async install() {
            const plugin = speech();
            const lang = chosen();
            this.installing = true;
            let opened = 'none';
            try { opened = clean((await plugin?.installVoice?.({ language: tagOf(lang) }))?.opened) || 'none'; } catch { opened = 'none'; }
            const line = el('voice-install-status');
            if (line) {
                line.textContent = opened === 'none'
                    ? say('voice.noInstaller', lang)
                    : say('voice.opened', lang);
            }
            this.waitingForReturn = lang;
            return opened;
        },

        /** Read one sentence in the chosen language, and only if it can be spoken. */
        async sample() {
            const lang = chosen();
            await this.check();
            if (!this.ready) return false;
            const text = say('voice.sample', lang);
            const spoken = window.AudioManager?.playVoice?.(text, { language: tagOf(lang), channel: 'system', priority: 'critical' });
            return Boolean(spoken);
        },

        /** After the installer closes, look again — this is the whole point. */
        async returned() {
            if (!this.waitingForReturn) return false;
            const wasReady = this.ready;
            await this.check();
            const lang = this.waitingForReturn;
            this.waitingForReturn = '';
            this.installing = false;
            this.enable();
            if (this.ready && !wasReady) {
                const line = el('voice-install-status');
                if (line) line.textContent = say('voice.ready', lang);
                await this.sample();
                return true;
            }
            return false;
        }
    };

    /** The card: one paragraph and one button, inside the settings the game has. */
    function build() {
        const card = document.querySelector('#settings-panel .settings-card') || el('settings-panel');
        if (!card || el('voice-install')) return false;
        const box = document.createElement('div');
        box.id = 'voice-install';
        box.className = 'voice-install hidden';
        box.hidden = true;
        const heading = document.createElement('p');
        heading.id = 'voice-install-heading';
        heading.className = 'voice-install-heading';
        const line = document.createElement('p');
        line.id = 'voice-install-status';
        line.className = 'voice-install-status';
        const button = document.createElement('button');
        button.type = 'button';
        button.id = 'btn-install-voice';
        button.className = 'menu-btn';
        button.addEventListener('click', () => { void VoiceInstall.install(); });
        box.appendChild(heading);
        box.appendChild(line);
        box.appendChild(button);
        card.appendChild(box);
        return true;
    }

    function watch() {
        // Coming back from the installer, or from another app, is the moment the
        // answer may have changed. Nothing here speaks until the check says so.
        const look = () => { if (!window.document.hidden) void VoiceInstall.returned(); };
        document.addEventListener('visibilitychange', look);
        window.addEventListener('focus', look);
        window.addEventListener('pageshow', look);
        // The queue reported a line it could not say in this language: say why in
        // words, in Settings, and never let it be read in another language.
        window.addEventListener('bsu-voice-missing', () => {
            VoiceInstall.status = 'missing-data';
            VoiceInstall.paint();
        });
        // Choosing another language changes which voice the card is about.
        window.addEventListener('bsu-language', () => {
            VoiceInstall.status = '';
            VoiceInstall.checked = false;
            void VoiceInstall.check();
        });
    }

    let started = false;
    const begin = () => {
        // Ready state and the load event can both arrive; the card and the watch
        // are set up once, and one check per opening is enough.
        if (started) return;
        started = true;
        build();
        watch();
        void VoiceInstall.check();
    };

    window.VoiceInstall = VoiceInstall;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    window.addEventListener('load', begin);
})();
