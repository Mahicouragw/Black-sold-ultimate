/* Black Sword Ultimate backend configuration.
 *
 * Two free services:
 *   - Firebase Authentication signs players in with Google. Guests need no
 *     account: the device keeps a random key (see online-backend.js).
 *   - A Supabase project stores the online data (cloud saves, hero names, chat,
 *     chat rooms, friends, guilds, combat groups, feedback). The page reaches it
 *     only through the server function at `dataUrl`.
 *
 * Nothing here is a secret. The values identify the projects; the database key
 * lives only inside the server function, and what each player may read or
 * write is decided by the rules in server/sql/bsu_004_social_rules.sql.
 */
window.BLACK_SWORD_BACKEND_CONFIG = Object.freeze({
    provider: 'firebase',
    firebase: {
        apiKey: "AIzaSyDbxZJZbX2c4Z-6ibJ_Jf0mYhLq_re3fhc",
        authDomain: "black-sword-ultimate-43c4d.firebaseapp.com",
        projectId: "black-sword-ultimate-43c4d",
        storageBucket: "black-sword-ultimate-43c4d.firebasestorage.app",
        messagingSenderId: "672939027677",
        appId: "1:672939027677:web:776a93b7d72f5833b3bf34",
        measurementId: "G-SDY2WG9QT7"
    },
    // Where the online data is read and written (see server/function/bsu-data.ts).
    dataUrl: 'https://tmkpdvljhnlnvbckbnsc.supabase.co/functions/v1/bsu-data',
    // The game server (Supabase Edge Function "bsu-game"): the clock, hunger,
    // blessings, palace quests, rewards, and board games with other players —
    // the hall, the invitations, the dice and the chess moves. Signed in with
    // Google only; a guest keeps playing every one of those on the device.
    //
    // Empty would switch all of it off, and the hall would then say, truthfully,
    // that games with other players are not available. Settings → Check online
    // asks this address whether it is up.
    gameServerUrl: 'https://tmkpdvljhnlnvbckbnsc.supabase.co/functions/v1/bsu-game',
    // The owner's sound studio gateway (Supabase Edge Function "bsu-audio").
    // Only the owner may publish; every player reads the published list.
    audioUrl: 'https://tmkpdvljhnlnvbckbnsc.supabase.co/functions/v1/bsu-audio',
    authMode: 'popup',
    // The website's own Google button (Google Identity Services). The same Web
    // client the installed app asks Android for — no secret, and nothing here
    // that a player could misuse. Empty would hide that button entirely.
    googleClientId: '672939027677-glc1grhle3jctr2ge7ddutmgh634ih7v.apps.googleusercontent.com',
    // The installed app asks Android for the Google account and hands the token
    // to Firebase. That needs the Web client ID from Firebase console
    // (Authentication → Sign-in method → Google → Web SDK configuration), and
    // an Android client registered for this package with the build's SHA-1.
    // Empty means the app keeps the browser button instead.
    nativeGoogleClientId: '672939027677-glc1grhle3jctr2ge7ddutmgh634ih7v.apps.googleusercontent.com',
    // The sign-in page the installed app opens in Chrome. It has to be the
    // published site, never the app's own local page, because Google will not
    // show its account chooser inside the app's web view.
    authBridgeUrl: 'https://mahicouragw.github.io/Black-sold-ultimate/auth-bridge.html'
});
