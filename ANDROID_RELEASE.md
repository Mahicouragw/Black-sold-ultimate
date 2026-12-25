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

**Chrome is the button, and it is the only route that depends on nothing
(7.85.0).** Tapping **Continue with Google** opens the sign-in page in the
phone's browser; the player chooses an account there and comes back signed in.
No signing certificate has to be registered for this to work, so it works on
every build. *Use the account chooser inside the app* is offered underneath, for
a player who would rather not leave the game, and it is only ever the
alternative — see the registration note below for why.

Two faults made the button fail before this release, both found by reading the
code against the phone's behaviour rather than by guessing:

1. **The main button ran the browser popup inside the app's web view.** The app
   shell saved the page's popup function under the name meant for Android's
   account sheet, and the Chrome module then promoted that saved function to the
   main button. Google refuses to draw its chooser inside a wrapped web view, so
   the first button could only fail — on every build, signed or not. The two
   routes are now separate names, and `tests/google-roundtrip-v785.test.mjs`
   asserts which function each button reaches.
2. **The answer from Chrome was read from the wrong object.** The cold-start
   path waited on `this.client`, which in a classic script is `window.client` and
   therefore always empty, so it waited its full twenty seconds and then threw
   the answer away. That is "the game does not come back". The answer is now read
   from the account object, kept until it has really been used, and written to
   disk by the app shell so a killed game process cannot lose it.

**The account sheet needs a fingerprint that this repository does not have.** An
installed build may only use Android's account sheet if Google knows the exact
package name and the SHA-1 of the certificate that signed it. The committed
`android/app/google-services.json` carries

```
certificate_hash (in the file) : b84bcbaf589d654d4da2fb260b20a750d30a295d
this repository's release key   : 8ebad51a4ddbd5172518e97339d636580c5c1e72
```

They are different. That is a registration which has not been made yet in the
owner's Firebase project, not a bug in the app: while this build's certificate is
not registered with Google, every release build answers `DEVELOPER_ERROR` (10)
the moment the sheet is asked for.
The app now says exactly that in a sentence a player can act on — *"Google
sign-in is not ready on this phone yet. Tap Continue with Google to sign in
through your browser…"* — and falls through to Chrome by itself. The package name
and SHA-1 of the build are written to the app's own log (`chrome://inspect` or
`adb logcat`, tag `Capacitor/Console`, line *"This build: … signed with …"`)
for the support conversation; since 7.86.0 they are no longer printed in
Settings, because a certificate fingerprint is not something a player should
meet.

To switch the sheet on (owner, in the browser, once):

1. Firebase console → **Project settings → General → Your apps → Android**
   (`com.blacksword.ultimate`) → **Add fingerprint**:
   - SHA-1 `8E:BA:D5:1A:4D:DB:D5:17:25:18:E9:73:39:D6:36:58:0C:5C:1E:72`
   - SHA-256 `A5:D5:11:2A:E7:C6:C5:78:46:F7:4C:34:FC:E2:F8:99:3A:3E:1C:BB:0F:7C:CC:C5:5F:8D:A2:31:BE:33:03:B6`
2. Download `google-services.json` again and replace
   `android/app/google-services.json`.
3. Check Google Cloud console → **APIs & Services → Credentials** for an
   **Android** OAuth client with that package name and SHA-1. Firebase normally
   creates it; if the list lags, create it by hand there.
4. **Authentication → Sign-in method → Google** must be enabled (disable and
   enable it again if it already looks enabled — Firebase's own troubleshooting
   advice).
5. Clear **Google Play services** cache on the phone if the error survives a
   fresh install; Play services caches the old client configuration.

Until step 2 is done, the released APK's primary route stays Chrome, which needs
none of this.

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

**The Web client ID** is already filled in (`backend-config.js` →
`nativeGoogleClientId`, the `client_type: 3` entry of `google-services.json`), so
step 1–3 of the list above is only about the Android client and its fingerprint.

## 5a. What each symptom means

| What the player sees | What it is |
| --- | --- |
| The Google button does nothing at all | Chrome is hidden from the app: the manifest's `queries` block is missing (it is present in this build). |
| Chrome opens, the account is chosen, the game comes back signed out | The answer was lost. Fixed in 7.85.0: it is now read from the account object, kept until used, and written to disk. |
| Chrome stays on a page that does not move | Chrome refused a jump to an app link that no tap started. The page now always shows **Open the game**, and the sign-in is completed by that tap. |
| "Google sign-in is not ready on this phone yet" | The account sheet was asked for and Google does not know this certificate. The exact package and SHA-1 are in the app log (see above); register them as above, or use Chrome. |
| `auth/unauthorized-domain` on the page in Chrome | `mahicouragw.github.io` is not in Firebase **Authentication → Settings → Authorized domains**. |
| The game returns, then says the browser brought the wrong kind of answer | The link carried an authorization code instead of a token. Chrome route again, or the account chooser. |

The file carries both clients: the Web client (`client_type: 3`) and the
**Android** client for this package (`client_type: 1`), whose certificate hash is
the signing key above. If the key is ever rotated, register the new fingerprint
in Firebase and replace this file, or the phone answers `DEVELOPER_ERROR` — which
the app explains as "Google sign-in is still being registered for this build" and
keeps the guest hero safe.

## 5b. Signing in on the website is a redirect, not a popup (7.87.0)

The site and the installed app sign in differently on purpose:

| Where | What the tap does | Why |
| --- | --- | --- |
| Website (Chrome, Safari, any phone browser) | leaves the page for Google, comes back to the same page signed in | a popup on a phone is closed by the browser the moment the account is chosen, so its answer has nowhere to go |
| Installed app | opens Chrome at `auth-bridge.html`; that page leaves for Google and returns with the account, then opens the game through `blacksword://auth-callback` | Google refuses its account chooser inside an app's web view |

On the phone, the Chrome page no longer opens Google in a second window: it goes
there itself and comes back (7.88.0).

**7.89.0 — the tap that did nothing.** `googleClientId` was empty in the shipped
config, so the game hid its own Google button; the Chrome page drew its button on
Firebase's auth host, which a phone browser without third-party storage never
finishes; and the panel had only one way in. The Chrome page now draws Google's own
button on its own address, the app asks the phone's account list first with Chrome
immediately behind it, and the panel offers Player ID and PIN sign-in. Test:
`tests/google-signin-v789.test.mjs`.

**7.90.0 — notifications reach the phone.** The bell panel shows real rows from
the player's account (requests, invitations, fresh messages) and the two dailies
from the player's own save. New rows are spoken once; when the game is behind
another app the phone says them instead, and a tap opens the panel that answers
it. One sentence a day is set with Android's own alarm (`Reminders.armDaily`,
re-armed by `ReminderBootReceiver` after a restart), and Settings has the switch,
the hour, a test button and one plain sentence of status. Test:
`tests/notifications-v790.test.mjs`.

**7.91.0 — the opening words, the badges, and two permissions.** Achievements are
no longer judged before the hero's ledger is restored, which is why they were read
out (and paid) on every start; they now live in the social hub as a list with a
read-aloud button. The game opens with one line: welcome back, hero name, place,
ways out, and how many things are waiting. The phone is asked about notifications
once at first opening, and for the microphone only when the voice button is
tapped — where `SpeechInputPlugin` now gives the installed game a working
microphone through Android's own recogniser. Test:
`tests/welcome-achievements-v791.test.mjs`.

**7.92.0 — the phone's address for notices.** `push-v792.js` registers the phone
with Google (Capacitor Push, the app config was already in the repository),
keeps the address on the device, hands it to the game once, answers taps with the
right panel, and stays silent in Settings apart from one true sentence. The
account side is `bsu_social.push_devices` (migration `bsu_push_devices`, no RLS
policies). The sender waits for the `FCM_SERVICE_ACCOUNT` secret. Test:
`tests/push-v792.test.mjs`.

**7.93.0 — the sender, so the notice arrives with the game closed.** The phone's
address is now kept with the account (`rpc_register_push`, `push-v792.js` retries
while the player signs in), and the new edge function `bsu-push` posts one
message per phone through `https://fcm.googleapis.com/v1/projects/…/messages:send`
using the `FCM_SERVICE_ACCOUNT` secret (a one-hour signed assertion, exchanged
for a pass that is kept for fifty minutes and never stored). `bsu-data` asks for
the notice only after a write that succeeded, only for the `receiver_id`, and
only after the answer is already on its way. An address Google calls dead is
deleted. Settings → Test now proves it end to end. Tests:
`tests/push-sender-793.test.mjs`, `tests/push-account-793.test.mjs`.

**8.05.1 — the controls, written down.** Help carries a *Moving and acting*
page for the sighted interface: Forward / Back / Turn left / Turn right /
Interact, the keys that do the same (↑↓←→, W A S D, F), and where the compass
and the *All actions* drawer sit — English, Telugu and Hindi, absent in the
spoken interface. Version code 79. Tests: `tests/field-controls-v805.test.mjs`
(20).

**8.05.0 — a hand on the world: walk, turn, interact.**
`field-controls-v805.js` answers the question the button wall raised. The hero
now has a facing (kept with the save): Forward walks it, Back retreats, Turn
left / Turn right quarter-turn and say what lies that way; the compass pad is
still there beneath. One **Interact** control does whatever the place offers —
door, brass lever, prayer, rest, shop, fishing — named on the button before it
is pressed, and taking the first blow in battle. The long list of place buttons
folds into an *All actions* drawer (nothing removed, compass outside it), keys
↑↓←→ / W A S D / F are wired in the capture phase so the old absolute mapping
cannot double-fire, and the words *forward, back, turn left, turn right,
interact* work typed or spoken. English, Telugu and Hindi throughout; nothing is
built while the spoken interface is chosen. Version code 78. Tests:
`tests/field-controls-v805.test.mjs` (18).

**8.04.0 — sighted skin: the game looks like the game.**
`sighted-skin-v804.js` plus a scoped sheet at the end of `styles.css` dress the
interface a player can see: a hero plate in the HUD (name, level, health / magic /
experience bars driven by the same `#hp`, `#mp`, `#xp` text a screen reader reads),
a painted scene in place of the ASCII letters — snow, forest, cave, water, city,
temple, sand, fire or wild, chosen from the region — a spell book of real cards
(element, discounted price in magic, rank, cast strip), leather-and-gold panels
with the three side sheets opening from their own side, parchment quests, and a
gold banner for a treasure or a level. Everything is scoped to
`html[data-skin="sighted"]`, which is never set while the interface mode is
`blind`; the spoken interface keeps its plain type, its ASCII scene and every
control. The skin adds no speech, and honours `prefers-reduced-motion`. Version
code 77. Tests: `tests/sighted-skin-v804.test.mjs` (16).

**8.03.0 — the Bell Book: find the person first, then choose the thing.**
`bell-book-v803.js` rebuilds the three social flows the owner could not use.
Trade, gift and friendship all open one search — typed or spoken (🎙 button, using
the same recognition path, silent while it listens), among accepted friends or
everyone — with suggestions showing a hero's name, level, presence and place and
never any account mark. Search forgives spelling: `ravn` finds Raven, `longswrod`
finds Longsword. A trade walks hero → you give (bag search, gold clamped to the
purse) → you ask (the whole item catalogue) → seal, and offers waiting at the
player's door carry Accept / Decline / Withdraw in the panel itself. Gifts pick
any bag item with the sweet counter one press away; friend requests are a search
and a button; Tell a Friend copies the site and APK links. Server RPCs do every
settlement (`create_trade_offer`, `list_trade_offers`, `accept_trade_offer`,
`respond_trade_offer`); offline, the road is simply closed. Commands kept up:
`trade want`, `gift to`, `friend`, `share`, `bell`. Tests:
`tests/bell-book-v803.test.mjs` (22).

**8.02.0 — twenty-five streets, twenty-five doors, a quest fish you can catch,
and a quiet voice panel.** `christmas-streets-v802.js` gives every one of the
twenty-five blocks of Christmas City its own description and every one of the
twenty-five Advent Row doors its own face, in English, Telugu and Hindi, read in
whichever language is set in Settings; the calendar still says whether a door's
night has come. `fishing-catch-v801.js` puts silver trout back
in the Ribbon Ice Pond, so the fair's Herb Trout can be cooked and Rhea's door can
be finished, and `kitchen-v777.js` adds Herb Perch for the pond's own fish.
`forest-words-v801.js` re-draws any wood whose three images matched another's, so
all 202 forests and every other place in the world now read differently. The voice
panel no longer writes or announces "Listening…", "Heard: …" or "Executed: …".
Tests: `tests/christmas-streets-v802.test.mjs` (8).

**8.01.0 — sets that pay, woods with their own words, a Christmas map that
fights, every water's own fish, and a market with shelves.** `set-bonus-v801.js`
counts the four equipment sets from what is worn rather than from six old fields,
so a helmet put on through the body model pays its own strength and health and its
set with them; two pieces pay +20 to every attribute, four add +100 health and
magic, six add +50 more and +150 to both, a companion is counted on its own body,
and an old save's previous totals are taken off first. `forest-words-v801.js`
rewrites the two hundred formulaic forest descriptions from a bank of sixteen
images and five road lines, three images to a place chosen by a hash of its name,
in English, Telugu and Hindi. `christmas-foes-v801.js` gives the Christmas city
and wood five monsters of 110 to 300 health with blows of 14 to 32.
`fishing-catch-v801.js` gives each water its own catch table — the Christmas pond
no longer yields only Silver Trout — with skill tilting toward the better fish,
while bait, cooldown, skill and save stay with the game's own cast.
`economy-v801.js` prices things by what they do in four shelves, leaves a price
that is already sane alone, gives each shop its own margin, and takes the price
off examining, detailing and using an item, leaving it where a merchant says it:
in the shop. Tests: `tests/sets-forests-market-v801.test.mjs` (20).

**8.00.0 — the whole body, one tree, and a Use on every row.** `gear-v800.js`
gives the hero and every companion sixteen places to wear something: head, face,
eyes, ears, neck, shoulders, chest, back, arms, hands, fingers, waist, legs, feet
and the two hands. A piece goes where its `slot` or its name says, so no new item
column is needed, and what it carries — strength, dexterity, intelligence,
wisdom, health, magic, guard, damage — is added once when it goes on and taken off
exactly when it comes off; bare `str`/`dex`/… on an item are the shrine's offering
values and are never read as bonuses. A piece may ask for strength, dexterity or a
level, with `requireStr`/`requires` or, failing that, an arm behind a heavy blade
(`damage/5`, or `dexterity/4` for a bow, dagger or thrown weapon); a refusal names
the piece and both numbers. Two hands stay two hands: a greatsword refuses a
shield, and taking one up puts the shield back in the bag. `what am I wearing` and
`what is <name> wearing` read the body place by place, and examining a piece adds
one line of what it gives and what it wants. `tree-hang-v800.js` joins the two
Christmas-tree dressings — the reindeer's ornaments and the rune shop's pieces —
so `use christmas tree` hangs everything carried and `hang string of lights`
hangs that one piece; a bare bag still hears the shop's own list. That is the
reported bug fixed: the tree no longer says there are no decorations while a
string of lights is in the bag. `item-use-v800.js` gives every row in the bag a
Use button that knows what the thing is for — decoration, wearable, food, potion,
key, or its old effect — and item values are untouched. `quiet-opening-v798.js`
now explains walking five times and fighting three, and then says nothing.
Tests: `tests/gear-tree-use-v800.test.mjs` (19).

**7.99.0 — one turn each, in order.** `combat-round-v799.js` makes a fight a
round: the hero acts, then the companions, then the monsters, and a combatant
that has acted cannot act again in the same round (`state.__combatRound` plus a
token on each combatant). Every door to a hero action opens a round, including
the spell system reached through a Proxy, so a Shock cast that never passes
through `Game.castSpell` still gives the monsters their turn — once. A killing
spell no longer skips the companions: the monster's turn is held while the spell
resolves, the companions move, and the held turn lands last. A monster's death no
longer says "Combat started" again (`gesture-accessibility.js` now announces only
when a fight was not already running and the monster is not `queued`), and the
monsters still standing say their health in one line, with the hero and any
companion under 35 % — once per round, never after the fight. A blow that two
systems narrate (professional timeline through `emitGameEvent`, base through
`addNarrative`) is said once, and only blows are folded. The mode reading now
stops at three: no "Combat." or "Exploring." afterwards. `companion-care-v799.js`
lets a companion with healing magic mend the most wounded member of the party
(hero, itself or the companion beside it) before striking, and gives companions
four equipment slots — head, shoulders, chest, legs — with the guard summed from
what is worn, replaced pieces returned to the bag, and `what is <name> wearing` to
read them. `panel-touch-v799.js` makes a double tap do nothing for a sighted
player (the second press is swallowed before the control sees it) while the
gesture interface keeps its own double tap. Tests:
`tests/combat-round-v799.test.mjs` (15), `tests/combat-round-runtime-v799.test.mjs`
(2), `tests/companion-care-v799.test.mjs` (11), `tests/panel-touch-v799.test.mjs`
(6); suite 1272 tests, 1271 pass, 1 skip.

**7.98.0 — the Christmas Wood, and a quieter game.** `christmas-wood-v798.js`
opens fifteen walkable places north of Christmas City's North Watch gate — a gate
with no door, deer tracks, quiet pines, a reindeer glade, an old fir, a frost
stream, a bough bridge, aurora gap and the deep snow beyond — builds every one of
them as a real location (name, prose, exits, roaming monsters, music context,
`locationType: 'forest'`) and links them by `up` and `down` rows with a single
door back to the city, so `world:validate` stays clean. Three reindeer live there
(`wood reindeer` 26 hp, `snow reindeer` 36 hp, `old stag` 72 hp). A reindeer that
falls leaves an ornament among the antlers — glass tree ball, string of lights,
fir garland, little brass bell, candy cane, and the silver tree star from the stag
once — and the payment is made the moment its health reaches zero, not when the
fight settles, because by then the next monster is already in the slot; the enemy
object remembers that it has paid, so every member of a group pays and a corpse
pays once. `hang the ornaments` dresses the Grand Christmas Tree, names what is
still missing, and pays two diamonds, a gingerbread man and a cup of spiced cider
when all six kinds are on it. The `christmas wood` panel lists every kind with
what was found, what hangs and what is in the bag, and reads it aloud; one button
gives the way out of the wood in steps and no line in the game reveals where the
tree is. The wood speaks Telugu and Hindi as well as English through a new
`Narration.pattern()` hook. `quiet-opening-v798.js` budgets the opening
explanation at two or three tellings, has combat mode said once and explains
nothing after a defeat; `companion-foes-v798.js` lets companions strike, cast and
intervene against every monster in the encounter, including one that walks in as
a group-mate falls. Fight lines no longer say "three wood reindeers" —
`stabilization-v7211.js` learned that a reindeer is already plural. Tests:
`tests/christmas-wood-v798.test.mjs` (20), `tests/quiet-opening-v798.test.mjs`
(18), `tests/companion-foes-v798.test.mjs` (9).

**7.97.0 — companions with the attributes a hero has.** `companion-v797.js`
gives every companion strength, dexterity, intelligence and wisdom from its
trade's table with a name-hash wobble, and those numbers drive hit chance, spell
chance, damage and healing. A level adds the trade's growth (a Warrior +2
strength, a Rogue +2 dexterity, a Healer +2 wisdom), announced with the new
numbers, and the attributes are granted once per companion so a reload cannot
undo them. Anything can now be handed over: armour is worn and soaks damage,
potions and food are kept and used by themselves below 60 % health, and anything
else is carried. Companions mend the hero — in a fight, out of one, and with the
number said — and each trade has a move of its own (shield wall, backstab,
opening shot, spark). Two extras: `party` says how the whole party is in one
sentence, and each companion row has a one-tap **Give something** and **Mend
them** button (`companion-kit-v797.js`). Tests:
`tests/companion-attributes-v797.test.mjs`.

**7.96.0 — the game stops repeating itself, and companions become people.**
`battle-voice-v796.js` rations only the news: a battle's arrival line in full for
the first three battles of a hero and short after that, a road encounter five
times a hero, and a swing that two parts of the game report at once said once —
everything else is said every time, as before. `companion-v796.js` gives every
companion a trade, attributes, spells, a weapon you can hand over, a
conversation, `stay here` / `follow me`, a whereabouts answer with steps, miles
and kos, attacks with misses said out loud, self-healing in or out of a fight
with the sound and the number, and experience earned and announced beside the
hero. `help-hub-v796.js` adds ten Help topics to the social hub with a read-aloud
and "ask someone here". Two extras: `again` repeats the last three lines
(`say-again-v796.js`), and `check ahead` warns about each way out before the step
(`danger-sense-v796.js`). Tests: `tests/battle-voice-v796.test.mjs`,
`tests/companion-v796.test.mjs`, `tests/help-tools-v796.test.mjs`.

**7.95.0 — a place, not a form.** The opening speaks only the greeting: the
hero's name, the place and the ways out (`welcome-v791.js` holds `Game.look()`
quiet for that one look, and the bell no longer repeats the count). Every place
in the realm now carries its own prose (`place-words-v795.js`): family pools for
houses, water, mire, caves, temples, forest, plains, roads, cities and stone,
hand-written words for the forest trails, the plains, the capital square and
three landmarks, a sweep after every pass for the places built late, and no two
places sharing a paragraph (0 duplicates over 1374 places at boot, 2173 when the
world is complete). `Game.describeBody()` keeps the place's name out of a
sentence that has already said it. A Google sign-in now *offers* the guest hero
instead of moving it (`mergeOffered`, `mergeGuestHero()`, `keepHeroesApart()`)
and `hero-merge-v795.js` asks with Merge / Keep them apart / Close.
`feature-intro-v795.js` shows each new feature's panel once per player, for ever;
`places-found-v795.js` adds the realm map — every place walked into for the
first time is said once, chimed, and counted, and stays on the device. Tests:
`tests/place-words-v795.test.mjs`, `tests/feature-panels-v795.test.mjs`.

**7.94.0 — the notice that has to be seen.** The notices channel is now
`blacksword_notices_v2` at high importance (a banner, a sound, a vibration), made
at app start by `Reminders.prepare()`; the old quiet channel is deleted so
Settings shows one "Game notices" row. The manifest names the channel and the
notice's own mark (`@drawable/ic_notice`, a white sword), so a notice Android
draws while the game is closed lands in the right row with the right icon. The
sender still names no channel of its own, so an install from before this build
never loses a notice. A tap on a notice Android drew is read from the intent by
`NotificationsPlugin.read()`, so even a cold start opens the right panel. Test:
`tests/notice-channel-794.test.mjs`.

If Chrome asks “Continue to Black Sword
Ultimate?” when the game opens, that is Android confirming the app link — the
`intent://` link the page now tries first normally skips that question.

If the website ever answers with “Google will not sign in from this address
yet”, the page's address is missing from Firebase → **Authentication → Settings
→ Authorized domains**. `mahicouragw.github.io` and
`black-sold-ultimate.vercel.app` both belong in that list. Nothing in the database
decides whether sign-in works: the sign-in happens at Google, and the database is
only asked to keep the player's heroes afterwards.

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

## 6d. The characters' own voices, free (8.19.0)

The game's NPC replies are spoken by `/api/tts`, which until now needed a paid key
(Gemini, Google Cloud or ElevenLabs). **Coqui TTS** — the one sometimes spelled
"cookie TTS" — is open source (MPL-2.0), runs on a machine of ours, and costs
nothing per sentence. Its AI4Bharat Indic models speak Telugu and Hindi, and XTTS
can speak in a voice copied from a short sample, so a character can have a voice of
their own.

Start it once on any machine (a laptop, a small server, a GPU box):

```
pip install "coqui-tts"            # the maintained fork of coqui-ai/TTS
coqui-tts-server --model_name tts_models/te/ai4bharat/indic-tts-coqui-telugu-female
# answers GET /api/tts?text=...&speaker_id=...&language_id=...
```

Then point the website at it — one setting:

```
COQUI_TTS_URL=http://your-machine:5002
COQUI_TTS_KEY=...                  # only if the server sits behind a key
COQUI_SPEAKER=prakash              # the model's default speaker
COQUI_VOICE_MAP={"Kore":"lalitha","Puck":"prakash"}
COQUI_LANGUAGE_MAP={"te":"te","hi":"hi"}
```

`api/tts.js` asks Coqui **first** (it is the free one), falls through to the paid
providers if it is down, and still answers `tts-not-configured` when nothing is
set — in which case the phone's own voice reads the line, exactly as before. The
game sends the character's voice and the language being played; the mapping from
those to a speaker belongs to whoever runs the server, never to the browser. The
key never appears in an answer.

Two notes, honestly: a Coqui server is a machine that must stay awake — a free
laptop or a small VPS is enough, a GPU makes it fast; and XTTS voice cloning is
licensed for non-commercial use, so the cloned voices are for the person whose
voice it is, not for sale.

## 6c. The voice for the language chosen (8.18.0)

Android downloads a voice **per language**. A phone with no Telugu voice data cannot
say Telugu at all, and `SpeechPlugin` used to answer that by switching the engine to
the phone's own language — English — and reading the Telugu words with it.

`SpeechPlugin` now exposes `languageStatus({language})` (`available` / `missing-data` /
`not-supported`, the number of voices, the engine's name) and `installVoice({language})`,
which opens `TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA`, falling back to the voice
settings screen and then to the settings app. `speak` accepts `strictLanguage`: the
narrator passes it, so a missing voice returns `{spoken: false, missingVoice: true}`
rather than being read in another language.

`voice-install-v818.js` is the card in Settings: it names the language, says whether its
voice is installed, and offers one button when it is not. Nothing else changed — the
narrator still asks for the language it was configured with, and English sessions see no
card at all.

## 6b. Notices when the game is closed (8.06.0)

A notice travels four steps, and every one of them has to be in place:

1. **the phone** allows notifications for the app (`POST_NOTIFICATIONS` is
   declared; the player grants it, or Android 13+ refuses silently);
2. **Google** gives this app on this phone an address (`google-services.json`,
   the Firebase project, `PushNotifications.register()`);
3. **the account** keeps that address — `rpc_register_push`, from
   [`server/sql/bsu_008_push_devices.sql`](server/sql/bsu_008_push_devices.sql);
4. **the sender** posts the notice — the `bsu-push` function, deployed, with its
   `FCM_SERVICE_ACCOUNT` secret set to a service account that may send messages
   in the Firebase project.

Steps 3 and 4 are server-side and are the ones that stop quietly: without the
SQL the account has nowhere to keep the address, and without the secret the
sender answers `ready: false`. Either way notices keep arriving while the game is
open (the page posts them itself) and stop the moment it is closed.

**Settings → Check notices** now walks the four steps in order and says which
one is missing, in English, Telugu and Hindi. It never prints the phone's
address and never asks for a password. When a test notice cannot be sent, the
game says so instead of promising "close the game and it will still arrive".

**8.17.0 — the table that was never made.** Step 3 could not work at all. The
migration reads and writes `bsu_social.push_devices` in every function and nothing
in the repository ever created that table, so running `bsu_008` on an empty
database stopped at its first statement:

```
psql:bsu_008_push_devices.sql:44: ERROR:  relation "bsu_social.push_devices" does not exist
```

`rpc_register_push` was therefore never installed, the game's call to keep the
phone's address was answered with `function register_push is not available`, the
address stayed on the phone, and the sender had nowhere to send to. That is the
whole of "notices arrive only while the game is open". `bsu_008` now creates the
table (closed: private schema, row level security on, no policies, no browser
privileges), and `server/sql/bsu_009_push_selftest.sql` proves the way round with
made-up players and rolls everything back:

```
select bsu_social.push_selftest();
-- {"passed": 15, "failed": [], "crash": null, "left_behind": 0}
```

The three fixes, in order of how often they are the cause:

```
# 1. the account keeps the address (run bsu_009 as well to prove it)
psql "$SUPABASE_DB_URL" -f server/sql/bsu_008_push_devices.sql
psql "$SUPABASE_DB_URL" -f server/sql/bsu_009_push_selftest.sql

# 2. the sender exists
supabase functions deploy bsu-push

# 3. the sender has a Google account of its own
supabase secrets set FCM_SERVICE_ACCOUNT="$(cat service-account.json)"
```

Then open the game once while signed in — the address is kept on that opening —
and press Settings → Send a test notification. The notice must arrive with the
game closed. If it does not, the phone is holding it back: Android's battery
optimisation for this app is the remaining suspect, and Settings → Check notices
says so in its last line.

## 6c. The chosen language is the spoken language (8.06.0)

Telugu or Hindi chosen means every spoken line is Telugu or Hindi, including the
opening story and the palace announcements, whose recordings are English. The
story therefore speaks the same words through Android's own text-to-speech when
another language is chosen, and the recording is kept for English (and as the
last resort, because a silent story is worse than an English one).

A line with no authored translation is translated once, on the phone or through
the game's translation door, and the result is kept — so the second time that
line is said it is instant. If no translation can be had at all the line stays
English and is read by the English voice: a Telugu voice reading English words
would be worse than an honest English line.

## 6d. Games with other players (8.07.0)

Ludo, Snakes & Ladders, Carrom and Blackjack are all playable against the
computer without any of this. A match with **another player** needs the games
room, and until 8.07.0 the game shipped with no games room address at all:

```js
// backend-config.js, before 8.07.0
gameServerUrl: '',
```

With that empty string, `BSUServer.call()` answered `offline` for everything, the
hall could only say *"not available in this version"*, no invitation could be
sent, and a match could never stay in step. That is one sentence for six
different causes, which is why it explained nothing.

The address is now set:

```
https://tmkpdvljhnlnvbckbnsc.supabase.co/functions/v1/bsu-game
```

Deploy the games room itself once — it verifies the Firebase sign-in itself, so
the gateway verification is off:

```
psql "$SUPABASE_DB_URL" -f server/sql/bsu_002_functions.sql
supabase functions deploy bsu-game --no-verify-jwt
```

**Settings → Check online games** asks, in order: the online home (saves,
friends, chat, notices), the Google sign-in the games room accepts, the games
room itself, and then a real `hall_poll` in this hero's name. It names the part
that is missing, in English, Telugu and Hindi, and never prints an address or a
file name. The older **Check online connection** button still proves the saves
and chat half only.

Two safety nets came with the address:

- **cloud saves fall back.** `BSUServer.flushCloud()` tries the games room first
  and, if it will not take the save, asks the online home exactly as before — a
  games room that is not deployed can never cost a player their cloud save.
- **the hall tells the truth.** No sign-in says so; a games room that does not
  answer says so, and points at Check online games.

Guests keep every board game against the computer: the games room only ever
accepts a Google sign-in, because a match has to name two people.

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
