/* 7.82.0 — the narrator's voice inside the installed app.
 *
 * A browser has speechSynthesis; the wrapped page does not, so in the app the
 * narrator was silent while every other sound played. Rather than teach each
 * screen about the phone, this file puts a speech engine where the page expects
 * one: speechSynthesis and SpeechSynthesisUtterance are provided, backed by
 * Android's own text-to-speech. Every existing call — the narrator, characters,
 * chat, the voice test — speaks without being changed.
 *
 * Lines are read one at a time, each with its own start and end, so the game's
 * queue still knows when a sentence has finished before it plays the matching
 * sound. Nothing here needs TalkBack or any accessibility service switched on.
 */
(() => {
    const capacitor = window.Capacitor;
    const isNative = Boolean(capacitor?.isNativePlatform?.()) || capacitor?.platform === 'android';
    if (!isNative) return;
    const plugin = capacitor.Plugins?.Speech;
    if (!plugin) return;
    // A real engine (browser or an older shell that has one) is left alone.
    if ('speechSynthesis' in window && window.SpeechSynthesisUtterance) return;

    const TELUGU = 'te-IN';
    const queue = [];
    let current = null;
    let busy = false;
    let paused = false;
    let voices = [];
    let counter = 0;
    const voiceListeners = new Set();

    class NativeUtterance {
        constructor(text = '') {
            this.text = String(text ?? '');
            this.lang = TELUGU;
            this.rate = 1;
            this.pitch = 1;
            this.volume = 1;
            this.voice = null;
            this.onstart = null;
            this.onend = null;
            this.onerror = null;
            this.onpause = null;
            this.onresume = null;
            this.onboundary = null;
            this.__id = `u${++counter}`;
            this.__listeners = new Map();
        }
        addEventListener(type, handler) {
            if (typeof handler !== 'function') return;
            if (!this.__listeners.has(type)) this.__listeners.set(type, new Set());
            this.__listeners.get(type).add(handler);
        }
        removeEventListener(type, handler) {
            this.__listeners.get(type)?.delete(handler);
        }
    }

    function fire(utterance, type, detail = {}) {
        const event = { type, utterance, ...detail };
        try { utterance?.[`on${type}`]?.(event); } catch (error) { /* a listener's own problem */ }
        for (const handler of utterance?.__listeners?.get(type) || []) {
            try { handler.call(utterance, event); } catch (error) { /* same */ }
        }
    }

    // The network voices are the higher-quality ones; a language falls back to
    // the first voice that speaks it when the phone has no network voice.
    function bestVoice(lang) {
        if (!voices.length) return '';
        const wanted = String(lang || 'te').toLowerCase().slice(0, 2);
        const matches = voice => String(voice.lang || '').toLowerCase().startsWith(wanted);
        const network = voices.find(voice => !voice.localService && matches(voice));
        if (network) return network.name;
        const sameLanguage = voices.find(matches);
        return sameLanguage ? sameLanguage.name : '';
    }

    function finish(utterance, success) {
        if (!utterance) return;
        if (!success) fire(utterance, 'error', { error: 'interrupted' });
        fire(utterance, 'end');
        if (current === utterance) current = null;
        busy = false;
        window.setTimeout(pump, 20);
    }

    async function pump() {
        if (busy || paused || !queue.length) return;
        const utterance = queue.shift();
        current = utterance;
        busy = true;
        fire(utterance, 'start');
        try {
            // A line with no voice picked for it still gets the richest one the
            // phone offers for that language — that is the voice a browser uses.
            // 8.21.1 — Telugu only: every line is read in te-IN, whatever the caller set.
            const requested = utterance.voice?.name || bestVoice(TELUGU);
            utterance.__voiceName = requested;
            // 8.18.0 — the line is asked for in its own language, and only in it.
            // A phone without that voice answers "missing" instead of reading it in
            // the phone's default language, which was English and sounded to the
            // owner like the game changing language halfway through a sentence.
            const answer = await plugin.speak({
                id: utterance.__id,
                text: utterance.text,
                lang: TELUGU,
                rate: Number(utterance.rate) || 1,
                pitch: Number(utterance.pitch) || 1,
                voiceName: requested,
                strictLanguage: true
            });
            if (answer && answer.spoken === false && answer.missingVoice) {
                if (window.NativeSpeech?.missing) window.NativeSpeech.missing[answer.language || utterance.lang] = Date.now();
                try {
                    window.dispatchEvent(new CustomEvent('bsu-voice-missing', { detail: { language: answer.language || utterance.lang } }));
                } catch { /* an older page has no CustomEvent */ }
                busy = false;
                current = null;
                fire(utterance, 'error', { error: 'missing-voice' });
                fire(utterance, 'end');
                window.setTimeout(pump, 20);
            }
        } catch (error) {
            busy = false;
            current = null;
            fire(utterance, 'error', { error: String(error?.message || 'engine error') });
            fire(utterance, 'end');
            window.setTimeout(pump, 20);
        }
    }

    // The phone reports each line's start and end; the queue above follows it.
    try {
        plugin.addListener('speechEnd', detail => {
            if (current && detail?.id === current.__id) finish(current, true);
        });
        plugin.addListener('speechError', detail => {
            if (!current || detail?.id !== current.__id) return;
            const failed = current;
            if (failed.__voiceName && !failed.__retried) {
                // The voice that was asked for could not speak (offline, or the
                // voice was removed): read the same line again in another Telugu
                // voice the phone has. Still Telugu: strictLanguage stays on.
                failed.__retried = true;
                failed.__voiceName = '';
                failed.voice = null;
                busy = false;
                current = null;
                queue.unshift(failed);
                window.setTimeout(pump, 20);
                return;
            }
            busy = false;
            current = null;
            fire(failed, 'error', { error: String(detail?.error || 'engine error') });
            fire(failed, 'end');
            window.setTimeout(pump, 20);
        });
    } catch (error) { /* the engine reports through the promise if events are unavailable */ }

    function refreshVoices() {
        Promise.resolve(plugin.voices?.())
            .then(answer => {
                const list = answer?.voices || [];
                voices = list.map(voice => ({
                    name: voice.name,
                    lang: voice.lang,
                    voiceURI: voice.name,
                    localService: !voice.network
                }));
                // The richer Google voices are the network ones, and they are what
                // a browser uses when it reads aloud online. They go first so the
                // game picks them for a language; the installed voices follow, and
                // a line that fails with a network voice is retried without it.
                voices.sort((a, b) => Number(a.localService) - Number(b.localService));
                voices = voices.map((voice, index) => ({ ...voice, default: index === 0 }));
                for (const handler of voiceListeners) {
                    try { handler.call(synth, { type: 'voiceschanged' }); } catch (error) { /* ignore */ }
                }
                try { synth.onvoiceschanged?.({ type: 'voiceschanged' }); } catch (error) { /* ignore */ }
            })
            .catch(() => { /* voices stay empty; the engine still speaks its default */ });
    }

    const synth = {
        get speaking() { return busy || queue.length > 0; },
        get paused() { return paused; },
        get pending() { return queue.length + (current ? 1 : 0); },
        onvoiceschanged: null,
        getVoices() { return voices.slice(); },
        speak(utterance) {
            if (!utterance) return;
            if (!(utterance instanceof NativeUtterance)) {
                // Anything that looks like an utterance is accepted by shape.
                const shaped = new NativeUtterance(utterance.text);
                Object.assign(shaped, {
                    lang: utterance.lang, rate: utterance.rate, pitch: utterance.pitch,
                    volume: utterance.volume, voice: utterance.voice,
                    onstart: utterance.onstart, onend: utterance.onend, onerror: utterance.onerror
                });
                utterance = shaped;
            }
            paused = false;
            queue.push(utterance);
            pump();
        },
        cancel() {
            const pending = queue.splice(0, queue.length);
            for (const utterance of pending) { fire(utterance, 'error', { error: 'interrupted' }); fire(utterance, 'end'); }
            if (current) {
                const stopped = current;
                current = null;
                busy = false;
                try { plugin.stop?.(); } catch (error) { /* already silent */ }
                fire(stopped, 'error', { error: 'interrupted' });
                fire(stopped, 'end');
            }
            paused = false;
        },
        pause() {
            if (!busy) { paused = true; return; }
            paused = true;
            // Android's engine cannot hold its place, so the sentence is restarted
            // on resume rather than dropped — nothing the player was listening to
            // is lost.
            const stopped = current;
            current = null;
            busy = false;
            try { plugin.stop?.(); } catch (error) { /* already silent */ }
            if (stopped) {
                fire(stopped, 'pause');
                queue.unshift(stopped);
            }
        },
        resume() {
            if (!paused) return;
            paused = false;
            if (current) fire(current, 'resume');
            pump();
        },
        addEventListener(type, handler) {
            if (type !== 'voiceschanged' || typeof handler !== 'function') return;
            voiceListeners.add(handler);
        },
        removeEventListener(type, handler) {
            if (type === 'voiceschanged') voiceListeners.delete(handler);
        },
        dispatchEvent() { return true; }
    };

    window.NativeUtterance = NativeUtterance;
    window.SpeechSynthesisUtterance = window.SpeechSynthesisUtterance || NativeUtterance;
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true, writable: true });

    window.NativeSpeech = {
        ready: false,
        /** The languages this phone has no voice for, and when it was noticed. */
        missing: {},
        missingFor: lang => Boolean(window.NativeSpeech.missing[lang]),
        speak: text => { const u = new NativeUtterance(text); synth.speak(u); return u; },
        stop: () => synth.cancel(),
        voices: () => voices.slice()
    };

    refreshVoices();
    window.setTimeout(refreshVoices, 2500);
    window.dispatchEvent(new CustomEvent('black-sword-speech-ready', { detail: { native: true } }));
})();
