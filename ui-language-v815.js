/**
 * 8.15.0 — the rest of the English, in the language he chose.
 *
 * <p>The narrator already speaks Telugu and Hindi, and walking, fighting, items
 * and quests are all said in the chosen language. What stayed English was the
 * furniture a player touches: the title screen's doors, the choice of interface,
 * the move buttons in a fight, the command box, the heading of a panel. A player
 * who reads Telugu was reading half a game in Telugu and half in English.
 *
 * <p>This module gives those words their own Telugu and Hindi, and nothing else:
 *
 *   • it never touches the story log, which has its own narration, and never
 *     speaks a word — these are labels on a screen, not lines in a story.
 *   • it keeps every emoji, every number and every control where it was, and
 *     restores the English exactly when the language is set back to English.
 *   • a word with no translation is left in English rather than invented.
 *   • a control whose text a module rewrites later (a counter, a toggle that
 *     changes its own label while it works) is never fought over: the interface
 *     words are applied once when the screen is drawn and again when the
 *     language changes, and a label that no longer matches what was translated
 *     is left alone.
 */
(() => {
    'use strict';

    const doc = document;
    const w = window;
    const INDEX = { te: 0, hi: 1 };

    /** Buttons and headings, by the id the page already gives them. */
    const BY_ID = {
        'interface-mode-title': ['మీ ఆట ముఖం ఎంచుకోండి', 'अपना खेल इंटरफ़ेस चुनें'],
        'choose-interface-blind': ['అందుబాటు సంజ్ఞల మోడ్', 'सुलभ इशारा मोड'],
        'choose-interface-sighted': ['కళ్లతో ఆడే మోడ్', 'देखकर खेलने का मोड'],
        'btn-id-login': ['🔑 ప్లేయర్ ఐడీతో లాగిన్', '🔑 प्लेयर आईडी से लॉगिन'],
        'btn-new': ['🎮 కొత్త సాహసానికి కొనసాగండి', '🎮 नए साहस की ओर बढ़ें'],
        'btn-continue': ['📜 నా హీరో దగ్గరకు', '📜 मेरे हीरो के पास'],
        'btn-heroes': ['🧙 నా హీరోలు', '🧙 मेरे हीरो'],
        'btn-multi': ['👥 బహుళ ఆటగాళ్లు', '👥 बहु-खिलाड़ी'],
        'btn-tutorial': ['🎓 ఆట నేర్పడం', '🎓 खेल का प्रशिक्षण'],
        'btn-help': ['📖 ఎలా ఆడాలి', '📖 कैसे खेलें'],
        'btn-music': ['🎵 సంగీతం', '🎵 संगीत'],
        'btn-sfx': ['🔊 శబ్దాలు', '🔊 ध्वनियाँ'],
        'btn-install-app': ['యాప్ను ఇన్స్టాల్ చేయండి', 'ऐप इंस्टॉल करें'],
        'char-title': ['🛡️ మీ హీరోను సృష్టించండి', '🛡️ अपना हीरो बनाएँ'],
        'btn-begin': ['⚔️ సాహసం మొదలుపెట్టు', '⚔️ साहस शुरू करें'],
        'btn-cmd': ['పంపు', 'भेजें'],
        'btn-voice-command': ['🎙 మాట', '🎙 बोलें'],
        'btn-hud-music': ['🎵', '🎵'],
        'combat-status-heading': ['ఇప్పుడు జరుగుతున్న పోరు', 'अभी चल रही लड़ाई'],
        'settings-panel-heading': ['⚙️ ఖాతా సెట్టింగ్స్', '⚙️ खाता सेटिंग्स'],
        'btn-open-sound-studio': ['🎚️ సౌండ్ స్టూడియో తెరవండి', '🎚️ साउंड स्टूडियो खोलें'],
        'check-online-service': ['ఆన్లైన్ కనెక్షన్ చూడండి', 'ऑनलाइन कनेक्शन देखें'],
        'btn-copy-player-id': ['ప్లేయర్ ఐడీని కాపీ చేయండి', 'प्लेयर आईडी कॉपी करें'],
        'btn-settings-create-hero': ['కొత్త హీరోను సృష్టించండి', 'नया हीरो बनाएँ'],
        'btn-settings-manage-heroes': ['హీరోలను చూసుకోండి', 'हीरो प्रबंधित करें'],
        'btn-settings-rename-hero': ['హీరో పేరు మార్చండి', 'हीरो का नाम बदलें'],
        'btn-settings-delete-hero': ['హీరోను తొలగించండి', 'हीरो हटाएँ'],
        'inventory-panel-heading': ['🎒 సంచి', '🎒 थैला'],
        'stats-panel-heading': ['📊 హీరో గణాంకాలు', '📊 हीरो के आँकड़े'],
        'map-panel-heading': ['🗺️ ప్రపంచ పటం', '🗺️ दुनिया का नक्शा'],
        'quests-panel-heading': ['📜 పనులు', '📜 कार्य'],
        'btn-close-google-login': ['వద్దు', 'रद्द करें'],
        'password-offer-later': ['తర్వాత', 'बाद में']
    };

    /** The buttons of a fight, by the command each one runs. */
    const BY_COMBAT = {
        attack: ['⚔️ దాడి', '⚔️ हमला'],
        'healing spell': ['✨ స్వస్థత మంత్రం', '✨ उपचार मंत्र'],
        'heal party': ['💚 బృందాన్ని కోలుకోల్పించు', '💚 टोली को स्वस्थ करें'],
        'multiple strike': ['🌟 బహుళ దెబ్బ', '🌟 बहु वार'],
        shock: ['⚡ మెరుపు మంత్రం', '⚡ बिजली मंत्र'],
        inventory: ['🎒 వస్తువులు', '🎒 सामान'],
        defend: ['🛡️ రక్షణ', '🛡️ बचाव'],
        pray: ['🙏 ప్రార్థన', '🙏 प्रार्थना'],
        flee: ['🏃 పారిపో', '🏃 भागो']
    };

    /** Wording that lives in a placeholder rather than in a label. */
    const PLACEHOLDERS = {
        'cmd-input': ['ఆదేశం టైప్ చేయండి లేదా మాట్లాడండి…', 'आदेश लिखें या बोलें…'],
        'char-name': ['మీ హీరోకి ఒక ప్రత్యేక పేరు…', 'अपने हीरो का अनोखा नाम…']
    };

    const lang = () => {
        const value = String(w.Narration?.lang?.() || doc.documentElement.dataset.gameLanguage || 'en').slice(0, 2);
        return INDEX[value] === undefined ? 'en' : value;
    };

    const remember = element => {
        if (element.dataset.uiEnglish === undefined) element.dataset.uiEnglish = element.textContent;
        return element.dataset.uiEnglish;
    };

    const setText = (element, value) => {
        if (!element || value === undefined) return false;
        remember(element);
        const current = element.textContent;
        if (current === value) return false;
        // A label the game itself has changed since it was translated is its own
        // again — a counter, a toggle that rewrites its own words — and is never
        // overwritten by a translator that has fallen behind it.
        const mine = element.dataset.uiTranslated;
        if (mine !== undefined && current !== mine) return false;
        element.textContent = value;
        element.dataset.uiTranslated = value;
        return true;
    };

    const apply = (language = lang()) => {
        const column = INDEX[language];
        let changed = 0;
        doc.documentElement.dataset.uiLanguage = language;

        for (const [id, words] of Object.entries(BY_ID)) {
            const element = doc.getElementById(id);
            if (!element) continue;
            const label = column === undefined ? remember(element) : words[column];
            if (setText(element, label)) changed += 1;
        }
        // A fight's own buttons, and the marked headings, follow the same rule.
        for (const button of doc.querySelectorAll('#combat-actions [data-combat-command]')) {
            const words = BY_COMBAT[button.dataset.combatCommand];
            if (!words) continue;
            const label = column === undefined ? remember(button) : words[column];
            if (setText(button, label)) changed += 1;
        }
        for (const element of doc.querySelectorAll('[data-en]')) {
            const words = w.UILanguage?.extra?.[element.dataset.en];
            if (!words) continue;
            const label = column === undefined ? remember(element) : words[column];
            if (setText(element, label)) changed += 1;
        }
        for (const [id, words] of Object.entries(PLACEHOLDERS)) {
            const input = doc.getElementById(id);
            if (!input) continue;
            if (input.dataset.uiEnglishPlaceholder === undefined) input.dataset.uiEnglishPlaceholder = input.getAttribute('placeholder') || '';
            input.setAttribute('placeholder', column === undefined ? input.dataset.uiEnglishPlaceholder : words[column]);
            changed += 1;
        }
        return changed;
    };

    const UILanguage = {
        BY_ID,
        BY_COMBAT,
        PLACEHOLDERS,
        extra: {},
        lang,
        apply,
        /** A word a feature file wants translated: UILanguage.add({ 'Nearest well': ['…','…'] }). */
        add(rows) { Object.assign(this.extra, rows || {}); return apply(); }
    };

    w.UILanguage = UILanguage;

    const begin = () => {
        apply();
        w.addEventListener('bsu-language', () => apply());
        // A screen drawn later (a panel opened for the first time) is dressed once.
        for (const type of ['click']) {
            doc.addEventListener(type, () => {
                if (w.__uiLanguagePass) return;
                w.__uiLanguagePass = setTimeout(() => { w.__uiLanguagePass = null; apply(); }, 60);
            }, true);
        }
    };

    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', begin, { once: true });
    else begin();
    w.addEventListener('load', () => apply());
})();
