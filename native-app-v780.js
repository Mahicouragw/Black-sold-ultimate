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
                // Android cannot ask for the account on this build (it is not
                // registered yet) or the chooser did not open: Chrome can still
                // do it, so the player is not sent away with nothing.
                if (/not registered|not set up|could not open|no google account/i.test(message)
                    && typeof this.__chromeGoogleSignIn === 'function') {
                    if (status) status.textContent = 'Using Chrome for the account list instead…';
                    return this.__chromeGoogleSignIn(merge);
                }
                if (/cancel/i.test(message)) {
                    if (status) status.textContent = 'Google sign-in was cancelled. Your guest heroes are safe.';
                } else if (/not registered/i.test(message)) {
                    // Say exactly which build Google does not know, so the answer
                    // "it is being registered" can be acted on instead of guessed.
                    const identity = await online.nativeIdentity?.();
                    const fingerprint = identity?.sha1 ? ` (${identity.packageName}, SHA-1 ${identity.sha1})` : '';
                    if (status) status.textContent = `This build is not registered with Google yet${fingerprint}. Sign in with Chrome instead, or play as a guest — your heroes are safe.`;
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
     * Show which build this is, by signing certificate, in Settings.
     *
     * <p>Google identifies a build by its package name and the SHA-1 of the
     * certificate that signed it. When a player is signed out by a registration
     * problem, that number is the whole conversation — and reading it off the
     * phone beats guessing which keystore CI used.
     */
    function addBuildIdentity() {
        const versionRow = el('settings-version');
        if (!versionRow || el('build-identity') || !googleAuth?.info) return;
        Promise.resolve(googleAuth.info()).then(identity => {
            if (!identity?.sha1) return;
            const row = document.createElement('div');
            row.className = 'stat-row';
            row.id = 'build-identity';
            const label = document.createElement('span');
            label.textContent = 'Build certificate';
            const value = document.createElement('span');
            value.textContent = `SHA-1 ${identity.sha1}`;
            value.style.fontSize = '0.75em';
            value.style.wordBreak = 'break-all';
            row.append(label, value);
            versionRow.closest('.stat-row')?.after(row);
        }).catch(() => { /* the row is a convenience, never a blocker */ });
    }

    function boot() {
        addUpdateButton();
        addBuildIdentity();
        takeOverGoogleSignIn(window.OnlineSystem);
        nudgeOpeningAudio();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else boot();
})();
