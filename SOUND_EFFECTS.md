# Sound effects: what to search for, and how to publish it

Every effect in this game is a **real recording** with a licence in
[`AUDIO_CREDITS.md`](AUDIO_CREDITS.md). Nothing is generated, and a new sound
only reaches players after the owner publishes it in the **Sound Studio**
(Settings → *Open the Sound Studio*, or say `studio`).

This page is the shopping list: the exact cue names to publish, what each one
should sound like, and the words to put into a free sound library's search box.

The studio's list holds **every** sound in the game — combat, travel, shops,
the minigames, fishing, the kitchen, the garden, presents, Christmas City, the
music — grouped under a heading that says what the sound is *for*, with a search
box above it. Type `water` and you will be shown `farm-water`, the watering can
and anything else that mentions water. Nothing is menu-only: every row in the
list is a cue the game actually plays.

---

## 1. Where to search (free, no copyright problems)

Use these libraries and keep the **licence filter on CC0** (or CC BY, which only
asks for a credit line):

| Library | Address | Why |
| --- | --- | --- |
| Freesound | `freesound.org` | The largest CC0 library. Set *License → Creative Commons 0* in the filter bar. |
| Pixabay Sound Effects | `pixabay.com/sound-effects` | CC0-style licence, no credit needed, safe for a shipped game. |
| Mixkit (free SFX) | `mixkit.co/free-sound-effects` | Free for commercial use, no attribution. |
| OpenGameArt | `opengameart.org` | Game-ready packs; check each pack's licence line (CC0 / CC BY 3.0 / CC BY-SA). |
| Kenney audio packs | `kenney.nl/assets?q=audio` | All CC0, small, clean, made for games. |
| Sonniss GDC bundles | `sonniss.com/gameaudiogdc` | Royalty-free packs, hundreds of gigabytes, searchable by folder name. |
| Archive.org | `archive.org` | Old public-domain recordings: bells, choirs, cathedral organs. |

**Never use:** a YouTube/song rip, a "free download" site that hides a licence
behind a subscription, or a pack whose licence forbids redistribution — the game
is downloaded to every player's device, which *is* redistribution.

Save the licence page URL for each file you keep: it goes into
`assets/audio/audio-manifest.json` and `AUDIO_CREDITS.md` alongside the file.

---

## 2. The opening story (six lines, played when a hero is made)

Music already plays under the whole sequence (`MusicSystem` track `intro`,
*"Adventure Intro Title"*). Each line rings one recorded effect. The cue name on
the right is the one to type into the studio's **Sound name** box, with
**What is this recording? = A sound effect**:

| Line | Words | Cue to publish | What it should sound like | Search terms |
| --- | --- | --- | --- | --- |
| 1 | "Welcome to Black Sword." | `magic` | a soft arcane swell, one second of air | `magic sparkle`, `arcane shimmer`, `harp glissando`, `mystical chime` |
| 2 | "This world is in danger…" | `blessing` | a warm choral bloom, sacred, no words | `choir swell`, `church choir aah`, `angelic choir short`, `cathedral choir` |
| 3 | "You were born in Market Square…" | `explore` | a market morning: distant voices, cart wheels, birds | `medieval market ambience`, `village crowd distant`, `town square morning` |
| 4 | "First, guidance. Say palace…" | `check` | one clean bell, an answer to a question | `single bell chime`, `temple bell`, `notification chime temple` |
| 5 | "Ser Aldric… rides with you." | `levelup` | a short rising flourish, a companion joining | `achievement flourish`, `level up orchestral short`, `fanfare short` |
| 6 | "Take your first step." | `step-leaves` | boots on a gravel road, three steps | `footsteps gravel`, `boots on stone path`, `walking dirt road` |

### Giving one line its own effect

Publishing `blessing` replaces the blessing **everywhere** — the temple, the
story, battle prayers. To change only the story's second line, publish the cue
named after the line with `-sfx` on the end, *still as a sound effect*:

```
intro-02-sfx   ← only the story's second line
intro-06-sfx   ← only "Take your first step."
```

The studio lists the story lines under **Owner tools → Story clips**; a
recording published as **A story line** (kind `story`) replaces that line's
spoken voice instead, not its effect.

---

## 3. Christmas music, thirteen tracks (7.79.0)

The season's music is its own rotation, listed in the studio under **Christmas
music (real recordings)**. Each row starts on a recording the game already owns
so the city is never silent; publish a real instrumental onto a row and every
player hears it from their next start-up. The list is played at random, and the
same track is never played twice in a row.

| Cue | What it is | Search terms |
| --- | --- | --- |
| `christmas-music-1` | bells in front of warm strings, brisk | `christmas instrumental sleigh bells strings` |
| `christmas-music-2` | slow, quiet, one line of strings | `silent night instrumental strings` |
| `christmas-music-3` | a harp picking a carol by the fire | `christmas harp instrumental` |
| `christmas-music-4` | brass quartet in a cold square | `christmas brass quartet instrumental` |
| `christmas-music-5` | piano and low strings, walking pace | `christmas piano instrumental` |
| `christmas-music-6` | three-four time, celesta and strings | `christmas waltz instrumental` |
| `christmas-music-7` | church bells over a quiet orchestra | `christmas bells orchestra instrumental` |
| `christmas-music-8` | pizzicato strings and woodwind, baking | `christmas pizzicato instrumental` |
| `christmas-music-9` | sustained strings and a lonely flute | `winter instrumental flute strings` |
| `christmas-music-10` | a small choir humming, no words | `christmas choir humming instrumental` |
| `christmas-music-11` | a slow march, low brass and bells | `christmas procession instrumental` |
| `christmas-music-12` | music box and soft strings | `christmas music box instrumental` |
| `christmas-music-13` | full strings, warm and final | `new year instrumental strings` |

## 4. World actions (7.79.0)

The moments that used to be silent. They are in the studio under **World
actions**, one row each.

| Cue | When it plays | Search terms |
| --- | --- | --- |
| `stairs-up` | a step up a stairwell, on arrival | `stone stairs footsteps up` |
| `stairs-down` | a step down, on arrival | `wooden stairs footsteps down` |
| `chest-open` | a chest lid lifting | `chest lid open creak` |
| `chest-locked` | a locked chest that will not open | `locked chest rattle` |
| `door-locked` | a door tried with no key | `locked door handle` |
| `equip-item` | armour or a weapon put on | `put on armour, equip sword` |
| `unequip-item` | taken off again | `take off armour, strap release` |
| `quest-complete` | a quest closing (the level-up fanfare is no longer used here) | `quest complete chime` |
| `inn-rest` | a paid night at the inn, HP and MP restored | `inn rest, tavern bed` |

## 5. The bag: picking things up and putting them down (7.78.0)

The bag has its own section in the studio, **Picking up and putting down**, with
eight rows. The cue is chosen from the material of the item that actually moved,
so taking a loaf, a mace, a scroll, a purse of coins and a rune message each
sound like themselves, and the same is true of the three drops — soft, clink and
heavy.

| Cue | When it plays | Search terms |
| --- | --- | --- |
| `pickup-item-1` | something soft is picked up: cloth, bread, herbs | `pick up cloth`, `soft rustle item`, `pouch lift` |
| `pickup-item-2` | something metal or heavy is picked up: a blade, keys, a buckle | `metal item pickup`, `sword lift`, `keys lift jingle` |
| `pickup-item-3` | paper or a book is picked up | `paper pickup`, `scroll lift`, `page turn small` |
| `pickup-coin` | a few coins are scooped together and dropped into a purse | `coins pickup`, `money scoop`, `purse jingle` |
| `pickup-quest` | a quest item is found — this one mattered | `quest item found`, `objective pickup`, `bright chime short` |
| `drop-soft` | a cloth bundle or a loaf set on the ground, no bounce | `cloth drop`, `bag set down soft` |
| `drop-clink` | keys, coins, a flask or a dagger meeting stone with a ring | `metal drop clink`, `coins set down`, `bottle on stone` |
| `drop-heavy` | a chest, a shield or an iron mace hitting the ground with weight | `heavy drop thud`, `shield drop`, `sack on ground` |

`drop <item>` and `throw <item>` put one item into the ground loot of the place
the hero is standing, `loot` shows what is lying there, `take loot <item>` and
`take all loot` pick it back up.

---

## 6. Fishing, the kitchen, the garden, presents, the season, doors

These are the sounds added in 7.77.0. Every one of them already plays in the
game on a borrowed recording, so nothing is silent while you shop for the real
thing — but each one is its own cue in the studio, with its own row in the
**Sound Studio** list under the heading named below. Publishing any of them
replaces it for every player at their next start-up.

### Fishing — *"One cast, one bite, one fish — four moments and the one that got away."*

| Cue | When it plays | Search terms |
| --- | --- | --- |
| `fish-cast` | the rod comes forward and the line goes out, before anything else happens | `fishing rod cast`, `fishing line whoosh`, `reel spin out` |
| `fish-bite` | the float goes under and the line tightens | `water plop`, `bobber splash`, `fish bite` |
| `fish-reel` | the fight: a ratchet reel winding, quick and even | `fishing reel ratchet`, `reel winding` (a clicky one, not a motor) |
| `fish-catch` | a fish landed: a wet slap on wood | `fish flop`, `fish landed boat` |
| `fish-escape` | the line goes slack and the water closes over it | `small splash`, `line snap soft` |

### The kitchen — *"Knife, pan, pot and plate: a dish being made."*

| Cue | When it plays | Search terms |
| --- | --- | --- |
| `cook-chop` | the basket is accepted and the knife goes down | `knife chop vegetables`, `cutting board` |
| `cook-pot` | the pot goes on with everything in it | `pot bubbling`, `stew simmer`, `stirring` |
| `cook-sizzle` | the moment the pan takes the heat | `pan sizzle`, `frying short` |
| `cook-plate` | the dish comes off the heat and into the bag | `plate set down`, `bowl ceramic` |
| `cook-burn` | a dish that catches — the basket is lost | `food burning`, `smoke puff`, `pan flare` |

### Farming and the garden — *"Spade, seed, water, harvest — the soil answering back."*

| Cue | When it plays | Search terms |
| --- | --- | --- |
| `farm-dig` | a bed is turned over | `spade digging`, `shovel soil` |
| `farm-plant` | the seed is pressed in and the soil closed | `seed planting`, `soil pat` |
| `farm-water` | the watering can | `watering can pour`, `water leaves` |
| `farm-harvest` | a crop is pulled | `pulling carrot`, `harvest rustle` |
| `farm-ripe` | something in the beds is ready to pick | `soft chime`, `ready bell` |

### Presents and counters

| Cue | When it plays | Search terms |
| --- | --- | --- |
| `present-open` | the paper comes off a present | `gift wrap tear`, `paper unwrap` |
| `present-seal` | a present bought and tied for someone else | `ribbon pull`, `paper fold`, `wax seal stamp` |
| `shop-buy` | anything bought over a counter | `coins clink`, `purse coins small` |
| `shop-refuse` | a purchase turned down — not enough rupees, not enough of the basket | `denied buzz soft`, `wooden knock small` |

### Christmas City — *"The season: singing, bells and boots in snow."*

| Cue | When it plays | Search terms |
| --- | --- | --- |
| `carol-raise` | a carol starts at the Carolers' Arch | `choir aah short`, `voices reverb hall` |
| `bell-chapel` | the Candle Chapel bell, pulled once | `church bell deep`, `cathedral bell single` |
| `snow-crunch` | walking into Christmas City in the snow | `walking snow crunch`, `footsteps snow` |

### Doors — *"The world opening, and the sound of a key turning."*

| Cue | When it plays | Search terms |
| --- | --- | --- |
| `door-unlock` | a house door that was shut opens — the key turns, the bolt draws back | `key in lock turn`, `deadbolt`, `latch`

A door that refuses to open makes no unlocking sound at all; it stays quiet.

---

## 7. Other moments worth a real recording

| Cue | When it plays | Search terms |
| --- | --- | --- |
| `ladder-up` | a decoration hung on the Grand Christmas Tree | `sleigh bell single`, `hand bell ring`, `christmas bell` |
| `game-win` | the tree finished, a board game won | `victory sting orchestra`, `win fanfare short` |
| `door` | a door opens in the world | `wooden door creak open`, `heavy door latch` |
| `coin` | money paid or found | `coins clink`, `coin drop single` |
| `levelup` | a new level | `level up chime`, `achievement bell` |
| `blessing` | a temple blessing, the story's second line | `choir aah short`, `blessing bell choir` |
| `heal` | a potion or a healing spell | `healing shimmer`, `soft magic heal` |
| `attack`, `attack-heavy`, `attack-fast` | sword, hammer, dagger swings | `sword whoosh`, `heavy weapon swing`, `dagger slash` |
| `monster-hit`, `body-fall` | a blow lands, a creature drops | `flesh impact wet`, `body fall thud` |
| `treasure` | a chest or a reward is opened | `chest open creak`, `treasure sparkle` |

---

## 8. Making a file the studio will accept

- **Format:** wav, mp3, ogg, m4a, aac or flac. Mono is plenty for effects.
- **Size:** 3 MB or smaller (about 30 s of mp3 at 128 kbps).
- **Trim** the silence at both ends — a half-second of nothing makes a bell feel late.
- **Normalise** to about −16 LUFS so one effect is never far louder than another.
- **Name** the file after the cue: `blessing.mp3`, `intro-02-sfx.mp3`.
- The studio checks the file's real header, so a renamed `.txt` is refused.

## 9. Publishing, and what to do when it refuses

1. Settings → **Open the Sound Studio** (or say `studio`).
2. Choose the sound, or type its cue name; choose what kind of recording it is.
3. Pick the file, listen back, then **Publish this recording**.
4. Press **Check publishing** if anything is unclear. It answers in plain words:
   - *"the studio gateway is not answering at this address…"* — the `bsu-audio`
     function has not been deployed to the server yet.
   - *"this account is not on the owner list yet… This account is `<id>`. Add that
     id to the studio owner list…"* — run this once in the project's SQL editor:

     ```sql
     insert into public.audio_admins (user_id) values ('<the id the studio printed>')
     on conflict (user_id) do nothing;
     ```
   - *"the studio is reachable and publishing is open"* — publish away.
5. Every player hears the new recording from their next start-up; nothing has to
   be rebuilt.
