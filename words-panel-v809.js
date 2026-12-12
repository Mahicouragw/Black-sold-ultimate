/* 8.09.0 — the double tap opens the words, not the log.
 *
 * The owner asked twice for this: a double tap on the screen must open the
 * dictionary and the settings, never the text-narration panel. The dictionary is
 * the game's own command words with a plain meaning, in the language the player
 * chose; the settings are the two that a player really changes while playing —
 * the voice, and a way into the full settings card.
 *
 * It is deliberately small and quiet. A player who never double taps never sees
 * it; the little dot in the corner is dim enough to disappear until it is
 * wanted. In the gesture interface nothing here binds at all: a double tap there
 * is the gesture layer's own word for "choose", and this module must not steal
 * it.
 */
(() => {
    'use strict';

    /** en, te, hi — one array, one index. */
    const LANGS = ['en', 'te', 'hi'];
    const INDEX = { en: 0, te: 1, hi: 2 };

    const TEXT = {
        title: ['Words and settings', 'పదాలు మరియు సెట్టింగ్‌లు', 'शब्द और सेटिंग्स'],
        intro: [
            'The words the game answers to, and the two settings a player changes mid-game.',
            'ఆట ఏ మాటలకు సమాధానం ఇస్తుందో, మధ్యలో మార్చే రెండు సెట్టింగ్‌లు.',
            'खेल किन शब्दों को समझता है, और बीच में बदली जाने वाली दो सेटिंग्स।'
        ],
        voice: ['Voice', 'మాట', 'आवाज़'],
        on: ['On', 'ఆన్', 'चालू'],
        off: ['Off', 'ఆఫ్', 'बंद'],
        settings: ['All settings', 'అన్ని సెట్టింగ్‌లు', 'सभी सेटिंग्स'],
        close: ['Close', 'మూసివేయి', 'बंद करें'],
        language: ['Language', 'భాష', 'भाषा']
    };

    /** The command words, each with its meaning in the three languages. */
    const WORDS = [
        { word: 'look', meaning: ['Look around where you stand.', 'నిలబడిన చోటు చుట్టూ చూడు.', 'जहाँ खड़े हो वहाँ आस-पास देखो।'] },
        { word: 'inventory', meaning: ['What you carry.', 'నీ దగ్గర ఉన్నవి.', 'तुम्हारे पास जो है।'] },
        { word: 'attack', meaning: ['Strike the monster in front of you.', 'ఎదురుగా ఉన్న రాక్షసుడిని కొట్టు.', 'सामने के राक्षस पर वार करो।'] },
        { word: 'cast <spell>', meaning: ['Work a spell you have learned.', 'నేర్చుకున్న మంత్రం వేయి.', 'सीखा हुआ मंत्र चलाओ।'] },
        { word: 'defend', meaning: ['Raise your guard for the next blow.', 'తర్వాత దెబ్బ తగలకుండా కాపాడుకో.', 'अगली चोट से बचाव करो।'] },
        { word: 'take <item>', meaning: ['Pick something up from the room.', 'గదిలో ఉన్న వస్తువు తీసుకో.', 'कमरे से चीज़ उठाओ।'] },
        { word: 'drop <item>', meaning: ['Put something down.', 'వస్తువు కింద పెట్టు.', 'चीज़ नीचे रखो।'] },
        { word: 'use <item>', meaning: ['Drink, wear or work the thing you carry.', 'తీసుకున్న వస్తువు వాడు.', 'पास की चीज़ इस्तेमाल करो।'] },
        { word: 'open door', meaning: ['Open the door in front of you.', 'ఎదురుగా ఉన్న తలుపు తెరువు.', 'सामने का दरवाज़ा खोलो।'] },
        { word: 'close door', meaning: ['Close the door behind you.', 'వెనుక తలుపు మూయు.', 'पीछे का दरवाज़ा बंद करो।'] },
        { word: 'talk', meaning: ['Speak to whoever stands here.', 'ఇక్కడ ఉన్నవారితో మాట్లాడు.', 'यहाँ जो खड़ा है उससे बात करो।'] },
        { word: 'chat', meaning: ['Write to another player.', 'మరో ఆటగాడికి రాయు.', 'दूसरे खिलाड़ी को लिखो।'] },
        { word: 'quests', meaning: ['The work you have taken on.', 'నీవు తీసుకున్న పనులు.', 'जो काम तुमने लिए हैं।'] },
        { word: 'north · south · east · west', meaning: ['Walk one way.', 'ఒక దిక్కుకు నడువు.', 'एक दिशा में चलो।'] },
        { word: 'up · down', meaning: ['Take the stairs.', 'మెట్లు ఎక్కు, దిగు.', 'सीढ़ी चढ़ो, उतरो।'] }
    ];

    const clean = value => String(value == null ? '' : value).trim();
    const lang = () => {
        let value = '';
        try { value = clean(window.Narration?.lang?.()); } catch { /* no narrator */ }
        if (!value) { try { value = clean(localStorage.getItem('black_sword_game_language')); } catch { /* private mode */ } }
        value = value.slice(0, 2).toLowerCase();
        return LANGS.includes(value) ? value : 'en';
    };
    const at = (row, language = lang()) => row[INDEX[language] ?? 0];

    /** The gesture interface owns the double tap while it is on. */
    const gestureMode = () => {
        try {
            if (String(document.documentElement?.dataset?.interfaceMode || '') === 'blind') return true;
            if (String(window.InterfaceMode?.current || '') === 'blind') return true;
        } catch { /* a page without a document */ }
        return false;
    };

    /* ---------------------------------------------------------------- the panel */

    const Panel = {
        node: null,

        /** Build it once, in the chosen language, and keep it hidden. */
        build() {
            if (this.node && this.node.isConnected) return this.node;
            const sheet = document.createElement('section');
            sheet.id = 'words-panel';
            sheet.className = 'panel hidden';
            sheet.setAttribute('role', 'dialog');
            sheet.setAttribute('aria-modal', 'true');
            sheet.setAttribute('aria-labelledby', 'words-panel-title');
            sheet.innerHTML = `
                <button id="words-panel-close-x" class="panel-close-x" type="button" aria-label="Close">✕</button>
                <h3 id="words-panel-title"></h3>
                <p class="settings-note" id="words-panel-intro"></p>
                <div id="words-panel-list" class="words-list"></div>
                <div class="words-settings">
                    <span id="words-voice-label"></span>
                    <button id="words-voice" class="menu-btn" type="button" aria-pressed="false"></button>
                    <button id="words-settings" class="menu-btn" type="button"></button>
                </div>
                <button id="words-panel-close" class="menu-btn" type="button"></button>
            `;
            document.body.append(sheet);
            const close = () => this.close();
            sheet.querySelector('#words-panel-close').addEventListener('click', close);
            sheet.querySelector('#words-panel-close-x').addEventListener('click', close);
            sheet.querySelector('#words-settings').addEventListener('click', () => {
                this.close();
                try {
                    if (window.OnlineSystem?.showSettings) window.OnlineSystem.showSettings();
                    else window.Game?.showScreen?.('settings-screen');
                } catch (error) {
                    console.warn('Settings did not open:', error?.message || error);
                }
            });
            sheet.querySelector('#words-voice').addEventListener('click', () => {
                const engine = window.AudioManager;
                const on = engine?.voiceEnabled !== false;
                try { engine?.setVoiceEnabled?.(!on, false); } catch (error) { /* a silent engine answers */ }
                this.paint();
            });
            this.node = sheet;
            return sheet;
        },

        /** Fill it: title, intro, the words, the settings, in one language. */
        paint(language = lang()) {
            const sheet = this.build();
            sheet.querySelector('#words-panel-title').textContent = at(TEXT.title, language);
            sheet.querySelector('#words-panel-intro').textContent = at(TEXT.intro, language);
            const list = sheet.querySelector('#words-panel-list');
            list.innerHTML = '';
            for (const row of WORDS) {
                const line = document.createElement('p');
                line.className = 'words-row';
                const word = document.createElement('strong');
                word.textContent = row.word;
                line.append(word, document.createTextNode(' — ' + at(row.meaning, language)));
                list.append(line);
            }
            const voiceOn = window.AudioManager?.voiceEnabled !== false;
            sheet.querySelector('#words-voice-label').textContent = at(TEXT.voice, language) + ':';
            const button = sheet.querySelector('#words-voice');
            button.textContent = voiceOn ? at(TEXT.on, language) : at(TEXT.off, language);
            button.setAttribute('aria-pressed', String(voiceOn));
            sheet.querySelector('#words-settings').textContent = at(TEXT.settings, language);
            sheet.querySelector('#words-panel-close').textContent = at(TEXT.close, language);
            return sheet;
        },

        open() {
            if (gestureMode()) return false;
            const sheet = this.paint();
            sheet.classList.remove('hidden');
            try { sheet.querySelector('#words-panel-close')?.focus?.({ preventScroll: true }); } catch { /* no focus here */ }
            if (window.PanelTouch?.Touches) window.__wordsPanelOpen = true;
            return true;
        },

        close() {
            if (!this.node) return false;
            this.node.classList.add('hidden');
            window.__wordsPanelOpen = false;
            try { window.Game?.closePanels?.(); } catch { /* a page without a game */ }
            return true;
        },

        isOpen() {
            return Boolean(this.node && !this.node.classList.contains('hidden'));
        }
    };

    /* -------------------------------------------------------------- the doors in */

    /** The little dot: dim, in a corner, invisible until a player wants it. */
    function addDot() {
        if (document.getElementById('words-dot')) return;
        const dot = document.createElement('button');
        dot.id = 'words-dot';
        dot.type = 'button';
        dot.setAttribute('aria-label', TEXT.title[0]);
        dot.title = TEXT.title[0];
        dot.addEventListener('click', () => Panel.open());
        document.body.append(dot);
    }

    /** A control a player would expect to open something — never our trigger. */
    const meaningful = target => {
        try {
            return Boolean(target?.closest?.('button, a, input, select, textarea, [role="button"], [data-cmd], .panel'));
        } catch { return true; }
    };

    /** The card belongs to the game, not to the start screen or a shop menu. */
    const inGame = () => {
        const screen = window.Game?.state?.screen;
        return !screen || screen === 'game-screen';
    };

    const Doors = {
        bound: false,
        bind() {
            if (this.bound) return;
            this.bound = true;
            // A double press on the world — not on a control, not on a panel — is
            // the player asking for the words. The second half of a double press
            // on a control is swallowed by panel-touch-v799, so nothing here ever
            // fires for a fast Attack twice.
            document.addEventListener('click', event => {
                if (gestureMode()) return;
                if (!event || Number(event.detail) < 2) return;
                if (meaningful(event.target)) return;
                if (!inGame()) return;
                Panel.open();
            }, true);
            document.addEventListener('keydown', event => {
                if (event.key === 'Escape' && Panel.isOpen()) {
                    event.preventDefault();
                    Panel.close();
                }
            });
        }
    };

    /* ------------------------------------------------------- the spoken command */

    function hookCommand() {
        const game = window.Game;
        if (!game?.processCommand || game.__wordsPanelHooked) return;
        const inner = game.processCommand.bind(game);
        game.processCommand = function (raw) {
            const word = clean(raw).toLowerCase();
            if (['words', 'dictionary', 'word list', 'words and settings'].includes(word)) {
                return Panel.open();
            }
            return inner.call(this, raw);
        };
        game.__wordsPanelHooked = true;
    }

    /** Every door, added once. Safe to call as often as anything asks. */
    function begin() {
        addDot();
        Doors.bind();
        hookCommand();
    }

    window.WordsPanel = { Panel, Doors, WORDS, TEXT, lang, gestureMode, begin, meaningful, inGame, open: () => Panel.open(), close: () => Panel.close() };
    begin();
    // The page may still be parsing, and the game object arrives after this file;
    // both are cheap, idempotent and asked twice on purpose.
    document.addEventListener('DOMContentLoaded', begin);
})();
