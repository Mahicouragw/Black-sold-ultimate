/* 8.01.0 — the forests stop reading like a form letter.
 *
 * Every wood in the world was described the same way: *"You reach the wilds of
 * Moonwood, a land of silver leaves and watchful ancient trees. The road promises
 * danger and discovery."* Two hundred places, one paragraph, with the place's name
 * and one noun changed. That is what the owner heard as machine-made.
 *
 * Here each wood is written from its own ground: a bank of short, concrete images
 * — the light through the canopy, what crosses the moss, what the air smells of,
 * what is watching — and a place is given three of them by a hash of its own name.
 * Neighbouring places therefore differ, the same place always reads the same way,
 * and no two woods in the world sound alike.
 *
 * The images exist in English, Telugu and Hindi, and the game shows the wood in the
 * language chosen in Settings. The place's own name still leads the line, because a
 * player who listens has to be told where they are.
 */
(() => {
    'use strict';

    const Game = () => window.Game;
    const clean = value => String(value == null ? '' : value).trim();
    const REGION = /forest|wood/i;

    /* One image, three languages. Nothing here names a place: the place names itself. */
    const IMAGES = [
        ['The canopy closes overhead and the light comes down in long green shafts.',
            'పైన చెట్ల కొమ్మలు మూసుకుపోయి, పచ్చని వెలుగు పొడవైన కిరణాలుగా కిందకి దిగుతుంది.',
            'ऊपर डालियाँ बंद हो जाती हैं और हरी रोशनी लंबी किरणों में नीचे उतरती है।'],
        ['Deer tracks stitch the mud between the roots, fresh and going north.',
            'వేర్ల మధ్య బురదపై జింక అడుగుల గుర్తులు తాజాగా ఉన్నాయి, అవి ఉత్తరం వైపు వెళ్తున్నాయి.',
            'जड़ों के बीच कीचड़ पर हिरण के ताज़े पदचिह्न हैं, वे उत्तर की ओर जाते हैं।'],
        ['Moss holds the stones so softly that a boot makes no sound here.',
            'రాళ్లను నాచు మెత్తగా పట్టుకున్నందున ఇక్కడ బూటు చప్పుడు చేయదు.',
            'काई पत्थरों को इतना नरम पकड़े है कि यहाँ जूता आवाज़ नहीं करता।'],
        ['The air smells of wet bark, broken pine and last night’s rain.',
            'గాలిలో తడి బెరడు, విరిగిన పైన్, నిన్న రాత్రి వర్షం వాసన ఉంది.',
            'हवा में गीली छाल, टूटे देवदार और पिछली रात की बारिश की गंध है।'],
        ['Something moves a branch three trees away and then thinks better of it.',
            'మూడు చెట్ల దూరంలో ఏదో కొమ్మను కదిలించి, ఆ తర్వాత ఆగిపోతుంది.',
            'तीन पेड़ दूर कोई डाल हिलाता है और फिर रुक जाता है।'],
        ['A stream runs somewhere out of sight, and the sound arrives before the water does.',
            'ఎక్కడో కనిపించని వాగు ప్రవహిస్తోంది; నీళ్లకన్నా ముందే ఆ చప్పుడు వస్తుంది.',
            'कहीं छिपी धारा बह रही है; पानी से पहले उसकी आवाज़ आती है।'],
        ['Deadfall lies where the last storm left it, already bearded with moss.',
            'గత తుపాను విరిచిన కొమ్మలు అక్కడే పడి ఉన్నాయి, వాటిపై ఇప్పటికే నాచు పెరిగింది.',
            'पिछले तूफ़ान में गिरी शाखाएँ वहीं पड़ी हैं, उन पर काई उग आई है।'],
        ['Fern uncurls from the bank in tight green coils, taller than the knee.',
            'ఒడ్డు నుంచి పాచి ఆకులు గట్టి పచ్చని చుట్టలుగా విచ్చుకుంటున్నాయి, మోకాలి కంటే పొడవుగా.',
            'किनारे से फर्न गहरे हरे कुंडलों में खुलता है, घुटने से ऊँचा।'],
        ['An owl keeps the afternoon in one closed eye and does not trouble to hide.',
            'ఒక గుడ్లగూబ మూసిన కన్నుతో మధ్యాహ్నాన్ని కాపాడుతోంది; దాక్కోవడానికి ఇష్టపడదు.',
            'एक उल्लू बंद आँख से दोपहर सँभालता है और छिपने का कष्ट नहीं करता।'],
        ['Wind turns the whole roof of the wood at once, like a hand over wheat.',
            'గాలి అడవి పైకప్పును ఒకేసారి తిప్పుతుంది, గోధుమపై చేయి వేసినట్టు.',
            'हवा पूरी छत को एक साथ मोड़ देती है, जैसे गेहूँ पर हाथ।'],
        ['A ring of pale mushrooms marks where something old was cut down.',
            'పాండు రంగు పుట్టగొడుగుల వలయం, ఇక్కడ పాత కాలంలో ఏదో నరికినట్టు చెబుతోంది.',
            'हल्के रंग के मशरूम का घेरा बताता है कि यहाँ कभी कुछ पुराना काटा गया था।'],
        ['Survey stones stand half-swallowed by the ground, their numbers worn flat.',
            'సర్వే రాళ్లు నేలలో సగం దిగిపోయాయి, వాటిపై సంఖ్యలు అరిగిపోయాయి.',
            'सर्वे के पत्थर आधे ज़मीन में धँसे हैं, उनके अंक घिस गए हैं।'],
        ['The wood is quiet in the way a room is quiet when someone has just stopped talking.',
            'ఎవరో మాట్లాడటం ఆపిన గదిలో ఉన్న నిశ్శబ్దం లాగా ఇక్కడ నిశ్శబ్దం ఉంది.',
            'जंगल ऐसे चुप है जैसे कोई बात रोक देने के बाद कमरा चुप हो जाता है।'],
        ['Pine resin beads on the bark and shines where the light finds it.',
            'బెరడుపై పైన్ జిగురు చుక్కలుగా ఉంది, వెలుగు పడిన చోట మెరుస్తుంది.',
            'छाल पर देवदार का गोंद टपकता है और जहाँ रोशनी पड़ती है वहाँ चमकता है।'],
        ['A hunter’s blind of woven branches sits empty, and the ground beneath it is swept clean.',
            'అల్లిన కొమ్మల వేటగాడి దాక్కునే చోటు ఖాళీగా ఉంది, దాని కింద నేల శుభ్రంగా ఉంది.',
            'बुनी शाखाओं का शिकारी का छिपने का स्थान खाली है, उसके नीचे की ज़मीन साफ़ है।'],
        ['Scat and fur catch in the brambles: something large passed here before you did.',
            'పొదల్లో మలం, బొచ్చు చిక్కుకున్నాయి: మీకన్నా ముందే పెద్దది ఇక్కడ నుంచి వెళ్లింది.',
            'झाड़ियों में मल और बाल फँसे हैं: आपसे पहले कोई बड़ा जीव यहाँ से गया है।']
    ];

    /* The last line of a wood: the road, not the weather. */
    const ROADS = [
        ['The path here is trodden and easy to follow.',
            'ఇక్కడి దారి తొక్కబడి, సులభంగా అనుసరించగలిగేలా ఉంది.',
            'यहाँ का रास्ता रौंदा हुआ और आसानी से चलने योग्य है।'],
        ['The path narrows, and the trees stand closer together than they should.',
            'దారి ఇరుకైంది, చెట్లు ఉండాల్సిన దానికన్నా దగ్గరగా నిలబడ్డాయి.',
            'रास्ता सँकरा है, और पेड़ जितना होना चाहिए उससे ज़्यादा पास खड़े हैं।'],
        ['Branches have been cut back here recently, and the chips are still pale.',
            'ఇక్కడ కొమ్మలు ఇటీవలే కత్తిరించారు, చెక్క ముక్కలు ఇంకా లేత రంగులో ఉన్నాయి.',
            'यहाँ हाल ही में शाखाएँ काटी गई हैं, और छीलन अभी हल्की है।'],
        ['The way bends around an old root the size of a man’s waist.',
            'మనిషి నడుము పరిమాణం గల పాత వేరు చుట్టూ దారి వంగుతుంది.',
            'रास्ता मनुष्य की कमर जितनी मोटी पुरानी जड़ के चारों ओर मुड़ता है।'],
        ['Someone has stacked stones to mark the turn, and the top one is not yet weathered.',
            'మలుపును సూచించడానికి ఎవరో రాళ్లు పోగేశారు, పైన ఉన్నది ఇంకా గాలికి అరగలేదు.',
            'किसी ने मोड़ दिखाने के लिए पत्थर रखे हैं, और सबसे ऊपर वाला अभी घिसा नहीं है।']
    ];
    const DEEP = [
        ['The trees open for a moment and the sky is very high and very cold.',
            'క్షణం చెట్లు విచ్చుకుంటాయి, ఆకాశం చాలా ఎత్తుగా, చాలా చల్లగా ఉంది.',
            'पल भर के लिए पेड़ खुलते हैं और आकाश बहुत ऊँचा और बहुत ठंडा है।'],
        ['Snow lies in the shade where the sun has not reached all winter.',
            'ఎండ చేరని నీడలో చలికాలమంతా మంచు పడి ఉంది.',
            'जहाँ सारी सर्दी धूप नहीं पहुँची वहाँ छाया में बर्फ़ पड़ी है।']
    ];

    /** A stable number from a name, so a place always reads the same. */
    function hash(text, salt) {
        let value = 2166136261 ^ salt;
        for (let i = 0; i < text.length; i++) {
            value ^= text.charCodeAt(i);
            value = Math.imul(value, 16777619);
        }
        return (value >>> 0);
    }

    const Words = {
        IMAGES,
        ROADS,

        /** Is this a wood? */
        isForest(location) {
            return !!location && REGION.test(clean(location.region)) && !!clean(location.name);
        },

        /** The three languages for one place, composed once and kept. */
        of(id, location) {
            if (!location || !this.isForest(location)) return null;
            if (location.__words) return location.__words;
            const base = clean(id) || clean(location.name);
            // A place keeps its own words; the salt only moves a place whose three
            // images happened to match another's, so no two woods read alike.
            const seed = base + (location.__salt ? `#${location.__salt}` : '');
            const image = index => IMAGES[(hash(seed, 11 + index * 37) % IMAGES.length)];
            const first = image(0);
            let second = image(1);
            if (second === first) second = IMAGES[(IMAGES.indexOf(first) + 1) % IMAGES.length];
            const third = image(2);
            const road = ROADS[hash(seed, 907) % ROADS.length];
            const deep = DEEP[hash(seed, 1301) % DEEP.length];
            const name = clean(location.name);
            const extra = hash(seed, 4241) % 3 === 0 ? deep : road;
            const words = {
                en: `${name}. ${first[0]} ${second[0]} ${third[0]} ${extra[0]}`,
                te: `${name}. ${first[1]} ${second[1]} ${third[1]} ${extra[1]}`,
                hi: `${name}. ${first[2]} ${second[2]} ${third[2]} ${extra[2]}`
            };
            Object.defineProperty(location, '__words', { value: words, enumerable: false, configurable: true });
            return words;
        },

        /** The line in the language the game is being played in. */
        line(id, location, language) {
            const words = this.of(id, location);
            if (!words) return clean(location?.description);
            const lang = String(language || window.Narration?.lang?.() || 'en').slice(0, 2);
            return words[lang] || words.en;
        },

        /** Write the words into every wood: once, at load. */
        installWorld() {
            const locations = window.WorldData?.locations;
            if (!locations) return 0;
            let changed = 0;
            const said = new Set();
            const order = Object.keys(locations).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
            for (const id of order) {
                const location = locations[id];
                if (!this.isForest(location)) continue;
                let words = this.of(id, location);
                if (!words) continue;
                const body = text => text.slice(text.indexOf('. ') + 2);
                for (let salt = 1; salt <= 40 && said.has(body(words.en)); salt++) {
                    Object.defineProperty(location, '__salt', { value: salt, enumerable: false, configurable: true, writable: true });
                    delete location.__words;
                    words = this.of(id, location);
                }
                said.add(body(words.en));
                if (location.description !== words.en) {
                    location.descriptionOld = location.description;
                    location.description = words.en;
                    changed++;
                }
            }
            return changed;
        },

        /** Show the wood in the chosen language when the hero looks at it. */
        installReading(game) {
            if (!game || game.forestWordsInstalled) return false;
            game.forestWordsInstalled = true;
            const look = game.look?.bind(game);
            if (!look) return false;
            game.look = function () {
                const location = window.WorldData?.locations?.[this.state?.location];
                if (!location || !Words.isForest(location)) return look();
                const words = Words.of(this.state.location, location);
                const was = location.description;
                location.description = words?.[String(window.Narration?.lang?.() || 'en').slice(0, 2)] || was;
                try { return look(); } finally { location.description = was; }
            };
            return true;
        },

        install() {
            const game = Game();
            const changed = this.installWorld();
            if (game) this.installReading(game);
            return { changed };
        }
    };

    window.ForestWords = { Words, install: () => Words.install() };

    const begin = () => Words.install();
    if (window.WorldData) begin();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    let tries = 0;
    const retry = () => {
        if (window.WorldData && !window.Game?.forestWordsInstalled) Words.install();
        if (window.Game?.forestWordsInstalled) return;
        if (++tries > 60) return;
        setTimeout(retry, 250);
    };
    setTimeout(retry, 250);
})();
