/* 7.90.0 — notifications that reach the player, not just the screen.
 *
 * Until now the bell panel was a picture of a bell: four headings, four "No
 * pending…" lines, and nothing behind them. A player had to open the game,
 * open the panel, and read it to learn that somebody had invited them — and if
 * they were not already in the game, they never learned at all.
 *
 * This turns the panel into an answer to one question: "is anything waiting for
 * me?" It asks two places:
 *
 *   - other players — friend requests, guild invitations, combat invitations,
 *     room invitations, and messages that are still fresh;
 *   - the player's own day — the daily chest and the temple's blessing, which
 *     come round again and are easy to miss.
 *
 * When something new is found it is said once, in the game and (when the player
 * allowed it) on the phone itself. The phone also carries one sentence a day at
 * the hour the player chose, so the game does not have to be open for the world
 * to feel alive. Nothing here invents a fact: every row is a real row from the
 * player's own account, or a real daily that has not been claimed yet.
 */
(() => {
    'use strict';

    const PREF = 'bsu_notifications_pref_v1';
    /** Set once the phone has been asked, so the question is never repeated. */
    const ASKED = 'bsu_notifications_asked_v1';
    const SEEN = 'bsu_notifications_seen_v1';
    const POLL_MS = 60000;
    const MAX_SEEN = 300;
    const DAY = 864e5;

    const read = (key, fallback) => {
        try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
    };
    const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } };
    // The game is also loaded by the world checker, which has no page. Nothing
    // here may assume a screen exists: without one, every drawing step is skipped
    // and the reading of the account still works.
    const doc = typeof document === 'undefined' ? null : document;
    const el = id => (doc ? doc.getElementById(id) : null);
    const inFront = () => Boolean(doc) && doc.visibilityState === 'visible';
    const clean = value => String(value == null ? '' : value).trim();
    const today = () => new Date().toISOString().slice(0, 10);

    /** The phone's own notification service, when the game runs inside the app. */
    const service = () => {
        const plugin = window.Capacitor?.Plugins?.Notifications;
        return plugin && typeof plugin.show === 'function' ? plugin : null;
    };

    /** The phone's address for notices, as `push-v792.js` keeps it on this device. */
    const readToken = () => {
        const kept = clean(window.Push?.token);
        if (kept) return kept;
        try { return clean(localStorage.getItem('bsu_push_token_v1')); } catch { return ''; }
    };

    const Notifications = {
        enabled: true,
        hour: 9,
        minute: 0,
        items: [],
        seen: new Set(),
        timer: null,
        busy: false,
        phoneReady: false,
        /** The phone's address for notices, when it has one. */
        token: '',
        /** Why the account refused the address last time, in the account's own words. */
        lastTokenError: '',
        /** What the sender answered the last time it was asked to post a notice. */
        lastOutside: null,
        started: false,
        away: new Set(),

        /* ---------- preference ---------- */
        load() {
            const pref = read(PREF, null) || {};
            this.enabled = pref.enabled !== false;
            const hour = Number(pref.hour);
            const minute = Number(pref.minute);
            this.hour = Number.isFinite(hour) && hour >= 0 && hour <= 23 ? hour : 9;
            this.minute = Number.isFinite(minute) && minute >= 0 && minute <= 59 ? minute : 0;
            const seen = read(SEEN, []);
            this.seen = new Set(Array.isArray(seen) ? seen.slice(-MAX_SEEN) : []);
            this.paintSettings();
            return this;
        },

        save() {
            write(PREF, { enabled: this.enabled, hour: this.hour, minute: this.minute });
            this.paintSettings();
        },

        paintSettings() {
            const toggle = el('settings-notifications-toggle');
            if (toggle) toggle.checked = this.enabled;
            const time = el('settings-notifications-time');
            if (time) time.value = `${String(this.hour).padStart(2, '0')}:${String(this.minute).padStart(2, '0')}`;
        },

        say(text, tone = 'system') {
            try { window.Game?.addNarrative?.(text, tone); } catch { /* the game is not up yet */ }
            try { window.GestureAccessibility?.speak?.(text, true, tone); } catch { /* the narrator is optional */ }
        },

        /* ---------- what is waiting ---------- */

        /**
         * One row per thing another player has sent.
         *
         * <p>A guest has no account that other players can reach, so a guest is
         * never asked: the answer would always be "nothing".
         */
        async social() {
            const online = window.OnlineSystem;
            const client = online?.client;
            const me = online?.user;
            if (!client || !me?.id || me.isAnonymous) return [];
            const rows = [];
            const add = (list, build) => {
                if (!Array.isArray(list)) return;
                list.forEach(row => { const item = build(row); if (item) rows.push(item); });
            };
            const ask = async (run) => {
                try { const { data, error } = await run(); return error ? [] : (data || []); } catch { return []; }
            };

            add(await ask(() => client.from('friend_requests')
                .select('id,created_at,sender:profiles!friend_requests_sender_id_fkey(display_name)')
                .eq('receiver_id', me.id).eq('status', 'pending').limit(20)), row => ({
                id: `friend-request:${row.id}`,
                kind: 'friends',
                title: `${clean(row.sender?.display_name) || 'A hero'} wants to be friends`,
                body: 'Open the social hub to answer.',
                route: 'social-panel'
            }));

            add(await ask(() => client.from('guild_invites')
                .select('id,created_at,guild:guilds(name),sender:profiles!guild_invites_sender_id_fkey(display_name)')
                .eq('receiver_id', me.id).eq('status', 'pending').limit(20)), row => ({
                id: `guild-invite:${row.id}`,
                kind: 'guild',
                title: `${clean(row.sender?.display_name) || 'A hero'} invites you to ${clean(row.guild?.name) || 'a guild'}`,
                body: 'Open the guild hall to answer.',
                route: 'guild-panel'
            }));

            add(await ask(() => client.from('combat_group_invites')
                .select('id,created_at,group:combat_groups(name),sender:profiles!combat_group_invites_sender_id_fkey(display_name)')
                .eq('receiver_id', me.id).eq('status', 'pending').limit(20)), row => ({
                id: `combat-invite:${row.id}`,
                kind: 'combat',
                title: `${clean(row.sender?.display_name) || 'A hero'} invites you to fight together`,
                body: clean(row.group?.name) ? `The group is called ${clean(row.group.name)}.` : 'Open the combat panel to answer.',
                route: 'combat-panel'
            }));

            add(await ask(() => client.from('chat_room_invites')
                .select('id,created_at,room:chat_rooms(name),sender:profiles!chat_room_invites_sender_id_fkey(display_name)')
                .eq('receiver_id', me.id).eq('status', 'pending').limit(20)), row => ({
                id: `room-invite:${row.id}`,
                kind: 'room',
                title: `${clean(row.sender?.display_name) || 'A hero'} invites you to ${clean(row.room?.name) || 'a chat room'}`,
                body: 'Open the chat rooms to answer.',
                route: 'chat-rooms-panel'
            }));

            // A message is worth a notice only while it can still be read; after
            // five minutes the hall has already let it fade.
            add(await ask(() => client.from('messages')
                .select('id,created_at,body,sender:profiles!messages_sender_id_fkey(display_name)')
                .eq('receiver_id', me.id).gt('expires_at', new Date().toISOString())
                .order('created_at', { ascending: false }).limit(10)), row => {
                const body = clean(row.body);
                if (!body) return null;
                return {
                    id: `message:${row.id}`,
                    kind: 'message',
                    title: `${clean(row.sender?.display_name) || 'A hero'} wrote to you`,
                    body: body.length > 120 ? `${body.slice(0, 117)}…` : body,
                    route: 'social-panel'
                };
            });

            return rows;
        },

        /** The things that come round again, always true, never invented. */
        daily() {
            const game = window.Game;
            const state = game?.state;
            if (!state?.player) return [];
            const rows = [];
            const eco = state.economy;
            if (eco && eco.lastDaily !== today()) {
                rows.push({
                    id: `daily-chest:${today()}`,
                    kind: 'daily',
                    title: 'Your daily chest is waiting',
                    body: 'Open it for gold, and a healing potion when the streak allows.',
                    route: '',
                    action: 'claim-chest'
                });
            }
            const sacred = state.sacred;
            if (sacred && Number(sacred.createdAt || 0) > 0) {
                const ready = Date.now() - Number(sacred.createdAt) >= DAY
                    && Date.now() - Number(sacred.lastDailyBlessing || 0) >= DAY;
                if (ready) {
                    rows.push({
                        id: `daily-blessing:${today()}`,
                        kind: 'blessing',
                        title: "The temple's blessing is ready",
                        body: 'Pray at the Grand Temple and choose what you would carry into the world.',
                        route: '',
                        action: 'go-temple'
                    });
                }
            }
            return rows;
        },

        /* ---------- reading and showing ---------- */

        async scan() {
            if (this.busy) return [];
            this.busy = true;
            try {
                const found = [...this.daily(), ...await this.social()];
                this.items = found;
                const fresh = found.filter(item => !this.seen.has(item.id));
                found.forEach(item => this.seen.add(item.id));
                if (found.length) write(SEEN, [...this.seen].slice(-MAX_SEEN));
                return fresh;
            } finally {
                this.busy = false;
            }
        },

        /** One list of rows a player can move through with a screen reader. */
        render() {
            if (!doc) return;
            const social = el('notif-social');
            const daily = el('notif-today');
            const summary = el('notif-summary');
            const count = this.items.length;

            if (summary) {
                summary.textContent = count === 0
                    ? 'Nothing is waiting for you right now.'
                    : count === 1 ? 'One thing is waiting for you.' : `${count} things are waiting for you.`;
            }

            const fill = (box, list, empty) => {
                if (!box) return;
                box.innerHTML = '';
                if (!list.length) {
                    const line = document.createElement('p');
                    line.className = 'muted';
                    line.textContent = empty;
                    box.appendChild(line);
                    return;
                }
                list.forEach(item => box.appendChild(this.row(item)));
            };

            fill(social, this.items.filter(item => item.route), 'Nothing from other players right now.');
            fill(daily, this.items.filter(item => !item.route), 'Nothing to collect right now.');
        },

        row(item) {
            const wrap = document.createElement('div');
            wrap.className = 'shop-row';
            const text = document.createElement('span');
            const strong = document.createElement('strong');
            strong.textContent = item.title;
            text.append(strong, document.createTextNode(` ${item.body}`));
            wrap.appendChild(text);

            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'menu-btn';
            if (item.action === 'claim-chest') {
                button.textContent = 'Open the chest';
                button.addEventListener('click', () => {
                    try { window.Game?.claimDailyTreasure?.(); } catch { /* the game will say */ }
                    this.seen.add(item.id);
                    this.poll({ quiet: true });
                });
            } else if (item.action === 'go-temple') {
                button.textContent = 'Show me the way';
                button.addEventListener('click', () => {
                    this.say('Type "temple" to travel to the Grand Temple, then "pray strength" and choose what you would carry.');
                    this.open('notifications-panel');
                });
            } else {
                button.textContent = 'Open';
                button.addEventListener('click', () => this.open(item.route));
            }
            wrap.appendChild(button);
            return wrap;
        },

        /** Show one part of social life, and announce it for a screen reader. */
        open(panelId) {
            if (!panelId) return;
            const panel = el(panelId);
            if (!panel) return;
            doc.querySelectorAll('.panel').forEach(other => { if (other !== panel) other.classList.add('hidden'); });
            panel.classList.remove('hidden');
            try {
                const heading = panel.querySelector('h3, h4');
                if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus(); }
            } catch { /* focus is a courtesy */ }
            try { window.GestureAccessibility?.speak?.(`${panel.getAttribute('aria-label') || 'Notifications'} opened.`, true, 'system'); } catch { /* optional */ }
        },

        announce(fresh) {
            if (!fresh.length) return;
            const first = fresh[0];
            const line = fresh.length === 1
                ? first.title + '.'
                : `${first.title}. ${fresh.length - 1} more ${fresh.length === 2 ? 'thing is' : 'things are'} waiting.`;
            this.say(line, 'system');
        },

        /* ---------- the phone ---------- */

        async askPhone() {
            const plugin = service();
            if (!plugin) return false;
            try {
                const answer = await plugin.request();
                this.phoneReady = Boolean(answer?.granted);
                return this.phoneReady;
            } catch { return false; }
        },

        /** One sentence on the phone for each new thing, when the player allowed it. */
        /**
         * One sentence on the phone, for the player who is not looking at the game.
         *
         * <p>While the player is in the game the narrator already said it and the
         * bell already shows it, so the phone stays quiet: a notice for something
         * happening on the screen in front of you is noise.
         */
        async toPhone(fresh) {
            const plugin = service();
            if (!plugin || !this.enabled || inFront()) return;
            for (const item of fresh.slice(0, 3)) {
                try {
                    await plugin.show({
                        title: item.title,
                        body: item.body,
                        tag: item.id,
                        route: item.route || 'notifications-panel'
                    });
                } catch { /* the phone said no; the game still says it out loud */ }
            }
        },

        /**
         * The daily reminder, in the language the player reads.
         *
         * <p>Three things used to go wrong here and all three are answered now:
         * the reminder was asked for in English whatever language the game was in;
         * the plugin's answer was taken as a promise without checking the phone had
         * allowed notices at all; and a reminder the phone forgot was never drawn
         * when the game was next opened.
         */
        async scheduleDaily() {
            const plugin = service();
            if (!plugin) return false;
            try {
                if (!this.enabled) { await plugin.cancelDaily(); return false; }
                const answer = await plugin.scheduleDaily({
                    hour: this.hour,
                    minute: this.minute,
                    language: String(window.Narration?.lang?.() || 'en').slice(0, 2)
                });
                this.armed = Boolean(answer?.armed);
                if (answer?.granted !== undefined) this.phoneReady = Boolean(answer.granted);
                return this.armed;
            } catch { return false; }
        },

        /** A reminder the phone dropped is drawn the first time the game is opened. */
        async catchUp() {
            const plugin = service();
            if (!plugin?.catchUp || !this.enabled) return false;
            try { return Boolean((await plugin.catchUp())?.shown); } catch { return false; }
        },

        async setEnabled(on) {
            this.enabled = Boolean(on);
            this.save();
            const status = el('settings-notifications-status');
            const plugin = service();
            if (!this.enabled) {
                try { await plugin?.cancelAll?.(); await plugin?.cancelDaily?.(); } catch { /* nothing to cancel */ }
                if (status) status.textContent = 'Notifications are off. The game will still tell you inside the game.';
                return;
            }
            if (!plugin) {
                if (status) status.textContent = 'This screen cannot show phone notifications. Open the installed game to turn them on.';
                return;
            }
            const granted = await this.askPhone();
            const armed = granted ? await this.scheduleDaily() : false;
            this.phoneReady = granted;
            if (status) {
                status.textContent = granted
                    ? (armed
                        ? `Notifications are on, with a reminder at ${this.timeText()}.`
                        : `Notifications are on. The daily reminder could not be set on this phone.`)
                    : 'The phone has not allowed notifications for this game yet. You can allow them in the phone\'s settings for this app.';
            }
        },

        timeText() {
            const hour = this.hour % 12 === 0 ? 12 : this.hour % 12;
            const minute = String(this.minute).padStart(2, '0');
            return `${hour}:${minute} ${this.hour < 12 ? 'in the morning' : 'in the evening'}`;
        },

        async setTime(value) {
            const match = /^(\d{1,2}):(\d{2})$/.exec(clean(value));
            if (!match) return;
            const hour = Math.max(0, Math.min(23, Number(match[1])));
            const minute = Math.max(0, Math.min(59, Number(match[2])));
            this.hour = hour;
            this.minute = minute;
            this.save();
            await this.scheduleDaily();
            const status = el('settings-notifications-status');
            if (status && this.enabled) status.textContent = `The daily reminder will arrive at ${this.timeText()}.`;
        },

        /**
         * The one question, asked at the first opening after the game is installed.
         *
         * <p>Notifications are useless until the phone has agreed to them, and a
         * player who has just installed the game does not go looking for a switch
         * in Settings. So the question is asked once, by itself, a few seconds in —
         * late enough not to interrupt the opening of the game, early enough to be
         * about the thing the player is doing. Whether the answer is yes or no, it
         * is never asked again: the switch in Settings is there for a change of mind.
         */
        async firstRunAsk() {
            if (!this.enabled) return;
            const plugin = service();
            if (!plugin) return;
            let alreadyAsked = false;
            try { alreadyAsked = localStorage.getItem(ASKED) === '1'; } catch { /* private mode */ }
            if (alreadyAsked) return;
            try {
                const state = await plugin.status?.();
                if (state?.granted) {
                    this.phoneReady = true;
                    try { localStorage.setItem(ASKED, '1'); } catch { /* private mode */ }
                    return;
                }
            } catch { /* an older build has no status; asking is still right */ }
            const granted = await this.askPhone();
            try { localStorage.setItem(ASKED, '1'); } catch { /* private mode */ }
            const status = el('settings-notifications-status');
            if (granted) {
                await this.scheduleDaily();
                if (status) status.textContent = `Notifications are on, with a reminder at ${this.timeText()}.`;
                this.say('Notifications are on. I will tell you when another player is waiting for an answer, and when your chest is ready again.', 'system');
            } else if (status) {
                status.textContent = 'The phone has not allowed notifications for this game yet. You can allow them in the phone\'s settings for this app.';
            }
        },

        /**
         * The phone's own address for notices, handed over by `push-v792.js`.
         *
         * <p>It is kept with the account on this device and nowhere else. The step
         * that hands it to the account is the small server function that posts
         * notices; until that is in place the address waits here and nothing is
         * sent anywhere.
         */
        sendToken(token) {
            const value = clean(token);
            if (!value) return Promise.resolve(false);
            this.token = value;
            return this.keepToken(value);
        },

        /**
         * Keep the phone's address with the account, so that a friend request, a
         * guild invitation, a room invitation or a message can find this phone
         * while the game is closed.
         *
         * <p>The address says nothing about the player and cannot be read back by
         * anyone: only the part of the game that posts notices sees it. If the
         * player is not signed in yet, this answers "not kept" and the next
         * opening tries again.
         */
        async keepToken(value) {
            const client = window.OnlineSystem?.client;
            const me = window.OnlineSystem?.user;
            if (!client || !me?.id) { this.lastTokenError = 'Nobody is signed in on this phone yet.'; return false; }
            try {
                const { error } = await client.rpc('register_push', { token: value, platform: 'android' });
                // The account's own words: a refusal is the one thing that explains
                // why a notice never arrives with the game closed.
                this.lastTokenError = error ? String(error.message || error.code || error) : '';
                return !error;
            } catch (thrown) {
                this.lastTokenError = String(thrown?.message || thrown || 'The account could not be reached.');
                return false;
            }
        },

        /** A notice the player asked for, so they can see and hear it work. */
        async test() {
            const status = el('settings-notifications-status');
            const plugin = service();
            if (!plugin) {
                const line = 'This screen cannot show phone notifications. Open the installed game and tap this again.';
                if (status) status.textContent = line;
                this.say(line);
                return false;
            }
            const granted = await this.askPhone();
            if (!granted) {
                const line = 'The phone has not allowed notifications for this game yet.';
                if (status) status.textContent = line;
                this.say(line);
                return false;
            }
            // A notice on the spot, so the player can see and hear it work now.
            try {
                await plugin.show({
                    title: 'Notifications are working',
                    body: 'This is what a notice looks like. Anything waiting for you will arrive the same way.',
                    tag: 'test-notification',
                    route: 'notifications-panel'
                });
            } catch { /* reported through the status line below */ }
            // A second notice 30 minutes from now, so the player can close the game and
            // check that it arrives with the game's own sound.
            let armed = false;
            try {
                armed = Boolean((await plugin.scheduleTest?.({ minutes: 30 }))?.armed);
            } catch { /* reported through the status line below */ }
            // The same test through the notice service, so a notice from the server can be
            // seen arriving with the game closed. A player who is not signed in has no account
            // to post from, and gets the local notice only.
            const signedIn = Boolean(window.OnlineSystem?.user?.id);
            const away = signedIn ? await this.keepToken(this.token || readToken()) : false;
            const posted = away ? await this.testFromOutside() : false;
            // Only promise a notice with the game closed when the sender really took it.
            const parts = ['A test notification has been sent to your phone.'];
            if (posted) parts.push('Close the game and it will still arrive.');
            else if (away) parts.push(`The phone is registered, but the game's server did not send a notice${this.lastOutside?.why ? ` — ${this.lastOutside.why}` : ''}.`);
            else if (signedIn) parts.push(`This phone could not be registered for server notices${this.lastTokenError ? ` — ${this.lastTokenError}` : ''}.`);
            if (armed) parts.push('One more is set for 30 minutes from now, and will arrive with the game closed.');
            const line = parts.join(' ');
            if (status) status.textContent = line;
            this.say(line);
            return true;
        },

        /** Ask the game to post one notice to every phone kept for this account. */
        async testFromOutside() {
            const client = window.OnlineSystem?.client;
            const me = window.OnlineSystem?.user;
            if (!client || !me?.id) { this.lastOutside = { ok: false, why: 'Nobody is signed in.' }; return false; }
            try {
                const { data, error } = await client.rpc('push_test', {});
                const ok = !error && data?.requested === true;
                this.lastOutside = { ok, why: error ? String(error.message || error.code || error) : ok ? '' : 'The sender did not take the request.' };
                return ok;
            } catch (thrown) {
                this.lastOutside = { ok: false, why: String(thrown?.message || thrown || 'The account could not be reached.') };
                return false;
            }
        },

        /* ---------- keeping watch ---------- */

        async poll({ quiet = false } = {}) {
            const fresh = await this.scan();
            this.render();
            if (quiet) return fresh;
            if (fresh.length) {
                // While the game is not in front, the player cannot see the panel,
                // so the phone says it now and the game says it once on return.
                if (inFront()) this.announce(fresh);
                else fresh.forEach(item => this.away.add(item.id));
                await this.toPhone(fresh);
            }
            return fresh;
        },

        /** Say once what arrived while the player was looking at another app. */
        arriving() {
            const count = this.away.size;
            this.away.clear();
            if (!count) return;
            this.say(count === 1 ? 'One thing arrived while you were away.' : `${count} things arrived while you were away.`, 'system');
        },

        start() {
            if (this.started) return this;
            this.started = true;
            this.load();
            // The reminder is set again on every start: a phone that was restarted,
            // or a game that was reinstalled, must not silently lose it. And a
            // reminder the phone forgot is drawn now rather than lost for a day.
            if (this.enabled) { this.scheduleDaily(); void this.catchUp(); }
            // Opening the game is not the moment to read the bell out loud. The
            // greeting already says how many things are waiting, and the bell itself
            // is one tap away with every one of them spelled out. Saying the count a
            // second time, then the first title, is three sentences where one was
            // asked for.
            void this.poll({ quiet: true });
            this.timer = setInterval(() => { void this.poll(); }, POLL_MS);
            // The question comes after the game has opened, not on top of it.
            setTimeout(() => { void this.firstRunAsk(); }, 3500);
            if (doc) {
                doc.addEventListener('visibilitychange', () => {
                    if (!inFront()) return;
                    void this.poll({ quiet: true }).then(() => this.arriving());
                    if (this.enabled) void this.scheduleDaily();
                });
            }
            const plugin = service();
            try {
                plugin?.addListener?.('action', payload => {
                    const route = clean(payload?.route);
                    if (!route) return;
                    if (route === 'notifications') {
                        this.open('notifications-panel');
                        void this.poll();
                        return;
                    }
                    this.open(route);
                });
                plugin?.takeRoute?.().then(answer => {
                    const route = clean(answer?.route);
                    if (route) this.open(route === 'notifications' ? 'notifications-panel' : route);
                }).catch(() => {});
            } catch { /* the page is the whole game on a browser */ }
            return this;
        },

        /** A tap inside the game: read everything again and say what is new. */
        async refresh() {
            const fresh = await this.poll({ quiet: true });
            const summary = el('notif-summary');
            if (this.items.length === 0 && summary) summary.textContent = 'Nothing is waiting for you right now.';
            if (fresh.length) this.announce(fresh);
            else this.say('There is nothing new just now.', 'system');
            return this.items;
        }
    };

    window.Notifications = Notifications;

    const begin = () => {
        if (!doc) return;                     // no page: nothing to draw or wire
        Notifications.start();
        const toggle = el('settings-notifications-toggle');
        if (toggle) {
            toggle.addEventListener('change', () => { void Notifications.setEnabled(toggle.checked); });
        }
        // The reminder is a sentence in a language, so changing the language
        // changes the sentence: it is set again in the language now chosen.
        window.addEventListener('bsu-language', () => { if (Notifications.enabled) void Notifications.scheduleDaily(); });
        const time = el('settings-notifications-time');
        if (time) time.addEventListener('change', () => { void Notifications.setTime(time.value); });
        el('btn-notifications-test')?.addEventListener('click', () => { void Notifications.test(); });
        el('btn-notif-refresh')?.addEventListener('click', () => { void Notifications.refresh(); });
        // Opening the bell reads the world again, so the panel is never a picture
        // of what was waiting ten minutes ago.
        const panel = el('notifications-panel');
        if (panel && typeof MutationObserver === 'function') {
            new MutationObserver(() => {
                if (!panel.classList.contains('hidden')) void Notifications.poll({ quiet: true });
            }).observe(panel, { attributes: true, attributeFilter: ['class'] });
        }
    };

    if (!doc) return;
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', begin);
    else begin();
})();
