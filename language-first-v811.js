/**
 * 8.11.0 → 8.21.1 — the game's language.
 *
 * <p>Telugu is the only language the game speaks and writes. The language
 * question was removed: nobody is asked, nothing is offered in English or
 * Hindi, and the choice is made here, silently, on every start. The public
 * shape (`LanguageFirst.apply`, `chosen`, `asked`, `maybeAsk`, `open`, `close`,
 * `askAgain`) stays so the rest of the game keeps working.
 */
(() => {
    'use strict';

    const LANGUAGE_KEY = 'black_sword_game_language';
    const ASKED_KEY = 'black_sword_language_asked';
    const TELUGU = { code: 'te', label: 'తెలుగు', english: 'Telugu', voice: 'te-IN' };
    const LANGUAGES = [TELUGU];

    const store = {
        read(key) { try { return localStorage.getItem(key); } catch { return null; } },
        write(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode */ } }
    };

    const asked = () => store.read(ASKED_KEY) === 'true';
    const chosen = () => (store.read(LANGUAGE_KEY) === TELUGU.code ? TELUGU : null);

    /** Speak a line in Telugu. Used only when the player changes the language. */
    function speak(line) {
        try {
            if (!window.SpeechSynthesisUtterance || !('speechSynthesis' in window)) return false;
            const utter = new SpeechSynthesisUtterance(line);
            utter.lang = TELUGU.voice;
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(utter);
            return true;
        } catch { return false; }
    }

    /** Write Telugu everywhere the game keeps its language. Silent unless asked. */
    function apply(code = TELUGU.code, { announce = false } = {}) {
        if (code !== TELUGU.code) code = TELUGU.code;
        store.write(LANGUAGE_KEY, TELUGU.code);
        store.write(ASKED_KEY, 'true');
        document.documentElement.setAttribute('data-game-language', TELUGU.code);
        try { if (window.TranslationService) window.TranslationService.target = TELUGU.code; } catch { /* optional */ }
        try { window.Narration?.setLang?.(TELUGU.code, { announce: false }); } catch { /* optional */ }
        const select = document.getElementById('game-language');
        if (select) select.value = TELUGU.code;
        window.dispatchEvent(new CustomEvent('bsu-language', { detail: TELUGU.code }));
        if (announce) speak('ఆట తెలుగులో మాట్లాడుతుంది మరియు రాస్తుంది.');
        return true;
    }

    /** Telugu is applied at every start, so the language can never be left unset. */
    function maybeAsk() {
        if (chosen() === null || !asked()) apply(TELUGU.code);
        return false;
    }

    window.LanguageFirst = {
        LANGUAGES,
        apply,
        /** There is no question any more; the game is already in Telugu. */
        open() { apply(TELUGU.code); return false; },
        close() { /* nothing is open */ },
        maybeAsk,
        get asked() { return asked(); },
        get chosen() { return chosen()?.code || null; },
        askAgain() { apply(TELUGU.code); return false; }
    };

    const begin = () => { maybeAsk(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    window.addEventListener('load', () => { maybeAsk(); });
})();
