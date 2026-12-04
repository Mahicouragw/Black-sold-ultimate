# The Android app: build, sign, and update itself

The game ships two ways: the site in a browser, and an installed Android app that
is the same site in a shell with three extras — an update system, sound that
starts without a tap, and Google sign-in that works inside a wrapped page.

## 1. The download link players get

One link, and it never changes:

```
https://github.com/Mahicouragw/Black-sold-ultimate/releases/download/android-latest/BlackSwordUltimate.apk
```

The `Android APK` workflow rebuilds it and refreshes the `android-latest` release
whenever `main` moves, so the link always serves the newest build. Share that
link; nothing else is needed.

The release page also prints the **signing certificate SHA-1** of the APK that
was just built — that is the exact value to register in Firebase for Google
sign-in, whichever key the build used.

## 2. The update path, end to end

1. **On launch** the app waits two seconds, then reads
   `https://mahicouragw.github.io/Black-sold-ultimate/version.json`. Offline, slow
   or broken: it gives up quietly and the player never notices.
2. **A newer `version_code`** shows the panel — the manifest's `title`, the new
   version, its changelog, **Update** and **Later**. With `force_update: true`
   there is no Later and the panel cannot be dismissed.
3. **Update** first checks `canRequestPackageInstalls()`. If installs are not
   allowed, Android's *Install unknown apps* screen opens for this app only, and
   the download resumes by itself when the player comes back.
4. **The download** goes to `cacheDir/updates/update.apk` — inside the app, never
   in Downloads or public storage. The file is always the same name, so
   `update(1).apk`, `update(2).apk` cannot appear. A progress bar shows the
   percentage.
5. **The installer** opens through a `FileProvider` URI with
   `application/vnd.android.package-archive` and a read grant.
6. **Cleanup** deletes everything in `cacheDir/updates/` at every start, when a
   download fails, and when the player cancels. Nothing accumulates.
7. **Settings → Check for updates** runs the same check on demand and says "You
   are on the latest version" when there is nothing to install.

The panel is drawn natively, so it looks the same from any screen, and the
update never depends on the web page being able to run.

## 3. The manifest

`version.json` in the repository root is served at
`https://mahicouragw.github.io/Black-sold-ultimate/version.json` (the build copies
it into `www/`).

```json
{
  "version_name": "7.80.0",
  "version_code": 48,
  "title": "Update to the latest version",
  "changelog": "What changed, in a sentence or two.",
  "apk_url": "https://github.com/Mahicouragw/Black-sold-ultimate/releases/download/android-latest/BlackSwordUltimate.apk",
  "force_update": false
}
```

`scripts/check-android-version.mjs` refuses a build where `version_code` or
`version_name` disagrees with `android/app/build.gradle`, so the two can never
drift apart.

## 4. Signing — the part that decides whether updates install

Android installs an update only if it carries the **same signing key** as the
installed app. Two builds signed differently cannot replace each other; the
player would have to uninstall and lose the app's local heroes.

- The key is `android/keystore/blacksword-release.p12` (alias `blacksword`).
  It is committed on purpose: a fresh clone, or a CI run with no secrets, must
  still produce an installable upgrade.
- Password and alias are in `android/keystore/README.txt`. Treat that file as
  part of the app, and keep a copy somewhere you will still have next year.
- To move to a private key instead: add the four Actions secrets below, delete
  the committed `.p12`, and upload the new key. Existing installs will then need
  one manual reinstall — after that, updates work again.

| Secret | What it holds |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | `base64 -w0 your-key.p12` |
| `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
| `ANDROID_KEY_ALIAS` | the key alias |
| `ANDROID_KEY_PASSWORD` | the key password |

Do not change the `applicationId` (`com.blacksword.ultimate`) either: Android
treats a different package name as a different app.

## 5. Google sign-in inside the app

Google will not run its account chooser inside a wrapped web view, so the page's
own button cannot work there. Two routes exist, and the first one is what the
button uses.

**The account chooser inside the app comes first (7.84.0).** The button the
player taps is Android's own account sheet, drawn by the app: it needs no
browser, it cannot leave anyone on "waiting for Google", and it signs the player
in in a couple of seconds. **Sign in with Chrome instead** sits below it for the
browser's account list, and if Android cannot offer an account (the build is not
registered for it yet) that button is chosen automatically. The route below is
what that second button does.

**Chrome, and back again (7.83.0).** Tapping **Continue with Google** opens
`auth-bridge.html` from the published site as an ordinary Chrome tab
(`BrowserAuthPlugin`). The player picks their account in the familiar chooser,
and the page returns to the app by opening `blacksword://auth-callback` with the
Google ID token. `MainActivity` declares that link, `BrowserAuthPlugin` catches it
in `handleOnNewIntent` and hands the token to the page, and the page gives it to
Firebase. The game is already signed in, with that account's heroes restored.

What has to be true for this route:

1. `backend-config.js` → `authBridgeUrl` points at the published page. It must be
   the live site, never the app's own `https://localhost`: Chrome is asked to open
   it, so it has to exist on the internet.
2. In Firebase **Authentication → Settings → Authorized domains**, the site's
   host is listed (`mahicouragw.github.io`). Without that the Chrome page answers
   `auth/unauthorized-domain` and says so on screen.
3. The app must be allowed to start Chrome at all. Android 11 and later hide other
   apps unless they are named, so the manifest declares a `VIEW`/`BROWSABLE` query
   for `https` and Chrome's package. Without those entries the tap does nothing.
4. The link is registered by the build itself, so nothing has to be typed on the
   phone. A custom scheme can be claimed by another app in principle; the token is
   short lived and is accepted only through Firebase.

**Inside the app (the fallback).** A phone with no browser, or a page in Chrome
that never returns, still has Google's own account sheet inside the app, wired to
`GoogleAuthPlugin`. It is offered as the second button in the same panel:
*Use the account chooser inside the app*.

To switch it on, in the owner's Firebase project
(`black-sword-ultimate-43c4d`):

1. **Project settings → Your apps → Add app → Android**
   - package name: `com.blacksword.ultimate`
   - SHA-1: `8E:BA:D5:1A:4D:DB:D5:17:25:18:E9:73:39:D6:36:58:0C:5C:1E:72`
     (this is the committed key; if the key is rotated, register the new SHA-1
     as well and keep the old one until everyone has updated)
2. **Authentication → Sign-in method → Google**: copy the **Web client ID**.
3. Paste it into `backend-config.js` as `nativeGoogleClientId`.

The Web client ID is filled in (`backend-config.js`), and the build carries its
Firebase configuration in `android/app/google-services.json`, committed with the
app so CI uses it too.

The file carries both clients: the Web client (`client_type: 3`) and the
**Android** client for this package (`client_type: 1`), whose certificate hash is
the signing key above. If the key is ever rotated, register the new fingerprint
in Firebase and replace this file, or the phone answers `DEVELOPER_ERROR` — which
the app explains as "Google sign-in is still being registered for this build" and
keeps the guest hero safe.

## 6. Sound on the opening screen

A wrapped page stays silent until the player touches something unless the shell
allows it, so `MainActivity` sets
`settings.setMediaPlaybackRequiresUserGesture(false)`. The opening story and its
music therefore start on their own, which is what the intro expects.

## 6a. The narrator's voice in the app

A wrapped web page has no speech engine, so the narrator was silent in the app
while it spoke in a browser. Two pieces fix that:

- **`SpeechPlugin`** (`android/.../SpeechPlugin.java`) hands the page Android's
  own text-to-speech — the engine TalkBack uses, but TalkBack does not have to be
  switched on. It reports each line's start and end, and it retries while the
  engine is still warming up on the first line after launch.
- **`native-tts-v782.js`** provides `speechSynthesis` and
  `SpeechSynthesisUtterance` inside the app, backed by that engine. Every existing
  caller — the narrator, characters, chat, Settings → Test narrator — is
  unchanged, because the page still talks to the API it always used.

Lines are read one at a time: the next sentence waits for the previous one's end,
so narration never overlaps itself, and a cancel really stops the line instead of
letting it talk over the next one. Pausing restarts the sentence on resume —
Android's engine has no pause, and repeating one sentence is better than losing
it.

`AndroidManifest.xml` declares the `TTS_SERVICE` query, without which Android 11
and later hide the speech engine from the app.

## 7. Admin tools stay with the owner

Nothing in the app grants admin rights. The Owner tools panel and the Sound
Studio appear only when the server's `bsu-audio` function answers `admin: true`
for the signed-in account — a check the app cannot skip, because it is made by
the server, not the page. Players never see the panel, cannot open the studio,
and cannot publish a recording.

## 8. Building by hand

```bash
npm ci
npm run build
npx cap sync android
cd android && ./gradlew assembleRelease
# android/app/build/outputs/apk/release/app-release.apk
```

The workflow does the same thing on every push to `main` and attaches the result
to the `android-latest` release.

## 9. Checklist for each release

1. Bump `versionCode` and `versionName` in `android/app/build.gradle`.
2. Bump the same two values in `version.json` (the build fails if they differ).
3. Bump `version.js`, `package.json`, the Settings line and the service-worker
   cache name, as the web release does.
4. Write the changelog into `version.json` — that is the text players read in the
   panel.
5. Push to `main`; the workflow builds, signs, and refreshes the download link.
6. Say `force_update: true` only for a release that must not be skipped.
