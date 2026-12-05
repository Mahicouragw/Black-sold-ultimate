/* 7.83.0 — "Continue with Google" runs in Chrome and comes straight back.
 *
 * Google will not draw its account chooser inside a wrapped web view, and the
 * game's own popup cannot open there either. So the installed app hands the job
 * to the phone's browser: Chrome opens the sign-in page that ships with the game
 * (`auth-bridge.html`), the player picks the account there, and the page returns
 * through `blacksword://auth-callback`. Android brings the game back to the
 * front and hands the token to this file, which hands it to Firebase exactly as
 * the popup would have. The player is signed in with nothing left to tap.
 *
 * When the browser cannot be opened, or the phone has no Chrome and no browser,
 * the old in-app account chooser still runs, so sign-in is never a dead end.
 * Everything here does nothing at all in an ordinary browser.
 */
(() => {
    const capacitor = window.Capacitor;
    const isNative = Boolean(capacitor?.isNativePlatform?.()) || capacitor?.platform === 'android';
    if (!isNative) return;
    // Capacitor hands the native plugin in, or builds the proxy here; either way
    // the browser must be reachable, and an older build without the plugin keeps
    // the in-app account chooser.
    let plugin = capacitor.Plugins?.BrowserAuth;
    if (!plugin && typeof capacitor.registerPlugin === 'function') {
        try { plugin = capacitor.registerPlugin('BrowserAuth'); } catch (error) { plugin = null; }
    }
    if (!plugin) return;

    const config = window.BLACK_SWORD_BACKEND_CONFIG || {};
    const bridge = String(config.authBridgeUrl || '').trim()
        || 'https://mahicouragw.github.io/Black-sold-ultimate/auth-bridge.html';
    const el = id => document.getElementById(id);
    const statusLine = () => el('google-login-status');

    // ── The answer from Chrome ────────────────────────────────────────────────
    let deliver = null;
    Promise.resolve(plugin.addListener?.('authCallback', payload => {
        const answer = payload || {};
        // The page in Chrome always shows a "Open the game" link, so a player can
        // come back without signing in. That arrival carries nothing but its own
        // address: it is not an answer, and it must not end the wait with a
        // failure the player did not cause.
        const carriesAnswer = Boolean(answer.idToken || answer.error || answer.code);
        if (!carriesAnswer) return;
        if (deliver) deliver(answer);
    })).catch(() => { /* no listener channel: getPending below still works */ });

    function nextCallback(timeoutMs = 180000) {
        return new Promise((resolve, reject) => {
            const timer = window.setTimeout(() => {
                deliver = null;
                // Nothing came back. Offer the route that stays inside the game,
                // rather than a sentence and a dead end.
                if (typeof window.OnlineSystem?.__inAppGoogleSignIn === 'function') {
                    const status = statusLine();
                    if (status) status.textContent = 'The browser did not come back. Opening the account chooser inside the app…';
                    try { window.OnlineSystem.__inAppGoogleSignIn(false); } catch (error) { /* the message stays */ }
                }
                reject(new Error('Sign-in did not return from the browser. Try again, or use the account chooser inside the app.'));
            }, timeoutMs);
            deliver = payload => {
                window.clearTimeout(timer);
                deliver = null;
                resolve(payload);
            };
        });
    }

    /** Hand a token to Firebase and finish the welcome flow exactly as the popup does. */
    /** Answers already handed to Firebase, so a repeated link cannot sign in twice. */
    const exchanged = new Set();

    async function finish(payload, online) {
        if (payload?.error) {
            throw new Error(payload.error === 'cancelled' ? 'Google sign-in was cancelled' : String(payload.error));
        }
        const token = String(payload?.idToken || '').trim();
        if (!token) {
            // An authorization code is a different kind of answer: this page has no
            // verifier to exchange it with, and pretending nothing arrived leaves
            // the player on a screen that says "waiting for Google" for ever.
            throw new Error(payload?.code
                ? 'The browser returned an authorization code instead of a sign-in token. Use Sign in with Chrome again, or the account chooser inside the app.'
                : 'Google did not return a sign-in token');
        }
        // One answer, one sign-in. Android can hand the same link over again after
        // a restart; exchanging it twice would be a second, needless call.
        if (exchanged.has(token)) return true;
        exchanged.add(token);
        const { data, error } = await online.client.auth.signInWithGoogleIdToken(token);
        if (error) throw error;
        if (!data?.session) throw new Error('Google did not return a session');
        const switched = Boolean(online.user?.id && online.user.id !== data.session.user.id);
        if (switched) online.authRevision++;
        online.user = data.session.user;
        online.linked = true;
        online.ready = true;
        if (switched) online.resubscribe?.();
        const status = statusLine();
        if (status) status.textContent = 'Signed in with Google. Preparing your adventure…';
        el('google-login-panel')?.classList.add('hidden');
        window.setTimeout(() => { if (status) status.textContent = ''; }, 4000);
        await online.welcomeSignedInPlayer();
        return true;
    }

    function explain(error, online) {
        const status = statusLine();
        const message = String(error?.message || error || '');
        if (status) {
            status.textContent = /cancel/i.test(message)
                ? 'Google sign-in was cancelled. Your guest heroes are safe.'
                : /authorization code/i.test(message)
                    ? 'The browser brought back the wrong kind of answer, so the game could not sign you in. Tap Continue with Google again; if it repeats, use the account chooser inside the app.'
                    : /did not return|did not come back/i.test(message)
                        ? 'The browser did not come back to the game. Tap Continue with Google again, or use the account chooser inside the app.'
                        : 'Google sign-in could not finish. Your guest heroes are safe — try again, or play as a guest.';
        }
        online.clearGoogleFlow?.();
        console.warn('Google sign-in through Chrome did not finish:', message);
    }

    // ── Open Chrome and wait for the return ───────────────────────────────────
    async function signInThroughChrome(online, merge) {
        const status = statusLine();
        if (merge) online.prepareGoogleMerge?.();
        try { localStorage.setItem('black_sword_google_login_requested', 'true'); } catch (error) { /* private mode */ }
        if (status) status.textContent = 'Opening Google in Chrome…';
        const answer = nextCallback();
        let opened = null;
        try {
            opened = await plugin.open({ url: bridge });
        } catch (error) {
            deliver = null;
            answer.catch(() => {});
            const failure = new Error('The browser could not be opened on this phone');
            failure.browserUnavailable = true;
            throw failure;
        }
        if (status) {
            status.textContent = opened?.opened
                ? 'Chrome is open. Choose your account there and the game comes back by itself. If Chrome stays on the page, tap Open the game on it.'
                : 'Choose your account in the browser. The game comes back by itself.';
        }
        // Whoever is holding the phone needs to know where to look, and the
        // narrator says it too, because the screen is not being read.
        try {
            window.AudioManager?.playVoice?.('Chrome is open. Choose your account there and the game comes back by itself.', { channel: 'system' });
        } catch (error) { /* speech is optional */ }
        const payload = await answer;
        return finish(payload, online);
    }

    // ── The browser route, offered beside the account chooser in the app ────
    //
    // Signing in with Android's own account sheet is the quickest and most
    // reliable way in, so that stays the button the player taps first. Chrome is
    // the second button, for a player who wants the browser's account list, and
    // it is what the in-app route falls back to when Android cannot offer one.
    function wire(online) {
        if (!online || online.__chromeGoogle) return;
        online.__chromeGoogle = true;
        // The account sheet Android draws inside the app, if this build has one.
        // It is only ever the alternative: it needs this build's signing
        // certificate registered with the owner's Google project, while the
        // browser route needs nothing from the phone at all.
        const sheet = online.__inAppGoogleSignIn || null;

        /** Open the sign-in page in Chrome. Returns true when the player is in. */
        online.__chromeGoogleSignIn = async function chromeGoogleSignIn(merge) {
            if (!this.client) await this.init().catch(() => {});
            if (!this.client) {
                const status = statusLine();
                if (status) status.textContent = 'Google sign-in could not start on this connection. You can still play as a guest.';
                return false;
            }
            try {
                return await signInThroughChrome(this, merge);
            } catch (error) {
                const message = String(error?.message || error);
                // A cancelled sign-in is the player's own choice, not a failure.
                if (/cancel/i.test(message)) {
                    const status = statusLine();
                    if (status) status.textContent = 'Google sign-in was cancelled. Your guest heroes are safe.';
                    this.clearGoogleFlow?.();
                    return false;
                }
                if (error?.browserUnavailable && typeof sheet === 'function') {
                    if (statusLine()) statusLine().textContent = 'Using the account chooser inside the app instead…';
                    return sheet.call(this, merge);
                }
                explain(error, this);
                return false;
            }
        };

        // The main button reaches the game the one way that depends on nothing
        // the phone has to be told about this build.
        // The main button tries Android's own account list first: when this build
        // is registered it is the shortest path and never leaves the game. When it
        // is not, the failure is instant and Chrome takes over inside the same tap
        // (see __inAppGoogleSignIn). Chrome is still the route that needs nothing
        // from the phone, so it stays right behind it.
        online.startGoogleRedirect = async function signInWithGoogle(merge) {
            if (typeof online.__inAppGoogleSignIn === 'function') {
                return online.__inAppGoogleSignIn.call(this, merge);
            }
            return online.__chromeGoogleSignIn.call(this, merge);
        };


        // A link that arrived before this page was ready (the app was closed, the
        // player tapped the link in Chrome, Android started the game): the plugin
        // keeps it, on disk if the game process was killed, until the game asks.
        //
        // This used to look at `this.client` instead of the account object that was
        // handed in. In a classic script `this` is the window, `window.client` is
        // undefined, so the wait always ran its full twenty seconds and then threw
        // the answer away: the player came back from Chrome to a game that was
        // still signed out. The answer is now kept until it has really been used.
        const collectPending = async () => {
            let pending = null;
            try { pending = await plugin.getPending?.(); } catch (error) { pending = null; }
            if (!pending || (!pending.idToken && !pending.error && !pending.code)) return false;
            // Wait for the online client the answer has to be given to. The
            // account layer signals once, when it is ready; nothing here wakes up
            // in a loop of its own.
            const ready = await (typeof online.whenReady === 'function' ? online.whenReady(30000) : online.client);
            if (!ready) return false;
            try {
                await finish(pending, online);
            } catch (error) {
                explain(error, online);
            }
            // Cleared only after the attempt, so a failure can be retried with the
            // same link instead of losing it.
            try { await plugin.clearPending?.(); } catch (error) { /* kept for next start */ }
            return true;
        };
        collectPending().catch(() => { /* nothing waiting */ });
        // Coming back to the game is the moment the answer, if any, is there.
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && !deliver) collectPending().catch(() => {});
        });
    }

    function boot() {
        wire(window.OnlineSystem);
    }

    if (window.OnlineSystem) boot();
    else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else window.setTimeout(boot, 0);
})();
