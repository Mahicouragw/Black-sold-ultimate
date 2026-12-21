/**
 * 8.15.0 — Saturday, the one day the market is a fair.
 *
 * <p>The owner asked for a Saturday special, the last thing on his list. This is
 * a day that comes once a week and can be missed: on Saturday, in the real
 * calendar of the player's own device, the market square of Kaliwasch keeps a
 * fair. There is one parcel waiting from the fishwife and one errand from the
 * potter, and both belong to that Saturday only — a week later they are other
 * things, not this thing.
 *
 * <p>What the day gives is real and small, because a reward that is announced
 * must exist: two loaves of bread in the bag, and forty experience and twenty
 * five gold for the potter's errand. Nothing is promised that is not handed over,
 * nothing is named as a prize, and the fair never invents an item.
 *
 * <p>The day is read from the device clock in the player's own time zone; a
 * device with the wrong date simply has the wrong Saturday, and no progress is
 * ever lost by it. Everything is spoken in the chosen language through the one
 * narration layer, and the fair is quiet on any other day: it says when the next
 * one comes and then says nothing else.
 */
(() => {
    'use strict';

    const doc = document;
    const w = window;
    const STORE = 'black_sword_saturday_v1';

    const ROWS = {
        'saturday.open': [
            'Saturday. The market square is a fair today: the fishwife has a parcel held back for you, and the potter has an errand before dusk. Say "Saturday" to hear what is left.',
            'శనివారం. ఈరోజు సంత చౌక్ ఒక సంతరం: చేపలమ్మే ఆవిడ మీ కోసం ఒక కట్ట కట్టి పెట్టింది, కుమ్మరి వాడికి సాయం కావాలి. ఏం మిగిలిందో తెలుసుకోవడానికి "శనివారం" అనండి.',
            'शनिवार। आज बाज़ार चौक मेला है: मछली बेचने वाली ने आपके लिए एक पोटली रखी है, और कुम्हार का एक काम बाकी है। क्या बचा है, यह जानने के लिए "शनिवार" कहें।'
        ],
        'saturday.status.open': [
            'The Saturday fair in Kaliwasch. {gift} {help}',
            'కాళీవాష్‌లో శనివారం సంత. {gift} {help}',
            'कालीवाश में शनिवार का मेला। {gift} {help}'
        ],
        'saturday.gift.ready': ['A parcel from the fishwife is waiting at the market. Say "Saturday gift".', 'సంతలో చేపలమ్మే ఆవిడ కట్ట సిద్ధంగా ఉంది. "శనివారం కట్ట" అనండి.', 'बाज़ार में मछली वाली की पोटली तैयार है। "शनिवार पोटली" कहें।'],
        'saturday.gift.done': ['The parcel is taken; it was this Saturday\'s.', 'కట్ట తీసుకున్నారు; అది ఈ శనివారం దానికే.', 'पोटली ले ली गई; वह इसी शनिवार की थी।'],
        'saturday.help.ready': ['The potter still wants a hand before dusk. Say "Saturday help".', 'కుమ్మరి వాడికి ఇంకా సాయం కావాలి. "శనివారం సాయం" అనండి.', 'कुम्हार को अभी मदद चाहिए। "शनिवार मदद" कहें।'],
        'saturday.help.done': ['The potter\'s errand is finished for this Saturday.', 'ఈ శనివారం కుమ్మరి పని పూర్తయింది.', 'इस शनिवार कुम्हार का काम पूरा हुआ।'],
        'saturday.gift.given': [
            'The fishwife hands you a warm parcel: two loaves of bread. "For the road," she says.',
            'చేపలమ్మే ఆవిడ వేడి కట్ట అందిస్తుంది: రెండు రొట్టెలు. "దారికి," అంటుంది.',
            'मछली बेचने वाली गरम पोटली देती है: दो रोटियाँ। "रास्ते के लिए," वह कहती है।'
        ],
        'saturday.help.done.given': [
            'You carry the potter\'s clay jars to the stall and stack them without a crack. She pays you twenty five gold and the work teaches you something: forty experience.',
            'కుమ్మరి మట్టి కుండలను మీరు స్టాల్‌కు మోసి, ఒక్కటి కూడా పగలకుండా పేర్చారు. ఆమె ఇరవై ఐదు బంగారం ఇస్తుంది; పని కొంత నేర్పుతుంది: నలభై అనుభవం.',
            'कुम्हार के मिट्टी के घड़े आपने दुकान तक पहुँचाकर बिना टूटे रखे। वह पच्चीस स्वर्ण देती है; काम से कुछ सीख भी मिली: चालीस अनुभव।'
        ],
        'saturday.gift.elsewhere': [
            'The parcel waits at the market in Kaliwasch. Walk down from the market square first.',
            'కట్ట కాళీవాష్ సంతలో ఉంది. మొదట సంత చౌక్‌కు వెళ్లండి.',
            'पोटली कालीवाश के बाज़ार में है। पहले बाज़ार चौक पहुँचें।'
        ],
        'saturday.closed': [
            'The fair is not open today. It comes again on Saturday, in {days} {dayWord}.',
            'ఈరోజు సంత లేదు. {days} రోజుల్లో, శనివారం మళ్లీ వస్తుంది.',
            'आज मेला नहीं है। {days} दिन बाद, शनिवार को फिर आएगा।'
        ],
        'saturday.day.tomorrow': ['tomorrow', 'రేపు', 'कल'],
        'saturday.day.today': ['today', 'ఈరోజు', 'आज']
    };

    const T = (key, params = {}) => {
        const narration = w.Narration;
        if (narration?.t) {
            const r = narration.t(key, params);
            if (r && r !== key) return r;
        }
        const row = ROWS[key];
        const lang = String(narration?.lang?.() || 'en').slice(0, 2);
        const column = lang === 'te' ? 1 : lang === 'hi' ? 2 : 0;
        return String((row && row[column]) || key).replace(/\{(\w+)\}/g, (all, name) => (params[name] === undefined ? all : params[name]));
    };

    const dateKey = date => {
        const d = date || new Date();
        const pad = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    };

    const Saturday = {
        STORE,
        ROWS,
        today() { return new Date(); },
        isSaturday(date) { return (date || this.today()).getDay() === 6; },
        state() {
            try {
                const raw = w.localStorage?.getItem(STORE);
                const parsed = raw ? JSON.parse(raw) : null;
                return parsed && typeof parsed === 'object' ? parsed : {};
            } catch { return {}; }
        },
        save(next) {
            try { w.localStorage?.setItem(STORE, JSON.stringify(next)); } catch { /* nothing kept */ }
            return next;
        },
        /** How many days until the next Saturday, counting from today. */
        daysUntilSaturday(date = this.today()) {
            const day = date.getDay();
            return (6 - day + 7) % 7 || 7;
        },
        giftTaken(date = this.today()) { return this.state().gift === dateKey(date); },
        helpDone(date = this.today()) { return this.state().help === dateKey(date); },

        status(date = this.today()) {
            if (!this.isSaturday(date)) {
                const days = this.daysUntilSaturday(date);
                return T('saturday.closed', { days, dayWord: days === 1 ? T('saturday.day.tomorrow') : '' }).replace(/\s+/g, ' ').trim();
            }
            const gift = this.giftTaken(date) ? T('saturday.gift.done') : T('saturday.gift.ready');
            const help = this.helpDone(date) ? T('saturday.help.done') : T('saturday.help.ready');
            return T('saturday.status.open', { gift, help });
        },

        /** Says the fair is open, once per Saturday, when the hero reaches the market. */
        greet(game) {
            if (game?.state?.location !== 'kaliwasch' || !this.isSaturday()) return false;
            const state = this.state(), key = dateKey(this.today());
            if (state.seen === key) return false;
            this.save({ ...state, seen: key });
            game.addNarrative?.(T('saturday.open'), 'system');
            return true;
        },

        atMarket(game) { return game?.state?.location === 'kaliwasch'; },

        gift(game) {
            if (!this.isSaturday()) { game?.addNarrative?.(this.status(), 'system'); return false; }
            if (this.giftTaken(this.today())) { game?.addNarrative?.(T('saturday.gift.done'), 'system'); return false; }
            if (!this.atMarket(game)) { game?.addNarrative?.(T('saturday.gift.elsewhere'), 'system'); return false; }
            const item = w.WorldData?.items?.bread;
            if (!item || !game?.addItemToInventory) { game?.addNarrative?.(T('saturday.gift.elsewhere'), 'system'); return false; }
            game.addItemToInventory('bread', { ...item });
            game.addItemToInventory('bread', { ...item });
            this.save({ ...this.state(), gift: dateKey(this.today()) });
            game.addNarrative?.(T('saturday.gift.given'), 'item');
            w.MusicSystem?.playSFX?.('pickup-coin');
            return true;
        },

        help(game) {
            if (!this.isSaturday()) { game?.addNarrative?.(this.status(), 'system'); return false; }
            if (this.helpDone(this.today())) { game?.addNarrative?.(T('saturday.help.done'), 'system'); return false; }
            if (!this.atMarket(game)) { game?.addNarrative?.(T('saturday.gift.elsewhere'), 'system'); return false; }
            const player = game.state?.player;
            if (!player) return false;
            player.gold = Number(player.gold || 0) + 25;
            player.xp = Number(player.xp || 0) + 40;
            if (player.xpToNext && player.xp >= player.xpToNext && game.levelUp) game.levelUp(true);
            this.save({ ...this.state(), help: dateKey(this.today()) });
            game.addNarrative?.(T('saturday.help.done.given'), 'item');
            game.updateHUD?.();
            game.save?.();
            w.MusicSystem?.playSFX?.('quest-complete');
            return true;
        },

        /** The fair's own buttons appear on the day and are put away the day after. */
        show() {
            const group = doc.getElementById('saturday-fair');
            if (!group) return false;
            const open = this.isSaturday();
            group.hidden = !open;
            return open;
        },

        /** The command half: 'saturday', 'saturday gift', 'saturday help', 'saturday fair'. */
        command(game, raw) {
            const text = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
            if (!/^(saturday|saturday (fair|gift|help|parcel|errand))$/.test(text)) return false;
            if (text === 'saturday gift' || text === 'saturday parcel') { this.gift(game); return true; }
            if (text === 'saturday help' || text === 'saturday errand') { this.help(game); return true; }
            game?.addNarrative?.(this.status(), 'system');
            return true;
        },

        install() {
            const game = w.Game;
            if (!game || game.__saturdayFair) return false;
            game.__saturdayFair = true;
            try { w.Narration?.add?.(ROWS); } catch { /* the narrator is optional in a bare page */ }

            const older = game.processCommand.bind(game);
            game.processCommand = function (raw) {
                if (Saturday.command(this, raw)) return;
                return older(raw);
            };

            const enter = game.enterLocation.bind(game);
            game.enterLocation = function (id, seen) {
                const answer = enter(id, seen);
                try { Saturday.greet(this); Saturday.show(); } catch { /* a greeting is not worth a broken move */ }
                return answer;
            };
            Saturday.show();

            // The calendar keeps its own words; the fair adds one line after them.
            const seasonal = w.SeasonalEvents;
            if (seasonal && typeof seasonal.banner === 'function' && !seasonal.__saturday) {
                seasonal.__saturday = true;
                const banner = seasonal.banner.bind(seasonal);
                seasonal.banner = function (...args) {
                    const words = banner(...args);
                    if (!Saturday.isSaturday()) return words;
                    const extra = Saturday.status();
                    return words ? `${words} ${extra}` : extra;
                };
            }
            return true;
        }
    };

    w.SaturdayFair = Saturday;

    const begin = () => {
        if (!Saturday.install()) {
            // The game may arrive after this file: wait for it, then install once.
            let tries = 0;
            const retry = () => {
                if (Saturday.install() || ++tries > 40) return;
                setTimeout(retry, 150);
            };
            retry();
        }
    };

    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', begin, { once: true });
    else begin();
    w.addEventListener('load', begin);
})();
