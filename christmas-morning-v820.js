/**
 * 8.20.0 — Christmas morning, on the day itself.
 *
 * The fair is open until tonight (India time), and every door that has a date
 * behind it can still be walked — a hero who only arrives on the twenty-fifth is
 * not locked out of the road. What was missing is the day itself: the twenty-fifth
 * played exactly like the twenty-fourth, and a player who opened the game on
 * Christmas morning found the same crier, the same doors and the same nothing-new.
 *
 * So the day gets one thing of its own, once a year and once a hero:
 *
 *   - Santa's Day Keeper stands at the tree and hands over a small parcel — coin,
 *     a hot stew and a keepsake — to anyone who walks up on the twenty-fifth, no
 *     twenty-five doors required;
 *   - the same keeper says plainly how much of the road is left and when the city
 *     closes, so nobody is surprised at midnight;
 *   - all of it is spoken and written in the language the player chose.
 *
 * It adds no overlay and no control: it is a command (`christmas morning`) and,
 * on the twenty-fifth, one line when the player first steps into Christmas City.
 * It never touches the Advent calendar's promises — the great present still needs
 * all twenty-five doors, and this is a different, smaller parcel.
 */
(() => {
    'use strict';
    if (typeof window === 'undefined' || window.ChristmasMorning) return;

    const w = window;
    const KEY = 'christmasMorning';
    const KEEPSAKE = {
        id: 'christmas day keepsake',
        name: 'Christmas Day Keepsake',
        type: 'treasure',
        value: 0,
        desc: 'A small brass bell from the tree at Starlight Fair, rung once on Christmas morning. It does nothing at all, and that is the point.'
    };

    const STEW = {
        id: 'cooked winter stew',
        name: 'Cooked Winter Stew',
        type: 'food',
        effect: 'heal',
        power: 70,
        value: 30,
        desc: 'A clay pot of stew, still hot. Eat it to restore health.'
    };

    const ROWS = {
        'xmas.morning.title': ['Christmas morning at the fair', 'స్టార్లైట్ సంతలో క్రిస్మస్ ఉదయం', 'स्टारलाइट मेले में क्रिसमस की सुबह'],
        'xmas.morning.open': [
            'It is Christmas morning. The lamps along Advent Row are still lit from last night, the tree is dressed to its top, and the crier has gone quiet for once. Say "christmas morning" at the tree for the keeper\'s parcel.',
            'క్రిస్మస్ ఉదయం వచ్చింది. అడ్వెంట్ వీధి దీపాలు ఇంకా వెలుగుతున్నాయి, చెట్టు మొత్తం అలంకరించబడింది, కోకిల ఒక్కసారి మౌనంగా ఉంది. చెట్టు దగ్గర "christmas morning" అని చెప్పి కాపరి బహుమతి తీసుకోండి.',
            'क्रिसमस की सुबह है। एडवेंट गली की लाइटें अब भी जल रही हैं, पेड़ पूरा सजा है, और सुनाने वाला एक बार चुप है। पेड़ के पास "christmas morning" कहकर रखवाले का तोहफ़ा लें।'
        ],
        'xmas.morning.parcel': [
            'The Day Keeper gives you a small parcel: {gold} gold, a hot winter stew, and a brass bell from the tree. "Keep it," she says. "It rings for the year you had."',
            'కాపరి ఒక చిన్న కట్ట కట్టి ఇస్తుంది: {gold} రూపాయలు, వేడి వింటర్ స్టూ, మరియు చెట్టు నుంచి ఒక ఇత్తడి గంట. "దీన్ని దాచుకో," అంటుంది ఆమె. "ఇది నీ ఏడాది కోసం మోగుతుంది."',
            'रखवाली एक छोटा पुलिंदा देती है: {gold} रुपये, गरम विंटर स्टू, और पेड़ से एक पीतल की घंटी। "इसे रख लो," वह कहती है। "यह तुम्हारे साल के लिए बजती है।"'
        ],
        'xmas.morning.already': [
            'The Day Keeper has already given you this year\'s parcel. "Once a year," she says, "and you were here for it."',
            'ఈ ఏడాది కట్ట ఇప్పటికే ఇచ్చింది కాపరి. "ఏడాదికి ఒకసారే," అంటుంది ఆమె, "ఈసారి నువ్వు ఉన్నావు."',
            'रखवाली इस साल का पुलिंदा दे चुकी है। "साल में एक बार," वह कहती है, "और इस बार तुम मौजूद थे।"'
        ],
        'xmas.morning.notToday': [
            'The keeper is not at the tree today. She comes on Christmas morning only. Say "christmas" to hear what the fair is doing instead.',
            'ఈరోజు కాపరి చెట్టు దగ్గర లేదు. క్రిస్మస్ ఉదయం మాత్రమే వస్తుంది. బదులుగా "christmas" అని అడగండి.',
            'आज रखवाली पेड़ के पास नहीं है। वह केवल क्रिसमस की सुबह आती है। इसके बजाय "christmas" कहें।'
        ],
        'xmas.morning.road': [
            'Of the twenty-five doors, {done} stand finished. {left} are still to walk, and the city closes after tonight — every door with a date behind it will open for you, so the road can be finished today. Santa\'s great present still asks for all twenty-five; this parcel asked only that you come.',
            'ఇరవై ఐదు తలుపుల్లో {done} పూర్తయ్యాయి. ఇంకా {left} నడవాలి, మరియు నగరం ఈ రాత్రి తర్వాత మూసుకుంటుంది — గతించిన తేదీ ఉన్న ప్రతి తలుపు ఈరోజు నీకు తెరుచుకుంటుంది, కాబట్టి దారి ఈరోజే పూర్తి చేయవచ్చు. సాంటా పెద్ద బహుమతికి ఇంకా ఇరవై ఐదూ కావాలి; ఈ కట్ట మాత్రం నువ్వు రావడమే అడిగింది.',
            'पच्चीस दरवाज़ों में से {done} पूरे हैं। {left} अब भी बाकी हैं, और शहर आज रात के बाद बंद हो जाएगा — जिनकी तारीख बीत चुकी है वे सब आज खुलेंगे, इसलिए रास्ता आज ही पूरा हो सकता है। सांता का बड़ा तोहफ़ा अब भी पच्चीसों माँगता है; यह पुलिंदा केवल यह माँगता था कि तुम आओ।'
        ]
    };
    try { w.Narration?.add?.(ROWS); } catch { /* a page without the narrator keeps English */ }

    const lang = () => String(w.Narration?.lang?.() || 'en').slice(0, 2);
    const words = (key, params = {}) => {
        const row = ROWS[key];
        if (!row) return key;
        const t = w.Narration?.t;
        if (typeof t === 'function') {
            try {
                const said = t(key, params);
                if (said && said !== key) return said;
            } catch { /* fall through to the table */ }
        }
        const column = ['en', 'te', 'hi'].indexOf(lang());
        return String(row[column < 0 ? 0 : column]).replace(/\{(\w+)\}/g, (whole, name) => (params[name] ?? ''));
    };

    const seasonal = () => w.SeasonalEvents;
    /** The same clock the fair reads, pinned by the tests and by the app's own day roll. */
    const clock = () => new Date();
    /** Christmas Day itself, by the same India-time clock the fair uses. */
    const isChristmasDay = () => {
        try {
            const parts = seasonal()?.parts?.(clock());
            return Boolean(parts && parts.m === 12 && parts.d === 25);
        } catch { return false; }
    };
    const fairOpen = () => {
        try { return Boolean(seasonal()?.activeEvents?.(clock()).some(event => event.id === 'christmas')); } catch { return false; }
    };
    /** Everything the game already knows about this hero's Advent year. */
    const advent = game => {
        const fromGame = game?.state?.player?.advent;
        if (fromGame && typeof fromGame === 'object') return fromGame;
        return w.AdventCalendar?.journal?.(game) || null;
    };

    const ChristmasMorning = {
        /** Whether the keeper is at the tree right now. */
        active() { return isChristmasDay() && fairOpen(); },

        /** Once a year, once a hero: the parcel Santa's keeper hands over. */
        given(game) {
            const mark = game?.state?.player?.advent?.morningOf;
            return Number(mark) === Number(seasonal()?.parts?.(clock())?.y || 0) && Boolean(game?.state?.player?.advent?.morningGift);
        },

        /** The words for the day, in the player's language. */
        line() { return words('xmas.morning.open'); },

        say(game, key, params = {}) {
            const text = words(key, params);
            try { game?.addNarrative?.(text, 'treasure'); } catch { /* the log is never worth a broken command */ }
            return false;
        },

        /** `christmas morning` — the keeper's parcel and the state of the road. */
        run(game) {
            if (!isChristmasDay()) { this.say(game, 'xmas.morning.notToday', {}); this.say(game, 'xmas.morning.road', this.road(game)); return true; }
            if (!fairOpen()) { this.say(game, 'xmas.morning.notToday', {}); return true; }
            if (this.given(game)) { this.say(game, 'xmas.morning.already', {}); return true; }
            const player = game?.state?.player;
            if (!player) return true;

            const gold = 25;
            player.gold = (player.gold || 0) + gold;
            try {
                if (typeof game.addItemToInventory === 'function') {
                    game.addItemToInventory(KEEPSAKE.id, { ...KEEPSAKE });
                    const items = w.WorldData && w.WorldData.items;
                    if (items) { items[STEW.id] ||= { ...STEW }; items[KEEPSAKE.id] ||= { ...KEEPSAKE }; }
                    game.addItemToInventory(STEW.id, { ...STEW });
                }
            } catch { /* an unusual save still gets the coin */ }

            player.advent ||= { year: seasonal()?.parts?.(clock())?.y, heard: {}, secret: {}, done: {}, gift: {} };
            player.advent.morningGift = Date.now();
            player.advent.morningOf = seasonal()?.parts?.(clock())?.y;
            try { w.MusicSystem?.playSFX?.('levelup'); } catch { /* no sound is still a present */ }
            this.say(game, 'xmas.morning.parcel', { gold });
            this.say(game, 'xmas.morning.road', this.road(game));
            try { game.updateHUD?.(); game.save?.(); } catch { /* saved on the next turn */ }
            return true;
        },

        /** How much of the Advent road is left, for the keeper's sentence. */
        road(game) {
            const journal = advent(game);
            const done = journal ? Object.keys(journal.done || {}).length : 0;
            const total = 25;
            return { done, left: Math.max(0, total - done) };
        },

        /** One line, once, when a hero first steps into the fair on the day. */
        greet(game) {
            if (!this.active()) return false;
            const where = String(game?.state?.location || '');
            if (!/^starlight_/.test(where) && !/christmas/i.test(where)) return false;
            const player = game?.state?.player;
            if (!player) return false;
            const year = Number(seasonal()?.parts?.(clock())?.y || 0);
            player.advent ||= { year, heard: {}, secret: {}, done: {}, gift: {} };
            if (Number(player.advent.greetedOn) === year) return false;
            player.advent.greetedOn = year;
            this.say(game, 'xmas.morning.open', {});
            return true;
        }
    };

    w.ChristmasMorning = ChristmasMorning;

    function install() {
        const game = w.Game;
        if (!game || game.__christmasMorning) return false;
        game.__christmasMorning = true;
        const older = game.processCommand.bind(game);
        game.processCommand = function (raw) {
            const text = String(raw || '').trim().toLowerCase();
            if (/^christmas (morning|day|keeper)$/.test(text)) return ChristmasMorning.run(this);
            return older(raw);
        };
        const enter = game.enterLocation.bind(game);
        game.enterLocation = function (id, seen) {
            const answer = enter(id, seen);
            try { ChristmasMorning.greet(this); } catch { /* a greeting is not worth a broken move */ }
            return answer;
        };
        return true;
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
    else install();
    w.addEventListener('load', install);
})();
