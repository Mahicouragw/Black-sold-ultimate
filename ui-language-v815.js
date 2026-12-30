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

    /**
     * 8.22.0 — the game screen's own labels, matched by their exact English text.
     * Each row is [Telugu, Hindi]; an empty Hindi entry keeps the English until
     * it is translated. Names of people and places stay in English. Reviewed by a
     * native speaker before release is still needed.
     */
    const BY_TEXT = {
        'Location actions:': ['స్థల చర్యలు:', ''],
        'Gift Shop': ['బహుమతుల దుకాణం', ''],
        'Diamonds': ['వజ్రాలు', ''],
        'Garden': ['తోట', ''],
        'Harvest': ['పంట కోత', ''],
        'Seed tray': ['విత్తన ట్రే', ''],
        'Walk the story road': ['కథా మార్గంలో నడవండి', ''],
        'Tap a direction for one step, or hold it to keep walking. Release to stop. With TalkBack, activate a button for one step': ['ఒక అడుగు వేయడానికి దిశను తాకండి, లేదా నడుస్తూ ఉండటానికి పట్టుకోండి. ఆపడానికి విడిచిపెట్టండి. TalkBack తో, ఒక అడుగుకు బటన్‌ను సక్రియం చేయండి.', ''],
        'Story or map destination': ['కథ లేదా మ్యాప్ గమ్యం', ''],
        'Walk toward destination': ['గమ్యం వైపు నడవండి', ''],
        'Hear the road afresh': ['మార్గాన్ని మళ్ళీ వినండి', ''],
        'Inspect living enemies': ['జీవించి ఉన్న శత్రువులను పరిశీలించండి', ''],
        'Use these buttons, the command input, the keyboard, TalkBack, or voice input. Every method runs the same combat command.': ['ఈ బటన్లు, ఆదేశ ఇన్‌పుట్, కీబోర్డ్, TalkBack లేదా వాయిస్ ఇన్‌పుట్ ఉపయోగించండి. ప్రతి పద్ధతి ఒకే పోరాట ఆదేశాన్ని నడుపుతుంది.', ''],
        'Saturday fair in the market': ['మార్కెట్‌లో శనివారం జాతర', ''],
        'What is left this Saturday': ['ఈ శనివారం మిగిలినది ఏమిటి', ''],
        "Take the fishwife's parcel": ['చేపల వ్యాపారి పొట్లాన్ని తీసుకో', ''],
        'Help the potter': ['కుమ్మరికి సహాయం చేయి', ''],
        '12 Lights: open tonight’s door': ['12 లైట్స్: ఈ రాత్రి తలుపు తెరువు', ''],
        '12 Lights: hear this door’s story': ['12 లైట్స్: ఈ తలుపు కథ వినండి', ''],
        '12 Lights: search this door’s room': ['12 లైట్స్: ఈ తలుపు గదిని వెతకండి', ''],
        '12 Lights: open this door’s present': ['12 లైట్స్: ఈ తలుపు బహుమతిని తెరువు', ''],
        '12 Lights: read all twenty-five doors': ['12 లైట్స్: ఇరవై ఐదు తలుపులన్నీ చదవండి', '']
    };
    // The same table, continued: gameplay labels (one row each, no icon needed).
    Object.assign(BY_TEXT, {
        "Tap a direction for one step, or hold it to keep walking. Release to stop. With TalkBack, activate a button for one step. Voice commands include “walk road”, “walk left” (west), “climb up”, and “open chat rooms”.": ["ఒక అడుగు వేయడానికి దిశను తాకండి, లేదా నడుస్తూ ఉండటానికి పట్టుకోండి. ఆపడానికి విడిచిపెట్టండి. TalkBack తో, ఒక అడుగుకు బటన్‌ను సక్రియం చేయండి. వాయిస్ ఆదేశాలు: “walk road”, “walk left” (పశ్చిమం), “climb up”, “open chat rooms”.", ''],
        "Look Around": ["చుట్టూ చూడండి", ''],
        "Look again": ["మళ్ళీ చూడండి", ''],
        "Look": ["చూడు", ''],
        "Where Am I": ["నేను ఎక్కడ ఉన్నాను", ''],
        "Map": ["మ్యాప్", ''],
        "The Realm Map": ["రాజ్య మ్యాప్", ''],
        "The realm map": ["రాజ్య మ్యాప్", ''],
        "Check ahead": ["ముందుకు చూడండి", ''],
        "Again": ["మళ్ళీ", ''],
        "Items": ["వస్తువులు", ''],
        "Items, gold and shops": ["వస్తువులు, బంగారం మరియు దుకాణాలు", ''],
        "Stats": ["గణాంకాలు", ''],
        "Quests": ["పనులు", ''],
        "Attack": ["దాడి", ''],
        "Defend": ["రక్షణ", ''],
        "Flee": ["పారిపో", ''],
        "Healing Spell": ["స్వస్థత మంత్రం", ''],
        "Spells": ["మంత్రాలు", ''],
        "Spell Book": ["మంత్రాల పుస్తకం", ''],
        "Multi Strike": ["బహుళ దెబ్బ", ''],
        "Fighting": ["పోరాటం", ''],
        "Help": ["సహాయం", ''],
        "Open help": ["సహాయం తెరువు", ''],
        "Speak": ["మాట్లాడు", ''],
        "Search": ["వెతుకు", ''],
        "Shop": ["దుకాణం", ''],
        "Achievements": ["విజయాలు", ''],
        "Racing": ["పరుగు పందెం", ''],
        "Guild": ["గిల్డ్", ''],
        "Companions": ["సహచరులు", ''],
        "My companions": ["నా సహచరులు", ''],
        "Your companions": ["మీ సహచరులు", ''],
        "Check fishing spot": ["చేపల స్థలాన్ని చూడండి", ''],
        "Cast fishing line": ["గాలం వేయండి", ''],
        "Cooking recipes": ["వంట వంటకాలు", ''],
        "Ingredient": ["పదార్థం", ''],
        "Cook selected ingredient": ["ఎంచుకున్న పదార్థంతో వండు", ''],
        "Rest — 10 Rupees": ["విశ్రాంతి — 10 రూపాయలు", ''],
        "Close": ["మూసివేయి", ''],
        "Back": ["వెనక్కి", ''],
        "Cancel": ["రద్దు", ''],
        "Send": ["పంపు", ''],
        "Copy": ["కాపీ చేయి", ''],
        "Show me": ["నాకు చూపించు", ''],
        "People here": ["ఇక్కడ ఉన్నవారు", ''],
        "Ask someone here": ["ఇక్కడ ఎవరినైనా అడగండి", ''],
        "Players": ["ఆటగాళ్ళు", ''],
        "Heroes": ["హీరోలు", ''],
        "Friends": ["స్నేహితులు", ''],
        "Chat Rooms": ["చాట్ గదులు", ''],
        "Everyone": ["అందరూ", ''],
        "Solo": ["ఒంటరిగా", ''],
        "Enemy": ["శత్రువు", ''],
        "Execute": ["అమలు చేయి", ''],
        "Battle Prayer": ["యుద్ధ ప్రార్థన", ''],
        "Down": ["కిందకు", ''],
        "Read it aloud": ["బిగ్గరగా చదువు", ''],
        "Send Gift": ["బహుమతి పంపు", ''],
        "Send Feedback": ["అభిప్రాయం పంపు", ''],
        "Tell a Friend": ["స్నేహితుడికి చెప్పు", ''],
        "Notifications": ["నోటిఫికేషన్లు", ''],
        "Social": ["సామాజికం", ''],
        "Ask for Friendship": ["స్నేహం అడగండి", ''],
        "Sign Out": ["సైన్ అవుట్", ''],
        "Getting started": ["ప్రారంభించడం", ''],
        "Wayfinder": ["దారి చూపేవాడు", ''],
        "Looking and walking": ["చూడటం మరియు నడవడం", ''],
        "If something goes wrong": ["ఏదైనా తప్పు జరిగితే", ''],
        "Gold to add": ["జోడించవలసిన బంగారం", ''],
        "Story clips": ["కథ క్లిప్‌లు", ''],
        "Kaliwasch Market Square": ["కాలివాష్ మార్కెట్ చతురస్రం", ''],
        "Tap a direction for one step, or hold it to keep walking. Release to stop. With TalkBack, activate a button for one step": ["ఒక అడుగు వేయడానికి దిశను తాకండి, లేదా నడుస్తూ ఉండటానికి పట్టుకోండి. ఆపడానికి విడిచిపెట్టండి. TalkBack తో, ఒక అడుగుకు బటన్‌ను సక్రియం చేయండి.", ''],
    });

    /** Patterns for labels that carry a name: the name stays English. */
    const BY_TEXT_PATTERNS = [
        [/^Talk to (.+)$/, (match, column) => column === 0 ? `${match[1]} తో మాట్లాడండి` : '']
    ];

    /** The game screen's labels, found by the screen they are on. */
    const GAME_SCREEN_IDS = ['game-screen', 'context-actions', 'room-speaker-actions', 'story-road', 'road-target'];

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
        // The game screen's own labels, by their exact English text.
        for (const id of GAME_SCREEN_IDS) {
            const root = doc.getElementById(id);
            if (!root) continue;
            for (const element of root.querySelectorAll('button, summary, label, h2, h3, p, span, strong, li, div')) {
                if (element.children.length) continue;
                const source = (element.dataset.uiEnglish ?? element.textContent ?? '').trim();
                if (!source) continue;
                // An icon before the words is kept as it is; the words are looked up.
                const icon = (source.match(/^[^\p{L}\p{N}“”‘’"']+/u) || [''])[0];
                const bare = source.slice(icon.length);
                let words = BY_TEXT[source] || BY_TEXT[bare];
                if (words && BY_TEXT[bare] && !BY_TEXT[source]) words = [words[0] ? icon + words[0] : '', words[1] ? icon + words[1] : ''];
                let patternLabel = null;
                if (!words) {
                    for (const [pattern, make] of BY_TEXT_PATTERNS) {
                        const match = pattern.exec(source);
                        if (match) { patternLabel = column === undefined ? null : make(match, column); words = [patternLabel, '']; break; }
                    }
                }
                if (!words) continue;
                const translated = column === undefined || !words[column] ? remember(element) : words[column];
                if (setText(element, translated)) changed += 1;
            }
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
        BY_TEXT,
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
        // The game draws its buttons and room text without a click, so a change in
        // the game's own screens is dressed too. Re-applying is idempotent: a label
        // already in its language is left alone, so this settles after one pass.
        const schedule = () => {
            if (w.__uiLanguagePass) return;
            w.__uiLanguagePass = setTimeout(() => { w.__uiLanguagePass = null; apply(); }, 60);
        };
        if (typeof MutationObserver === 'function' && doc.body) {
            new MutationObserver(schedule).observe(doc.body, { childList: true, subtree: true, characterData: true });
        }
    };

    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', begin, { once: true });
    else begin();
    w.addEventListener('load', () => apply());
})();
