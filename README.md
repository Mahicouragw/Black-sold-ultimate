# ⚔️ The Black Sword Chronicles - Ultimate Edition

An open-world multiplayer RPG inspired by "The Black Sword" on Amazon Alexa. Features real royalty-free ambient music, enhanced combat, guilds, quests, and more!



## The phone's own address for notices (7.92.0)

Everything before this spoke from inside the game. This is the first piece that
can reach a player whose game is closed.

`push-v792.js` registers the phone with Google for an address (through
`@capacitor/push-notifications`), keeps it in the device's own storage, hands it
to the game once, and never asks for it again:

- **nothing is registered until the player has already agreed to notifications** —
  the question is asked once by `notifications-v790.js`, and a refusal is never
  repeated;
- the registration waits six seconds, so the opening words come first;
- a tapped notice opens the part of the game it names (`social-panel`,
  `guild-panel`, `notifications-panel`, …), warm or cold;
- a notice that arrives while the game is open is *said*, not drawn twice;
- the address is never logged, spoken, or drawn — Settings says the true thing
  instead: "Notices can reach this phone even when the game is closed", or the
  smaller "Notices arrive while the game is open";
- on a browser without the app, nothing pretends to work.

The account's side of it is a table — `bsu_social.push_devices` (`id`, `uid`,
`token`, `platform`, timestamps, no RLS policies: only the server function may
read or write it) — created by migration `bsu_push_devices`.

**The Android app was already registered with Firebase** (`android/app/google-services.json`,
package `com.blacksword.ultimate`, app id `1:672939027677:android:4accf8429e0b3acbb3bf34`),
so nothing has to be created twice.

**The sender** was the missing half; it arrives in 7.93.0 (below).

## Notices that arrive with the game closed (7.93.0)

7.92.0 gave the phone an address. This hands it to the account and adds the part
that actually posts a notice, so the whole way round now works:

    player writes → bsu-data stores it → bsu-push posts one notice per phone → the phone shows it

### The address, kept with the account

- `push-v792.js` hands the address to `Notifications.sendToken`, which keeps it
  with the account through `rpc_register_push` (`push-v792.js` also retries for a
  while, because signing in can finish after the address arrives);
- a player who is not signed in yet is not an error: the address waits on the
  device and the next opening tries again;
- one phone is one row, one account keeps at most eight phones, and a phone that
  signs into a second account stops belonging to the first;
- the address is never spoken, drawn, logged or written into the page.

The database side is `server/sql/bsu_008_push_devices.sql` (`rpc_register_push`,
`rpc_forget_push`, `rpc_push_test`). `bsu_social.push_devices` still has RLS on
and **no policies**: a player can write their own row through that function and
read nothing back.

### The sender

`server/function/bsu-push.ts` is deployed as the edge function `bsu-push`
(JWT verification off, but it only answers a caller that presents the service
role key — which only `bsu-data` holds):

1. `bsu_push_targets` / `bsu_push_who` / `bsu_push_forget` are the only doors to
   the table, and only the service role may call them (the schema is not
   exposed to the browser-facing API at all);
2. the `FCM_SERVICE_ACCOUNT` secret is signed into a one-hour assertion
   (`RS256`, scope `…/auth/firebase.messaging`), exchanged for a pass at
   `https://oauth2.googleapis.com/token`, and that pass is kept for fifty
   minutes in the running copy and never stored;
3. one message per phone goes to
   `https://fcm.googleapis.com/v1/projects/black-sword-ultimate-43c4d/messages:send`,
   carrying the title, the body and `data.route` for the tap;
4. an address Google calls `UNREGISTERED` / `INVALID_ARGUMENT` is deleted.

The service-account text is never logged, returned or written to a row. The
health answer is `GET /functions/v1/bsu-push` → `{ok, service, ready}`, and
`?check=pass` also says whether Google accepts the service account.

### What is announced, and to whom

`bsu-data` posts the notice **after** the answer is sent (so a slow notice never
slows a player and a failed notice never turns a stored request into an error),
and only for a write that succeeded, to the `receiver_id` in the row, never to
the writer and never for more than five players in one request:

| stored row | the phone says | the tap opens |
|---|---|---|
| `friend_requests` | `<hero> wants to be friends` | social hub |
| `guild_invites` | `<hero> invites you to a guild` | guild hall |
| `combat_group_invites` | `<hero> invites you to fight together` | combat group |
| `chat_room_invites` | `<hero> invites you to a chat room` | chat rooms |
| `messages` | `<hero> wrote to you` + a short preview | social hub |

The Test button in Settings now proves the whole way round: it keeps the address
again, shows one notice on the spot, and asks for a second one through the
sender — "Close the game and it will still arrive."

Tests: `tests/push-sender-793.test.mjs` (31) and `tests/push-account-793.test.mjs`
(8).

## The controls, written down (8.05.1)

`field-controls-v805.js` adds **Moving and acting** to the Help panel for the
sighted interface: what Forward, Back, Turn left, Turn right and Interact do,
the keys that do the same (↑↓←→ / W A S D, F), and where the compass and the
*All actions* drawer sit. English, Telugu and Hindi through `Narration.add`;
removed again the moment the spoken interface is chosen. Tests:
`tests/field-controls-v805.test.mjs` (20).

## A hand on the world: walk, turn, interact (8.05.0)

`field-controls-v805.js`. The skin made the game look like a game; the owner's
next question was the plainer one — with a wall of named buttons, how does a
person actually *act*? Walk forward, turn, pull a lever, open a door, close it?

**A body that faces.**

- The hero has a `facing`, kept in `Game.state` (north until they turn, and it
  survives a reload).
- **Forward** walks that way, **Back** steps the opposite way, **Turn left** and
  **Turn right** quarter-turn them — north → east → south → west — and say what
  lies there: *"You turn to face east. East leads to Kaliwasch — East Street."*
  A diagonal face (reached from the compass) turns out onto the next cardinal in
  the same direction.
- The eight-way compass pad is untouched and stays on the field, so absolute
  directions are still one press away.
- Keys: ↑/W forward, ↓/S back, ←/A turn left, →/D turn right, F interact. The
  handler runs in the capture phase and stops the event, so the older
  W/A/S/D = north/west/south/east mapping cannot fire twice; in battle the keys
  are left entirely to the fight.

**One Interact.** It presses the first thing the place offers in its own
`#context-actions` list — the door, the brass lever, the prayer, the rest, the
shop, the fishing line — and its label names that thing before it is pressed
(`Interact — Open Door`). With nothing to hand it looks around again; in battle
it takes the first blow; while a panel is open it does nothing at all. The
advent calendar now offers its brass lever as a button on Candy Cane Lane, so a
lever is a thing a hand can take rather than a phrase to remember.

**One drawer.** The long tail of place buttons folds into `<details id="skin-actions">`
labelled *All actions (n)*. Nothing is deleted or disabled: the buttons move
into the drawer, the compass and the pad stay outside it, and switching to the
blind interface puts every node back in its original order.

**Words.** `forward`, `back`, `turn left`, `turn right`, `interact` are handled
in a wrapper around `Game.processCommand`, in every interface mode (they are
additions — `left` on its own still means west). Every new line exists in
English, Telugu and Hindi through `Narration.add`, labels included.

**What the spoken interface keeps.** With `data-interface-mode="blind"` there is
no pad, no drawer, no key is intercepted, and the action buttons never move.
Tests: `tests/field-controls-v805.test.mjs` (18).

## A sighted skin: the game looks like the game (8.04.0)

`sighted-skin-v804.js` and a scoped block at the end of `styles.css`. The owner's
words were that the site should wear "sighted skin" — that a player who can see
it should be looking at a game, not at the screen reader's plain lists. Nothing
was taken from the spoken interface to pay for it.

**Who wears it.** `stabilization-v7211.js` still owns the choice
(`html[data-interface-mode]`). The skin module only sets `html[data-skin="sighted"]`
and `body.skin-sighted` when the mode is not `blind`, and it listens for
`black-sword-interface-change`, so switching modes repaints at once without a
reload. With `blind` set, the block is not applied at all: plain type, the ASCII
scene, every font size as it was. Every rule in the skin is written under
`html[data-skin="sighted"]`, and a test proves it.

**The hero plate.** A crest, the hero's name in small caps, a level chip, and
three thin bars under the numbers in the HUD — health, magic, experience. The
bars are a `MutationObserver` over `#hp`, `#mp`, `#xp`: they are a picture of the
same text a screen reader reads, so they can never disagree with it. At a quarter
or less the bar pulses; below nothing it stays empty. The whole plate is
`aria-hidden` and speaks nothing.

**The painted place.** `#location-art` keeps its text — the blind interface still
reads it — but for a sighted player it becomes a 176-pixel painting chosen from
the region and the name: `snow`, `forest`, `cave`, `water`, `city`, `temple`,
`sand`, `fire`, `wild`. Each is drawn with layered gradients in CSS, so the game
still loads nothing but itself.

**The spell book.** The old `#spell-panel` lives inside the permanently hidden
`#combat-panel`, so the skin brings its own `#spellbook-panel`, opened by
**📖 Spell Book** beside ✨ Spells and by the command `spellbook`. Cards come from
`Game.getSpellEfficiency`: element mark, name, type, the price in magic after the
efficiency discount, and the rank. Pressing a card casts that spell and closes the
book. A spell the hero cannot afford is dimmed and says so in its label, never
removed — the world is still allowed to refuse, in its own words. Escape closes.

**Panels.** All `41` of them take the same leather-and-gold frame. The three that
belong at the side now open from it — notifications and the voice panel from the
right, the Social Hub from the left — and fall back to the centre on a narrow
screen. Inventory, quests, the map and settings take the widths their content
needs. The bag reads as cards, quests as parchment with a ribbon, the maker of a
hero as chosen cards.

**Banners.** A treasure or a level raises a gold banner at the top right for four
seconds, `aria-hidden`, because the story log has already said it. Nothing else
is celebrated, and nothing is spoken by the skin.

`prefers-reduced-motion: reduce` stills every animation and transition in the
skin. Tests: `tests/sighted-skin-v804.test.mjs` (16).

## The Bell Book: finding a person, then choosing a thing (8.03.0)

`bell-book-v803.js`. Sending a trade, a gift or a friend request used to begin
with a blank box wanting an exact hero name, and the rest of the flow was three
more blank boxes. The owner's report was that nobody could find anybody, and that
the hundreds of things in a bag had to be typed exactly. All three flows now open
the same book.

**Finding a hero.** A search box with a 🎙 **Speak** button beside it (the same
WordRecognition path the game already uses, and silent while it listens), and two
rooms: **Friends** (accepted requests only) and **Everyone**. Suggestions appear
as cards — the name, the level, whether they are walking the world just now, and
where they stand. **No account mark of any kind is ever shown or requested**; IDs,
player codes and emails are never selected from the server.

**Forgiving search.** `score()` ranks exact, prefix, word-start, substring and
token matches, then falls back to edit distance on the opening of each word, so
`ravn` → *Raven*, `longswrod` → *Longsword*, `perch` → *Frost Perch*, `gems` →
*Ruby Gem*. When a name search returns fewer than three rows the game asks again
with a shorter prefix and ranks what comes back, so a typo costs nothing.

**A trade, in four steps** (`Trade`, on the server's own `create_trade_offer`):

1. **Hero** — search, or pick from the suggestions.
2. **You give** — the bag, searched by name or voice; tap to add, tap × to take
   back, and a gold field clamped to the purse.
3. **You ask** — search across everything `WorldData.items` can name.
4. **Seal it** — a summary of both sides, then send. The offer holds ten minutes.

Offers waiting at the player's own door are listed at the top of the same panel
with **Accept**, **Decline** and **Withdraw** beside each, so a trade can be
settled without knowing a command. Acceptance is server-authoritative and pulls
the hero back down afterwards.

**A gift** (`Gift`) is the same search, then any item in the bag — with the sweet
things (*chocolate, candy cane, gingerbread, cider*) offered as one-press chips —
wrapped and sent through the same sealed-offer road the gift counter uses.

**Friendship** (`Friend`) is the search and nothing else: choose a hero, press
**Send Friend Request**.

**Tell a Friend** (`Share`) shows the two addresses, each with a Copy button:
`https://mahicouragw.github.io/Black-sold-ultimate/` and the APK release link.

The command path kept up: `trade want <thing>` names what you ask for in the
command-driven draft, `gift to <hero>`, `friend <hero>`, `share`, and
`bell <name>` (which reads out the matches) all lead to the same places.

Tests: `tests/bell-book-v803.test.mjs` (22).

## Twenty-five streets, twenty-five doors (8.02.0)

`christmas-streets-v802.js`. The district was laid out with one paragraph and a
street name swapped into it. All twenty-five blocks of Christmas City carried
*"Follow the brass stars set into the snowy pavement."*, and all twenty-five
Advent Row doors carried the same *"in front of the door numbered N… sealed."*
Both are now written place by place:

| Block | What the player reads |
| --- | --- |
| Carolers' Arch `0_0` | a stone arch spanning the street, the choir under it out of the wind |
| Parcel Office `0_1` | parcels in twine and brown paper, a clerk who stamps each twice |
| Pinecone Exchange `0_2` | baskets of pinecones weighed against a brass scale |
| … 22 more | each its own corner of the city, from Toymaker Lane to Northern Lights Pier |

Each Advent door has its own face too — wet boots on the step, a knocker shaped
like an iron hand, a brass plate worn down to three letters — and each still ends
with whether its night has come. The calendar keeps its own record of the door's
state: the module reads `AdventCalendar.doorState(day)` when it exists and only
falls back to the words otherwise.

All fifty texts exist in **English, Telugu and Hindi**, and are read in whichever
language is set in Settings; the module writes English into the world and swaps
the description for the length of one `look`, so saves and map lines stay stable.

## The quest fish can be caught again (8.02.0)

Rhea's door asked for a fish, and the fair's kitchen offers **Herb Trout**, which
needs `silver trout` — but after 8.01 gave every water its own table, no water in
Christmas City produced one, so the dish could never be cooked and the door's
quest hung open. Two changes, both small:

- the **Ribbon Ice Pond** table now carries `silver trout` (weight 14 of 100,
  behind its frost perch, silver-fin trout and ribbon char);
- a new dish, **Herb Perch**, cooks the pond's own fish — `frost perch`,
  `mountain flower`, `swamp herb` — and restores 50 health.

The ice still gives its own fish first: perch, silver-fin trout, ribbon char,
snow pike, lantern eel and the rare midwinter sturgeon.

## The forests finish the job (8.02.0)

Eight woods still shared a paragraph with another wood, because two places could
draw the same three images. `forest-words-v801.js` now keeps a list of the bodies
it has already said and re-draws (up to forty times, salted by the place's own
id) until the words are its own. Checked across the whole world: **202 forests,
202 different descriptions, no duplicate place text anywhere.**

## The voice panel stops transcribing (8.02.0)

While the microphone was open, the game wrote *"Listening…"* on the button and
*"Listening for one game command…"*, then *"Heard: … Command: …"*, then
*"Executed: …"* — and a screen reader read every line out over the world. The
game now listens silently and lets the world answer: the button keeps its own
label, nothing is announced on start, an empty or unheard order costs no words,
and a genuine "no speech" error says nothing at all.

## Sets pay on the body that earned them (8.01.0)

`set-bonus-v801.js`. The four sets were counted from six old fields — `weapon`,
`armor`, `helmet`, `gloves`, `boots`, `accessory` — and a helmet that went on
through the body model paid nothing at all: its own strength and health were
dropped, and its set with them. Counting is done from what is *worn*, in one
place, for the hero and every companion:

- each authored set piece pays what it carries while it is worn;
- **2 pieces** pay +20 to strength, dexterity, intelligence and wisdom;
- **4 pieces** add +100 health and +100 magic;
- **6 pieces** add +50 more to every attribute and +150 to both;
- a companion wearing set pieces is counted on its own body;
- taking a piece off takes exactly its own share away, and an old save carrying
  the previous totals has them taken off before anything is counted.

A set reaching a mark says so once: *"Iron Guard — 2 of 6 worn: +20 strength,
dexterity, intelligence and wisdom."* Examining a set piece says whose set it is
and what a set pays.

## The woods get their own words (8.01.0)

`forest-words-v801.js`. Two hundred forest places shared one paragraph — *"You
reach the wilds of Moonwood, a land of silver leaves and watchful ancient
trees."* — with one noun changed. Each wood is now written from its own ground:
a bank of sixteen images (light through the canopy, what crosses the moss, what
the air smells of, what is watching) and five road lines, three images and a road
to a place, chosen by a hash of the place's own name. Neighbours differ, the same
place always reads the same way, and every image exists in **English, Telugu and
Hindi** — the wood is read in the language chosen in Settings.

## The Christmas map fights back (8.01.0)

`christmas-foes-v801.js`. Its wilds carried one monster at twelve health.

| foe | health | blow | where |
| --- | --- | --- | --- |
| Glass-frost Stalker | 110 | 14 | the near wild blocks |
| Ribbon Wraith | 150 | 18 | the middle blocks, the wood |
| Mistletoe Marauder | 190 | 22 | the wood's deeper rows |
| Frostbell Revenant | 240 | 26 | the wood, the far snow |
| Aurora Wyrm | 300 | 32 | the deep wood only |

Health is the 100–300 asked for. Their blows are not 300: a hero of fifty to a
hundred and twenty health would be ended in a single turn and no fight would be
played.

## Every water has its own fish (8.01.0)

`fishing-catch-v801.js`. The cast was chosen from the *name of the place*, so
almost every water gave a Silver Trout forever — the reported bug at the Christmas
pond. Each water now has a hand-written table: the Ribbon Ice Pond gives frost
perch, ribbon char, snow pike, lantern eel, silver-fin trout and the rare
midwinter sturgeon; the Silver River gives trout, dace, loach, bass, pearl shells
and the golden carp; island water gives mackerel, wrasse, cod, storm tuna and the
storm marlin; flooded tunnels give cave eel, blind loach, underground trout and
pale lobster. Fishing skill tilts the table toward the better fish, and a bad cast
can still land an old boot. The game's own cast keeps bait, cooldown, the skill
count and the save; only the fish is chosen here, and it is still said as
*"Fishing catch: … Bait remaining: … Fishing skill …; total catches …."*

## A market with three shelves (8.01.0)

`economy-v801.js`.

| shelf | what is on it | rupees |
| --- | --- | --- |
| cheap | bread, water, herbs, seed, decorations | 2 – 20 |
| middle | potions, bait, tools, keys, materials | 20 – 150 |
| dear | weapons, armour, rings, set pieces | 120 – 8,000 |
| heirloom | legendary and named end-game gear | 8,000 – 20,000 |

A price already sitting on the right shelf is left exactly as the world wrote it;
only the absurd ones are moved, and a fish keeps the price its water gave it.
Shops quote their own shelf with their own margin — the relic dealer asks a third
more than the provision shop. **No price on the thing in your hand**: examining,
detailing or using an item no longer says what it is worth; a shop still says the
price of what it sells, and the number is there when it is sold.

Tests: `tests/sets-forests-market-v801.test.mjs` (20).

## The whole body (8.00.0)

`gear-v800.js`. Sixteen places instead of two hands and a chest, for the hero and
for every companion:

| Place | What goes there |
| --- | --- |
| head | helmet, helm, hood, hat, cap, circlet, crown, coif |
| face | mask, visor, veil, faceguard |
| eyes | goggles, lenses, spectacles |
| ears | earrings, hoops, earcuffs |
| neck | necklace, amulet, torc, pendant, collar |
| shoulders | pauldrons, mantle |
| chest | mail, cuirass, breastplate, robe, tunic, vest |
| back | cloak, cape, shawl |
| arms | bracers, vambraces, armguards |
| hands | gloves, gauntlets, mittens |
| fingers | ring, signet, band |
| waist | belt, girdle, sash |
| legs | greaves, leggings, trousers, cuisses |
| feet | boots, shoes, sandals, slippers |
| right hand · left hand | weapon, shield |

A piece goes where its own `slot` names it, or where its name names it, so the
world's item table needs no new column. **What it gives** is added once, when it
goes on, and taken off exactly when it comes off: strength, dexterity,
intelligence, wisdom, health, magic, guard and damage. Only fields that mean a
bonus are read — an item's bare `str`/`dex`/… are the shrine's offering values,
not something a body gains, and they are never counted.

**What it asks.** A piece may name `requireStr` / `requireDex` / `requireLevel`,
or a `requires` block. With none named, a heavy weapon still asks for the arm
behind it: damage 20 or more wants `str ≈ damage/5`, or `dex ≈ damage/4` for a
bow, dagger or thrown blade. A refusal names the piece and both numbers: *"Great
Maul wants 20 strength. You have 8 strength and 12 dexterity."*

Two hands are still two hands: a greatsword held in both hands refuses a shield,
and taking one up puts the shield away.

`what am I wearing`, `worn`, `gear`, `equipment` reads the body place by place
with the bonuses; `what is Anu wearing` does the same for a companion. Examining
any piece in the bag adds one line: *"Iron Helm — head. gives +3 guard, +1
strength. It wants 8 strength."*

## One tree, both dressings (8.00.0)

`tree-hang-v800.js`. The reindeer's ornaments (`christmas-wood-v798.js`) and the
rune shop's pieces (`christmas-decor-v772.js`) were two dressings that never met:
`use christmas tree` asked only the shop, so a string of lights from the wood was
answered with *"You carry no decorations."* They are one tree now. `use christmas
tree` hangs everything carried, from either side; `hang string of lights` hangs
that one piece; a bare bag still hears the shop's own list of what the tree wants,
piece by piece. Away from the tree the shop's own line still says where it stands.

## Every row in the bag has a Use (8.00.0)

`item-use-v800.js`. Use asks what the thing is for: a decoration is hung if the
tree is here and otherwise told where it belongs, a wearable piece is put on, food
and drink and potions are swallowed, a key is tried on the door in front of the
hero, and everything else does what it always did. Item values are untouched.

## Walking is explained five times, fighting three (8.00.0)

`quiet-opening-v798.js` keeps a per-mode count. The fight's instructions stop
after three tellings and the walking instructions after five; after that neither
is said again, and no gesture narration repeats at random.

Tests: `tests/gear-tree-use-v800.test.mjs` (19).

## One turn each, in order (7.99.0)

The owner's rules, now enforced by `combat-round-v799.js`:

- **one action each per round** — hero, companion, monster;
- the hero's action is said first, then the companions', then the monsters';
- a monster falling must not restart the fight, and the monsters still standing
  say how much health they have;
- a companion at low health says so, and so does the hero.

**The round.** `state.__combatRound` is a number in the saved fight. Every
combatant carries the round in which it last acted (`__actedRound`), and a second
attempt in the same round is dropped. The round opens with the hero's action, so
the order hero → companions → monsters is true by construction. Every door to a
hero action opens it: `playerAttack`, `castSpell`, `defend`, the quick buttons,
and the spell system itself (`GameSpellSystem.cast*`, reached through a Proxy, so
even a cast that never passes through `Game.castSpell` — Shock, healing, opening
doors — starts a round for the monsters).

**What was actually broken.**

| Symptom | Cause | Fix |
| --- | --- | --- |
| "Combat started" on every death | `startCombat()` runs again for each promoted monster, and `gesture-accessibility.js` announced on every call | the announcement is skipped when a fight was already running or the monster is `queued` |
| a monster swung twice in a round | `playerAttack` runs the monster turn, then `resolveSurvivorTurn` runs another | the per-round token; a promoted monster is a new object and still gets its turn |
| a killing spell skipped the companions | `castSpell` went from `enemyDefeated()` straight to `enemyAttack()` | the spell's monster turn is *held*, the companions act, then the held turn lands |
| a blow heard twice | the professional timeline narrates through `emitGameEvent` and the base through `addNarrative` | one gate on both roads: the same sentence twice in a row (800 ms, same but for the final mark) is said once — and only for blows, so two monsters of the same name falling are still two pieces of news |

**After a kill.** One line, facts only: *"2 still standing: root goblin 12 of 20,
snow wolf 30 of 30."* plus *"You are at 20 of 80 health."* and *"Anu is at 8 of 40
health."* when they are under 35 %. Said once per round, never when the fight is
over. Telugu and Hindi included.

**The modes stop at three.** After three tellings, `quiet-opening-v798.js` no
longer says "Combat." or "Exploring." at all — the owner's words: *"తరువాత నుంచి
ఏం చెప్పకూడదు"*. A menu that opened by itself is not read after the third time
either.

## Companions who care, and what they wear (7.99.0)

`companion-care-v799.js`. A companion with healing magic mends the most wounded
member of the party — itself, the hero, or the companion beside it — before it
reaches for a blade: *"Anu heals Bela for 8 HP."* No magic, no mana, or a party in
good health, and the turn is spent fighting instead.

Equipment now has four places: **head, shoulders, chest, legs**. `give iron
helmet to Anu` puts a helmet on the head; a better helmet replaces the old one
and the old one goes back in the bag; a companion's guard is the sum of what it
is wearing. `what is Anu wearing` reads the four places in one line. Slots are
read from the item's name (helm, hood, pauldrons, mantle, mail, robe, boots,
greaves …), so the world's own item table needs no new column.

## A double tap means nothing to a sighted player (7.99.0)

`panel-touch-v799.js`. In the sighted interface the second half of a double press
is swallowed in the capture phase, before any control sees it, and a double click
on a panel is cancelled — no narration panel opens by itself. A fast player who
presses Attack twice still attacks twice, because those are two separate presses
(`detail` 1), not the two halves of one double click. In the gesture interface
nothing changes: there a double tap is the gesture layer's word for "choose".

Tests: `tests/combat-round-v799.test.mjs` (15), `tests/combat-round-runtime-v799.test.mjs`
(2, the real page), `tests/companion-care-v799.test.mjs` (11),
`tests/panel-touch-v799.test.mjs` (6).

## The Christmas Wood, and a quieter game (7.98.0)

**Fifteen places north of the city.** `christmas-wood-v798.js` builds a wood that
begins at the North Watch gate of Christmas City and goes five rows deep:

| Row | Places |
| --- | --- |
| first snow | First Snow Gate (the city door), Snowbound Path, Mistletoe Cut |
| deer tracks | Deer Tracks, Quiet Pines, Reindeer Glade |
| hoofprints | Hoofprint Hollow, The Old Fir, Frost Stream |
| drifts | Snowdrift Rise, Starlit Clearing, Bough Bridge |
| deep snow | North Wood Edge, Deep Snow, Aurora Gap |

Every one of them is a real location: named, described, with its own exits, its
own roaming monsters, its own music context, and reachable on foot. Only one door
leads back to the city, so the map does not grow a long north–south corridor, and
the middle rows are entered by `up` and `down` where the snow rises.

**Reindeer, and what they carry.** Three kinds live there — `wood reindeer`
(26 hp), `snow reindeer` (36 hp) and the `old stag` (72 hp, at the far end). A
reindeer that falls leaves something among the antlers: *"Among the antlers there
is something that was not bone: a glass tree ball. It goes in the bag."* The
ornaments come round in order — ball, lights, garland, bell, candy cane — and the
silver tree star comes only from the old stag, and only once.

The payment is made **when the reindeer's health reaches zero**, not when the
fight is settled: by then the game has already moved the next monster into the
slot, and a group of three would pay for two. The enemy object remembers that it
has paid, so a corpse cannot be paid twice. Every member of a group pays.

**Hanging them.** `hang the ornaments` at the tree takes everything in the bag,
one line per ornament, and says what the tree still wants by name. When all six
kinds are on it the square answers: two diamonds, a gingerbread man, a cup of
spiced cider. The `christmas wood` panel lists every kind, what was found, what
hangs, what is in the bag, and reads the whole thing aloud. One button tells the
way out of the wood in steps — and **nothing in the game names the tree's
location**: ask, and it says *"Nobody in the game will tell you where the Grand
Christmas Tree is. It is found, not asked for."*

**Quieter on arrival.** `quiet-opening-v798.js` gives the opening a budget of
three: the place name, the way out and the roaming monsters are explained two or
three times for a new player and then simply named. Combat mode is said once, not
twice, and after a monster falls the game reports the death and explains nothing
more.

**Companions fight the whole encounter.** `companion-foes-v798.js` turns the
companion's turn from "the enemy in front" into "every monster still standing":
they strike, cast and heal against the others, and a monster that walks in as one
of its group falls is met on the way in — *"Anu turns on the wolf as it comes in
and hits it for 6 damage."*

Tests: `tests/christmas-wood-v798.test.mjs` (20), `tests/quiet-opening-v798.test.mjs`
(18), `tests/companion-foes-v798.test.mjs` (9). `npm run world:validate` passes
with 1263 locations, 3306 directed exits and 875 reachable.

## Companions with the same attributes a hero has (7.97.0)

A companion was a trade and a hit point bar. Now it is a character sheet.

**The four attributes.** `companion-v797.js` gives every companion `str`, `dex`,
`int` and `wis` from its trade's table, worked over by a small name-hash wobble —
so two Warriors are not the same Warrior. The numbers are not decoration:

| Attribute | What it decides |
| --- | --- |
| strength | melee damage: `attack + weapon + str/2 + 1d5` |
| dexterity | whether a blow lands: `0.68 + dex/260 + weapon/140 + level·0.008`, clamped 0.35–0.95 |
| intelligence | spell damage, and the chance a spell holds: `0.5 + … + int/240` |
| wisdom | health restored, and a little more of everything: `heal = 6 + wis/2 + level·2 + 1d5` |

**A level raises them.** The trade's `grow` table is added on the way up — a
Warrior `2/1/0/1`, a Rogue `1/2/0/0`, a Healer `0/1/1/2` — along with health,
attack and magic, and the level is announced with the new numbers in it:
*"Anu the Brave has grown to level 2. Strength 17, dexterity 12, intelligence 7,
wisdom 9."* The attributes are granted **once** (`filled.attributed`), so a save
that is loaded again does not wipe what levelling earned.

**Anything can be given.** `give <thing> to <name>` used to want a sword. Now
`kindOf()` sorts what is handed over:

- **armour** → worn, and `defence` subtracts from every blow;
- **a potion or food** → kept in `pack.potion` / `pack.food` and drunk or eaten
  by itself when it is below 60 % health, before it ever asks magic for help;
- **anything else** → `pack.other`, carried because it was given — *"It is not a
  weapon, but they will keep it safe."*

**Companions heal the hero.** In a fight, a companion that can mend looks at the
hero first, and says the number: *"Sera of the Wood casts Mend on you and
restores 21 health. 41 of 80 now."* On the road, `tend()` heals itself and then
the hero, in that order, and both are said. Spells can fail — the chance is
skill-weighted — and a failure is said, never silent.

**Each trade has a move of its own** (`activityFor`, chance grows with level up
to 0.65): a Warrior raises a **shield wall** and the next blow meant for the hero
is taken on the shield instead (`state.companionGuard`, wrapped around
`Game.enemyAttack`); a **Rogue** finds the gap in an enemy under half health; a
**Ranger** shoots before the enemy closes if it is still above 85 %; a **Mage**
throws a spark.

**Two of mine.** Say `party` (or `how is everyone`, `who is hurt`) and
`companion-kit-v797.js` answers in one sentence —
*"You 40 of 80, badly hurt, Anu the Brave 90 of 90, Sera of the Wood 10 of 70,
nearly gone. Sera of the Wood needs help first."* And every companion row in the
panel now carries **🎁 Give something** and **🩹 Mend them**, so a gift is one tap
from a list of what the pack actually holds (with quantities) instead of a typed
sentence: `heal Anu` works by voice too.

Tests: `tests/companion-attributes-v797.test.mjs` (14).

## The game stops repeating itself, and companions become people (7.96.0)

**The repetition.** Four monsters are met, one falls, and the game announced the
whole encounter again — "you encounter three monsters" — and then the monster's
action, and again. A player listening to the fight heard the news three times
while the fight moved underneath it. `battle-voice-v796.js` keeps the count in
the hero's own save:

- the arrival line of a battle is heard in full for the first **three** battles a
  hero fights, and after that as one short line — `Battle: a wolf and two bats.`
- meeting something on the road, outside a fight, is heard **five** times a hero
  and then not at all;
- a monster swing reported twice in a row — two modules noticing the same hit —
  is said once; two real swings are said twice;
- and **nothing else is rationed**. Walking, doors, bread, gold, a spell failing,
  a companion missing: said every time, exactly as before.

One decision per line: `emitGameEvent` decides, and the log under it is not
decided a second time.

**Companions are people now.** `companion-v796.js` gives every companion a trade
— Warrior, Healer, Rogue, Ranger or Mage — with its own attributes and spells,
and everything the owner asked for:

- **weapons**: `give Iron Sword to Anu` (or `equip Anu with …`) takes the weapon
  out of the pack and adds its attack;
- **conversation**: `talk to Anu` — the companion answers in the voice of its
  trade, and says where it is standing;
- **staying**: `stay here` leaves a companion in a place; `follow me` calls it
  back; a companion that has been left does not fight;
- **where are you**: the place it is standing in, the **steps**, the **miles**
  (4 steps to the mile) and the **kos** (2 miles to the kos), and the first
  direction to walk;
- **in a fight**: it attacks and **misses out loud**, casts the spells of its
  trade, heals itself when it is badly hurt — with `heal` and the number
  restored — and **earns experience beside you**, announced as it is earned, and
  grows a level, announced too;
- **out of a fight** it tends itself as well, on arriving anywhere;
- **spells can fail**, and fail less often for a companion with more level and
  more wits: `spellChance()` is the curve, higher for the trade's own spells and
  for a healer's mending, and capped at 95% so nothing is certain.

`companions` opens the panel (also under the social hub): trade, level, health,
weapon, spells, where each one is and how far, with a read-aloud.

**Help.** `help-hub-v796.js` puts ten topics in the social hub — getting started,
looking, fighting, spells, items, companions, the map, people, playing by ear,
and what to do when something goes wrong — as buttons and as `help …` commands,
read aloud on request, with **Ask someone here** handing the question to whoever
is in the room (a smith answers like a smith, a child like a child).

**Two the owner did not ask for.** `say-again-v796.js`: say `again` (or press 🔁
Again) and the last three lines are said once more, in the same voice, without
filling the log with its own echoes. `danger-sense-v796.js`: `check ahead` (or 👣
Check ahead) gives one short line for every way out — quiet, a fair fight,
something bigger than you, or deadly — before the step, not after it, using only
what the game already knows and giving no advantage in the fight.

Tests: `tests/battle-voice-v796.test.mjs` (6), `tests/companion-v796.test.mjs`
(11), `tests/help-tools-v796.test.mjs` (9). Full suite: 1177 pass, 1 skipped,
0 fail.

## A place, not a form (7.95.0)

The owner opened the game and heard four things at once: the room's description,
the directions, the items on the floor, and every kind of monster that could
appear. He asked for one thing — *welcome, the hero, where I am, the ways out* —
and for the rest to wait until he asked for it.

**The opening is short.** `welcome-v791.js` speaks the greeting and then makes
`Game.look()` hold its tongue for that one look: the description, the direction
list, `You see:` and `🐾 Monsters roam here:` are not printed over it. The room
has not gone anywhere — Look, and every step after it, describe it in full. The
bell no longer reads its count out on top of the greeting either
(`notifications-v790.js`).

**Every place is written in its own words.** 591 descriptions in the shipped
world were a form filled in: *"X is a road that runs south. Ways lead away from
here."* `place-words-v795.js` keeps a family (house, water, mire, cave, temple,
forest, plains, road, city, stone), an opening, a pair of sensory sentences
chosen so that no pairing is used more than twice, and a closing line; the
forest trails, the plains, the capital square and three other landmarks are
written by hand. What comes out reads like a page describing a place:

> Kaliwasch Market Square. Market stalls stand in two long rows with a wide
> walking gap between them, and the gap has been walked into a smooth pale road
> of its own. … The capital does its business out loud here, and has done since
> before anybody thought to write it down.

Three rules make it hold: a place names itself first (a player who listens is
told where they are), no two places share a paragraph, and a place keeps the
words it was given — the module never re-rolls a description under a player
standing in it. A sweep runs after every pass, because the world arrives in
waves (1374 places at boot, 2173 once every module has spoken). `Game.describeBody`
strips the name where the sentence has already said it, so walking says
*"You moved north to Fern Trail. Ferns unroll…"* and not the name twice.

**The hero you had before you signed in is offered, not taken.** Signing in with
Google used to carry the guest's hero over in silence. `online-backend.js` now
only *remembers* that there is a hero to ask about (`mergeOffered`), and
`hero-merge-v795.js` asks, with three answers: **Merge** (`mergeGuestHero()`),
**Keep them apart** (`keepHeroesApart()`, remembered for that account), and
**Close** (answers nothing, asks again next time). The server refuses when the
Google account already has heroes of its own, and the panel says exactly that
instead of claiming success.

**Every feature gets a panel, once.** `feature-intro-v795.js` keeps the rule
where a feature cannot forget it: `FeatureIntro.offer({ id, title, body, action,
run })` shows the panel the first time a player meets that feature and returns
`false` for ever after — across reloads and sign-ins. The feature itself never
runs out; only the notice does.

**The realm map** is the feature he did not ask for. Every place a player walks
into for the first time is written down, said once (*"A new place: Fern Trail.
37 of 2173 found."*) with one small chime, and counted in a panel with a
read-aloud button. No gold, no experience, no advantage in a fight: it is a
reason to keep walking, and a record of how far you have walked, and it is the
same for a player who reads the screen and a player who listens to it. The
record stays on the device.

Tests: `tests/place-words-v795.test.mjs` (6), `tests/feature-panels-v795.test.mjs`
(9), plus the reconciliations in `tests/welcome-achievements-v791.test.mjs`,
`tests/online-backend.test.mjs`, `tests/web-signin-v787.test.mjs`,
`tests/audio-event-integration.test.mjs` and `tests/distinct-places-v764.test.mjs`.

## The notice that has to be seen (7.94.0)

Arriving is not the same as being noticed. Android files every notice under a
*channel*, and a quiet channel means a line in the shade with no banner and no
sound — the player never learns that a friend is waiting. The first build made
`blacksword_notices` at default importance, and Android **never** lets a
channel's importance be changed afterwards.

So the notices channel has a new name, made loud from the first moment:

- `Reminders.CHANNEL_NOTICES` is now `blacksword_notices_v2`, made at
  `IMPORTANCE_HIGH` with vibration and a badge; `Reminders.prepare()` also deletes
  the old quiet channel, so Android's settings show one "Game notices" row and not
  two;
- `MainActivity.onCreate` calls `Reminders.prepare(this)`, because a notice from
  the server is drawn by Android while **no page is running** — by then the channel
  must already exist;
- `AndroidManifest.xml` names that channel for Firebase
  (`com.google.firebase.messaging.default_notification_channel_id`) and gives the
  notice its own mark (`…default_notification_icon` → `@drawable/ic_notice`, a
  white sword silhouette). Without those two lines the notice would land in a row
  Android invented, with a blank square beside it;
- the sender deliberately sends **no** `channel_id`: naming a channel the phone
  has not made yet makes Android drop the notice in silence, and an install from
  before this build would never hear anything again;
- a tap on a notice Android drew opens the part of the game it named: the route
  travels as the notice's own `route` value, read by `NotificationsPlugin.read()`
  (cold start) as well as by `pushNotificationActionPerformed` (warm start).

The daily reminder keeps its own quiet channel (`blacksword_daily`), so turning
game notices off never silences it. Tests: `tests/notice-channel-794.test.mjs`.

## What the game says when it opens (7.91.0)

The owner's report: opening the game read out a list of achievements every time,
and what he wanted to hear was the hero, the place, the ways out, and anything
waiting.

The cause was not the wording. `hunt-achievements-v20.js` judged the badges at
load time, before `continueGame()` had restored them: the ledger was empty, so
every badge looked newly earned — announced on every start *and paid again on
every start*. The ledger is now restored first and judged after, and a brand new
hero's first save is what opens it. A badge earned during play still unlocks and
still pays, once.

`welcome-v791.js` says one line, before the room describes itself:

```
Welcome back, Mahi. You are at Aurora City — Market Square.
You can go north, east and up. 2 things are waiting for you.
```

Every part is a fact: the name, the place, the exits that exist, and the number
of notices actually waiting. A part with nothing behind it is left out, and
nothing is said at all when no hero was restored.

**The badges are in the social hub** (`achievements-social-v791.js`): a list with
🏆 and 🔒, "2 of 15 earned", the gold each one pays, and **Read my achievements
aloud** for a player who would rather listen.

## Permissions are asked when they are needed (7.91.0)

| Permission | When | If refused |
|---|---|---|
| Notifications | once, a few seconds into the first opening after installing | the switch in Settings stays available, and the game says so in words |
| Microphone | at the moment the voice button is tapped, never at start-up | one sentence, and the typed command box keeps working |

`SpeechInputPlugin` gives the installed game a microphone that works: a wrapped
page has no browser speech recognition, so the voice button used to say "not
supported by this browser" inside the app. Android's own recogniser answers
instead, in the language chosen for commands, and `voice-native-v791.js` feeds the
heard words through exactly the same translation and command path as before. A
browser without the app is untouched.

## Notifications that reach the phone (7.90.0)

The bell panel used to be a picture of a bell — four headings and four "No
pending…" lines with nothing behind them. A player learned that somebody had
invited them only by opening the game and opening the panel.

**What is waiting for you** is now a real question to the player's own account:

| Row | Where it comes from |
|---|---|
| Someone wants to be friends | `friend_requests` where the receiver is me, still pending |
| Someone invites you to a guild | `guild_invites`, pending |
| Someone invites you to fight together | `combat_group_invites`, pending |
| Someone invites you to a room | `chat_room_invites`, pending |
| Someone wrote to you | `messages`, only while the words can still be read |

Spoken, not skimmed: a new row is said once by the narrator. The phone stays
quiet while the player is looking at the game — a notice for something on the
screen in front of you is noise — and says it instead when the game is behind
another app. Tapping the notice opens the panel that answers it; a tap that
starts the app from cold is picked up by `Notifications.takeRoute()`.

**Today in your world** is read from the player's own save, never invented: the
daily chest (`economy.lastDaily`), and the temple's blessing
(`sacred.lastDailyBlessing`, once the hero is a day old). A claimed chest is not
"waiting".

**One sentence a day, from Android's own alarm.** `Reminders.armDaily` sets an
inexact repeating alarm at the hour the player chose, so the reminder arrives
with the game closed, and `ReminderBootReceiver` sets it again after the phone
restarts. Only one alarm is ever held; `cancelDaily` removes it.

**The player decides.** Settings → Notifications has the switch, the hour, a test
button and one plain sentence of status. A refusal is respected: nothing is drawn
on the phone, and the game says it inside the game instead.

Everything is local to the phone: there is no server-side push yet. That would
need a Firebase messaging key held by a server (`rb_fcm_tokens` exists, but for
another app), and is the honest next step if notices must arrive with the game
closed *and* the alarm's sentence is not enough.

## One tap, and a second door (7.89.0)

The owner pasted a Web client ID and one tap still did nothing: no account list,
no error, nothing to read on the screen. Three separate faults each explain that
symptom on their own, and all three are closed now.

**1. The game shipped an empty client ID.** `googleClientId` in `backend-config.js`
was `''`. Every path that asks Google to draw its own button looked at that field,
found nothing, and hid itself — a sign-in screen with no Google button on it and
no message. The real Web client ID is in the file, and a test fails if it is ever
empty again.

**2. Every Google route went through Firebase's auth host.** A phone browser that
refuses third-party storage never finishes a page hosted on `*.firebaseapp.com`,
so the account was chosen and the page never moved — "Google is not sending".
`auth-bridge.html` now loads Google's own script and draws
`google.accounts.id.renderButton` **on its own address** first; the answer is the
`id_token` the game already accepts, returned to the game at once. The page's own
button is still there, and takes over after 2.5 seconds if Google will not draw.

**3. One tap now asks the phone first and never dead-ends.** `startGoogleRedirect`
asks Android's account list; *any* refusal other than a cancel — this build not
registered, no Play Services, no account on the phone — hands the job to Chrome
inside the same tap. Chrome needs nothing from the device, so the player always
gets an account list.

**And a second door.** The sign-in panel has **Sign in with my Player ID and PIN
instead**, which opens the settings card at the field it names. A player whose
Google account is on another phone, or whose network hides Google, is never stuck
on that panel again.

Freeform rules kept: guest heroes stay on the device until a sign-in succeeds, and
no technical words appear on the screen.

## The Chrome page comes back by itself (7.88.0)

The owner sent a screenshot of the installed app's sign-in page, open in Chrome:
an account had already been chosen in Google, and the page still said **"Waiting
for Google…"**. It would have stayed there for ever, because that page was calling
`signInWithPopup` — on a phone Chrome opens it as a second tab, and when the
account is picked the answer frequently never comes back, so the promise never
settles and the page cannot know that anything happened.

`auth-bridge.html` now signs in the way a page in a browser tab should:

```
Continue with Google → this tab leaves for Google → account chosen
                     → the tab returns to this page → the token is minted
                     → intent://auth-callback?…;package=com.blacksword.ultimate → the game
```

- The page leaves for Google instead of opening a window (`signInWithRedirect`),
  and `getRedirectResult()` reads the answer when the tab returns.
- The token is minted fresh (`getIdToken(true)`), exactly as before.
- The way back is attempted **by itself**, with an `intent://` link that names the
  package, so Chrome opens the game without a "Continue to Black Sword Ultimate?"
  prompt; the plain `blacksword://` link follows, and the button remains for the
  case where both are refused.
- It never waits silently: a return with no answer, a refusal from Google, or a
  Google page that never opened each end with a sentence and a usable button.

`tests/auth-bridge-redirect-v788.test.mjs` pins those hops with a stand-in
Firebase: the page never opens a sign-in window, the token is fresh and encoded,
the intent link is tried first, an ordinary visit stays put, and no state can say
"Waiting for Google…" indefinitely.

## Signing in on the website: a redirect, not a popup (7.87.0)

The owner's report was specific this time, and it was about the site rather than
the installed app: *"when I click on continue with Google it takes me to choose an
account, I select the account, but it is not signing in."*

The button was running `signInWithPopup`. A phone browser — and every in-app
browser — closes that window the moment the account is chosen, so the result has
nowhere to go. Firebase reports the closed window as a cancellation, the backend
shim translated that into "no session, no error", and the click ended with the
screen exactly as it was before the tap. Nothing was broken in the database; the
sign-in never got that far.

The website now signs in the way a static page always should:

```
tap → the tab leaves for accounts.google.com → account chosen
    → the tab comes back to the same page → getRedirectResult() → signed in, hero restored
```

- `online-backend.js` gained `signInWithRedirect()` and `getRedirectResult()`, and
  a popup that a browser kills now continues as a redirect instead of vanishing.
- `online.js` reads the redirect answer **before** a guest can be created
  (`consumeGoogleRedirect()`), so a returning player is never turned into a guest
  of their own device, and the welcome flow runs once.
- A sign-in that returns no answer, or a refusal such as an unregistered domain,
  is now said out loud in the player's words — the silent screen is gone.
- The guest hand-over (`adopt_guest`) is no longer able to take a successful
  sign-in down with it: if the server cannot answer, the player simply stays
  signed in.

`tests/web-signin-v787.test.mjs` drives every hop with a fake Firebase SDK and a
real PostgreSQL loaded from `server/sql/`, including the phone case (popup closed
after the account was chosen), the ordinary page load that must not be mistaken
for a return, and a refused redirect that still lets the game open.

## The world's own voice, and no machinery on the screen (7.86.0)

A player never needs to know how the game is built. Until this release the words
of the trade kept surfacing: a public loot panel explained that drops were
"database-backed", a chat notice promised that "server moderation" would reject
links, a failed request announced "The database is not reachable right now", and
Settings printed the build's signing fingerprint. In Telugu and Hindi the same
leaked word was simply translated, which is how it survived the earlier cleanups.

All of it is gone. `scripts/audit-ui-wording.mjs` reads everything that can reach
a screen — the shipped HTML, every string assigned to a text slot, every
narration line, and every translation dictionary — and refuses the vocabulary of
the machinery: database, server, schema, fallback, endpoint, JSON, debug, mock,
placeholder, fingerprints, file names, agent and AI talk, in Latin, Telugu, Hindi
and Kannada script alike. `tests/ui-wording-v786.test.mjs` runs the same sweep, so
the cleanup cannot quietly come back.

```
node scripts/audit-ui-wording.mjs          # 2 692 player-facing strings, 0 findings
node scripts/audit-ui-wording.mjs --strict # the same, as a gate
```

Failures changed with it. A backend message ("JWT expired", "new row violates
row-level security policy", "duplicate key value") is written for whoever built
the backend and tells a player nothing. `player-messages-v786.js` turns a failure
into one plain sentence that says what happened and what to do next, and keeps the
technical text in the app's own log, where a developer can still find it. Every
`addNarrative`, `say`, `speak` and status line that used to print a raw message now
goes through it; `tests/player-errors-v786.test.mjs` fails if one comes back.

The last piece is the little engines of waiting. Fourteen feature files each
carried their own:

```js
let tries = 0;
const timer = setInterval(() => { if (bind() || ++tries > 50) clearInterval(timer); }, 100);
```

A timer waking ten times a second to ask whether the game exists yet is not game
logic; it is a workaround for the order the files happen to be written in, it can
outlive the page that needed it, and two of the fourteen ran their work eighty
times over for nothing. `game-boot-v786.js` replaced all fourteen: run the work
now if the world is there, otherwise once when the page has finished loading, then
stop. The same fault was in the sign-in wait — `browser-auth-v783.js` polled
`OnlineSystem.client` every 400 ms for thirty seconds — and is now a single
`whenReady()` signal that resolves the moment the account layer is up.

## The Google round trip, hop by hop (7.85.0)

The owner's report was always the same: the account chooser opens, an account is
chosen, and the game does not come back or comes back signed out. Two faults in
the shipped code produced exactly that, and both were found by running the real
scripts in order rather than by guessing:

1. **The main button ran the popup Google refuses.** `native-app-v780.js` saved
   the page's popup function under `__inAppGoogleSignIn`, the name meant for
   Android's account sheet, and `browser-auth-v783.js` then took that saved
   function and made it the main button. So in the installed app the first
   button was a Google popup inside a wrapped web view, which Google blocks
   outright. The routes are now separate names, and a test asserts which
   function each button reaches.
2. **The cold-start answer was read from the window and then dropped.** The code
   that collects an answer that arrived while the game was closed waited on
   `this.client`; in a classic script `this` is `window`, `window.client` is
   `undefined`, so the wait always ran its full twenty seconds and threw the
   answer away. It now reads the account object, keeps the answer until it has
   really been used, and retries when the app comes back to the front.

Around those two, the whole trip is now explicit: the answer is read from the
link whether it arrives as a query or a fragment, an authorization code is
reported instead of being treated as nothing, a repeated link is never exchanged
twice, a return without signing in does not end the wait with a failure, and the
app shell writes the answer to disk so a killed game process cannot lose it. The
sign-in page in Chrome always shows **Open the game** and hands over a freshly
minted token.

Android's own account chooser is still offered as the second button, and it now
says what is wrong when it cannot be used: this repository's release key is
signed with SHA-1 `8E:BA:…:1E:72`, while the committed
`android/app/google-services.json` carries `b84bcbaf…`, so Google answers
`DEVELOPER_ERROR` for every release build until that fingerprint is registered
in the owner's Firebase project. Settings shows the build's own certificate, the
message names the package and SHA-1, and the app falls through to Chrome by
itself. `ANDROID_RELEASE.md` lists the exact steps and what each symptom means.

## Duplicates also leave the device (7.84.1)

The cloud roster is repaired by the trigger, but a phone that had signed in on
several devices still held the copies in its own roster, and Manage Heroes lists
what is on the phone. `Game.tidyRoster` now applies the same rule before every
write: one slot per name, keeping the copy with the highest level, then the most
experience, then the most recent save, and pointing `activeHeroId` at a hero
that exists. A new account is offered its password straight after its first hero
is made, not only on the next sign-in.

## One account, one hero, and gestures that reach the buttons (7.84.0)

Signing in with Google used to make a hero even when the account already had
one, and each device made its own copy, so one account ended up holding the same
hero at several locations. Three separate faults caused it, and all three are
fixed:

1. The welcome flow created a hero without checking the account's roster. A hero
   is now made only for an account that has none; when the device still holds
   the account's hero, that hero is restored and saved instead of copied.
2. The name for a new hero was taken as it came from Google. It is now checked
   first, and a name another player holds becomes "Name 2", "Name 3" and so on,
   so two players can never share a name in this world.
3. Nothing at the database stopped duplicates. A trigger on `game_saves`
   (`server/sql/bsu_007_roster_integrity.sql`) keeps one hero per name, choosing
   the copy at the highest level, then the most experience, then the most
   recently saved one, and registers the surviving name so no other account can
   take it. It also points `activeHeroId` back at a hero that really exists. The
   file ships `bsu_social.tidy_all_rosters()` for a one-off repair pass over
   every save, and the repair was run on the live project with a full backup.

Gestures in a panel were read-only: a swipe read the panel out loud and there was
no way to press any of its buttons. In a panel, swiping down or up now moves
through the controls one at a time, double tap presses the one being read, and
swipe left closes the panel. Pressing a panel button no longer replaces the panel
with the game controls list. Turning at 45 degrees turns 45 degrees again
(it turned halfway round before). The social hub now opens the inventory and a
Game actions list with settings, narrator settings, spells and healing, posture,
quests, trade, notifications, voice commands and the running festival.

A password belongs to an account: a guest is never shown a password box, and a
Google account that has none is offered one once, with **Later** beside it, which
is remembered. `get_my_profile` reports `has_pin` so the offer is made once.

## Sign-in that actually reaches Chrome (7.83.1)

7.83.0 handed Google sign-in to Chrome, but inside the app the panel still
answered the button with *"Google sign-in is blocked inside app WebViews"* and
never drew a button, so nothing opened at all. Three things were wrong and are
fixed:

1. That warning belonged to other apps' web views. Inside the installed app it is
   skipped, so **Continue with Google** is a real button again, and the panel adds
   *Use the account chooser inside the app* beside it.
2. Android 11 and later hide other apps unless they are named in the manifest.
   Starting Chrome was therefore refused before anything appeared. The app now
   declares its browser intents and Chrome by package, so the browser really opens.
3. Chrome sometimes ignores a jump to an app link that no tap started, which left
   the player on a page that did nothing. The sign-in page now tries the jump and
   then shows **Open the game**, which completes the sign-in with one tap.

If the phone has no browser at all, the in-app account chooser signs the player in
instead, so the button is never a dead end.

## Sign in with Google in Chrome, and a Player ID that belongs to an account (7.83.0)

The installed app hands Google sign-in to the phone's browser. Chrome opens
`auth-bridge.html` from the published site, the player picks their account there,
and the page returns through `blacksword://auth-callback`; Android brings the game
back to the front and the token goes straight to Firebase, so the account's own
heroes are restored with nothing left to tap. The sign-in page is named in
`backend-config.js` as `authBridgeUrl` and the return link is declared on
`MainActivity`. A phone without a browser still has the in-app account chooser,
offered as a second button, so sign-in is never a dead end.

A Player ID now exists only for an account. A guest hero has a name and no code,
so two devices can no longer claim the same identity, and a signed-in player sees
the same code everywhere they sign in. Saving stays automatic: every change is
written to the cloud, and leaving the app, locking the phone or closing the tab
flushes whatever is still queued. There is no save button.

Speech is one line at a time, on channels. A menu choice replaces the choice
before it, so the narrator reads what is under the finger instead of every option
you passed, and the place you walk into replaces the place you left. Opening the
voice-command panel starts listening by itself, and a heard command closes it.
The narrator also prefers the phone's higher-quality network voices, falling back
to the installed voice when a line cannot be read online.

The Christmas Game Hall is now built as soon as the festival is on, so Advent
Gate opens into it by walking, not only by typing `christmas games`.

## The narrator speaks inside the app (7.82.0)

The installed app had no speech engine of its own, so the narrator was silent
there while it read aloud in a browser. The app now lends the page the phone's
own text-to-speech: every line the game already sent to `speechSynthesis` is read
by Android, one sentence at a time, with TalkBack switched off. Each line reports
its own start and end, so narration never talks over itself, a cancel really
stops it, and a pause repeats the sentence rather than swallowing the rest of it.

## The installed app updates itself (7.80.0)

The Android build now carries its own update path. On launch it reads
`version.json`, and when a newer `version_code` exists it offers the build in a
panel with the release notes, **Update** and **Later**. Update asks Android for
permission to install if it is missing, downloads into
`cacheDir/updates/update.apk` — one file, always the same name, never in
Downloads — shows the percentage, and opens the system installer through a
`FileProvider`. Whatever is left in that folder is deleted at the next start, on
failure and on cancel, so no package ever piles up.

The same build plays the opening story with its music without waiting for a tap,
and Google sign-in goes through Android's account sheet instead of a web view
that Google refuses, landing back in the game signed in. Admin tools remain the
owner's alone: the server decides who sees them, not the app.

## A lost connection is not a lost account

If the internet drops, the game says one sentence — **"You lost internet. Please
try again."** — and nothing else: no account list, no link offer, no second
screen. A device that was signed in with Google keeps that memory
(`black_sword_google_linked`), so while the connection is down the game does not
ask who you are and does not create a guest over your account. When the
connection returns the stored Google session signs itself back in — on the
`online` event, on a return to the tab, or on a quiet retry every fifteen
seconds. "Continue with Google" appears in exactly one case: the saved sign-in
has genuinely expired, and the line then says so.


## A map that holds up in December (7.79.1)

Christmas City opened on the first of December and the world checks found what a November run could not see: every room of the city was missing its map fields, the Advent Row read as a chain of one-way exits, and the lane could not point at both the pond and the door at the end of the row. All 84 rooms now carry coordinates, a kind and a screen-reader line; the door rooms, the strongroom and the hidden vaults declare their exits as doors; and the lane, the pond and the gate agree with each other. The suite also builds its base world on a fixed off-season date, so a run in December and a run in July test the same world.

## Thirteen Christmas tracks, and the sounds that were missing (7.79.0)

Christmas City already asked for the `CHRISTMAS` rotation, but that rotation was
five of the game's ordinary fantasy recordings — two winter choirs, the inn and
two town themes. Walking through the fair sounded exactly like walking through
any other town, because nothing in the pool was a Christmas piece.

There are now **thirteen tracks of its own**: `christmas-music-1` to
`christmas-music-13`, each a named row in the Sound Studio (kind **music**) with
what to look for in a free library. The owner publishes a real instrumental
recording onto a row and every player hears it from their next start-up; until
then the row plays a recording the game already owns, so the city is never
silent. Nothing is generated and nothing is fetched from a website at run time.

- **A random rotation, never the same twice in a row.** Shuffle is forced for the
  season even if the player has turned it off for the rest of the world, and the
  setting is left exactly as they had it.
- **Every winter place asks for it**: the whole Christmas City, the fair, the
  Advent doors, the gift shop, the crier's corner and anything named or tagged as
  Christmas. The rest of the world keeps its own music. Arriving anywhere in the
  city starts a carol on the first step, not the town theme until the next battle
  ends.
- **World sounds.** Six moments that used to be silent now have a cue of their
  own, under **World actions** in the studio: `stairs-up`, `stairs-down`,
  `chest-open`, `chest-locked`, `door-locked`, `equip-item`, `unequip-item` and
  `inn-rest`. A finished quest also stops borrowing the level-up fanfare and
  plays `quest-complete`, so the two moments no longer sound alike. Doors that
  open, footsteps, picking things up, eating and drinking are left as they were.

## Your Google hero comes back as itself (7.78.0)

A hero made before the first sign-in used to be left in the guest slot on
purpose, "just in case". On the next Google sign-in that hero was merged into the
account and made the active hero, so an account at level 5 with fourteen diamonds
opened as a level 4 stranger with an empty bag; signing out then brought the same
stranger back, frozen at whatever level it had reached before the account was
ever linked. It was the most-complained-about bug in the game, and it was three
faults in a row.

- **Every hero now has an owner.** A hero is stamped either with the Google
  account id it was played under or with `guest`. `saveGame` refuses to write a
  hero into a cloud row that does not belong to it, so a guest hero can no longer
  reach an account even by accident.
- **The account's cloud roster is the truth on sign-in.** If the account has
  heroes, they are restored exactly — level, XP, diamonds, items, HP and MP, at
  the place the hero stopped. A hero found on the device that belongs to a guest
  is **set aside** in `black_sword_guest_hero_archive` and is not loaded, not
  resumed, not uploaded, and not shown to the guest afterwards. Only a
  brand-new account with nothing in the cloud claims the heroes made on the
  device, which is the one case where that is what the player meant.
- **Signing out leaves a clean guest.** Sign-out empties the guest slot instead of
  leaving the pre-link hero behind, so the title screen offers no old name, no old
  level and no old diamonds. A hero made after signing out is a new guest, and it
  stays a guest.
- **Nothing is destroyed, and nothing moves by itself.** Heroes set aside are kept
  on the device, and Settings offers **Claim the hero waiting on this device** —
  the one deliberate way to move one into the account. It arrives as a new hero
  in the roster; nothing that was already there is renamed, levelled or replaced.

The old automatic merge is gone from every path: `prepareGoogleMerge`,
`restoreRosterFromCloud`, `cacheCloudSave`, `mergeNewestRoster` and
`adoptAccount` each decide by owner rather than by timestamp, and the flags that
used to trigger it (`black_sword_merge_requested`,
`black_sword_pending_google_merge`) are cleared wherever they are met.

## The bag has its own sounds (7.78.0)

Five ways of picking something up and three ways of putting it down, each a row
of its own in the Sound Studio with its own search words and starting recording:
`pickup-item-1` (soft), `pickup-item-2` (metal), `pickup-item-3` (paper),
`pickup-coin`, `pickup-quest`, and `drop-soft`, `drop-clink`, `drop-heavy`. The
cue is chosen from the material of the item that actually moved, so a loaf and an
iron mace no longer sound the same.

Dropping also works again. There were two `throwItem` implementations — the
inventory button deleted the item outright, the older one put it on the ground —
and the ground one was unreachable, so "drop bread" did nothing and a drop sound
had nothing to attach to. One implementation now puts the item into the ground
loot of the place the hero is standing, where `loot` takes it back, and the words
`drop`, `throw`, `take loot` and `loot` all reach it again.

## A kitchen that asks for a basket, and a garden to fill it (7.77.0)

Cooking used to take one food item and hand back "cooked" plus that item's name.
That is warming something up, not cooking. Every dish now wants two, three or
four things out of the bag — a silver trout, a mountain flower and a swamp herb
for **herb trout**; flour, honey and a moon berry for **honey cakes** — and the
pan is only put on when the whole basket is there. `cook` with nothing after it
reads the book against the bag and tells you what is missing; `cook herb trout`
cooks it; `cook honey jar` tells you which dishes want honey. The chooser above
the message box lists dishes, not ingredients, with what each one still needs.

- **A hand can slip.** A dish can catch; when it does, the basket is gone and the
  kitchen says so plainly. Luck improves with the cooking skill, never beyond
  ninety-five in a hundred.
- **The garden.** Four beds behind Kaliwasch Market Square, and the Garden Path
  is the second place to dig. Seed is bought for rupees from the seed tray on any
  provisions counter or with `buy seed wheat`. `plant wheat` presses it in,
  `water` brings it on by a third of what is left, `harvest` picks it when it is
  ripe. Beds grow while the game is closed, because growth is measured from when
  the seed went in, and they come back after a reload.
- **What grows, feeds the kitchen.** Wheat becomes flour sacks, herb becomes
  mountain flowers, apples become winter apples, beans become forest rations —
  four of the six dishes can be made from the garden alone, with honey from any
  provisioner.
- **Eating what you cook.** A dish restores what its description says, once, and
  a full hero keeps it for later.

## Every sound in the game, in the studio (7.77.0)

The studio used to list the sounds that happened to have a name. It now lists all
of them — combat, travel, shops, the board games, fishing, the kitchen, the
garden, presents, Christmas City, doors and the music — grouped under headings
that say what the sound is *for*, with a search box and a count above the list.

Twenty-three of those cues are new, and each one is played by a real action, not
just listed: the line leaving the hand, the float going under, the reel, the fish
landing, the one that got away; knife, pot, sizzle, plate, and a pan that catches;
spade, seed, water and harvest; the paper coming off a present and the ribbon on
one given away; the chapel bell, the carol at the arch, boots in the snow; a key
turning in a lock. Every one starts on a recording the game already owns, so no
cue is silent while you shop for the real thing — and a recording you publish
reaches every player at their next start-up.

Details: [`SOUND_EFFECTS.md`](SOUND_EFFECTS.md).

## Christmas City, inhabited (7.76.0)

The fair used to be rooms with nobody in them. It now has a cast of ten, each in
their own place with their own voice, their own trade and something true to say:
Ilse Marrow at the Carolers' Arch, Tamsin Vey in the Parcel Office, Old Wick in
Toymaker Lane, Bram Kettle on the Cocoa Terrace, Sister Aline in the Candle
Chapel, Maestro Quill at the theatre, Doran Axle in the Sleighwright Yard,
Captain Hesper Rell on North Watch, Pell at the Grand Christmas Tree and Greta
Holt in the kitchen.

- **The Starlight Herald.** One bulletin a day, drawn from the date, identical
  for every hero — the weather, the market, the tree, the board, the doors and
  the carols. `news` reads it; the first person you speak to on a given day adds
  a line of it in passing.
- **Food.** Each of the ten keeps something warm for a hero, once a day, in their
  own way: cocoa from Bram, a sugar plum from Ilse between verses, chestnuts from
  Old Wick, half a roll from Doran.
- **Carols.** Four carols (`carols`, `sing`, `sing silent night`) sung verse by
  verse with the arch; the last verse of a whole carol earns a brass bell.
- **Posters.** Printed sheets pasted to eleven real walls — the market square and
  ten places in Christmas City — each its own text, each readable in full with
  `read poster`, listed with `posters`.
- **A wish** said at the trunk of the Grand Christmas Tree, kept, and given back
  the next time you ask.
- **Cocoa** sold at the terrace for six rupees — food and medicine both.
- **The chapel bells**, rung once a night, answered by the whole square.

Outside December the city is empty, the posters come down and the cast is not
there to be found.

## Presents paid for in diamonds, and paper that keeps its secrets

The Wrapped Parcel keeps two counters. Its **diamond presents** cost 10, 25 and
50 diamonds and are worth exactly what they cost, so a ten-diamond parcel is a
ten-diamond parcel in paper and buying one to open it puts you back exactly where
you started. Its **rupee parcels** — a Paper Cone (25), a Basket Parcel (60) and
a Sleigh Hamper (130) — are packed fresh the morning they are opened: real
things out of the world, never the same twice, announced plainly ("Inside is a
Chocolate. It goes into your bag."). What they hold is always worth less than the
rupees paid, never a diamond, and a folded paper turns up instead of a sweet now
and then. Neither counter can be farmed: one gives back exactly its price, the
other never gives back more than its price.

What a present takes into that paper can be carried to somebody else. Buy one,
walk across the world, and say **"gift Raven"** (or "gift parcel to Raven"): it is
wrapped a second time in plainer paper and sent along the world's road, and the
hero who takes it up keeps everything inside. Presents are ordinary items, so
they travel through the same server-verified trade road as anything else, and
nothing is ever duplicated by a double click.

**Nothing on the counter says what is in the paper.** No card prints its
contents, no message names an amount, the item itself carries no list, and the
diamond report and the purse never mention the shop's paper at all. A player
finds out by unwrapping one, or by being handed one. That is the point: a shop
that explains its surprises has none left.

There is no dice in the gift shop. A present is never a lottery, and the first
time a hero unwraps each of the three kinds, the paper leaves something behind
that no card ever promised — once in a life, never twice.

Crier Bell wraps his own parcels (his `Crier’s Parcel` and `Crier’s Hamper`) for
the twelfth-night gift exchange: Christmas things, worth less than the gift he
takes, and never a diamond. A gift that paid would turn his exchange into a mine.

## The purse, and diamonds everywhere rare money belongs

`purse` (or `wallet`) draws one panel with every coin in the game — diamonds,
rupees, rubies, gold rubies — what each one buys, and the honest sources of
diamonds. **Incense is paid for in diamonds** (3), like the signs beside it in
the one rune shop.

## The opening story, with its own recorded sounds

The six lines of the opening play over the *Adventure Intro* recording with a
distinct recorded effect on each line, and any of them can be replaced by the
owner's own file: publish the cue `blessing`, or just `intro-02-sfx` for that one
line. [`SOUND_EFFECTS.md`](SOUND_EFFECTS.md) lists the cue names, what each
should sound like, the search terms for free CC0 libraries, and how to publish
them — including **Check publishing** in the studio, which says in plain words
whether the gateway is deployed, and, if the account is not on the owner list,
prints the exact id to add.

## The sixteen signs, and the tree on the Christmas map

Sixteen runes exist and no more: Strength, Dexterity, Heaven, Earth, Fire,
Water, 4, Infinite, War, Magic, Hope, Death, Grace, Health, Air and Dignity.
Three of them are bound into one weapon, one piece of armour or one piece of
jewellery, and the item takes its name from the trio — Fire, Magic and Hope
make a *Hearthfire of Hope*, and binding the same three again raises it to
Exalted and then Ascended, with the last rank the item's evolution.

A blade bound with **Sign of Death** drinks life from what it strikes and
returns part of it as the hero's own HP; add Water or Infinite and some of it
comes back as MP as well. Death, Magic and Infinite together wake a goblin
inside the metal, which climbs out in the first round of a fight and bites
three times before folding back in.

Signs are bought with diamonds, and they stand on **one counter** with the
Christmas decorations — there are no shelves or stages to work through. The
counter is at the Five-Runes Enchantery in Kaliwasch and on Starlight Bell
Court while the fair is open: `rune shop`, `signs`, `enchant <item>`.
Battle drops are rare — an ordinary monster practically never carries a sign —
and every diamond and every sign found is announced in the feed.

Battles rarely leave diamonds or signs behind; the **incense** sold beside them
is a mystery on purpose: light it (`incense`) and the room is a little kinder
to you for a while, and its description says nothing more than that.

On the Christmas map the Grand Christmas Tree asks for a particular dressing
each night: thirty tree balls, a run of ten, twenty or fifty lights, garland
and bells. Arrive at the tree and a **Use Christmas Tree** action appears, with
one action per decoration you carry. Every piece hung rings a recorded bell,
and the finished tree answers with a recorded fanfare and leaves a present
among the branches. `christmas tree` says what tonight wants.

## Christmas City and Advent Row

`ADVENT_ROW.md` documents the December 1–25 city, the twenty-five date-locked
doors, their stories, quests, presents and the direction-announcement settings.

## Talking to people (live voice)

Every NPC answers with a live voice: type `say hello`, `ask …`, or any question of
your own, and the person replies in their own pitch, speed and system voice,
reading **exactly the words printed on screen** — the way a chat assistant reads
its answer. Nothing is replaced by a pre-recorded clip, and no "thinking" line is
ever spoken. NPC voices are **on by default** (Settings → *NPC voices read every
reply aloud*), separately from the narration voice, so replies are heard even if
you keep narration off for TalkBack.

**Choosing who answers.** With several people in the room:

| Command | What it does |
| --- | --- |
| `who is here` | Lists everyone present, their role and how to address them. |
| `talk to Greta` | Turns to that person and lets them greet you aloud. |
| `say Greta, where is the forest` | That person answers, in her own voice. |
| `ask Aldric about the shops` | Same, using his name. |

After you name someone, later questions stay with them until you name someone
else. Each person keeps their own conversation. Every character — including each
of the twenty-five door keepers — has their own pitch, speed and preferred
system voice, so no two people share one flat screen-reader voice.

`ai status` reports what the AI service did on the last question: which provider
answered, how long it took, or that it could not be reached. The NPC endpoint
walks a ladder of known-good models, so one retired model can never turn every
reply into the same sentence.

**Always answers.** Greetings, the season, the crier, the game hall, cooking,
your gold, health, quests, exits and the people around you are answered at once
from the game's own knowledge, with no network round trip, so a character never
falls silent. Anything else goes to the live AI service with a 12-second limit;
if it cannot answer, the character still replies aloud from local knowledge
instead of leaving you waiting.

## Synthetic character voices

Every NPC can speak with a **synthetic voice of its own** — the words on screen
read aloud by a neural voice service, not the phone's screen-reader voice. Add a
free key in Vercel and the whole cast changes voice; with no key the device voice
is used with each character's own pitch and speed, so nothing falls silent.
Full steps, free key links and where to paste them: **[VOICE_SETUP.md](VOICE_SETUP.md)**.
Type `voice status` in the game to hear which engine is reading (and whether the
server has a voice key ready), and `voice test` to hear one line in the voice of
the person you are standing with. Spoken lines are cached on the device, so a
sentence heard once costs no quota when it comes round again. To remove quotas
completely, type `voice pack`: a one-time ~90 MB download gives every character
an unlimited on-device voice that works offline with no key (`voice pack status`,
`voice pack off`).

## Built-in narration and gesture interface (7.27.0)

Tap **Start spoken gesture controls** for Accessible Gesture Mode and the optional
spoken tutorial. TalkBack is not the narrator. The default **walk and turn**
scheme behaves like a person walking: swipe up walks forward in the direction you
face, swipe left and right turn you on the spot, swipe down steps backward, a tap
starts or stops continuous walking, a long press walks while held, two fingers
stop instantly and a circle turns you around. Turning never moves you and walking
never turns you; every step follows the room's real exits. Sensitivity, the turn
step (90° or 45°) and the older compass swipes are in Narrator settings.
During a fight the four diagonals become combat gestures: up-right performs your
chosen ability (basic, heavy, quick, Multi-Strike, magical, defensive or your
class special), up-left casts your chosen spell, down-right braces to defend and
down-left heals with a real healing spell first and then a real healing item —
never consuming anything silently. Every ability states its mana cost and its
cooldown, every failure states its reason, and `mastery <spell>` reports attempts,
successes, failures, mastery percent and level from genuinely recorded casts.
Two-finger swipes browse the people, objects and doors that are really in the
room, and a double tap collects, opens or talks to them once — never twice.
Contextual magic, inventory, real routes and narrator settings use the existing
game engine.
See [gesture mappings, setup, validation and remaining Android release gates](GESTURE_ACCESSIBILITY.md).
Physical Android audio acceptance and production deployment are not yet verified.

## 💾 Save safety: quests, reloads and Google sign-in (7.60.0)

Every hero save now carries a `savedAt` timestamp, and palace quest history is
also kept in an append-only device ledger that is written the moment progress
changes and again when the page is hidden. On load the game unions the ledger
back in, and the cloud restore merges cloud and device per hero so the **newer**
snapshot wins. A finished palace quest can no longer be handed out again after a
refresh, a deploy or a Google sign-in. Details and manual verification steps:
[`reports/quest-persistence-fix.md`](reports/quest-persistence-fix.md).

## 🎮 Gesture contexts, real chests and gesture boards (7.61.0)

Seven gesture contexts share one game state: exploration, combat, inventory,
object interaction, chess, snakes & ladders and ludo. Only the active context
reads a swipe, so one gesture can never fire two actions. Inventory mode browses
the real carried items by category, inspects them, equips and unequips through
the real slot system, and drops only after a confirmed second double tap — a
dropped item lies in the room and can be picked up again after a reload. Three
authored chests (Eastern Ruins, Goblin Camp, Witch's Hut) open with their real
locks and hold real items; the Christmas toy chest keeps its own command. Chess,
Snakes & Ladders and Ludo are played by swipe and double tap on top of the
existing engines, so every rule stays enforced by them. Details and the exact
gesture table: [`reports/gesture-modes-v761.md`](reports/gesture-modes-v761.md).

## 🔁 Refresh-safe blessings and palace quests (7.62.0)

Resuming a game after a reload now goes through the same loader as **Continue**,
so the lasting blessing, the daily blessing, the accepted palace quest and every
other saved slice come back with the hero. A still-standing blessing blocks a
second one the same day, a completed palace quest is never offered as accepted
again, and cloud restores union both snapshots instead of letting an older one
erase progress. Settings → Account now names the Google account that is in use.
Details: [`reports/progress-integrity-v762.md`](reports/progress-integrity-v762.md).

## 🔊 Honest spell sounds (7.62.1)

A failed Alohomora no longer plays the recorded door-opening clip, and it never
spends mana on an empty room. Success plays one recorded door click; failure
plays the recorded error cue. Every spell cue is a real recording — no
synthesised tones. Details: [`reports/sound-honesty-v7621.md`](reports/sound-honesty-v7621.md).

## 🌐 Online-only play and the audio audit (7.63.0)

The game now requires an internet connection: going offline opens a spoken
`alertdialog` with one Retry button, pauses every input path and never writes a
save; the connection returning resumes play automatically. Guests still play
online — a Google account is not required. A new `sound test` command names and
plays every recorded effect, and the audit confirms 88 cues, 68 recorded
sound-effect files, 0 missing recordings and 0 synthesised tones. Spoken
narration still uses the device voice engine for dynamic text.
Details: [`reports/online-only-and-audio-audit-v763.md`](reports/online-only-and-audio-audit-v763.md).

## 🎚️ Owner Sound Studio, distinct places, Google vs guest (7.64.0)

The owner can publish their own recorded sound effects and music from
Settings → Sound Studio: only the owner account can publish, every player hears
the result at their next start-up. A Google sign-in plays that account's own
heroes; a guest plays device-only heroes, and the two never mix. All 525
locations that shared a description now describe themselves, so the world has
1164 places and 1164 different descriptions.
Details: [`reports/sound-studio-and-places-v764.md`](reports/sound-studio-and-places-v764.md).

## 🔎 Public Feature Audit

See [`FEATURE_AUDIT.md`](FEATURE_AUDIT.md) and [`PUBLIC_GAMEPLAY_VIDEO_AUDIT.md`](PUBLIC_GAMEPLAY_VIDEO_AUDIT.md) for evidence-based comparisons and lawful source links. No copyrighted gameplay recording is redistributed.

## 🎵 Music and Sound Credits

The game bundles 14 real music tracks and 44 recorded sound effects from verified creator pages on **OpenGameArt**, **Kenney**, and the creator’s itch.io distribution. Assets are individually licensed under CC0, CC BY 3.0/4.0, or CC BY-SA 3.0 as recorded; the project does not treat “royalty-free” as a licence.

See [`AUDIO_CREDITS.md`](AUDIO_CREDITS.md) and [`assets/audio/audio-manifest.json`](assets/audio/audio-manifest.json) for every filename, work, creator, source page, licence requirement, attribution, and verification date.

## 🎮 Features

- 🌍 Finite Open World Exploration (1,145 defined locations across 98 logical regions; no infinite procedural locations)
- 🎵 Context playlists with multiple real tracks, no-repeat smart shuffle, world/battle layers, fades, victory transitions, persisted volume controls, and opt-in queued device TTS
- 🧭 One validated world graph shared by movement and Wayfinder, with diagonal switchbacks, finite boundaries, branch-aware loops, and a six-edge straight-chain maximum
- 👹 122 monster types and bosses
- 🛒 24 location shops using rupees
- 👥 Multiplayer Pass & Play (2-4 players)
- ⚔️ Turn-Based Combat with spells and up to 3 fighting companions
- 💬 Four permanent public chat rooms, owner-only personal rooms, and custom public/private channels
- 🛡️ Room invitations, member limits, owner deletion, blacklists, occupancy counts, and 5/10-minute permanent activation
- 🌐 Recipient-side realtime chat translation into each player's selected language, with original-text disclosure and caching
- 🔊 20 selectable spoken-chat profiles with translated sender-name announcements and French-room pronunciation
- 🌲 A non-wrapping 10×10 Expansive Forest with 100 new named locations, plus connected mainland, Deep Forest and island grids
- 🪦 Twenty-location haunted cemetery with spellcasters, a 1,900-HP Grave Titan and 2,000-HP Death Archbishop
- 🧙 Thirty-two physical Guild Spell Practice Field locations with dice-style practice and mastery growth
- 🧭 Multidirectional 5×8 caves, 5×3 dungeons, and 4×6 tunnels with a north–south-only chasm bridge
- 🏘 Forty numbered public houses plus private owner houses, all with closed doors, foyers, hallways, bedrooms, double bedrooms, bathrooms, kitchens and halls
- 🎯 Context-sensitive action buttons for doors, Temple prayer/healing, Palace, Tavern, shops, fishing and private storage
- 🙏 One permanent Temple attribute choice per hero, plus a two-hour daily battle blessing and variable/failable healing
- ⚔ Transparent original combat with DEX accuracy/dodge/criticals, defense, sharp/blunt penetration, armor, spell resistance and temporary blessings
- 🕳️ Twenty-four tunnel locations with a physical north–south chasm bridge and underground island harbor
- 🏝️ Stormcrown Island with shores, docks, 18 forest locations, fishing, spellcasters, and 600/800/900-HP bosses
- 🎣 Fishing rods, bait, skill progression, river/cave/island catches, rare treasure, and provision-shop stock
- ⚡ Universal Shock spell with blue-flash feedback, stun chance and mastery growth
- 🧾 Natural location/monster prose with internal numbering and scaling terminology removed
- 🏆 Whole-battle summaries: individual defeat names first, then deferred XP, gold, level-ups and drops after the final monster
- 🎲 Three-MP healing rolls of 6/30/40, actual missing-HP clamping, full-health zero result and mastery-based failure reduction
- 🧭 Wayfinder with nearest city/forest/cave routes, exact steps, approximate miles, first direction and compressed instructions
- 🚪 Correct outward routes plus a 20-location Cityward Forest Trail and one-step Exit Forest action
- ⏱ Persistent recovery of 1 HP and 1 MP per real minute, including elapsed closed-game time
- ⛪ Any Temple prayer fully restores HP/MP; no separate Attempt Healing button
- 🔐 Player-facing database/schema errors are redacted, and undiscovered artifacts/legendary rewards require physical searching
- ⚖ Always-on Fair Mode: every 2–6 monster group shares a level-aware per-round damage budget; no Easy/Hard setting
- 🙏 Direct Battle Prayer, Healing Spell and Multi Strike buttons with Temple unlocks and once-per-battle prayer
- 🛡 Multi-target Multi Strike and Light Orbs across all encounter monsters, with per-monster blocks, failure chance and practice growth
- ⚡ Shock deals 80–90 base single-target damage plus mastery growth and blue-flash stun feedback
- 🎒 Inventory Examine/Throw actions and one-hour public-drop expiry
- 🎲 Physical Accessible Game Halls with Ludo, Snakes & Ladders, standards-legal Chess, accessible Carrom and Blackjack
- 🔉 Ordered CC0 dice, numbered step movement, card-draw, shuffle and turn sounds with explicit player/AI announcements, TalkBack logs and automatic background-music ducking
- 👥 Select 1–5 players before Ludo or Snakes & Ladders, with AI opponents or local pass-and-play
- 🎼 Three-way cinematic battle rotation, epic exploration/intro music, scary cemetery music and terrain-specific footsteps
- 🔄 Forced Google cloud-roster restoration even when the browser is already signed in, plus guest-hero merge
- 🔐 Player ID + six-digit PIN continuation
- ☁️ Online features: sign-in with Firebase Authentication, data in a free Supabase database — see [ONLINE_BACKEND.md](ONLINE_BACKEND.md)
- 🔒 Private Player IDs plus globally unique, case-insensitive hero-name reservations with live availability checks
- 🗣 Actual installed Android/Windows/Google system voice names; internal voice codes are hidden from chat
- 🧙 Six-slot Hero Management with create, switch, confirmed deletion, Standard, Hardcore, and Archo permanent-hero modes
- 🏙 A visible City Directory with shortest physical routes to four gates, four streets, houses, Temple, Palace, Guild, Tavern, Park, Marketplace, Shop and Enchantery
- 🙏 Temple, Palace, Guild, markets, gates, streets, shops and houses are physical grid locations with no teleport shortcuts
- 🏠 Purchasable private eight-room houses, bought and kept with diamonds, a monthly estate due with auto-pay, an agent's ledger, owner-only storage, and public outdoor drops
- 🎁 The Wrapped Parcel: presents at 10, 25 and 50 diamonds, each worth exactly its price and giveable to another hero with "gift <hero>", with nothing on a card ever saying what the paper keeps
- 🎄 Christmas City with a cast of ten: their own voices, the daily Starlight Herald, food handed out once a day, four carols at the arch, eleven printed posters, wishes at the tree, cocoa and the chapel bells
- 🥨 The rupee counter at the Wrapped Parcel: a paper cone, a basket and a hamper packed fresh from real world items, never the same twice, never worth more than the rupees paid and never a diamond
- 🕯️ Twelfth Night (26–31 December): the candle row, carols with Crier Bell, a gift exchange graded by generosity, an identical frost-prowler bounty board, and a tree of lights that gives nothing back
- 🌾 Distinct plains, rivers, farms, graveyards, mountain roads and hostile tundra routes
- 🛒 Quantity-based shop lists with item counts and Buy, Examine, and Compare actions
- 🧰 Six equipment slots and four original armor/weapon sets with 2/4/6-piece bonuses
- 🎼 Location-specific CC0 town, inn, forest, temple, palace, exploration, dungeon and varied battle music
- 🙏 Death sends every hero spirit to Auralis’s temple; prayer revives them with a 25% eligible carried-item penalty
- 🤝 Invitation-only brotherhoods and online combat groups with shared realtime damage
- 🧩 Hidden buttons, levers, locked doors, readable documents, and context-sensitive lists
- 🎙 Browser voice commands with English (India/US), Hindi, French, German, and Spanish aliases
- 🏺 Twelve original artifacts with identification, lore journal, two-slot attunement, and passive bonuses
- 🗺️ Personal notes plus secure public/brotherhood community map markers and online-player presence
- 🧾 Filtered inventory/status commands, quantity trading, safe hero restart, and secure feedback
- 🧙 Account hero roster with up to 6 independently saved heroes
- 🧬 6 races and 8 classes with HP, MP, STR, DEX, INT, and WIS builds
- ❤️ Minor Heal for every archetype, Mass Heal for battle groups, and Multi Strike attacks
- 🔨 Equipable sharp/blunt weapons with broad attributes, armor, accessories, food, and potions
- 🙏 Grand Temple of Auralis with favor, hourly prayer, and daily attribute blessings
- 🏰 Royal Palace quests, five-attribute level growth, bonus choices, and companion training
- 🔮 Summoner and Hunter guild spell training after the tutorial
- 🌲 20-monster forest pool, full/reduced encounter settings, and 1–3 enemy groups
- 📦 Manual loot, ground drops, throw/take actions, and persistent item storage (no auto-loot)
- 🔐 Secure Player ID + six-digit PIN progress recovery with hashed PINs and attempt limits
- 🃏 Guild Card Test with two named class spells for every class
- ✨ Universal Minor Heal, Multi Strike, Alohomora, and Emerald Lifestrike
- 🧭 Accessible text navigation showing North, West, East, South, Up, and Down availability
- 🌍 369 connected locations: 25 forest paths, 120 city districts, 40 caves, 15 dungeon sectors, and 10 six-part villages
- 🎲 Occasional cooldown-based encounters: normal groups of 1–6 or reduced groups of 1–3
- 👑 Required Palace advancement ceremony after each hero level, with companion training and a bonus attribute
- 🎵 Real ambient music plus varied recorded sword, impact, monster, door, and spell effects
- 🏰 Guilds, invitations, and combat-group management
- 📜 Quest System with Main Story
- 🎒 Full Inventory Management
- 💰 Trading & Economy
- 🗺️ World Map & Mini-Map
- ♿ Fully Accessible (Screen Reader)

## 🕹️ Commands

| Command | Action |
|---------|--------|
| `north/n`, `south/s`, `east/e`, `west/w` | Move |
| `look` | Examine surroundings |
| `take [item]` | Pick up item |
| `attack` | Fight enemies |
| `cast [spell]` | Use magic |
| `use [item]` | Use item |
| `inventory` or `i` | View inventory |
| `stats` | View character |
| `map` | View world map |
| `quests` | View active quests |
| `social`, `friends`, `companions` | Open social and companion panel |
| `request/accept/reject [name]` | Manage friend requests |
| `message [name] [text]` | Send a local simulated chat message |
| `invite [name]`, `heal [name]` | Recruit or heal a companion/friend |
| `guild`, `group` | Open guild and joint combat group |
| `shop` | Browse a shop at the current location |
| `travel [location]` | Use dimensional travel (10 rupees) |
| `world` | Print world, monster, and shop totals |
| `temple`, `pray magic` | Visit Auralis and request a daily Magic Point blessing |
| `enchantment shop` | Visit Selvara's Five-Runes Enchantery |
| `enchant [item] [attribute]` | Permanently enchant carried equipment |
| `loot`, `take loot [item]`, `take all loot` | Inspect and manually collect ground loot |
| `card test`, `answer [word]`, `guild spells` | Earn two class-specific Guild spells |
| `cast alohomora` | Open or release locks outside combat |
| `give/take [item] to/from [companion]` | Transfer companion equipment |
| `watch/view/examine [target]` | Inspect monsters, companions, or items |
| `mission`, `hero management`, `revive hero` | Quests, hero roster, and revival |
| `chat rooms`, `join room [name]` | Open or switch secure chat rooms |
| Room panel | Create public/private rooms, set 2–200 users and 5/10-minute activation |
| Room owner controls | Invite by hero name, blacklist, or delete a custom channel |
| `identify/attune/unattune [artifact]` | Manage discovered artifacts |
| `artifact journal` | Read identified artifact lore and active attunements |
| `publish map Title \| note` | Publish a community map marker at the current location |
| `community map` | Read shared markers at the current location |
| Voice button | Speak one command using the selected language |
| `fish`, `fishing status` | Fish at marked rivers, shores, docks, and underground water |
| `examine [monster]` | Hear HP, attributes, damage, defense, and spell list |
| `cast multi strike` | Attack every current encounter target; each monster may block |
| `cast light orbs` | Spend 3 MP per living monster for multi-target light damage |
| `attack [monster name]` | Target a current or waiting monster by name |
| `fairness status` | Explain current group damage scaling; no Easy/Hard modes |
| `wayfinder`, `distance`, `how far` | Show miles, steps, next direction and route to city/forest/cave entrances |
| `exit forest`, `next exit step` | Walk one Wayfinder-calculated step toward the nearest city |
| `battle prayer` | Use the once-per-battle Temple-unlocked prayer |
| `take everything` | Collect all available public ground loot |
| `cast shock` | Stronger 80–90+ single-target blue-light damage |
| `examine spell [name]` | Show MP cost, power, growth, efficiency, damage, and healing history |
| `spellbook`, `spell efficiency` | Review efficiency for every known spell |
| `examine black sword locations` | List only discovered Black Sword locations; undiscovered names remain secret |
| `open door`, `close door` | Operate public or owner-only private-house doors |
| Temple location actions | Choose one permanent attribute, receive a daily temporary blessing, or attempt healing |
| `daily blessing`, `temple heal` | Use later Temple services after the permanent blessing |
| `where is temple` | Hear physical step-by-step Temple directions |
| `examine combat` | Explain accuracy, defense, critical and penetration mechanics |
| `help` | Show all commands |

## 📱 PWA and Mobile Apps

Version **7.21.0** includes an installable PWA, project-relative GitHub Pages paths, offline audio/graph assets, service workers, Android/iOS Capacitor projects, and security/asset/world validation scripts. See [`MOBILE_BUILD.md`](MOBILE_BUILD.md).

```bash
npm install
npm test
npm run validate
npm run pwa:check
npm run security
npm run cap:sync
```

## 🚀 Quick Deploy

[![Deploy to Vercel](https://vercel.com/button)](https://vercel.com/import/project?template=https://github.com/Mahicouragw/Black-sold-ultimate)

Or:

```bash
git clone https://github.com/Mahicouragw/Black-sold-ultimate.git
cd black-sword-ultimate
vercel
```

## 📁 Project Structure

```
black-sword-ultimate/
├── index.html          # Main game
├── styles.css         # Styling
├── game.js           # Core engine
├── music.js          # Music & SFX system
├── world.js          # World/locations data
├── combat.js         # Combat mechanics
├── quests.js         # Quest system
├── multiplayer.js    # Multiplayer logic
└── README.md
```

## 🌎 World Map

```
                    [Northern Mountains]
                     /      |      \
           [Ice Cave]  [Ancient Shrine]  [Eagle Peak]
                          |
[West Forest]-------[Kaliwasch City]-------[Eastern Ruins]
                          |
                    [Southern Swamp]
                     /         \
            [Goblin Camp]   [Witch's Hut]
                          |
                    [Dungeon Entrance]
                          |
                      [The Depths]
                     /           \
              [Dark Hall]    [Shadow Chamber]
                          |
                    [THE BLACK SWORD]
```

## 🎵 Music Tracks

- **Kaliwasch City** - Peaceful town music
- **Wilderness** - Forest/mountain ambient
- **Combat** - Epic battle music
- **Dungeon** - Dark, mysterious tones
- **Victory** - Triumphant fanfare
- **Boss Fight** - Intense boss theme

## 🙏 Credits

Inspired by **"The Black Sword"** by Narkuma on Amazon Alexa.

Original Alexa Skill: https://www.amazon.com/Narkuma-the-black-sword/dp/B07B973X4M

Music and sound: see [`AUDIO_CREDITS.md`](AUDIO_CREDITS.md) for the required per-file CC BY / CC BY-SA attributions and CC0 courtesy credits.

## 📄 License

MIT License

## v7.17.3 Android refresh

The Android workflow now validates the PWA and security checks before building, uses the current source version, and publishes a consistently named `BlackSwordUltimate.apk` release asset.

## v7.65.0 Gesture and button repair, plus the spoken guide

A lost pointer can no longer wedge the gesture layer, diagonal walking now works
from a swipe anywhere on the screen, panels own their own swipes and explain
themselves instead of going silent, two fingers are the stairs through the same
handler as the pad, and the combat buttons enable for the right reasons (Items
always, Multiple Strike for both spellbook names, group fights recognised).
Say `guide` for the six-chapter spoken guide (directions, inventory, chests and
doors, board games, combat, menus) and `check controls` for a truthful self check.
Details: [`reports/gesture-button-repair-v765.md`](reports/gesture-button-repair-v765.md).

## v8.06.0 Notices with the game closed, and one spoken language

**Notices.** Settings → **Check notices** walks the way a notice travels — the
phone's permission, Google's address for this phone, the account keeping it, the
sender posting it — and names the step that is missing, in English, Telugu and
Hindi. The test button no longer promises "close the game and it will still
arrive" unless the sender really took the notice. The three server-side steps,
and what each missing one looks like, are in
[`ANDROID_RELEASE.md`](ANDROID_RELEASE.md#6b-notices-when-the-game-is-closed-8060).

**One language.** With Telugu or Hindi chosen, every spoken line is in that
language: lines with an authored translation were already right; a line without
one is translated once and remembered; the opening story and the palace
announcements speak their words in the chosen language instead of playing the
English recording. The labels on the way in — Continue with Google, Close,
Cancel — are written in all three.

**The way out of sign-in.** The Google panel has a close button at its corner,
and Escape closes it. The player lands back on the title with the Google button
in focus, never in a dead end.

## v8.20.0 Christmas morning, on the day itself

The twenty-fifth used to play exactly like the twenty-fourth: same crier, same doors, same nothing-new. The day now has one thing of its own — `christmas-morning-v820.js`.

**The Day Keeper.** Say `christmas morning` at the Grand Christmas Tree on December 25 (India time) and Santa's Day Keeper hands over one small parcel a year: **25 gold**, a hot winter stew, and a **Christmas Day Keepsake** — a brass bell from the tree, worth nothing in a fight, which is the point. It asks for no doors at all. Santa's great present still asks for all twenty-five, and this parcel never pretends otherwise.

**The road, honestly counted.** The same keeper says how many of the twenty-five doors are finished, how many are left, and that the city closes after tonight. A door whose date has passed stays open until the city closes, so the whole road can still be walked on the last day. The Advent status line and Santa's refusal were both corrected: they used to say *only* one door could open, which stopped being true the day the doors started staying open.

**Once, and in the player's language.** A parcel is handed out once per hero per year; the greeting when a hero first steps into the fair on the twenty-fifth is said once too, never on a re-entry. Every line is written in English, Telugu and Hindi, and read aloud in whichever language the game is being played in. No overlay, no control, no extra announcement — a command, and one line.

## v8.19.0 The characters' own voices, and free

The NPC replies are spoken by `/api/tts`, which until now needed a paid key. **Coqui TTS** — the one sometimes spelled "cookie TTS" — is open source (MPL-2.0) and runs on a machine of ours, so a character can have a voice of their own without paying per sentence. Its AI4Bharat Indic models speak Telugu and Hindi; XTTS can speak in a voice copied from a short sample.

**The provider.** `api/tts.js` asks Coqui **first** — it is the free one — through the server's own shape, `GET /api/tts?text=…&speaker_id=…&language_id=…`. `COQUI_TTS_URL` turns it on, `COQUI_TTS_KEY` guards it if it sits behind a key, `COQUI_VOICE_MAP` gives each character a speaker, `COQUI_LANGUAGE_MAP` gives each language its model. The key never leaves the environment and never appears in an answer. A Coqui server that is down falls through to Gemini, Google or ElevenLabs; nothing configured still answers `tts-not-configured`, so the phone's own voice reads the line exactly as before.

**The language travels with the words.** `npc-voices.js` now sends `language` with every reply, taken from the language the game is played in, and the endpoint's memory of what it has already spoken is keyed by voice *and* language — so the same sentence in Telugu and in Hindi is never one recording.

Run it once on any machine:

```
pip install "coqui-tts"
coqui-tts-server --model_name tts_models/te/ai4bharat/indic-tts-coqui-telugu-female
COQUI_TTS_URL=http://your-machine:5002
```

The steps, the caveats (the server must be awake; XTTS cloning is non-commercial) are in `ANDROID_RELEASE.md` §6d.

## v8.18.0 The voice that was never installed

"The Telugu voice does not speak, only the English one does." 8.16.0 stopped the game from choosing an English voice for Telugu words. This is the half that lived in the phone.

**A language is not a voice.** Android keeps the voice for each language in its own speech engine, downloaded per language. A phone that has never downloaded Telugu cannot say Telugu — and `SpeechPlugin` answered that by quietly setting the phone's own language, which is English, and reading the Telugu sentence with it. That is precisely the sound the owner heard.

**What the app does now.** `Speech.languageStatus({language})` asks the engine about the chosen language and answers `available`, `missing-data` or `not-supported`, with the number of voices for it and the engine's name. `Speech.installVoice({language})` opens the phone's own installer (`ACTION_INSTALL_TTS_DATA`, then the voice settings, then the settings app — whichever this phone has). `voice-install-v818.js` puts one paragraph and one button inside the settings card the game already had: when the voice is there it says so and hides the button; when it is missing it says so **in Telugu** and offers *తెలుగు వాయిస్ ఇన్‌స్టాల్ చేయి*. Coming back from the installer re-checks the phone, and only when the voice is really there does it read one sample — Telugu words in a Telugu voice.

**No more reading one language in another.** The narrator now speaks with `strictLanguage`, so a phone without the voice returns `{spoken: false, missingVoice: true}` instead of switching to English. `native-tts-v782.js` records the gap, fires `bsu-voice-missing`, and lets the queue move on. Silence with a reason beats English over Telugu.

The card never speaks by itself, never writes the story log, adds no overlay, takes no focus, and is absent for English and in a browser.

## v8.17.0 The table that was never made

The half of "notices only arrive while the game is open" that 8.16.0 did not reach.

**A hole with a feature behind it.** `server/sql/bsu_008_push_devices.sql` reads and writes `bsu_social.push_devices` in every function it defines, and no file in the repository ever created that table. On a database built from these files the migration stopped at its first statement — *relation "bsu_social.push_devices" does not exist* — so `rpc_register_push` was never installed. The game asked the account to remember the phone's address on every opening; the account answered *function register_push is not available*; the address stayed on the phone; and the sender — which exists, and composes a notice for each kind of waiting thing — had nothing to send to. Notices about another player could therefore never arrive with the game closed, while everything the page drew itself arrived normally.

**The table, and the proof.** `bsu_008` now creates it: private schema, row level security on, no policies at all, every browser-facing privilege revoked, one row per address, at most eight phones per account. `bsu_009_push_selftest.sql` installs `bsu_social.push_selftest()`, which plays the whole way round with made-up players — an address kept, kept twice as one row, refused when it is not an address, proved from Settings, read by the sender, taken from an older account by a newer one, capped at eight, forgotten on request, and unreadable by a browser — and rolls everything back. Fifteen checks, one statement:

```
select bsu_social.push_selftest();
```

`tests/push-closed-app-v817.test.mjs` runs the same migrations in an in-process PostgreSQL on an empty database, so the hole cannot come back quietly: the first test is simply "every file the release notes tell the owner to run applies".

## v8.16.0 The reminder that arrives, in the language he reads

Four things the owner reported after installing 8.15.0.

**The reminder, with the game closed.** The daily reminder was armed with `setInexactRepeating` — an alarm Android is free to defer for hours, and on a settled phone for days. That is a reminder that never comes, which is exactly what he waited two days for. `Reminders.armDaily` now arms one alarm at a time with `AlarmManager.setAlarmClock` — the kind Android exempts from Doze because the player can see it in the clock — falling back to `setExactAndAllowWhileIdle` and only then to the repeating form, and `ReminderReceiver` arms tomorrow's alarm the moment it draws today's. Whatever is lost is not lost twice: `Reminders.catchUp` draws the day's sentence when the game is opened if the hour has passed and nothing was shown, `Reminders.today()`/`lastShown` keeps it to one a day, and the boot receiver still re-arms after a restart. The sentence itself is drawn from the phone's own strings in the chosen language — Telugu, Hindi or English — so a Telugu player is not woken in English.

**A Telugu sentence read by a Telugu voice.** `Game.emitGameEvent` and `AudioManager.enqueueAudioEvent` both defaulted a missing language to `en-US`, so almost every line was handed to the English engine; and `speakQueuedItem` finished its voice search with `voices[0]`, the phone's first voice, which is nearly always English — a Telugu utterance read by an English voice, or by nothing at all. `AudioManager.speechLanguage` now decides once, from the script the words are written in and then from the chosen language, the queue keeps that decision, and the voice search ends at `null` so the engine chooses for the language instead of the game quietly changing it.

**Nothing is said during a fight.** `Game.levelUp` no longer announces inside combat: it records `state.pendingLevelUp` and returns. The battle settlement speaks what the battle gave — `battle.won`, `battle.reward` and `battle.level` in English, Telugu and Hindi — after it is over, and clears the record. `battle-quiet-v816.js` says a level for a battle settled the older way, two seconds after the settlement has finished, once.

**Three seconds.** The same sentence said again inside three seconds is the same news twice, and is dropped; `dropStale` already drops a line that a newer one has overtaken. Both windows are three seconds, and neither drops a line that carries a sound of its own.

## v8.15.0 The last of the list

Two things were still outstanding: the English left in the interface of a Telugu game, and Saturday.

**The interface in the chosen language.** `ui-language-v815.js` translates the furniture a player touches — the title screen's doors, the choice of interface, a fight's buttons, the command box, the headings of the inventory, the map, the quests and the settings card — into Telugu and Hindi, and restores the exact English when English is chosen. It never touches the story log (which has its own narration), never speaks, keeps every emoji and every command intact, and leaves a label alone once the game has rewritten it itself.

**Saturday.** `saturday-special-v815.js` makes Saturday a day that can be missed. In the market square of Kaliwasch the fishwife holds back a parcel — two loaves, really in the bag — and the potter has an errand worth twenty five gold and forty experience. Each belongs to that one Saturday. On any other day the fair says how many days away it is and hands over nothing. The fair has its own buttons on the game screen, shown only on the day, so a player using the gesture interface reaches it like any other control.

## v8.14.0 The world behind the words

The story log sat on a flat card with a strip of ASCII above it. This version paints the place itself, and gives the quiet parts of the game a sound.

`living-scene-v814.js` builds a stage behind the story: a sky, far shapes and near shapes for each kind of region — city, forest, cave, water, temple, snow, sand, fire, wild — with a weather layer that moves (snow, leaves, rain, dust, embers, fireflies in a night wood, motes in a temple) and a vignette that answers what just happened: red for a blow taken, gold for coin, pale blue for a level, warm white for a finished errand. It is `aria-hidden`, it holds no focus, it writes nothing into the log, it is not built at all when the interface mode is blind, and under reduced motion it is a still painting.

`soundscape-v814.js` gives the title screen its theme on the first real touch — a pointer, a finger or a key, never a script — and puts a quiet wind under the music in the open air, with a lower draught in caves and tunnels. The wind stops indoors, in a fight, in a car, when sound effects are off, and when the page is hidden. No new recording is invented: the air is the shipped wind recording, pitched down and looped.

Both have their own switch in Settings, and both choices are remembered.

## v8.13.0 Walking speaks

The owner walked south and heard "Going South" and nothing else. Three faults were behind it, and all three are fixed.

1. `Game.emitGameEvent` set `_audioNarrationHandled` before writing to the log. That flag tells the log reader "this line has already been spoken", so with a reader installed the reader skipped the line and the event played only the footstep. Walking had a sound and no words.
2. The gesture reader dropped every `location` line while a walk was in progress, so the arrival was never spoken at all.
3. `move()` required `!UI.walking` before reading the exits, whatever the Settings switch said; and a revisit with the switch off reduced the sentence to a bare English place name.

Walking now says one sentence: where he went and, when the switch in Settings is on, every direction he can walk from there. The room description follows as a line of its own instead of being cut into the middle of the sentence.

`movement-voice-v813.js` gives the places their own Telugu and Hindi names — the eighteen places a new hero walks first, all thirty city streets of each of the four cities, and the cities themselves — so a Telugu sentence is not half English. A name nobody has written down keeps its own words, and a name that ends in a plain kind word ("Whisper Path") still says that word. One button in Settings speaks a movement sentence so the narrator can be heard without walking anywhere.

`regions-v4.js` no longer writes descriptions that begin "District 7 of 30"; the world cleaner used to strip that phrase and leave "in the capital." as a sentence. No place describes itself as a fragment now, and a renamed street no longer describes a different street.

## v8.12.0 The gift that must be found

**The owner's brief:** a harder but fair gift quest — search for the source, fetch
it, return it, hand it over — and the game must never reveal where the thing is.
Not in the quest text, not in the journal, not in a hint, not in the reward line.

**How it is built.** Narsi the gift-maker works in the market of Kaliwasch and has
one order that cannot be bought: a single green sprig from a fir that grows where
the water goes quiet. He will not say where. Three people walk the roads and each
holds one part of the answer:

| Where | Who | What the part says |
| --- | --- | --- |
| Kaliwasch market | a fishwife | cold water with the sky lying on it; follow the carols |
| Grand Temple | the priest | the city that never lets Christmas end, ribbons knotted on the safe holes |
| West Forest | a woodcutter | fir, not oak; it will not break by hand — carry a blade |

Each part is said once, in its own place, and none of the three names the pond.
Until all three are held the hero "would not know this tree from any other", which
is the fair lock on the fetch: the fir cannot be cut early, and no message ever
explains where to go. The sprig is cut with a blade, carried as a `quest` item
(so a temple revival cannot take it), handed over in the market, and the lanterns
are lit on time. The journal reads how the search *stands* — `1 of 3` — never
where it ends: a step may now carry its own sentence (`obj.line`), which the
journal prefers over naming a target.

Reward: the epilogue, the quest-complete note, 400 experience and 250 rupees.

## v8.11.0 The language question, and what death means

**Asked once, before the game.** The language lived in Settings, so a Telugu
player met an English game and had to go looking. It is now the first thing a new
player sees: one question, three answers, each written in its own script —
తెలుగు, English, हिन्दी — and each read aloud in that language, so a player who
does not read English still knows which button is theirs. The answer is stored
with the answer itself (`black_sword_language_asked`), so the question is never
asked twice, not after an update and not after signing in. A player who has
already chosen a language has already answered; the question is recorded as
answered rather than shown again.

**The Arko rule of death.** Until now every hero was carried to the Grand Temple
and revived at the cost of a quarter of the carried items, so death had no
weight. The owner's rule now:

| Hero | Death |
| --- | --- |
| **Arko** (`mode: archo`) | The spirit is called to the Grand Temple; `pray revive` at Auralis returns the body. Death is survived at the temple. |
| Standard, Hardcore | Death is final. The hero is gone for good, the roster keeps them as **Fallen**, and the name is **unclaimed** on the server, so a new adventure may carry it. |

A fallen hero cannot be revived, played, or walked to the temple, in any of the
ways the game offers — each refusal says why in one sentence. The old mode label
that called Arko "Permanent Hero" is gone; the mode list now says what each mode
means.

**The hall stops accusing itself.** `offlineReason()` used to be written from a
missing address alone, so a hall that could reach its games room still told the
player the online games were not connected. It now asks the engine
(`BSUServer.canCall()`) first, the offline line offers a one-press **Check online
games** that runs the online doctor and speaks the verdict, and the decision
buttons — Accept, Decline — are drawn from the dictionary, so a Telugu player no
longer reads English where they must decide.

## v8.10.0 One battle, one voice, one line per action

**What the recording showed.** The owner filmed a fight. The encounter was
announced twice. The game told him his initiative was high, which he never asked
for. Every companion's experience was read out the moment a monster fell. The
fight ran in English while Telugu was chosen, and the one Telugu line — the
monster's blow — was said twice. Lines from three minutes ago were still being
read. And in the Sound Studio, selecting an effect made the game say "playing"
while nothing played.

**Why it said everything twice.** Two independent readers existed.
`Game.emitGameEvent` put the sentence in the log — where the narrator reads it,
translated, in the chosen language — and then asked the audio queue to read the
same sentence again, with the queue's default `language: 'en-US'`. That single
line was the English second voice. Now the event writer only queues the *sound
effects*; the words are read once, by the narrator, in the language chosen in
Settings.

**Why the lines were minutes late.** Translation happened on a serial chain: ten
lines in a fight waited seven seconds for their turn, and each arrived at the
queue with a fresh timestamp, so the three-second rule never saw them as old.
The moment the game spoke now travels with the line (`enqueuedAt`), the chain
drops a stale line *before* translating it, and the queue compares against that
moment too. Critical lines are never dropped.

**The order of a round.** The hero's attack, the monster's health folded into the
hit that took it, the companion's action, then the monster's blow. A companion
strike is `Sister Meera strikes Goblin for 7 damage.` — the flourishes ("slips
behind", "looses an arrow", "draws a spark out of the air") are gone. A miss says
`miss`. A failed spell says the companion's name, the spell's name and that it
failed. The hero's own remaining health is no longer announced after every blow.

**Experience belongs to the battle.** What a monster is worth is counted as it
falls, and paid once, as a total, when no monster is left standing (or when the
hero runs). Not after each monster, not once per companion.

**Sounds he published.** His recording is now the first choice for its cue, with
the built-in recordings kept behind it, so a file the phone cannot read no longer
means silence. The studio asks the engine whether a sound was actually heard
before it says "playing", names the reason when it was not, and retries the
published list on the spot if that list is what failed. A file chosen for upload
starts playing as soon as it is chosen.

**Off the home screen.** The floating "Start spoken gesture controls" button is
gone from the home screen; it lives in Settings, beside the gesture reference and
the narrator settings, where a player looks for it.

## v8.09.1 The double tap on a button opens nothing

**The owner's correction, and the real cause.** He tapped a button twice and the
text narration panel opened by itself. 7.99.0 had tried to stop this and could
not: it read `event.detail`, the browser's own double-click counter, and a phone
tap does not always set that counter — so on the phone the second press looked
exactly like a first one and the button ran twice. `no-double-press-v810.js`
counts time instead: two presses on the same control inside half a second are
one gesture, and if the first press opened a panel, the gesture is undone — the
panel closes and the second press never reaches the control. Two quick presses on
a button that opens nothing are left alone, because Attack twice really is two
attacks. On the world, away from controls and panels, the same timing asks for
the words card.

**Wired, this time.** `name-choices-v809.js` was written for 8.09.0 but never
added to the page, so the three names existed in the build and not in the game.
It is in `index.html` now, with `no-double-press-v810.js`, and both are in the
precache list.

## v8.09.0 The double tap opens the words, and a new adventure offers three names

**A double tap on the world opens the words.** The owner asked for this twice: a
double tap must open the dictionary and the settings, not the text-narration
panel. `words-panel-v809.js` builds a small card — fifteen command words with a
plain meaning each, in English, Telugu or Hindi — with the voice switch and one
tap into the full settings. Three doors reach it: a double press on anything that
is not a control, the dim dot in the bottom corner, and saying `words`. In the
gesture interface nothing binds at all: a double tap there is still the gesture
layer's own word for "choose", and the card never opens on the start screen.

**A new adventure offers three names.** The character screen used to suggest one
name and a button that replaced it. `Game.suggestHeroName()` now holds the one
list of names (race on the front, class on the back), `suggestHeroNames(3)`
returns three different ones, and `name-choices-v809.js` draws them as chips
under the field. Picking a chip writes the name as if it had been typed — the
game's own availability check runs exactly as before — and "New names" asks for
another three.

## v8.08.1 The timer stays out of a test, and a failed run keeps its log

Two lines of housekeeping on top of 8.08.0. The start-up timer that puts a
returning hero back in his room now runs only on a real page — an automated DOM
is not a player, and a timer firing a second and a half later has no business
landing in the middle of a test. The Pages and Release workflows keep the test
log as an artifact when the suite fails, because the name of the failing test is
the only thing anybody needs and the job log cannot always be downloaded.

## v8.08.0 The game speaks now, and the start screen stops asking

**What waited, goes.** The speech queue kept twelve lines and read them one after
another, so a fast round of decorating the tree — the bell, the dog, a ribbon —
could leave the last line a minute behind the game, and the phone read out what
had already happened. Every queued line now carries the moment it was offered,
and anything older than three seconds is dropped before the next line is read.
A critical line (a fall, a death, a notice) is never dropped, and the newest line
is always said: one sentence about the moment beats a backlog.

**The numbers that are news.** After every blow the fight read out the hero's
health and magic — full bars included — and the monster's health, the one number
that had changed, was buried in it. A full pool is no longer said; a pool that is
down is; the monster's health is always said while the fight is on. A companion's
strike now names the monster it hit (`Arun strikes Goblin for 7 damage!`), so a
round with two monsters up no longer leaves the player guessing whose health
moved.

**Continue with Google opens Google.** One tap on the title, and the account list
is on the screen: on the phone — the installed app, Android's account sheet, a
redirect — the sign-in starts inside that same tap, with the panel waiting behind
it. A plain browser keeps the panel because a popup needs its own tap, and the
panel is also where the second door lives: **Login with Player ID**, the ID and
PIN card the player already has on paper, one tap from the title.

**Opening the game puts you back in the game.** A hero who is already in a room
belongs in that room, not behind a menu offering to continue a story that was
never stopped. `resume-on-open-v808.js` asks `Game.autoResumeIfActive()` once,
after the page settles, and only while the title is still the screen and no panel
is covering it. It never speaks a room twice and never interrupts a panel.

## v8.07.0 Board games with a friend, and the log in your language

**The games room is switched on.** Ludo, Snakes & Ladders, Carrom and Blackjack
could only ever be played against the computer, because `gameServerUrl` was an
empty string: every call answered `offline`, no invitation could be sent, and the
hall fell back to "not available in this version" for six different causes. The
address of the games room is now configured, and Settings → **Check online games**
asks the online home, the Google sign-in, the games room, and a real hello in
this hero's name — naming the part that is missing in English, Telugu and Hindi.
Cloud saves fall back to the online home if the games room will not take them.
The steps to deploy it are in
[`ANDROID_RELEASE.md`](ANDROID_RELEASE.md#6d-games-with-other-players-8070).

**The log follows the chosen language.** 8.06.0 taught the voice to speak Telugu
and Hindi; the log was still written in English, and the phone reads the log
aloud as it stands — which is why decorating a tree or playing a board game still
sounded English. Every line the game writes is now translated before it is
written, once, several lines side by side, with seven tenths of a second to
answer before the English line goes out instead.

