/* 7.92.0 — notices that arrive with the game closed.
 *
 * Everything until now spoke from inside the game: the narrator, the bell panel,
 * and the phone notices the page itself drew. None of it could reach a player who
 * had closed the game, because the only thing listening was the page.
 *
 * A phone that has agreed to receive notices is given an address by Google — one
 * long string that belongs to this app on this phone. This file registers for that
 * address, keeps it, and hands it to the game so the account can be reached even
 * when nothing is open. It also answers taps: a notice that arrives with the app
 * closed opens the game at the part it names.
 *
 * Two rules are kept deliberately:
 *
 *   - nothing is registered until the player has already agreed to notifications.
 *     The question is asked once, by `notifications-v790.js`, and this file never
 *     asks it again;
 *   - the phone's address is not a secret to be shown, logged or spoken. It is kept
 *     in the device's own storage and given only to this account.
 */
(() => {
    'use strict';

    const TOKEN_KEY = 'bsu_push_token_v1';
    const clean = value => String(value == null ? '' : value).trim();

    const plugin = () => {
        const found = window.Capacitor?.Plugins?.PushNotifications;
        return found && typeof found.register === 'function' ? found : null;
    };

    const readToken = () => {
        try { return clean(localStorage.getItem(TOKEN_KEY)); } catch { return ''; }
    };
    const keepToken = token => {
        try { localStorage.setItem(TOKEN_KEY, token); } catch { /* private mode */ }
    };

    const Push = {
        /** The phone's own address for notices, once Google has given one. */
        token: readToken(),
        registered: false,
        wired: false,
        saved: false,
        lastRoute: '',
        /** How long to wait before trying again to keep the address with the account. */
        waitMs: 15000,

        available() {
            return Boolean(plugin());
        },

        /**
         * Ask Google for this phone's address.
         *
         * <p>Called only after the player has agreed to notifications, and only
         * once per opening. A refusal at the phone level is not an error: the game
         * simply keeps telling the player inside the game, as it did before.
         */
        async register() {
            const service = plugin();
            if (!service) return false;
            try {
                const permission = await service.checkPermissions?.();
                if (permission && permission.receive === 'prompt') {
                    const asked = await service.requestPermissions?.();
                    if (asked && asked.receive !== 'granted') return false;
                } else if (permission && permission.receive === 'denied') {
                    return false;                    // no second question: the phone said no
                }
                await service.register();
                this.registered = true;
                return true;
            } catch {
                return false;
            }
        },

        /** What the page says when the phone has an address for it. */
        statusLine() {
            if (!this.available()) return 'Notices arrive inside the game on this screen.';
            if (this.token) return 'Notices can reach this phone even when the game is closed.';
            return 'Notices arrive while the game is open.';
        },

        paint() {
            const line = document.getElementById('settings-push-status');
            if (line) line.textContent = this.statusLine();
        },

        /** A tapped notice opens the part of the game it names. */
        opened(route) {
            const where = clean(route);
            this.lastRoute = where;
            if (!where) return;
            try {
                if (where === 'notifications') {
                    window.Notifications?.open?.('notifications-panel');
                    void window.Notifications?.poll?.();
                } else {
                    window.Notifications?.open?.(where);
                }
            } catch { /* the game is not up yet; the route is kept */ }
        },

        /**
         * Keep the address with the account, so a notice can find this phone while
         * the game is closed.
         *
         * <p>The address on its own says nothing about the player; it only means
         * "this app on this phone". The game keeps it with the account and never
         * shows it, speaks it or writes it anywhere else. If the player is not
         * signed in yet this answers "not kept", and the next try waits.
         */
        save() {
            const token = clean(this.token);
            if (!token || this.saved) return Promise.resolve(this.saved);
            const hand = window.Notifications?.sendToken;
            if (typeof hand !== 'function') return Promise.resolve(false);
            return Promise.resolve(hand.call(window.Notifications, token))
                .then(kept => { this.saved = kept === true; return this.saved; })
                .catch(() => false);
        },

        /** Try a few times: signing in can finish well after the address arrives. */
        async saveUntilKept() {
            for (let attempt = 0; attempt < 8 && !this.saved; attempt++) {
                if (await this.save()) return true;
                await new Promise(done => setTimeout(done, this.waitMs));
            }
            return this.saved;
        },

        wire() {
            const service = plugin();
            if (!service || this.wired) return this;
            this.wired = true;
            try {
                service.addListener('registration', payload => {
                    const token = clean(payload?.value);
                    if (!token) return;
                    this.token = token;
                    keepToken(token);
                    this.saved = false;
                    this.paint();
                    // The address belongs to this account: the game decides what to do
                    // with it, and says nothing about it to the player.
                    void this.saveUntilKept();
                });
                service.addListener('registrationError', () => {
                    // Nothing to announce: a phone without notices still has the game.
                    this.registered = false;
                });
                service.addListener('pushNotificationReceived', payload => {
                    // The game is open and in front: say it here rather than twice.
                    const title = clean(payload?.title) || 'Something is waiting for you';
                    try { window.GestureAccessibility?.speak?.(`${title}.`, true, 'system'); } catch { /* optional */ }
                    void window.Notifications?.poll?.();
                });
                service.addListener('pushNotificationActionPerformed', payload => {
                    this.opened(payload?.notification?.data?.route);
                });
            } catch { /* an older build has no listeners; the game still works */ }
            return this;
        },

        /** Called once the game is up, and again if the player turns notices on. */
        start() {
            if (!this.available()) { this.paint(); return this; }
            this.wire();
            // Wait for the opening to settle before touching the phone's settings.
            setTimeout(() => { void this.register().then(() => this.paint()); }, 6000);
            // An address from an earlier opening is kept again: the account may have
            // been signed out, or this may be the opening after a reinstall.
            if (this.token) void this.saveUntilKept();
            this.paint();
            if (this.lastRoute) this.opened(this.lastRoute);
            return this;
        }
    };

    window.Push = Push;

    const begin = () => Push.start();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
})();
