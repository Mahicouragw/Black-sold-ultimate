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
        if (deliver) deliver(payload || {});
    })).catch(() => { /* no listener channel: getPending below still works */ });

    function nextCallback(timeoutMs = 180000) {
        return new Promise((resolve, reject) => {
            const timer = window.setTimeout(() => {
                deliver = null;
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
    async function finish(payload, online) {
        if (payload?.error) {
            throw new Error(payload.error === 'cancelled' ? 'Google sign-in was cancelled' : String(payload.error));
        }
        const token = String(payload?.idToken || '').trim();
        if (!token) throw new Error('Google did not return a sign-in token');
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
        const sheet = online.__inAppGoogleSignIn || online.startGoogleRedirect;
        online.__inAppGoogleSignIn = online.__inAppGoogleSignIn || sheet;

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

        // The game's main button keeps the route that always works here: the
        // account chooser Android draws inside the app. Nothing waits on a
        // browser, so the player is never left on "waiting for Google".
        if (typeof sheet === 'function') online.startGoogleRedirect = sheet;

        // A link that arrived before this page was ready (the app was closed, the
        // player tapped the link in Chrome, Android started the game): the plugin
        // keeps it until the game asks for it.
        Promise.resolve(plugin.getPending?.()).then(async pending => {
            if (!pending?.idToken && !pending?.error) return;
            await plugin.clearPending?.().catch?.(() => {});
            const start = Date.now();
            while (!this.client && Date.now() - start < 20000) {
                await new Promise(done => window.setTimeout(done, 400));
            }
            if (!this.client) return;
            try { await finish(pending, this); } catch (error) { explain(error, this); }
        }).catch(() => { /* nothing waiting */ });
    }

    function boot() {
        wire(window.OnlineSystem);
    }

    if (window.OnlineSystem) boot();
    else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else window.setTimeout(boot, 0);
})();
