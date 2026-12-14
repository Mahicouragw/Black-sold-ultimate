/**
 * 8.13.0 — where you walked, said in the language you chose.
 *
 * <p>The owner's report: walking south said nothing useful. "Going South" in
 * English, no place name, no directions — and the directions switch in Settings
 * made no difference.
 *
 * <p>Three faults were behind it, and all three are fixed elsewhere:
 *
 *   1. `Game.emitGameEvent` set `_audioNarrationHandled` before writing to the
 *      log, which is the flag that tells the log reader "this has been spoken
 *      already". With a reader installed the reader therefore skipped the line,
 *      and the event queued only the footstep. Walking had a sound and no words.
 *   2. The log reader dropped every `location` line while a walk was in progress.
 *   3. The core movement text dropped the exit list whenever the feet were
 *      moving, whatever the Settings switch said, and a revisit with the switch
 *      off reduced the sentence to a bare English place name.
 *
 * <p>What is left for this module is the language itself. A Telugu sentence with
 * an English place in the middle ("మీరు దక్షిణం వైపు నడిచి West Forest
 * చేరుకున్నారు") is half a sentence, and a Telugu voice reading English words is
 * not words. The places a new hero walks first are given their own Telugu and
 * Hindi names here, and `Narration.t` says them. Nothing else is touched: a place
 * without a name in a language keeps its English name rather than an invention.
 */
(() => {
    'use strict';

    /** The roads a new hero walks first, and the places they lead to. */
    const NAMES = {
        'Kaliwasch': ['కాళీవాష్', 'कालीवाश'],
        'Kaliwasch City': ['కాళీవాష్ నగరం', 'कालीवाश नगर'],
        'West Forest': ['పడమటి అడవి', 'पश्चिमी वन'],
        'Great Forest': ['గొప్ప అడవి', 'विशाल वन'],
        'Eastern Ruins': ['తూర్పు శిథిలాలు', 'पूर्वी खंडहर'],
        'Southern Swamp': ['దక్షిణ చిత్తడి', 'दक्षिणी दलदल'],
        "Witch's Hut": ['మంత్రగత్తె గుడిసె', 'चुड़ैल की झोपड़ी'],
        'Goblin Camp': ['గోబ్లిన్ శిబిరం', 'गोब्लिन शिविर'],
        'Dungeon Entrance': ['చీకటి గుహ ద్వారం', 'कालकोठरी का द्वार'],
        'The Depths': ['లోతైన గుహలు', 'गहराइयाँ'],
        'Grand Temple': ['మహా దేవాలయం', 'महा मंदिर'],
        'Mountains': ['పర్వతాలు', 'पहाड़'],
        'Royal Palace': ['రాజ భవనం', 'राजमहल'],
        'Market Square': ['సంత చౌక్', 'बाज़ार चौक'],
        'Ribbon Ice Pond': ['రిబ్బన్ మంచు చెరువు', 'रिबन बर्फ़ ताल'],
        'Starlight Square': ['నక్షత్రాల చౌక్', 'तारों का चौक'],
        'Christmas City': ['క్రిస్మస్ నగరం', 'क्रिसमस नगर'],
        'Sunward Plains': ['సూర్య దిశ మైదానాలు', 'सूर्य दिशा के मैदान']
    };

    /**
     * The streets of the four cities. Every city road is written as
     * "City — Street", and the street part is one of thirty known names, so the
     * whole road can be said in the chosen language instead of half of it.
     */
    const STREETS = {
        'North Gate': ['ఉత్తర ద్వారం', 'उत्तरी द्वार'],
        'House Lane': ['ఇళ్ల సందు', 'मकानों की गली'],
        'Baker Street': ['బేకర్ వీధి', 'बेकर गली'],
        'Blacksmith Row': ['కమ్మరి వీధి', 'लोहार की कतार'],
        'Marketplace': ['సంత', 'बाज़ार'],
        'Potion Shop': ['ఔషధ దుకాణం', 'औषधि दुकान'],
        'South Houses': ['దక్షిణ ఇళ్లు', 'दक्षिणी मकान'],
        'Temple Road': ['దేవాలయ రోడ్డు', 'मंदिर मार्ग'],
        'Auralis Plaza': ['ఆరలిస్ ప్రాంగణం', 'औरालिस चौक'],
        'Palace Avenue': ['రాజభవన మార్గం', 'महल मार्ग'],
        'Royal Palace Gate': ['రాజభవన ద్వారం', 'शाही महल द्वार'],
        'Companion Academy': ['సహచర అకాడమీ', 'साथी अकादमी'],
        'Guild Street': ['సంఘ వీధి', 'संघ गली'],
        'Hero Hall': ['వీరుల మందిరం', 'वीरों का हॉल'],
        'Library Walk': ['గ్రంథాలయ నడక', 'पुस्तकालय पथ'],
        'Mage Quarter': ['మాంత్రికుల ప్రాంతం', 'जादूगर मोहल्ला'],
        'Enchantment Arcade': ['మంత్ర గలియారా', 'मंत्र गलियारा'],
        'East Gate': ['తూర్పు ద్వారం', 'पूर्वी द्वार'],
        'Garden Path': ['తోట దారి', 'बगीचे का रास्ता'],
        'Fountain Square': ['ఫవ్వారా చౌక్', 'फ़व्वारे का चौक'],
        'West Houses': ['పడమటి ఇళ్లు', 'पश्चिमी मकान'],
        'Armorer Row': ['కవచ వీధి', 'कवच कारीगरों की पंक्ति'],
        'Food Market': ['ఆహార సంత', 'खाने का बाज़ार'],
        'Caravan Yard': ['బాటసారుల ప్రాంగణం', 'कारवाँ आँगन'],
        'West Gate': ['పడమటి ద్వారం', 'पश्चिमी द्वार'],
        'Canal Walk': ['కాలువ నడక', 'नहर पथ'],
        'Old House Road': ['పాత ఇళ్ల రోడ్డు', 'पुराने मकानों की सड़क'],
        'Watch Barracks': ['కాపలా శిబిరం', 'पहरा छावनी'],
        'Grand Square': ['గొప్ప చౌక్', 'विशाल चौक'],
        'Capital Waystone': ['రాజధాని మార్గశిల', 'राजधानी मार्ग पत्थर'],
        'Tavern Street': ['పానశాల వీధి', 'सराय गली'],
        'North Street': ['ఉత్తర వీధి', 'उत्तरी गली'],
        'East Street': ['తూర్పు వీధి', 'पूर्वी गली'],
        'West Street': ['పడమటి వీధి', 'पश्चिमी गली'],
        'South Street': ['దక్షిణ వీధి', 'दक्षिणी गली'],
        'Shop Row': ['దుకాణాల వరుస', 'दुकानों की कतार'],
        'Guild Hall': ['సంఘ మందిరం', 'संघ भवन'],
        'Temple Street': ['దేవాలయ వీధి', 'मंदिर गली'],
        'Palace Street': ['భవన వీధి', 'महल गली'],
        'South Gate': ['దక్షిణ ద్వారం', 'दक्षिणी द्वार'],
        'House Lane & Estate Agency': ['ఇళ్ల సందు, భూమి కార్యాలయం', 'मकानों की गली, ज़मीन दफ़्तर']
    };

    /** The names the four cities carry at the front of their roads. */
    const CITIES = {
        'Kaliwasch': ['కాళీవాష్', 'कालीवाश'],
        'Aurora City': ['ఆరోరా నగరం', 'औरोरा नगर'],
        'Ironspire City': ['ఐరన్‌స్పయర్ నగరం', 'आयरनस्पायर नगर'],
        'Seabreeze City': ['సీబ్రీజ్ నగరం', 'सीब्रीज़ नगर'],
        'Kaliwasch Market Square': ['కాళీవాష్ సంత చౌక్', 'कालीवाश बाज़ार चौक']
    };

    /** What a place is, for a name nobody has written down yet. */
    const KINDS = {
        'Village': ['గ్రామం', 'गाँव'],
        'Forest': ['అడవి', 'वन'],
        'Plains': ['మైదానాలు', 'मैदान'],
        'Road': ['రోడ్డు', 'सड़क'],
        'Path': ['దారి', 'रास्ता'],
        'Cave': ['గుహ', 'गुफा'],
        'Temple': ['దేవాలయం', 'मंदिर'],
        'Camp': ['శిబిరం', 'शिविर'],
        'Ruins': ['శిథిలాలు', 'खंडहर'],
        'Swamp': ['చిత్తడి', 'दलदल'],
        'Mine': ['గని', 'खदान'],
        'Tower': ['గోపురం', 'मीनार'],
        'Square': ['చౌక్', 'चौक']
    };

    const INDEX = { te: 0, hi: 1 };
    const clean = value => String(value == null ? '' : value).trim();
    const lookup = (table, key, column) => table[key]?.[column] || '';

    /** The place's name in this language, or the name it already has. */
    function placeName(name, lang = 'te') {
        const column = INDEX[lang];
        if (column === undefined) return clean(name);
        const whole = clean(name);
        if (!whole) return whole;
        if (NAMES[whole] || CITIES[whole]) return lookup(NAMES, whole, column) || lookup(CITIES, whole, column);

        /** A name that ends in a plain kind word ("Whisper Path") says that word. */
        const withKind = text => {
            const words = String(text).split(' ');
            const kind = KINDS[words[words.length - 1]];
            return kind && words.length > 1 ? `${words.slice(0, -1).join(' ')} ${kind[column]}` : String(text);
        };

        // "City — Street": each half is a known name in its own right, and a half
        // that is not known is said as it is rather than guessed at.
        const split = whole.split(' — ');
        if (split.length === 2) {
            const head = lookup(CITIES, split[0], column) || lookup(NAMES, split[0], column) || split[0];
            const tail = lookup(STREETS, split[1], column) || lookup(NAMES, split[1], column) || withKind(split[1]);
            if (head !== split[0] || tail !== split[1]) return `${head} — ${tail}`;
        }
        return withKind(whole);
    }

    /** A whole movement sentence in the chosen language, by hand. */
    function sentence({ direction = '', place = '', exits = [], lang = 'te', revisit = false }) {
        const dirWord = window.Narration?.dir?.(direction, lang) || direction;
        const said = placeName(place, lang);
        const list = exits.map(exit => window.Narration?.dir?.(exit, lang) || exit);
        const joined = list.length ? `${list.slice(0, -1).join(', ')}${list.length > 1 ? (lang === 'hi' ? ' और ' : ' మరియు ') : ''}${list[list.length - 1]}` : '';
        if (lang === 'te') {
            const head = revisit ? `మీరు ${dirWord} వైపు వెళ్లి ${said} చేరుకున్నారు.` : `మీరు ${dirWord} వైపు నడిచి ${said} చేరుకున్నారు.`;
            return joined ? `${head} వెళ్లగల దిక్కులు: ${joined}.` : head;
        }
        if (lang === 'hi') {
            const head = revisit ? `आप ${dirWord} की ओर जाकर ${said} पहुँचे।` : `आप ${dirWord} की ओर चलकर ${said} पहुँचे।`;
            return joined ? `${head} जा सकने वाली दिशाएँ: ${joined}।` : head;
        }
        const head = revisit ? `You went ${direction} to ${place}.` : `You moved ${direction} to ${place}.`;
        return joined ? `${head} You can go ${list.join(', ')}.` : head;
    }

    const install = () => {
        const N = window.Narration;
        if (!N || N.__movementLanguage) return false;
        N.__movementLanguage = true;

        const oldT = N.t.bind(N);
        N.t = function (key, params = {}, lang = this.lang()) {
            const answer = oldT(key, params, lang);
            const column = INDEX[lang];
            if (column === undefined || typeof answer !== 'string') return answer;
            // Only the movement sentences carry a place name, and only the name
            // that was handed in is swapped — never a word that happens to match.
            const place = clean(params.place);
            if (!place || key.indexOf('move.') !== 0) return answer;
            const local = placeName(place, lang);
            if (!local || local === place) return answer;
            return answer.split(place).join(local);
        };
        return true;
    };

    /**
     * One button in Settings that says a movement sentence in the chosen
     * language. The owner asked whether Telugu is speaking at all; this answers
     * that question without him having to walk to find out.
     */
    function addSettingsTest() {
        const card = document.querySelector('#settings-panel .settings-card');
        if (!card || document.getElementById('btn-test-narrator-language')) return false;
        const button = document.createElement('button');
        button.type = 'button';
        button.id = 'btn-test-narrator-language';
        button.className = 'menu-btn';
        button.textContent = 'Test the narrator in my language';
        button.setAttribute('aria-label', 'Test the narrator in the language chosen in Settings');
        button.addEventListener('click', () => {
            const lang = String(window.Narration?.lang?.() || 'en').slice(0, 2);
            const tag = { te: 'te-IN', hi: 'hi-IN' }[lang] || 'en-US';
            const sample = sentence({ direction: 'south', place: 'West Forest', exits: ['north', 'east'], lang });
            const said = window.AudioManager?.playVoice?.(sample, { language: tag, priority: 'critical', channel: 'system' });
            if (!said) window.Narration?.say?.('The narrator is switched off. Turn on "Device voice and TTS" above, then press this button again.', 'system');
        });
        card.appendChild(button);
        return true;
    }

    window.MovementVoice = {
        NAMES,
        STREETS,
        placeName,
        sentence,
        install,
        addSettingsTest,
        get installed() { return Boolean(window.Narration?.__movementLanguage); }
    };

    const begin = () => { install(); addSettingsTest(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    window.addEventListener('load', begin);
})();
