/* 7.80.0 — the parts of the game that only exist inside the installed app.
 *
 * A browser cannot ask Android to install an update, cannot leave for Google's
 * account sheet and come back, and cannot be told to play sound before the
 * player taps something. The app shell can, so this file is the thin line
 * between the game and that shell. Everything here does nothing at all when the
 * game runs in an ordinary browser.
 */
(() => {
    const capacitor = window.Capacitor;
    const isNative = Boolean(capacitor?.isNativePlatform?.()) || capacitor?.platform === 'android';
    if (!isNative) return;

    const plugins = capacitor.Plugins || {};
    const appUpdate = plugins.AppUpdate;
    const googleAuth = plugins.GoogleAuth;
    const config = window.BLACK_SWORD_BACKEND_CONFIG || {};
    const googleClientId = String(config.nativeGoogleClientId || '').trim();
    const el = id => document.getElementById(id);

    window.NativeApp = {
        isNative: true,
        canSignInWithGoogle: () => Boolean(googleAuth && googleClientId),
        checkForUpdates: () => appUpdate?.checkNow?.().catch(() => {}),
        async googleSignIn() {
            if (!googleAuth) throw new Error('Google sign-in is not part of this build');
            if (!googleClientId) throw new Error('Google sign-in is not set up for the app yet');
            return googleAuth.signIn({ clientId: googleClientId });
        }
    };

    // ── Check for updates, in the one place a player would look for it ────────
    function addUpdateButton() {
        const versionRow = el('settings-version');
        if (!versionRow || el('btn-check-updates')) return;
        const button = document.createElement('button');
        button.type = 'button';
        button.id = 'btn-check-updates';
        button.className = 'menu-btn';
        button.textContent = 'Check for updates';
        button.addEventListener('click', () => {
            if (!appUpdate) return;
            button.disabled = true;
            button.textContent = 'Checking…';
            Promise.resolve(appUpdate.checkNow?.())
                .catch(() => {})
                .then(() => {
                    button.disabled = false;
                    button.textContent = 'Check for updates';
                });
        });
        versionRow.closest('.stat-row')?.after(button);
    }

    // ── Google sign-in without a popup ────────────────────────────────────────
    // The page's own Google button cannot run inside a wrapped web view, so the
    // app asks Android for the account sheet and hands the token to Firebase by
    // the same route the popup uses.
    function takeOverGoogleSignIn(online) {
        if (!online || !googleAuth || !googleClientId) return;
        if (online.__nativeGoogle) return;
        const original = online.startGoogleRedirect;
        if (typeof original !== 'function') return;
        online.__nativeGoogle = true;
        // Remember what the page did before this takeover — the browser popup the
        // game ships with — under its own name, and keep the Android account sheet
        // under the name the sign-in panel uses for it. These two used to be
        // swapped: the panel's "in-app chooser" pointed at the popup, and the
        // Chrome module then promoted that popup to the main button, where Google
        // refuses to run inside a wrapped web view at all. That is the sign-in
        // failure this build fixes, and the names now say which is which.
        online.__webGooglePopup = original;
        online.__inAppGoogleSignIn = async function androidAccountSheet(merge) {
            const status = el('google-login-status');
            try {
                if (merge) this.prepareGoogleMerge?.();
                try { localStorage.setItem('black_sword_google_login_requested', 'true'); } catch (error) { /* private mode */ }
                if (status) status.textContent = 'Opening Google…';
                const token = await window.NativeApp.googleSignIn();
                const { data, error } = await this.client.auth.signInWithGoogleIdToken(token.idToken);
                if (error) throw error;
                if (!data?.session) return;
                const switched = Boolean(this.user?.id && this.user.id !== data.session.user.id);
                if (switched) this.authRevision++;
                this.user = data.session.user;
                this.linked = true;
                this.ready = true;
                if (switched) this.resubscribe?.();
                if (status) status.textContent = '✅ Signed in. Preparing your adventure…';
                el('google-login-panel')?.classList.add('hidden');
                window.setTimeout(() => { if (status) status.textContent = ''; }, 4000);
                await this.welcomeSignedInPlayer();
            } catch (error) {
                const message = String(error?.message || error || '');
                // Anything but a cancel means Android could not ask for the account
                // — this build is not registered, Play Services is absent, no
                // account is on the phone. Chrome can still do it and needs nothing
                // from this device, so the player is never sent away with nothing:
                // the browser route takes over by itself.
                if (!/cancel/i.test(message) && typeof this.__chromeGoogleSignIn === 'function') {
                    if (status) status.textContent = 'Using Chrome for the account list instead…';
                    return this.__chromeGoogleSignIn(merge);
                }
                if (/cancel/i.test(message)) {
                    if (status) status.textContent = 'Google sign-in was cancelled. Your guest heroes are safe.';
                } else if (/not registered/i.test(message)) {
                    // The reason is a signing registration, which is not something a
                    // player can act on: it goes to the log, and the screen says
                    // what the player can do.
                    Promise.resolve(online.nativeIdentity?.())
                        .then(identity => { if (identity?.sha1) console.warn('Google account sheet is not registered for this build:', identity.packageName, identity.sha1); })
                        .catch(() => {});
                    if (status) status.textContent = 'Google sign-in is not ready on this phone yet. Tap Continue with Google to sign in through your browser, or keep playing as a guest — your heroes are safe.';
                } else if (/network/i.test(message)) {
                    if (status) status.textContent = 'Google sign-in needs a connection. Try again when you are online.';
                } else if (status) {
                    status.textContent = 'Google sign-in could not finish on this device. Your guest heroes are safe — you can keep playing as a guest.';
                }
                this.clearGoogleFlow?.();
            }
        };
        // The sheet is the alternative route, never the one the panel opens first:
        // a release build can only use it once its signing certificate is
        // registered with the owner's Google project, and the browser route has no
        // such requirement. browser-auth-v783.js chooses the main button.
        if (!online.startGoogleRedirect || online.startGoogleRedirect === original) {
            online.startGoogleRedirect = online.__inAppGoogleSignIn;
        }
        // What this build really is, so a failure can name it instead of saying
        // "not registered".
        online.nativeIdentity = function nativeIdentity() {
            try { return googleAuth.info ? googleAuth.info() : null; } catch (error) { return null; }
        };
    }

    // ── Sound on the opening screen ───────────────────────────────────────────
    // The shell already allows audio before a tap; this only makes sure a stalled
    // audio element is retried once the page is idle, so the opening story is
    // never silent because of a race at start-up.
    function nudgeOpeningAudio() {
        if (!window.MusicSystem?.playTrack) return;
        window.setTimeout(() => {
            try {
                if (window.MusicSystem.music && !window.MusicSystem.music.paused) return;
                window.MusicSystem.play?.('title');
            } catch (error) { /* the shell keeps the page alive without music */ }
        }, 1200);
    }

    /**
     * Keep this build's identity in the app's own log, never on the screen.
     *
     * <p>Google identifies a build by its package name and the signing
     * certificate. That is useful in a support conversation and meaningless — or
     * worse, worrying — to a player, so it goes to the log and not into Settings.
     */
    function logBuildIdentity() {
        if (!googleAuth?.info) return;
        Promise.resolve(googleAuth.info()).then(identity => {
            if (!identity?.sha1) return;
            console.info('This build:', identity.packageName, 'signed with', identity.sha1);
        }).catch(() => { /* the log is a convenience, never a blocker */ });
    }

    function boot() {
        addUpdateButton();
        logBuildIdentity();
        takeOverGoogleSignIn(window.OnlineSystem);
        nudgeOpeningAudio();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else boot();
})();
