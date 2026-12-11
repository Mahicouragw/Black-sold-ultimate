/* 8.06.0 — why a notice does not arrive with the game closed.
 *
 * The owner's report was the plain one: notices arrive while the game is open
 * and never while it is closed, and nothing anywhere says why. Everything in
 * the way round — the phone's permission, Google's address for this phone, the
 * account keeping that address, the sender holding a Google account, the moment
 * the notice is posted — used to fail quietly: every step answered `false` and
 * went on as if the player had simply nothing waiting.
 *
 * Every step that can be fixed from this page names the fix in plain words;
 * the file that does the fixing is named in ANDROID_RELEASE.md, not said aloud
 * to a player. This walks the way round, in order, and says where it stops. It never shows
 * the phone's address, never asks for a password, and never invents a fact: each
 * line is either what the phone answered, what the account answered, or what the
 * sender answered. The last line names the step to fix.
 */
(() => {
    'use strict';

    const clean = value => String(value == null ? '' : value).trim();
    const el = id => document.getElementById(id);
    const lang = () => String(window.Narration?.lang?.() || 'en').slice(0, 2);

    const ROWS = {
        'doctor.title': ['Notices, step by step', 'నోటీసులు, దశలవారీగా', 'सूचनाएँ, चरण दर चरण'],
        'doctor.app': ['This is the installed app, so the phone can be given an address.', 'ఇది ఫోన్‌లోని యాప్, కాబట్టి ఫోన్‌కు చిరునామా ఇవ్వగలరు.', 'यह फ़ोन का ऐप है, इसलिए फ़ोन को पता दिया जा सकता है।'],
        'doctor.web': ['This is the website in a browser. Phone notices need the installed app.', 'ఇది బ్రౌజర్‌లోని వెబ్‌సైట్. ఫోన్ నోటీసులకు యాప్ కావాలి.', 'यह ब्राउज़र में वेबसाइट है। फ़ोन सूचनाओं के लिए ऐप चाहिए।'],
        'doctor.allowed': ['The phone has allowed notices for this game.', 'ఈ ఆటకు ఫోన్ నోటీసులు అనుమతించింది.', 'फ़ोन ने इस खेल के लिए सूचनाएँ अनुमत की हैं।'],
        'doctor.denied': ['The phone has not allowed notices. Open the phone settings for this app and allow notifications.', 'ఫోన్ నోటీసులు అనుమతించలేదు. ఈ యాప్ కోసం ఫోన్ సెట్టింగ్‌లలో నోటీసులు అనుమతించండి.', 'फ़ोन ने सूचनाएँ अनुमत नहीं कीं। इस ऐप के लिए फ़ोन सेटिंग्स में सूचनाएँ चालू करें।'],
        'doctor.address': ['The phone has an address from Google, and it is kept on this phone only.', 'ఫోన్‌కు గూగుల్ నుండి చిరునామా వచ్చింది, అది ఈ ఫోన్‌లోనే ఉంటుంది.', 'फ़ोन को गूगल से पता मिला है, वह इसी फ़ोन में रहता है।'],
        'doctor.noAddress': ['No address yet. The phone gives one a few seconds after it opens; if none comes, the app was built without its Google services file.', 'ఇంకా చిరునామా లేదు. యాప్ తెరిచిన కొన్ని క్షణాల తర్వాత ఇస్తుంది; రాకపోతే యాప్‌లో గూగుల్ సేవల ఫైల్ లేదు.', 'अभी पता नहीं है। ऐप खुलने के कुछ क्षण बाद मिलता है; न आए तो ऐप में गूगल सेवा फ़ाइल नहीं है।'],
        'doctor.account': ['The account knows this phone, so a notice can find it.', 'ఖాతాకు ఈ ఫోన్ తెలుసు, కాబట్టి నోటీసు దాన్ని చేరుకోగలదు.', 'खाते को यह फ़ोन पता है, इसलिए सूचना इसे पा सकती है।'],
        'doctor.accountNo': ['The account does not know this phone', 'ఖాతాకు ఈ ఫోన్ తెలియదు', 'खाते को यह फ़ोन नहीं पता'],
        'doctor.senderOff': ['The sender is not ready: it has no Google account to post notices with.', 'పంపేది సిద్ధంగా లేదు: నోటీసులు పంపడానికి దానికి గూగుల్ ఖాతా లేదు.', 'भेजने वाला तैयार नहीं: सूचनाएँ भेजने के लिए उसके पास गूगल खाता नहीं है।'],
        'doctor.senderOn': ['The sender is ready and Google accepts its account.', 'పంపేది సిద్ధంగా ఉంది, గూగుల్ దాని ఖాతాను అంగీకరిస్తుంది.', 'भेजने वाला तैयार है और गूगल उसका खाता स्वीकार करता है।'],
        'doctor.senderUnreachable': ['The sender has a Google account, but Google did not answer it. The account may have been withdrawn, or the road to Google is closed from here.', 'పంపేదానికి గూగుల్ ఖాతా ఉంది, కానీ గూగుల్ సమాధానం ఇవ్వలేదు. ఖాతా ఉపసంహరించబడి ఉండవచ్చు, లేదా ఇక్కడి నుండి గూగుల్ చేరుకోలేకపోవచ్చు.', 'भेजने वाले के पास गूगल खाता है, पर गूगल ने उत्तर नहीं दिया। खाता हटा दिया गया हो, या यहाँ से गूगल तक रास्ता बंद हो।'],
        'doctor.senderUnknown': ['The sender could not be reached.', 'పంపేదిని చేరుకోలేకపోయాం.', 'भेजने वाले तक नहीं पहुँच सके।'],
        'doctor.sent': ['The sender took the request. A notice should arrive on this phone within a minute, even with the game closed.', 'పంపేది అభ్యర్థనను స్వీకరించింది. ఒక నిమిషంలో నోటీసు రావాలి, ఆట మూసినా.', 'भेजने वाले ने अनुरोध लिया। एक मिनट में सूचना आनी चाहिए, खेल बंद होने पर भी।'],
        'doctor.fixPhone': ['Fix this first: allow notifications for this app in the phone settings.', 'మొదట ఇది చేయండి: ఫోన్ సెట్టింగ్‌లలో ఈ యాప్‌కు నోటీసులు అనుమతించండి.', 'पहले यह करें: फ़ोन सेटिंग्स में इस ऐप के लिए सूचनाएँ अनुमत करें।'],
        'doctor.fixApp': ['Fix this first: open the installed app, not the website.', 'మొదట ఇది చేయండి: వెబ్‌సైట్ కాదు, ఫోన్‌లోని యాప్ తెరవండి.', 'पहले यह करें: वेबसाइट नहीं, फ़ोन का ऐप खोलें।'],
        'doctor.fixAccount': ['Fix this first: the game\'s online home has not been given its notices yet. It needs loading once by whoever runs the game; then open the game while signed in.', 'మొదట ఇది చేయండి: ఆట ఆన్‌లైన్ ఇంటికి ఇంకా నోటీసులు ఇవ్వలేదు. ఆటను నడిపేవారు ఒకసారి వాటిని ఎక్కించాలి; తర్వాత సైన్ ఇన్‌లో ఆటను తెరవండి.', 'पहले यह करें: खेल के ऑनलाइन घर को अभी सूचनाएँ नहीं मिली हैं। खेल चलाने वाले को एक बार इन्हें लोड करना होगा; फिर साइन इन रहते खेल खोलें।'],
        'doctor.fixSender': ['Fix this first: the notices sender has no Google account of its own. Whoever runs the game must give it one, then send the notice again.', 'మొదట ఇది చేయండి: నోటీసులు పంపేదానికి సొంత గూగుల్ ఖాతా లేదు. ఆటను నడిపేవారు ఒకటి ఇవ్వాలి, తర్వాత నోటీసును మళ్లీ పంపండి.', 'पहले यह करें: सूचनाएँ भेजने वाले का अपना गूगल खाता नहीं है। खेल चलाने वाले को एक देना होगा, फिर सूचना दोबारा भेजें।'],
        'doctor.good': ['Everything on the way is in place. If a notice still does not arrive, the phone is holding it back: check battery saving for this app.', 'దారిలో అంతా సిద్ధంగా ఉంది. అయినా నోటీసు రాకపోతే ఫోన్ దాన్ని ఆపుతోంది: ఈ యాప్ బ్యాటరీ ఆదా సెట్టింగ్ చూడండి.', 'रास्ते में सब ठीक है। फिर भी सूचना न आए तो फ़ोन उसे रोक रहा है: इस ऐप की बैटरी बचत सेटिंग देखें।']
    };
    try { window.Narration?.add?.(ROWS); } catch { /* the narrator is optional in a bare page */ }
    const t = key => {
        const row = ROWS[key];
        const nar = window.Narration;
        if (nar?.t && nar?.has?.(key)) return nar.t(key);
        if (!row) return key;
        const index = ['en', 'te', 'hi'].indexOf(lang());
        return row[index < 0 ? 0 : index] || row[0];
    };

    const plugin = () => {
        const found = window.Capacitor?.Plugins?.PushNotifications;
        return found && typeof found.register === 'function' ? found : null;
    };
    const senderUrl = () => {
        const data = clean(window.BLACK_SWORD_BACKEND_CONFIG?.dataUrl);
        return data ? data.replace(/bsu-data\/?$/, 'bsu-push') : '';
    };
    const addressOfPhone = () => clean(window.Push?.token || (() => {
        try { return localStorage.getItem('bsu_push_token_v1'); } catch { return ''; }
    })());

    const Doctor = {
        lines: [],
        verdict: '',

        add(level, text) { this.lines.push({ level, text }); return this; },

        paint() {
            const box = el('notices-doctor-out');
            const body = this.lines.map(line => `${line.level === 'ok' ? '✅' : line.level === 'warn' ? '⚠️' : '⛔'} ${line.text}`);
            if (box) {
                box.replaceChildren(...this.lines.map(line => {
                    const item = document.createElement('li');
                    item.className = `notice-step ${line.level}`;
                    item.textContent = line.text;
                    return item;
                }));
            }
            const status = el('settings-notifications-status');
            if (status && this.verdict) status.textContent = this.verdict;
            return body;
        },

        /** The whole way round, in the order a notice travels it. */
        async run() {
            this.lines = [];
            this.verdict = '';
            const service = plugin();
            const push = window.Push;
            let broke = '';

            if (service) this.add('ok', t('doctor.app'));
            else { this.add('bad', t('doctor.web')); broke = 'doctor.fixApp'; }

            if (service) {
                let permission = '';
                try {
                    const state = await service.checkPermissions?.();
                    permission = clean(state?.receive);
                    if (permission === 'prompt') {
                        const asked = await service.requestPermissions?.();
                        permission = clean(asked?.receive) || permission;
                    }
                } catch { permission = ''; }
                if (permission === 'granted') this.add('ok', t('doctor.allowed'));
                else if (!broke) { this.add('bad', t('doctor.denied')); broke = 'doctor.fixPhone'; }
                else this.add('warn', t('doctor.denied'));
            }

            let address = addressOfPhone();
            // No address yet: ask the phone for one now, and give Google a moment
            // to answer. This is the one step the doctor can repair by itself.
            if (!address && service && typeof window.Push?.register === 'function') {
                try { await window.Push.register(); } catch { /* the phone refused */ }
                for (let tries = 0; tries < 4 && !address; tries += 1) {
                    await new Promise(resolve => setTimeout(resolve, 400));
                    address = addressOfPhone();
                }
            }
            if (address) this.add('ok', t('doctor.address'));
            else {
                this.add('warn', t('doctor.noAddress'));
                if (!broke) broke = 'doctor.fixApp';
            }

            const client = window.OnlineSystem?.client;
            const me = window.OnlineSystem?.user;
            if (address && client && me?.id) {
                const kept = await window.Notifications?.keepToken?.(address);
                if (kept) this.add('ok', t('doctor.account'));
                else {
                    const why = clean(window.Notifications?.lastTokenError);
                    this.add('bad', `${t('doctor.accountNo')}${why ? ` — ${why}` : ''}.`);
                    if (!broke) broke = 'doctor.fixAccount';
                }
            } else if (!me?.id) {
                this.add('bad', `${t('doctor.accountNo')} — sign in on this phone first.`);
                if (!broke) broke = 'doctor.fixAccount';
            }

            const url = senderUrl();
            if (url) {
                let ready = null;
                try {
                    const response = await fetch(url, { method: 'GET', cache: 'no-store' });
                    ready = await response.json();
                } catch { ready = null; }
                if (ready?.ready === false) { this.add('bad', t('doctor.senderOff')); if (!broke) broke = 'doctor.fixSender'; }
                else if (ready?.ready === true) {
                    let google = '';
                    try {
                        const response = await fetch(`${url}?check=pass`, { method: 'GET', cache: 'no-store' });
                        google = clean((await response.json())?.google);
                    } catch { google = 'unreachable'; }
                    if (google === 'ready') this.add('ok', t('doctor.senderOn'));
                    else if (google === 'unreachable') { this.add('bad', t('doctor.senderUnreachable')); if (!broke) broke = 'doctor.fixSender'; }
                    else { this.add('bad', t('doctor.senderOff')); if (!broke) broke = 'doctor.fixSender'; }
                } else this.add('warn', t('doctor.senderUnknown'));
            } else this.add('warn', t('doctor.senderUnknown'));

            if (!broke && client && me?.id) {
                const posted = await window.Notifications?.testFromOutside?.();
                if (posted) this.add('ok', t('doctor.sent'));
                else {
                    const why = clean(window.Notifications?.lastOutside?.why);
                    this.add('bad', `${t('doctor.senderUnknown')}${why ? ` — ${why}` : ''}`);
                    broke = 'doctor.fixSender';
                }
            }

            this.verdict = broke ? t(broke) : t('doctor.good');
            this.paint();
            try { window.Notifications?.say?.(this.verdict, broke ? 'system' : 'treasure'); } catch { /* no log */ }
            return { lines: [...this.lines], verdict: this.verdict };
        },

        start() {
            if (this.started) return this;
            this.started = true;
            const button = el('btn-notices-doctor');
            if (button && !button.dataset.bound) {
                button.dataset.bound = '1';
                button.addEventListener('click', () => { void this.run(); });
            }
            return this;
        }
    };

    window.NoticesDoctor = Doctor;
    Doctor.start();
    document.addEventListener('DOMContentLoaded', () => Doctor.start());
})();
