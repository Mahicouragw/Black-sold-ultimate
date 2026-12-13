/**
 * 8.11.0 — the language is asked once, before the game.
 *
 * <p>The owner's rule: the player is asked which language the game speaks in
 * before play begins, and is asked once. A setting buried in Settings meant a
 * Telugu player met an English game and had to find the switch first.
 *
 * <p>The question is a dialog, not a browser prompt: three large buttons, each
 * written in its own language and each read aloud in that language, so a player
 * who cannot read English still knows which button is theirs. The answer is kept
 * under its own key, so the question is never asked again; Settings keeps the
 * switch for changing the mind.
 */
(() => {
    'use strict';

    const LANGUAGE_KEY = 'black_sword_game_language';
    const ASKED_KEY = 'black_sword_language_asked';

    const LANGUAGES = [
        {
            code: 'te', label: 'తెలుగు', english: 'Telugu', voice: 'te-IN',
            line: 'తెలుగు ఎంచుకోబడింది. ఇప్పుడు ఆట తెలుగులో మాట్లాడుతుంది.'
        },
        {
            code: 'en', label: 'English', english: 'English', voice: 'en-US',
            line: 'English chosen. The game will speak in English.'
        },
        {
            code: 'hi', label: 'हिन्दी', english: 'Hindi', voice: 'hi-IN',
            line: 'हिन्दी चुनी गई। अब खेल हिन्दी में बोलेगा।'
        }
    ];

    const byCode = code => LANGUAGES.find(row => row.code === code) || null;

    const store = {
        read(key) { try { return localStorage.getItem(key); } catch { return null; } },
        write(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode */ } }
    };

    const asked = () => store.read(ASKED_KEY) === 'true';
    const chosen = () => byCode(String(store.read(LANGUAGE_KEY) || '').slice(0, 2));

    function speak(line, language) {
        try {
            const tag = byCode(language)?.voice || 'en-US';
            if (window.SpeechSynthesisUtterance && 'speechSynthesis' in window) {
                const utter = new SpeechSynthesisUtterance(line);
                utter.lang = tag;
                window.speechSynthesis.cancel();
                window.speechSynthesis.speak(utter);
                return true;
            }
        } catch { /* the device has no voice */ }
        return false;
    }

    /** Apply a language everywhere the game keeps one. */
    function apply(code) {
        const row = byCode(code);
        if (!row) return false;
        store.write(LANGUAGE_KEY, row.code);
        store.write(ASKED_KEY, 'true');
        document.documentElement.setAttribute('data-game-language', row.code);
        try { window.TranslationService && (window.TranslationService.target = row.code); } catch { /* optional */ }
        try { window.Narration?.setLang?.(row.code, { announce: false }); } catch { /* optional */ }
        const select = document.getElementById('game-language');
        if (select && [...select.options].some(option => option.value === row.code)) select.value = row.code;
        window.dispatchEvent(new CustomEvent('bsu-language', { detail: row.code }));
        const status = document.getElementById('language-first-status');
        if (status) status.textContent = row.line;
        speak(row.line, row.code);
        return true;
    }

    /**
     * The question is a card at the top of the title screen, not a dialog that
     * holds the player hostage. Three big buttons, one press, done. A modal here
     * would take the focus away from the rest of the game — the owner lost a
     * whole evening of tests to a trap like that once — and a player who already
     * knows what they want should never be locked behind a question.
     */
    function build() {
        const section = document.createElement('section');
        section.id = 'language-first-dialog';
        section.className = 'language-first-card hidden';
        section.setAttribute('aria-labelledby', 'language-first-title');
        section.setAttribute('aria-describedby', 'language-first-help');
        section.innerHTML = `
            <h1 id="language-first-title">Choose your language · భాషను ఎంచుకోండి · भाषा चुनें</h1>
            <p id="language-first-help">The game speaks and writes in the language you choose here. You are asked once; you can change it later in Settings.</p>
            <div id="language-first-choices" class="language-first-choices" role="group" aria-label="Languages"></div>
            <p id="language-first-status" class="settings-note" role="status"></p>`;
        const title = document.getElementById('title-screen');
        const menu = title?.querySelector('.menu-buttons');
        if (menu && menu.parentElement === title) title.insertBefore(section, menu);
        else (title || document.body).insertBefore(section, (title || document.body).firstChild);
        const choices = section.querySelector('#language-first-choices');
        for (const row of LANGUAGES) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'menu-btn big-btn';
            button.lang = row.code === 'en' ? 'en' : row.code;
            button.dataset.language = row.code;
            // Its own language first, then the English name, so nobody is lost.
            button.textContent = row.code === 'en' ? row.label : `${row.label} (${row.english})`;
            button.setAttribute('aria-label', row.code === 'en' ? row.label : `${row.label}, ${row.english}`);
            button.addEventListener('focus', () => { if (row.code !== 'en') speak(row.label, row.code); });
            button.addEventListener('click', () => {
                if (!apply(row.code)) return;
                close();
            });
            choices.appendChild(button);
        }
        return section;
    }

    let dialog = null;

    function open() {
        dialog = dialog || document.getElementById('language-first-dialog') || build();
        if (!dialog) return false;
        dialog.classList.remove('hidden');
        // No focus is taken. The player may answer now or simply start playing.
        return true;
    }

    function close() {
        dialog?.classList.add('hidden');
    }

    /**
     * Ask before the first game. A player who has already chosen is never asked
     * again — not on the second visit, not after an update, not after signing in.
     */
    function maybeAsk() {
        if (asked() && chosen()) return false;
        // A saved confession of a language counts as an answer: the player who
        // already changed the language in Settings has answered the question.
        if (chosen() && store.read(ASKED_KEY) === null) {
            store.write(ASKED_KEY, 'true');
            return false;
        }
        return open();
    }

    window.LanguageFirst = {
        LANGUAGES,
        apply,
        open,
        close,
        maybeAsk,
        get asked() { return asked(); },
        get chosen() { return chosen()?.code || null; },
        /** Settings asks again only when the player presses this. */
        askAgain() { return open(); }
    };

    const begin = () => { maybeAsk(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    window.addEventListener('load', () => { maybeAsk(); });
})();
