/* 8.03.0 — The Bell Book: finding a person, and settling what passes between you.
 *
 * The owner asked for three things that were all the same thing: when a hero
 * wants to trade, to gift or to ask for friendship, the game must first help
 * them FIND the person — by name, spoken or typed, among friends or among
 * everyone walking the world — and then help them CHOOSE, by name, from the
 * hundreds of things in a bag and the thousands in the world. Typing an exact
 * hero name into a blank box was the old way, and it lost people.
 *
 * The book itself is a market-cross ledger: a hero writes a name into it, and
 * word goes out along the road. Under it are three leaves:
 *
 *   The Cloth   — a trade. Choose the hero, lay out what you give (items and
 *                 gold), then name what you ask in return, and seal it. Offers
 *                 waiting at your own door are listed here too, with Accept and
 *                 Decline beside each one, so nothing needs a command.
 *   The Parcel  — a gift. Same search, then a present from the bag: a chocolate,
 *                 a candy, a wrapped parcel, anything at all.
 *   The Hand    — a friend request. Same search; a hero is shown by name and
 *                 level and where they stand, never by any account mark.
 *
 * Everything settleable is settled on the server (create_trade_offer,
 * list_trade_offers, accept_trade_offer, respond_trade_offer), so no item is
 * ever minted by a screen. Offline, the road is simply closed, and the game
 * says so in its own words.
 *
 * Search is "smart" in the narrow sense that matters: spelling does not have to
 * be exact. A word, a part of a word, a plural, a missing letter or two — all
 * find the thing. The same search is behind the voice button, so a spoken name
 * lands in the same place a typed one does.
 */
(() => {
    'use strict';

    const w = window;
    const G = () => w.Game;
    const el = id => document.getElementById(id);
    const show = (node, on = true) => { if (node) node.classList.toggle('hidden', !on); };
    const esc = text => (w.Game?.escapeHTML
        ? w.Game.escapeHTML(String(text ?? ''))
        : String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
    const say = (text, type = 'system') => {
        if (!text) return Promise.resolve(false);
        if (w.Narration?.say) return w.Narration.say(text, type);
        G()?.addNarrative?.(text, type);
        return Promise.resolve(true);
    };
    const sfx = name => { try { w.MusicSystem?.playSFX?.(name); } catch { /* silence is fine */ } };
    const online = () => !!(w.OnlineSystem?.ready && w.OnlineSystem?.user?.id && w.OnlineSystem?.client);
    const me = () => w.OnlineSystem?.user?.id || '';
    const isOnline = hero => {
        const seen = hero?.last_seen ? new Date(hero.last_seen).getTime() : 0;
        return seen && Date.now() - seen < 10 * 60 * 1000;
    };

    const LINKS = {
        play: 'https://mahicouragw.github.io/Black-sold-ultimate/',
        web: 'https://black-sold-ultimate.vercel.app/',
        apk: 'https://github.com/Mahicouragw/Black-sold-ultimate/releases/download/android-latest/BlackSwordUltimate.apk'
    };

    /* ── lines the world speaks, in the three languages the game speaks ────── */
    const LINES = {
        'bell.noHero': [
            'Choose a hero first — search a name, or say one.',
            'మొదట ఒక హీరోను ఎంచుకోండి — పేరు వెతకండి, లేదా చెప్పండి.',
            'पहले एक हीरो चुनें — नाम खोजें, या बोलकर बताएँ।'],
        'bell.tradeSent': [
            'Word of the trade goes out along the road to {hero}. You offer {give}; you ask for {ask}. The offer is held open for ten minutes, and nothing moves until they lay their own hand on it.',
            '{hero} కి వర్తక ప్రతిపాదన రోడ్డు మీద సాగింది. మీరు {give} ఇస్తారు; మీరు {ask} అడుగుతున్నారు. ఈ ప్రతిపాదన పది నిమిషాలు తెరిచి ఉంటుంది, వాళ్లు ఒప్పుకునే వరకు ఏదీ కదలదు.',
            '{hero} के लिए सौदे का संदेश सड़क पर चल पड़ा। आप {give} देते हैं; आप {ask} माँगते हैं। यह प्रस्ताव दस मिनट खुला रहेगा, और जब तक वे हामी नहीं भरते, कुछ नहीं हिलेगा।'],
        'bell.giftSent': [
            'The shopkeeper wraps your {gift} a second time, in plainer paper, and the parcel goes out to {hero}. It waits there sealed, and what is inside is theirs to find.',
            'దుకాణదారు మీ {gift} ను మళ్లీ సాదా కాగితంలో కట్టి, ఆ పార్సెల్ {hero} కి పంపుతాడు. అది అక్కడ మూసి ఉంటుంది; లోపల ఏమి ఉందో వాళ్లే తెరిచి చూసుకోవాలి.',
            'दुकानदार आपका {gift} फिर से सादे कागज़ में लपेटकर {hero} के पास भेज देता है। वह वहाँ बंदा रहता है, और अंदर क्या है, यह वही खोलकर देखेंगे।'],
        'bell.settled': [
            'The trade is settled. You set your goods on the cloth, {hero} sets theirs beside them, and both hands are emptied at the same moment. What was theirs is yours now.',
            'వర్తకం పూర్తయింది. మీరు మీ వస్తువులు వస్త్రంపై పెట్టారు, {hero} తనవి పక్కన పెట్టారు, రెండు చేతులూ ఒకే క్షణంలో ఖాళీ అయ్యాయి. వాళ్లవి ఇప్పుడు మీవి.',
            'सौदा पूरा हुआ। आपने अपना माल कपड़े पर रखा, {hero} ने अपना बगल में रखा, और दोनों हाथ एक ही पल में खाली हो गए। जो उनका था, अब आपका है।'],
        'bell.declined': [
            'The offer from {hero} is declined and gone from the book.',
            '{hero} నుండి వచ్చిన ప్రతిపాదన తిరస్కరించబడింది, పుస్తకం నుండి తొలగిపోయింది.',
            '{hero} का प्रस्ताव ठुकरा दिया गया और बही से हट गया।'],
        'bell.friendSent': [
            'Your name is written into the book for {hero}. Word of it goes out along the road, and their answer will come back the same way.',
            '{hero} కోసం మీ పేరు పుస్తకంలో రాశారు. ఆ మాట రోడ్డు మీద సాగుతుంది; వాళ్ల సమాధానం అదే దారిని తిరిగి వస్తుంది.',
            'आपका नाम {hero} के लिए बही में लिख दिया गया। यह बात सड़क पर चल पड़ी, और उनका जवाब उसी रास्ते लौटेगा।'],
        'bell.offline': [
            'The road is closed just now — the world cannot be reached from here. Try again when the connection returns.',
            'ఇప్పుడు రోడ్డు మూసి ఉంది — ఇక్కడి నుండి ప్రపంచాన్ని చేరుకోలేము. కనెక్షన్ తిరిగి వచ్చాక ప్రయత్నించండి.',
            'अभी रास्ता बंद है — यहाँ से दुनिया तक नहीं पहुँचा जा सकता। कनेक्शन लौटने पर फिर कोशिश करें।'],
        'bell.friendMissing': [
            'No hero of that name walks the world. Check the spelling, or search a shorter part of the name.',
            'ఆ పేరుతో ఎవరూ ప్రపంచంలో లేరు. అక్షరాలు సరిచూసుకోండి, లేదా పేరులో చిన్న భాగాన్ని వెతకండి.',
            'उस नाम का कोई हीरो इस दुनिया में नहीं है। अक्षर जाँचें, या नाम का छोटा हिस्सा खोजें।']
    };

    /* ── spelling does not have to be exact ───────────────────────────────── */
    const norm = value => String(value == null ? '' : value)
        .toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[’‘`]/g, "'")
        .replace(/[^a-z0-9\u0C00-\u0C7F\u0900-\u097F' ]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    /** Edit distance, abandoned early when it cannot come in under `cap`. */
    function distance(a, b, cap = 3) {
        if (a === b) return 0;
        if (Math.abs(a.length - b.length) > cap) return cap + 1;
        let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
        for (let i = 1; i <= a.length; i++) {
            const current = [i];
            let best = i;
            for (let j = 1; j <= b.length; j++) {
                current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
                if (current[j] < best) best = current[j];
            }
            if (best > cap) return cap + 1;
            previous = current;
        }
        return previous[b.length];
    }

    /** 0 for no match, higher for a better one. Typed and spoken words both land here. */
    function score(name, query) {
        const q = norm(query);
        if (!q) return 0;
        const n = norm(name);
        if (!n) return 0;
        if (n === q) return 120;
        if (n.startsWith(q)) return 100 - Math.min(20, n.length - q.length);
        if (new RegExp(`\\b${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(n)) return 90;
        if (n.includes(q)) return 78;
        if (n.replace(/'/g, '').includes(q.replace(/'/g, ''))) return 74;
        const qTokens = q.split(' ').filter(Boolean);
        const nTokens = n.split(' ');
        const hits = qTokens.filter(token => nTokens.some(word => word.startsWith(token) || word.includes(token))).length;
        if (hits && hits === qTokens.length) return 66;
        if (hits) return 52 + hits;
        // One or two letters out: "Ravn" for "Raven", "longswrod" for "longsword".
        if (q.length >= 4) {
            const near = distance(n, q, 2);
            if (near <= 2) return 44 - near * 4;
            // A missing letter is commonest at the end of a spoken word, so compare
            // the word's opening with what was said: "ravn" against "raven".
            const allowance = q.length >= 5 ? 2 : 1;
            for (const word of nTokens) {
                if (word.length < 3) continue;
                const opening = word.slice(0, q.length + 2);
                if (distance(opening, q, allowance) <= allowance) return 40;
                if (q.length >= 3 && distance(word.slice(0, q.length), q, allowance) <= allowance) return 38;
            }
        }
        return 0;
    }

    const rank = (rows, query) => {
        if (!query) return rows;
        return rows
            .map(row => ({ row, at: score(row.display_name || row.name || '', query) }))
            .filter(hit => hit.at > 0)
            .sort((a, b) => b.at - a.at)
            .map(hit => hit.row);
    };

    /* ── the voice button: say the name, the same search runs ─────────────── */
    const Voice = {
        supported() { return !!(w.SpeechRecognition || w.webkitSpeechRecognition); },
        listen(input, status, onHeard) {
            const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition;
            const note = text => { if (status) status.textContent = text; };
            if (!Recognition) {
                note('This device cannot hear you. Type the name instead.');
                return false;
            }
            try {
                const hearing = new Recognition();
                hearing.lang = w.VoiceCommands?.language || 'en-IN';
                hearing.continuous = false;
                hearing.interimResults = false;
                hearing.maxAlternatives = 1;
                hearing.onresult = event => {
                    const heard = String(event?.results?.[0]?.[0]?.transcript || '').trim();
                    if (!heard) return;
                    if (input) {
                        input.value = heard;
                        input.dispatchEvent(new Event('input', { bubbles: true }));
                    }
                    onHeard?.(heard);
                };
                // A word not caught is not an error worth reading out over the world.
                hearing.onerror = () => { note(''); };
                hearing.start();
                return true;
            } catch {
                note('This device cannot hear you just now. Type the name instead.');
                return false;
            }
        },
        wire(buttonId, inputId, statusId, onHeard) {
            const button = el(buttonId), input = el(inputId), status = el(statusId);
            if (!button || button.dataset.bellVoice) return;
            button.dataset.bellVoice = '1';
            if (!this.supported()) {
                button.setAttribute('aria-disabled', 'true');
                button.title = 'This device cannot hear you; type instead.';
            }
            button.addEventListener('click', () => {
                if (!this.supported()) { if (status) status.textContent = 'This device cannot hear you. Type the name instead.'; return; }
                this.listen(input, status, heard => onHeard?.(heard));
            });
        }
    };

    /* ── people: friends first, then everyone on the road ─────────────────── */
    const People = {
        friends: new Set(),
        friendsAt: 0,
        rows: [],

        async loadFriends(force = false) {
            if (!online()) return this.friends;
            if (!force && Date.now() - this.friendsAt < 60000) return this.friends;
            const mine = me();
            const { data, error } = await w.OnlineSystem.client.from('friend_requests')
                .select('sender_id,receiver_id,status')
                .eq('status', 'accepted')
                .or(`sender_id.eq.${mine},receiver_id.eq.${mine}`);
            if (!error) {
                const found = new Set();
                for (const row of data || []) found.add(row.sender_id === mine ? row.receiver_id : row.sender_id);
                this.friends = found;
            }
            this.friendsAt = Date.now();
            return this.friends;
        },

        /** {rows, note} — a note is one in-world sentence for an empty answer. */
        async search(query, { onlyFriends = false, limit = 12 } = {}) {
            if (!online()) return { rows: [], note: 'The road is closed just now, so the book cannot be read.' };
            const client = w.OnlineSystem.client;
            const mine = me();
            const clean = String(query || '').trim().replace(/[%_]/g, '');
            const fields = 'display_name,level,current_location,last_seen';

            if (onlyFriends) {
                const friends = [...(await this.loadFriends())];
                if (!friends.length) return { rows: [], note: 'No friends are written in your book yet. Search everyone, and send a request.' };
                const { data, error } = await client.from('profiles').select(fields)
                    .in('id', friends).order('last_seen', { ascending: false }).limit(80);
                if (error) return { rows: [], note: 'The book cannot be read just now.' };
                const rows = clean ? rank(data || [], clean) : (data || []);
                return { rows: rows.slice(0, limit), note: rows.length ? '' : 'No friend of yours carries that name.' };
            }

            if (clean.length < 2) {
                const { data, error } = await client.from('profiles').select(fields)
                    .neq('id', mine).order('last_seen', { ascending: false }).limit(limit);
                if (error) return { rows: [], note: 'The book cannot be read just now.' };
                return { rows: data || [], note: '' };
            }

            let { data, error } = await client.from('profiles').select(fields)
                .ilike('display_name', `%${clean}%`).neq('id', mine)
                .order('last_seen', { ascending: false }).limit(limit);
            if (error) return { rows: [], note: 'The book cannot be read just now.' };
            let rows = data || [];

            // A misspelling is the commonest way to lose somebody. Ask again with
            // the first letters only, then rank what comes back by nearness.
            if (rows.length < 3 && clean.length >= 3) {
                const { data: more, error: bad } = await client.from('profiles').select(fields)
                    .ilike('display_name', `${clean.slice(0, Math.max(3, Math.ceil(clean.length / 2)))}%`)
                    .neq('id', mine).order('last_seen', { ascending: false }).limit(limit);
                if (!bad && more?.length) {
                    const seen = new Set(rows.map(row => row.display_name));
                    rows = rows.concat(more.filter(row => !seen.has(row.display_name)));
                }
            }
            rows = rank(rows, clean).slice(0, limit);
            return { rows, note: rows.length ? '' : 'No hero of that name walks the world. Try a shorter part of it.' };
        },

        line(hero) {
            const parts = [`Level ${Math.max(1, parseInt(hero?.level, 10) || 1)}`];
            parts.push(isOnline(hero) ? 'Online now' : 'Away');
            const place = String(hero?.current_location || '').trim();
            if (place) parts.push(place);
            return parts.join(' · ');
        },

        /** Draw the found heroes. Only a name, a level and a place — never an account mark. */
        render(box, rows, onPick, note = '') {
            this.rows = rows;
            if (!box) return;
            if (!rows.length) {
                box.innerHTML = note
                    ? `<p class="settings-note">${esc(note)}</p>`
                    : '<p class="settings-note">No one here by that name.</p>';
                return;
            }
            box.innerHTML = rows.map((hero, index) => `
                <button class="person" type="button" role="option" data-person="${index}">
                    <strong>${esc(hero.display_name)}</strong>
                    <small>${esc(this.line(hero))}</small>
                </button>`).join('');
            box.querySelectorAll('[data-person]').forEach(button => {
                button.addEventListener('click', () => {
                    const hero = this.rows[Number(button.dataset.person)];
                    if (hero) onPick?.(hero);
                });
            });
        }
    };

    /* ── things: what you carry, and everything the world can name ────────── */
    const Things = {
        _catalogue: null,

        bag() {
            const bag = G()?.state?.inventory;
            return Array.isArray(bag) ? bag.filter(entry => entry && (entry.name || entry.id)) : [];
        },

        nameOf(entry) {
            return String(entry?.name || w.WorldData?.items?.[entry?.id]?.name || entry?.id || '');
        },

        idOf(entry) {
            return String(entry?.id || entry?.name || '');
        },

        catalogue() {
            if (this._catalogue) return this._catalogue;
            const items = w.WorldData?.items || {};
            const list = [];
            const seen = new Set();
            for (const [id, item] of Object.entries(items)) {
                const name = String(item?.name || id);
                const key = norm(name);
                if (!key || seen.has(key)) continue;
                seen.add(key);
                list.push({ id, name });
            }
            this._catalogue = list;
            return list;
        },

        /** What the hero carries, best match first. */
        searchBag(query, limit = 24) {
            const bag = this.bag();
            const rows = bag.map(entry => ({
                id: this.idOf(entry),
                name: this.nameOf(entry),
                quantity: Math.max(1, parseInt(entry.quantity, 10) || 1),
                at: score(this.nameOf(entry), query),
                type: entry.type || w.WorldData?.items?.[entry.id]?.type || ''
            }));
            if (!String(query || '').trim()) return rows.slice(0, limit);
            return rows.filter(row => row.at > 0).sort((a, b) => b.at - a.at).slice(0, limit);
        },

        /** Anything the world can name — for asking, or for naming a gift. */
        searchCatalogue(query, limit = 24) {
            const clean = String(query || '').trim();
            const list = this.catalogue();
            if (!clean) return [];
            return list
                .map(item => ({ ...item, at: score(item.name, clean) }))
                .filter(item => item.at > 0)
                .sort((a, b) => b.at - a.at || a.name.length - b.name.length)
                .slice(0, limit);
        },

        /** The sweet things the owner named: what a fond gift is made of. */
        sweets() {
            return this.searchBag('', 400).filter(row => /chocolate|candy|gingerbread|cider|honey|sweet|cake|biscuit|toffee|marzipan|sugar|parcel|present|gift/i.test(row.name));
        },

        renderList(box, rows, onPick, empty = 'Nothing in the bag answers to that name.') {
            if (!box) return;
            if (!rows.length) { box.innerHTML = `<p class="settings-note">${esc(empty)}</p>`; return; }
            box.innerHTML = rows.map((row, index) => `
                <button class="thing" type="button" role="option" data-thing="${index}">
                    <strong>${esc(row.name)}</strong>
                    <small>${row.quantity ? `×${row.quantity}` : 'one'}${row.type ? ' · ' + esc(row.type) : ''}</small>
                </button>`).join('');
            box.querySelectorAll('[data-thing]').forEach(button => {
                button.addEventListener('click', () => onPick?.(rows[Number(button.dataset.thing)]));
            });
        },

        caption(row) {
            return `${row.quantity > 1 ? `${row.quantity} ` : ''}${row.name}`;
        }
    };

    /** One friendly sentence for anything the server refuses. */
    function friendly(error) {
        const text = String(error?.message || error || '');
        if (/no hero found|no rows|pgrst116|not found/i.test(text)) return 'No hero of that name walks the world. Check the name and try again.';
        if (/yourself/i.test(text)) return 'You cannot trade with yourself.';
        if (/that much gold|enough gold/i.test(text)) return 'There is not enough gold on one side for that.';
        if (/do not have enough of|no longer has/i.test(text)) return 'The goods changed hands before this could be sealed, so the trade cannot finish.';
        if (/expired/i.test(text)) return 'That offer has already run out — offers hold for ten minutes.';
        if (/too many/i.test(text)) return 'You have left too many offers waiting. Let a few be answered first.';
        if (/not pending|already/i.test(text)) return 'That offer has already been answered.';
        if (/schema|function|does not exist|jwt/i.test(text)) return 'The road is closed just now. Try again when the connection returns.';
        return 'That could not be sealed just now. Please try again shortly.';
    }

    const line = (key, params = {}) => (w.Narration?.t ? w.Narration.t(key, params) : String(LINES[key]?.[0] || key));

    /* ── THE CLOTH: a trade, laid out step by step ────────────────────────── */
    const Trade = {
        hero: null,
        offer: [],
        ask: [],
        gold: 0,
        step: 1,
        onlyFriends: false,
        busy: false,
        offers: [],

        open({ hero = null } = {}) {
            this.hero = null; this.offer = []; this.ask = []; this.gold = 0;
            this.onlyFriends = false;
            const search = el('trade-search');
            if (search) search.value = '';
            const gold = el('trade-gold');
            if (gold) gold.value = '0';
            const status = el('trade-line');
            if (status) status.textContent = '';
            show(el('trade-dialog'), true);
            this.paintFilters();
            this.go(1);
            this.searchPeople('');
            this.loadOffers();
            if (hero) this.chooseHero(hero);
            return true;
        },

        close() {
            show(el('trade-dialog'), false);
            this.hero = null; this.offer = []; this.ask = []; this.gold = 0; this.step = 1;
        },

        go(step) {
            this.step = step;
            for (const [n, id] of [[1, 'trade-step-hero'], [2, 'trade-step-offer'], [3, 'trade-step-ask'], [4, 'trade-step-seal']]) {
                show(el(id), n === step);
            }
            document.querySelectorAll('#trade-dialog [data-trade-step]').forEach(node => {
                const n = Number(node.dataset.tradeStep);
                node.classList.toggle('current', n === step);
                node.classList.toggle('done', n < step);
                node.setAttribute('aria-current', n === step ? 'step' : 'false');
            });
            if (step === 2) { this.paintOffer(); this.showBag(''); }
            if (step === 3) { this.paintAsk(); this.showAsk(''); }
            if (step === 4) this.paintSummary();
            const focus = { 1: 'trade-search', 2: 'trade-offer-search', 3: 'trade-ask-search', 4: 'btn-trade-send' }[step];
            const target = el(focus);
            if (target) setTimeout(() => { try { target.focus({ preventScroll: true }); } catch { target.focus(); } }, 30);
        },

        paintFilters() {
            for (const [id, friends] of [['trade-filter-friends', true], ['trade-filter-all', false]]) {
                const button = el(id);
                if (!button) continue;
                button.setAttribute('aria-pressed', String(friends === this.onlyFriends));
                button.classList.toggle('primary', friends === this.onlyFriends);
            }
        },

        setFilter(onlyFriends) {
            this.onlyFriends = onlyFriends;
            this.paintFilters();
            const box = el('trade-people');
            if (box) box.innerHTML = '<p class="settings-note">Reading the book…</p>';
            this.searchPeople(el('trade-search')?.value || '');
        },

        async searchPeople(query) {
            const box = el('trade-people');
            if (box) box.innerHTML = '<p class="settings-note">Reading the book…</p>';
            const { rows, note } = await People.search(query, { onlyFriends: this.onlyFriends });
            People.render(box, rows, hero => this.chooseHero(hero), note);
        },

        chooseHero(hero) {
            if (!hero?.display_name) return false;
            this.hero = hero;
            const chosen = el('trade-chosen');
            if (chosen) chosen.textContent = `${hero.display_name} — ${People.line(hero)}`;
            say(`You write ${hero.display_name} into the book, and the trade begins.`, 'system');
            this.go(2);
            return true;
        },

        showBag(query) {
            const box = el('trade-offer-results');
            const rows = Things.searchBag(query);
            Things.renderList(box, rows, row => this.addOffer(row), 'Nothing in your bag answers to that name.');
        },

        addOffer(row) {
            if (!row?.id) return false;
            const held = Things.bag().find(entry => Things.idOf(entry) === row.id);
            const maximum = Math.max(1, parseInt(held?.quantity, 10) || row.quantity || 1);
            const existing = this.offer.find(entry => entry.id === row.id);
            if (existing) {
                if (existing.quantity >= maximum) { this.status(`You carry only ${maximum} ${row.name}.`); return false; }
                existing.quantity += 1;
            } else {
                this.offer.push({ id: row.id, name: row.name, quantity: 1, max: maximum });
            }
            sfx('coin');
            this.paintOffer();
            return true;
        },

        removeOffer(id) {
            this.offer = this.offer.filter(entry => entry.id !== id);
            this.paintOffer();
        },

        setGold(value) {
            const purse = parseInt(G()?.state?.player?.gold, 10) || 0;
            const asked = Math.max(0, parseInt(value, 10) || 0);
            this.gold = Math.min(asked, purse);
            const field = el('trade-gold');
            if (field && String(field.value) !== String(this.gold)) field.value = String(this.gold);
            if (asked > purse) this.status(`Your purse holds ${purse} gold.`);
            this.paintOffer();
        },

        paintOffer() {
            const box = el('trade-offer-picked');
            const given = this.offer.length
                ? this.offer.map(entry => `<span class="chip">${esc(Things.caption(entry))}<button type="button" data-drop="${esc(entry.id)}" aria-label="Take ${esc(entry.name)} back">×</button></span>`).join('')
                : '<span class="settings-note">Nothing laid out yet.</span>';
            if (box) {
                box.innerHTML = `<p class="settings-note">On the cloth: ${this.offer.length ? '' : ''}</p><div class="chips">${given}</div>`
                    + (this.gold ? `<p class="settings-note">${this.gold} gold beside it.</p>` : '');
                box.querySelectorAll('[data-drop]').forEach(button => button.addEventListener('click', () => this.removeOffer(button.dataset.drop)));
            }
            const summary = el('trade-give-line');
            if (summary) summary.textContent = this.giveText();
        },

        showAsk(query) {
            const box = el('trade-ask-results');
            if (!String(query || '').trim()) {
                if (box) box.innerHTML = '<p class="settings-note">Type a few letters of what you want — perch, potion, rune — or speak it.</p>';
                return;
            }
            const rows = Things.searchCatalogue(query);
            Things.renderList(box, rows, row => this.addAsk(row), 'Nothing in the world carries that name. Try a shorter part of it.');
        },

        addAsk(row) {
            if (!row?.name) return false;
            const existing = this.ask.find(entry => norm(entry.name) === norm(row.name));
            if (existing) { existing.quantity += 1; }
            else this.ask.push({ id: row.id || row.name, name: row.name, quantity: 1 });
            this.paintAsk();
            return true;
        },

        removeAsk(name) {
            this.ask = this.ask.filter(entry => norm(entry.name) !== norm(name));
            this.paintAsk();
        },

        paintAsk() {
            const box = el('trade-ask-picked');
            if (!box) return;
            box.innerHTML = this.ask.length
                ? `<p class="settings-note">You ask for:</p><div class="chips">${this.ask.map(entry => `<span class="chip">${esc(Things.caption(entry))}<button type="button" data-unask="${esc(entry.name)}" aria-label="Stop asking for ${esc(entry.name)}">×</button></span>`).join('')}</div>`
                : '<p class="settings-note">You are asking for nothing — a gift of what you laid out. That is allowed.</p>';
            box.querySelectorAll('[data-unask]').forEach(button => button.addEventListener('click', () => this.removeAsk(button.dataset.unask)));
            const summary = el('trade-ask-line');
            if (summary) summary.textContent = this.askText();
        },

        giveText() {
            const parts = this.offer.map(entry => `${entry.quantity} ${entry.name}`);
            if (this.gold) parts.push(`${this.gold} gold`);
            return parts.length ? parts.join(', ') : 'nothing yet';
        },

        askText() {
            const parts = this.ask.map(entry => `${entry.quantity} ${entry.name}`);
            return parts.length ? parts.join(', ') : 'nothing in return';
        },

        nextFromOffer() {
            if (!this.offer.length && !this.gold) { this.status('Lay out at least one thing, or some gold, before going on.'); return false; }
            this.go(3);
            return true;
        },

        back() {
            if (this.step <= 1) return;
            this.go(this.step - 1);
        },

        paintSummary() {
            const box = el('trade-summary');
            if (!box) return;
            const hero = this.hero?.display_name || 'the other hero';
            box.innerHTML = `
                <p><strong>With ${esc(hero)}</strong> — ${esc(People.line(this.hero))}</p>
                <div class="trade-rows">
                    <p><span>You give</span> <strong>${esc(this.giveText())}</strong></p>
                    <p><span>You ask</span> <strong>${esc(this.askText())}</strong></p>
                </div>
                <p class="settings-note">Nothing moves until ${esc(hero)} takes it up. The offer waits ten minutes.</p>`;
            this.status('');
        },

        status(text) {
            const box = el('trade-line');
            if (box) box.textContent = text || '';
        },

        async send() {
            if (!online()) { this.status(line('bell.offline')); return false; }
            if (!this.hero?.display_name) { this.status(line('bell.noHero')); this.go(1); return false; }
            if (!this.offer.length && !this.gold) { this.status('Lay out at least one thing, or some gold.'); this.go(2); return false; }
            if (this.busy) return false;
            this.busy = true;
            this.status('Sealing the offer…');
            try {
                const offered = this.offer.map(entry => ({ id: entry.id, name: entry.name, quantity: entry.quantity }));
                const requested = this.ask.map(entry => ({ id: entry.id, name: entry.name, quantity: entry.quantity }));
                const { data, error } = await w.OnlineSystem.client.rpc('create_trade_offer', {
                    target_hero: this.hero.display_name,
                    offered,
                    requested,
                    gold_offered: this.gold,
                    gold_requested: 0
                });
                if (error) { this.status(friendly(error)); return false; }
                sfx('coin');
                say(line('bell.tradeSent', { hero: this.hero.display_name, give: this.giveText(), ask: this.askText() }), 'treasure');
                this.close();
                this.loadOffers();
                return Boolean(data);
            } catch (error) {
                this.status(friendly(error));
                return false;
            } finally {
                this.busy = false;
            }
        },

        /* ── offers waiting, with a hand beside each ───────────────────────── */
        async loadOffers() {
            const box = el('trade-offers');
            if (!box) return;
            if (!online()) { box.innerHTML = '<p class="settings-note">The road is closed, so nothing is waiting.</p>'; return; }
            const { data, error } = await w.OnlineSystem.client.rpc('list_trade_offers');
            if (error) { box.innerHTML = `<p class="settings-note">${esc(friendly(error))}</p>`; return; }
            this.offers = Array.isArray(data) ? data : [];
            if (!this.offers.length) { box.innerHTML = '<p class="settings-note">Nothing waits at your door just now.</p>'; return; }
            box.innerHTML = this.offers.map((offer, index) => {
                const giving = (offer.offer_items || []).map(item => `${item.quantity} ${item.name}`).join(', ');
                const asking = (offer.request_items || []).map(item => `${item.quantity} ${item.name}`).join(', ');
                const incoming = offer.direction === 'incoming';
                const line1 = incoming
                    ? `<strong>${esc(offer.other_hero)}</strong> offers you ${esc(giving || 'nothing')}${offer.offer_gold ? ` and ${offer.offer_gold} gold` : ''}`
                    : `You offered <strong>${esc(offer.other_hero)}</strong> ${esc(giving || 'nothing')}${offer.offer_gold ? ` and ${offer.offer_gold} gold` : ''}`;
                const line2 = asking || offer.request_gold
                    ? `${incoming ? 'and asks for' : 'and asks for'} ${esc(asking || '')}${offer.request_gold ? `${asking ? ' and ' : ''}${offer.request_gold} gold` : ''}`
                    : (incoming ? 'and asks for nothing in return' : 'and asks for nothing in return');
                return `<article class="offer ${incoming ? 'incoming' : 'outgoing'}">
                    <p>${line1} ${line2}.</p>
                    ${incoming
                        ? `<button class="menu-btn primary" type="button" data-accept="${index}">Accept</button>
                           <button class="menu-btn" type="button" data-decline="${index}">Decline</button>`
                        : `<button class="menu-btn" type="button" data-cancel="${index}">Withdraw</button>`}
                </article>`;
            }).join('');
            box.querySelectorAll('[data-accept]').forEach(button => button.addEventListener('click', () => this.accept(Number(button.dataset.accept))));
            box.querySelectorAll('[data-decline]').forEach(button => button.addEventListener('click', () => this.answer(Number(button.dataset.decline), 'decline')));
            box.querySelectorAll('[data-cancel]').forEach(button => button.addEventListener('click', () => this.answer(Number(button.dataset.cancel), 'cancel')));
        },

        async accept(index) {
            const offer = this.offers[index];
            if (!offer || this.busy) return false;
            this.busy = true;
            try {
                const { error } = await w.OnlineSystem.client.rpc('accept_trade_offer', { offer_id: offer.id });
                if (error) { say(friendly(error), 'system'); return false; }
                sfx('coin');
                say(line('bell.settled', { hero: offer.other_hero }), 'treasure');
                // The server is the hand that moved the goods; pull the hero back down.
                try { await w.OnlineSystem?.cacheCloudSave?.(true); } catch { /* the next save catches up */ }
                G()?.updateHUD?.();
                await this.loadOffers();
                return true;
            } catch (error) {
                say(friendly(error), 'system');
                return false;
            } finally {
                this.busy = false;
            }
        },

        async answer(index, decision) {
            const offer = this.offers[index];
            if (!offer) return false;
            const { error } = await w.OnlineSystem.client.rpc('respond_trade_offer', { offer_id: offer.id, decision });
            if (error) { say(friendly(error), 'system'); return false; }
            if (decision === 'decline') say(line('bell.declined', { hero: offer.other_hero }), 'system');
            else say(`You withdraw your offer to ${offer.other_hero}, and it is gone from the book.`, 'system');
            await this.loadOffers();
            return true;
        }
    };

    /* ── THE PARCEL: a gift, from the bag or from the sweet counter ───────── */
    const Gift = {
        hero: null,
        item: null,
        onlyFriends: false,
        step: 1,
        busy: false,

        open({ hero = null } = {}) {
            this.hero = null; this.item = null; this.onlyFriends = false;
            const search = el('gift-search');
            if (search) search.value = '';
            const status = el('gift-line');
            if (status) status.textContent = '';
            show(el('gift-dialog'), true);
            this.paintFilters();
            this.go(1);
            this.searchPeople('');
            if (hero) this.chooseHero(hero);
            return true;
        },

        close() { show(el('gift-dialog'), false); this.hero = null; this.item = null; this.step = 1; },

        go(step) {
            this.step = step;
            show(el('gift-step-hero'), step === 1);
            show(el('gift-step-item'), step === 2);
            show(el('gift-step-seal'), step === 3);
            document.querySelectorAll('#gift-dialog [data-gift-step]').forEach(node => {
                const n = Number(node.dataset.giftStep);
                node.classList.toggle('current', n === step);
                node.classList.toggle('done', n < step);
                node.setAttribute('aria-current', n === step ? 'step' : 'false');
            });
            if (step === 2) { this.showBag(''); this.paintSweets(); }
            if (step === 3) this.paintSummary();
            const focus = { 1: 'gift-search', 2: 'gift-item-search', 3: 'btn-gift-send' }[step];
            const target = el(focus);
            if (target) setTimeout(() => { try { target.focus({ preventScroll: true }); } catch { target.focus(); } }, 30);
        },

        paintFilters() {
            for (const [id, friends] of [['gift-filter-friends', true], ['gift-filter-all', false]]) {
                const button = el(id);
                if (!button) continue;
                button.setAttribute('aria-pressed', String(friends === this.onlyFriends));
                button.classList.toggle('primary', friends === this.onlyFriends);
            }
        },

        setFilter(onlyFriends) {
            this.onlyFriends = onlyFriends;
            this.paintFilters();
            this.searchPeople(el('gift-search')?.value || '');
        },

        async searchPeople(query) {
            const box = el('gift-people');
            if (box) box.innerHTML = '<p class="settings-note">Reading the book…</p>';
            const { rows, note } = await People.search(query, { onlyFriends: this.onlyFriends });
            People.render(box, rows, hero => this.chooseHero(hero), note);
        },

        chooseHero(hero) {
            if (!hero?.display_name) return false;
            this.hero = hero;
            const chosen = el('gift-chosen');
            if (chosen) chosen.textContent = `${hero.display_name} — ${People.line(hero)}`;
            this.go(2);
            return true;
        },

        showBag(query) {
            Things.renderList(el('gift-item-results'), Things.searchBag(query), row => this.chooseItem(row), 'Nothing in your bag answers to that name.');
        },

        /** The sweet counter's own things, one press away. */
        paintSweets() {
            const box = el('gift-sweets');
            if (!box) return;
            const sweets = Things.sweets().slice(0, 8);
            if (!sweets.length) { box.innerHTML = ''; return; }
            box.innerHTML = '<p class="settings-note">Sweet things you carry:</p><div class="chips">'
                + sweets.map(row => `<button class="chip" type="button" data-sweet="${esc(row.id)}">${esc(row.name)}${row.quantity > 1 ? ` ×${row.quantity}` : ''}</button>`).join('')
                + '</div>';
            box.querySelectorAll('[data-sweet]').forEach(button => button.addEventListener('click', () => {
                const row = sweets.find(item => item.id === button.dataset.sweet);
                if (row) this.chooseItem(row);
            }));
        },

        chooseItem(row) {
            if (!row?.id) return false;
            this.item = { id: row.id, name: row.name, quantity: 1 };
            this.go(3);
            return true;
        },

        paintSummary() {
            const box = el('gift-summary');
            if (!box) return;
            const hero = this.hero?.display_name || 'the other hero';
            box.innerHTML = `
                <p><strong>For ${esc(hero)}</strong> — ${esc(People.line(this.hero))}</p>
                <p><span>You give</span> <strong>${esc(this.item?.name || 'nothing yet')}</strong></p>
                <p class="settings-note">It travels wrapped, and what is inside is theirs to open.</p>`;
        },

        status(text) {
            const box = el('gift-line');
            if (box) box.textContent = text || '';
        },

        async send() {
            if (!online()) { this.status(line('bell.offline')); return false; }
            if (!this.hero?.display_name) { this.go(1); this.status(line('bell.noHero')); return false; }
            if (!this.item) { this.go(2); this.status('Choose the thing you are giving.'); return false; }
            if (this.busy) return false;
            this.busy = true;
            this.status('Wrapping it…');
            try {
                const { error } = await w.OnlineSystem.client.rpc('create_trade_offer', {
                    target_hero: this.hero.display_name,
                    offered: [{ id: this.item.id, name: this.item.name, quantity: 1 }],
                    requested: [],
                    gold_offered: 0,
                    gold_requested: 0
                });
                if (error) { this.status(friendly(error)); return false; }
                // The present leaves the bag here, exactly as the gift counter does.
                const bag = G()?.state?.inventory || [];
                const held = bag.find(entry => Things.idOf(entry) === this.item.id);
                if (held) {
                    held.quantity = Math.max(0, (parseInt(held.quantity, 10) || 1) - 1);
                    if (held.quantity <= 0) bag.splice(bag.indexOf(held), 1);
                }
                sfx('ladder-up');
                say(line('bell.giftSent', { hero: this.hero.display_name, gift: this.item.name }), 'treasure');
                G()?.updateHUD?.();
                G()?.save?.();
                this.close();
                return true;
            } catch (error) {
                this.status(friendly(error));
                return false;
            } finally {
                this.busy = false;
            }
        }
    };

    /* ── THE HAND: a friend request, by name or by voice ──────────────────── */
    const Friend = {
        hero: null,
        onlyFriends: true,
        busy: false,

        open({ name = '' } = {}) {
            this.hero = null;
            this.onlyFriends = false;
            const search = el('friend-search');
            if (search) search.value = name || '';
            const status = el('friend-status');
            if (status) status.textContent = '';
            const chosen = el('friend-chosen');
            if (chosen) chosen.textContent = 'No hero chosen yet.';
            const send = el('btn-friend-send');
            if (send) send.disabled = true;
            show(el('friend-dialog'), true);
            this.paintFilters();
            this.searchPeople(name || '');
            return true;
        },

        close() { show(el('friend-dialog'), false); this.hero = null; },

        paintFilters() {
            for (const [id, friends] of [['friend-filter-friends', true], ['friend-filter-all', false]]) {
                const button = el(id);
                if (!button) continue;
                button.setAttribute('aria-pressed', String(friends === this.onlyFriends));
                button.classList.toggle('primary', friends === this.onlyFriends);
            }
        },

        setFilter(onlyFriends) {
            this.onlyFriends = onlyFriends;
            this.paintFilters();
            this.searchPeople(el('friend-search')?.value || '');
        },

        async searchPeople(query) {
            const box = el('friend-people');
            if (box) box.innerHTML = '<p class="settings-note">Reading the book…</p>';
            const { rows, note } = await People.search(query, { onlyFriends: this.onlyFriends });
            People.render(box, rows, hero => this.chooseHero(hero), note);
        },

        chooseHero(hero) {
            if (!hero?.display_name) return false;
            this.hero = hero;
            const chosen = el('friend-chosen');
            if (chosen) chosen.textContent = `${hero.display_name} — ${People.line(hero)}`;
            const send = el('btn-friend-send');
            if (send) send.disabled = false;
            this.status('');
            return true;
        },

        status(text) {
            const box = el('friend-status');
            if (box) box.textContent = text || '';
        },

        async send() {
            if (!online()) { this.status(line('bell.offline')); return false; }
            if (!this.hero?.display_name) { this.status(line('bell.noHero')); return false; }
            if (this.busy) return false;
            this.busy = true;
            this.status('Writing the name…');
            try {
                const ok = await w.OnlineSystem.sendFriendRequest(this.hero.display_name);
                if (ok) {
                    say(line('bell.friendSent', { hero: this.hero.display_name }), 'npc');
                    this.close();
                } else {
                    this.status('The name could not be written just now. Try again shortly.');
                }
                return !!ok;
            } catch (error) {
                this.status(friendly(error));
                return false;
            } finally {
                this.busy = false;
            }
        }
    };

    /* ── tell another player where the game is ────────────────────────────── */
    const Share = {
        links() { return { ...LINKS }; },

        open() {
            const box = el('share-panel');
            const set = (id, text) => { const field = el(id); if (field) field.value = text; };
            set('share-link-play', LINKS.play);
            set('share-link-app', LINKS.apk);
            const status = el('share-status');
            if (status) status.textContent = 'Copy a link and send it to whoever you want beside you in the world.';
            show(box, true);
            say(`The gate stands at ${LINKS.play} — and the app at ${LINKS.apk}. Say share to open the copying page again.`, 'system');
            return true;
        },

        close() { show(el('share-panel'), false); },

        async copy(id) {
            const field = el(id);
            const text = field?.value || '';
            if (!text) return false;
            let copied = false;
            try {
                if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); copied = true; }
            } catch { /* older browsers need the field */ }
            if (!copied && field) {
                try { field.removeAttribute('readonly'); field.select(); copied = document.execCommand('copy'); field.setAttribute('readonly', 'readonly'); } catch { copied = false; }
            }
            const status = el('share-status');
            if (status) status.textContent = copied ? 'Copied. It is yours to send.' : 'Select the line above and copy it by hand.';
            return copied;
        }
    };

    /* ── the command path gets the same "what you want" the panel has ─────── */
    function extendTrading() {
        const trading = w.Trading;
        if (!trading || trading._bellWants) return !!trading;
        trading._bellWants = true;

        trading.addWant = function (query) {
            if (!this.draft) { this.say('Start a trade first: trade [hero name].'); return false; }
            const found = Things.searchCatalogue(query, 1)[0];
            if (!found) { this.say(`Nothing in the world answers to “${String(query || '').trim()}”.`); return false; }
            this.draft.wants = this.draft.wants || [];
            const already = this.draft.wants.find(entry => norm(entry.name) === norm(found.name));
            if (already) already.quantity += 1;
            else this.draft.wants.push({ id: found.id, name: found.name, quantity: 1 });
            this.say(`You now ask for ${already ? already.quantity : 1} ${found.name}. ${this.describeDraft()}`, 'item');
            return true;
        };

        const describe = trading.describeDraft;
        trading.describeDraft = function () {
            const base = describe.call(this);
            const wants = (this.draft?.wants || []).map(entry => `${entry.quantity} ${entry.name}`).join(', ');
            return wants ? `${base} You ask for ${wants}.` : base;
        };

        const send = trading.send;
        trading.send = async function () {
            // With nothing asked for, the old path is exactly right.
            if (!this.draft?.wants?.length) return send.call(this);
            if (!this.draft.items.length && !this.draft.gold) { this.say('Add at least one item or some gold before sending.'); return false; }
            if (!this.requireOnline()) return false;
            if (this.busy) { this.say('A trade action is already in progress.'); return false; }
            this.busy = true;
            try {
                const { data, error } = await w.OnlineSystem.client.rpc('create_trade_offer', {
                    target_hero: this.draft.heroName,
                    offered: this.draft.items,
                    requested: this.draft.wants,
                    gold_offered: this.draft.gold,
                    gold_requested: 0
                });
                if (error) { this.say(friendly(error)); return false; }
                this.say(`Trade offer sent to ${this.draft.heroName}: you give ${this.draft.items.map(entry => `${entry.quantity} ${entry.name}`).join(', ') || 'nothing'}${this.draft.gold ? ` and ${this.draft.gold} gold` : ''}, and you ask for ${this.draft.wants.map(entry => `${entry.quantity} ${entry.name}`).join(', ')}. They have ten minutes to take it up.`, 'treasure', ['coin']);
                this.draft = null;
                return Boolean(data);
            } finally {
                this.busy = false;
            }
        };
        return true;
    }

    /* ── wiring: the buttons, the searches, the voice, the words ──────────── */
    const debounce = (fn, wait = 180) => {
        let timer = 0;
        return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), wait); };
    };

    /** Open a flow already knowing whose name the player said. */
    async function withName(name, which = 'trade') {
        const clean = String(name || '').trim();
        if (!clean) return false;
        const flow = which === 'gift' ? Gift : which === 'friend' ? Friend : Trade;
        flow.open();
        // The name that was said belongs in the box, so the player sees what was heard.
        const field = el(which === 'gift' ? 'gift-search' : which === 'friend' ? 'friend-search' : 'trade-search');
        if (field) field.value = clean;
        if (!online()) return false;
        const { rows } = await People.search(clean, { onlyFriends: false, limit: 8 });
        const exact = rows.find(row => norm(row.display_name) === norm(clean)) || rows[0];
        if (exact) flow.chooseHero(exact);
        else flow.searchPeople(clean);
        return true;
    }

    function bind() {
        const game = G();
        if (!game || game._bellBookBound || !document.getElementById('trade-dialog')) return false;
        game._bellBookBound = true;

        /* buttons that open a leaf of the book */
        el('btn-hub-send-trade')?.addEventListener('click', () => { show(el('hub-panel'), false); Trade.open(); });
        el('btn-hub-send-gift')?.addEventListener('click', () => { show(el('hub-panel'), false); Gift.open(); });
        el('btn-hub-add-friend')?.addEventListener('click', () => { show(el('hub-panel'), false); Friend.open(); });
        el('btn-hub-share')?.addEventListener('click', () => { show(el('hub-panel'), false); Share.open(); });

        /* the searches */
        el('trade-search')?.addEventListener('input', debounce(event => Trade.searchPeople(event.target.value)));
        el('trade-filter-friends')?.addEventListener('click', () => Trade.setFilter(true));
        el('trade-filter-all')?.addEventListener('click', () => Trade.setFilter(false));
        el('trade-offer-search')?.addEventListener('input', debounce(event => Trade.showBag(event.target.value)));
        el('trade-ask-search')?.addEventListener('input', debounce(event => Trade.showAsk(event.target.value)));
        el('trade-gold')?.addEventListener('input', event => Trade.setGold(event.target.value));
        el('trade-next-offer')?.addEventListener('click', () => Trade.nextFromOffer());
        el('trade-next-ask')?.addEventListener('click', () => Trade.go(4));
        el('trade-back')?.addEventListener('click', () => Trade.back());
        el('btn-trade-send')?.addEventListener('click', () => Trade.send());
        el('trade-refresh')?.addEventListener('click', () => Trade.loadOffers());

        el('gift-search')?.addEventListener('input', debounce(event => Gift.searchPeople(event.target.value)));
        el('gift-filter-friends')?.addEventListener('click', () => Gift.setFilter(true));
        el('gift-filter-all')?.addEventListener('click', () => Gift.setFilter(false));
        el('gift-item-search')?.addEventListener('input', debounce(event => Gift.showBag(event.target.value)));
        el('gift-back')?.addEventListener('click', () => Gift.go(1));
        el('btn-gift-send')?.addEventListener('click', () => Gift.send());

        el('friend-search')?.addEventListener('input', debounce(event => Friend.searchPeople(event.target.value)));
        el('friend-filter-friends')?.addEventListener('click', () => Friend.setFilter(true));
        el('friend-filter-all')?.addEventListener('click', () => Friend.setFilter(false));
        el('btn-friend-send')?.addEventListener('click', () => Friend.send());

        el('share-copy-play')?.addEventListener('click', () => Share.copy('share-link-play'));
        el('share-copy-app')?.addEventListener('click', () => Share.copy('share-link-app'));

        /* the voice button behind every search box */
        Voice.wire('trade-voice', 'trade-search', 'trade-line', () => Trade.searchPeople(el('trade-search')?.value || ''));
        Voice.wire('trade-offer-voice', 'trade-offer-search', 'trade-line', () => Trade.showBag(el('trade-offer-search')?.value || ''));
        Voice.wire('trade-ask-voice', 'trade-ask-search', 'trade-line', () => Trade.showAsk(el('trade-ask-search')?.value || ''));
        Voice.wire('gift-voice', 'gift-search', 'gift-line', () => Gift.searchPeople(el('gift-search')?.value || ''));
        Voice.wire('gift-item-voice', 'gift-item-search', 'gift-line', () => Gift.showBag(el('gift-item-search')?.value || ''));
        Voice.wire('friend-voice', 'friend-search', 'friend-status', () => Friend.searchPeople(el('friend-search')?.value || ''));

        /* commands keep working for players who use words rather than buttons */
        const previous = game.processCommand.bind(game);
        game.processCommand = function (raw) {
            const text = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
            if (!text) return previous(raw);

            if (/^(share|tell a friend|invite a friend|the gate link|send the link)$/.test(text)) { Share.open(); return; }
            if (/^(friend|add friend|friend request)$/.test(text)) { Friend.open(); return; }
            let match = /^(?:friend|add friend)\s+(.+)$/.exec(text);
            if (match) { withName(match[1], 'friend'); return; }
            if (/^trade book$|^the cloth$|^trade request$|^send trade request$/.test(text)) { Trade.open(); return; }
            match = /^gift to\s+(.+)$/.exec(text);
            if (match) { withName(match[1], 'gift'); return; }
            match = /^trade want\s+(.+)$/.exec(text);
            if (match) { if (extendTrading()) w.Trading.addWant(match[1]); return; }
            match = /^bell\s+(.+)$/.exec(text);
            if (match) {
                People.search(match[1], { onlyFriends: false }).then(({ rows, note }) => {
                    if (!rows.length) { say(note || 'No hero of that name walks the world.'); return; }
                    say('The book answers: ' + rows.slice(0, 6).map(hero => `${hero.display_name}, ${People.line(hero)}`).join('; ') + '.', 'system');
                });
                return;
            }
            return previous(raw);
        };

        return true;
    }

    const install = () => {
        if (w.Narration?.add) w.Narration.add(LINES);
        extendTrading();
        bind();
        return { bound: !!G()?._bellBookBound };
    };

    w.BellBook = { People, Things, Trade, Gift, Friend, Share, Voice, line, score, norm, install, withName, extendTrading };

    // The words are registered whether or not the page is ready for binding yet.
    if (w.Narration?.add) w.Narration.add(LINES);

    if (!bind()) {
        document.addEventListener('DOMContentLoaded', install);
        if (w.GameBoot?.whenReady) w.GameBoot.whenReady(install);
        let tries = 0;
        const retry = () => {
            if (bind() || ++tries > 60) return;
            setTimeout(retry, 250);
        };
        setTimeout(retry, 250);
    }
})();
