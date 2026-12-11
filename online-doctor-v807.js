/* 8.07.0 — which part of the online game is not answering.
 *
 * The owner's report: "the game is not going, the game is not synchronised,
 * online services are not connected" — Ludo and Snakes & Ladders with a friend,
 * Carrom, Blackjack. The hall had one sentence for all of it: games with other
 * players are not available in this version. That sentence was true when no
 * game server was configured and false in every other case, so it explained
 * nothing.
 *
 * Three things have to answer for a match with another player:
 *
 *   1. the online home — saves, friends, chat, notices (bsu-data);
 *   2. the games room — the hall, the invitations, the dice, the moves (bsu-game);
 *   3. a Google sign-in, which is the pass the games room accepts.
 *
 * This asks each one and says what it answered. Plain words only: a player is
 * never shown the name of a file, a table or a function. The technical names
 * live in ANDROID_RELEASE.md, where the owner fixes them.
 */
(() => {
    'use strict';

    const clean = value => String(value == null ? '' : value).trim();
    const el = id => document.getElementById(id);
    const lang = () => String(window.Narration?.lang?.() || 'en').slice(0, 2);

    const ROWS = {
        'online.title': ['Online games, step by step', 'ఆన్‌లైన్ ఆటలు, దశలవారీగా', 'ऑनलाइन खेल, चरण दर चरण'],
        'online.data': ['The online home answers. Saves, friends, chat and notices can be reached.', 'ఆన్‌లైన్ ఇల్లు సమాధానం ఇస్తోంది. సేవ్‌లు, స్నేహితులు, చాట్, నోటీసులు చేరుకోగలవు.', 'ऑनलाइन घर उत्तर दे रहा है। सेव, मित्र, चैट और सूचनाएँ पहुँच में हैं।'],
        'online.dataNo': ['The online home does not answer, so nothing online works: saves, friends, chat, notices, and games with another player.', 'ఆన్‌లైన్ ఇల్లు సమాధానం ఇవ్వడం లేదు, కాబట్టి ఆన్‌లైన్‌లో ఏదీ నడవదు: సేవ్‌లు, స్నేహితులు, చాట్, నోటీసులు, ఇతర ఆటగాడితో ఆట.', 'ऑनलाइन घर उत्तर नहीं दे रहा, इसलिए ऑनलाइन कुछ नहीं चलेगा: सेव, मित्र, चैट, सूचनाएँ, और दूसरे खिलाड़ी के साथ खेल।'],
        'online.server': ['The games room answers, so a match with another player can be shared and kept in step.', 'ఆటల గది సమాధానం ఇస్తోంది, కాబట్టి ఇతర ఆటగాడితో మ్యాచ్ పంచుకోవచ్చు, అది అనుసంధానంగా ఉంటుంది.', 'खेल कक्ष उत्तर दे रहा है, इसलिए दूसरे खिलाड़ी के साथ मैच साझा हो सकता है और तालमेल में रहेगा।'],
        'online.serverNo': ['The games room does not answer. Games against the computer work; a match with another player cannot start or stay in step.', 'ఆటల గది సమాధానం ఇవ్వడం లేదు. కంప్యూటర్‌తో ఆటలు నడుస్తాయి; ఇతర ఆటగాడితో మ్యాచ్ మొదలుకాదు, అనుసంధానంగా ఉండదు.', 'खेल कक्ष उत्तर नहीं दे रहा। कंप्यूटर के साथ खेल चलते हैं; दूसरे खिलाड़ी के साथ मैच शुरू नहीं होगा और तालमेल में नहीं रहेगा।'],
        'online.google': ['This phone is signed in with Google, which is the pass the games room asks for.', 'ఈ ఫోన్ గూగుల్‌తో సైన్ ఇన్ అయింది, ఆటల గది అడిగే పాస్ అదే.', 'यह फ़ोन गूगल से साइन इन है, खेल कक्ष यही पास माँगता है।'],
        'online.guest': ['This phone is not signed in with Google. Guests play against the computer; a match with another player needs the sign-in.', 'ఈ ఫోన్ గూగుల్‌తో సైన్ ఇన్ కాలేదు. అతిథులు కంప్యూటర్‌తో ఆడతారు; ఇతర ఆటగాడితో మ్యాచ్‌కు సైన్ ఇన్ కావాలి.', 'यह फ़ोन गूगल से साइन इन नहीं है। मेहमान कंप्यूटर के साथ खेलते हैं; दूसरे खिलाड़ी के साथ मैच के लिए साइन इन चाहिए।'],
        'online.lobby': ['The games room took this hero by name, so an invitation will reach the other player.', 'ఆటల గది ఈ హీరో పేరును తీసుకుంది, కాబట్టి ఆహ్వానం మరో ఆటగాడిని చేరుతుంది.', 'खेल कक्ष ने इस हीरो का नाम लिया, इसलिए निमंत्रण दूसरे खिलाड़ी तक पहुँचेगा।'],
        'online.lobbyNo': ['The games room answered, but it would not take this hero: ', 'ఆటల గది సమాధానం ఇచ్చింది, కానీ ఈ హీరోను తీసుకోలేదు: ', 'खेल कक्ष ने उत्तर दिया, पर इस हीरो को नहीं लिया: '],
        'online.fixGuest': ['Fix this first: sign in with Google from the title screen.', 'మొదట ఇది చేయండి: టైటిల్ స్క్రీన్‌లో గూగుల్‌తో సైన్ ఇన్ చేయండి.', 'पहले यह करें: टाइटल स्क्रीन से गूगल में साइन इन करें।'],
        'online.fixData': ['Fix this first: the online home has to be switched on for this game.', 'మొదట ఇది చేయండి: ఈ ఆటకు ఆన్‌లైన్ ఇల్లు ఆన్ చేయాలి.', 'पहले यह करें: इस खेल के लिए ऑनलाइन घर चालू करना होगा।'],
        'online.fixServer': ['Fix this first: the games room has to be switched on for this game.', 'మొదట ఇది చేయండి: ఈ ఆటకు ఆటల గది ఆన్ చేయాలి.', 'पहले यह करें: इस खेल के लिए खेल कक्ष चालू करना होगा।'],
        'online.good': ['Every part answers. Another player can be invited, and the match will stay in step.', 'అన్ని భాగాలు సమాధానం ఇస్తున్నాయి. మరో ఆటగాడిని ఆహ్వానించవచ్చు, మ్యాచ్ అనుసంధానంగా ఉంటుంది.', 'सभी हिस्से उत्तर दे रहे हैं। दूसरे खिलाड़ी को बुलाया जा सकता है, मैच तालमेल में रहेगा।']
    };
    try { window.Narration?.add?.(ROWS); } catch { /* the narrator is optional */ }
    const t = key => {
        const row = ROWS[key];
        if (!row) return key;
        const index = ['en', 'te', 'hi'].indexOf(lang());
        return row[index < 0 ? 0 : index] || row[0];
    };

    const config = () => window.BLACK_SWORD_BACKEND_CONFIG || {};

    const Doctor = {
        lines: [],
        verdict: '',

        add(level, text) { this.lines.push({ level, text }); return this; },

        paint() {
            const box = el('online-doctor-out');
            if (box) box.replaceChildren(...this.lines.map(line => {
                const item = document.createElement('li');
                item.className = `notice-step ${line.level}`;
                item.textContent = line.text;
                return item;
            }));
            const status = el('settings-online-status');
            if (status && this.verdict) status.textContent = this.verdict;
        },

        /** Ask one address whether it answers. Never throws, never prints a body. */
        async ask(url) {
            if (!url) return null;
            try {
                const controller = new AbortController();
                const timer = setTimeout(() => controller.abort(), 7000);
                try {
                    const response = await fetch(url, { method: 'GET', cache: 'no-store', signal: controller.signal });
                    if (!response.ok) return { ok: false, status: response.status };
                    return await response.json();
                } finally { clearTimeout(timer); }
            } catch { return { ok: false, status: 0 }; }
        },

        async run() {
            this.lines = [];
            this.verdict = '';
            let broke = '';

            // 1. the online home
            const home = await this.ask(config().dataUrl);
            if (home?.ok) this.add('ok', t('online.data'));
            else { this.add('bad', t('online.dataNo')); broke = 'online.fixData'; }

            // 2. the sign-in the games room accepts
            let signedIn = false;
            try { signedIn = Boolean(window.firebase?.auth?.().currentUser); } catch { signedIn = false; }
            if (signedIn) this.add('ok', t('online.google'));
            else { this.add('warn', t('online.guest')); if (!broke) broke = 'online.fixGuest'; }

            // 3. the games room
            const room = await this.ask(config().gameServerUrl);
            if (room?.ok && room.database !== false) this.add('ok', t('online.server'));
            else { this.add('bad', t('online.serverNo')); if (!broke) broke = 'online.fixServer'; }

            // 4. a real hello from the games room, in this hero's name
            if (signedIn && room?.ok) {
                const Server = window.BSUServer;
                if (Server?.call) {
                    const answer = await Server.call('hall_poll', { name: clean(window.Game?.state?.player?.name || 'Hero').slice(0, 24) });
                    if (answer?.ok) this.add('ok', t('online.lobby'));
                    else {
                        const why = clean(answer?.error).replace(/_/g, ' ');
                        this.add('bad', `${t('online.lobbyNo')}${why || 'no answer'}`);
                        if (!broke) broke = 'online.fixServer';
                    }
                }
            }

            this.verdict = broke ? t(broke) : t('online.good');
            this.paint();
            try { window.Notifications?.say?.(this.verdict, broke ? 'system' : 'treasure'); } catch { /* no log */ }
            return { lines: [...this.lines], verdict: this.verdict };
        },

        start() {
            if (this.started) return this;
            this.started = true;
            const button = el('btn-online-doctor');
            if (button && !button.dataset.bound) {
                button.dataset.bound = '1';
                button.addEventListener('click', () => { void this.run(); });
            }
            return this;
        }
    };

    window.OnlineDoctor = Doctor;
    Doctor.start();
    document.addEventListener('DOMContentLoaded', () => Doctor.start());
})();
