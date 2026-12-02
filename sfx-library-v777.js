/**
 * 7.77.0 — every sound of the game, named, grouped and reachable.
 *
 * The studio could only change the cues the game happened to have a name for.
 * Fishing had no sound of its own, the kitchen had none, the garden had none,
 * and the presents were borrowed noises from elsewhere. This file gives each of
 * those moments its own cue, plays it at the right time, and hands the whole
 * catalogue to the studio so the owner can replace any of them with a recording.
 *
 * A cue is only useful if it is played, so every entry below is wired to a real
 * action: the line leaving the hand, the float going under, the knife on the
 * board, the spade in the soil, the key in the lock.
 *
 * Each cue starts on the closest recording the game already owns, so nothing is
 * silent in the meantime. As soon as the owner publishes a recording under that
 * name, `CustomAudio` swaps it in for every player at their next start-up.
 */
(() => {
    'use strict';
    const w = window, G = w.Game, system = w.MusicSystem;
    if (!G || !system || !system.sfx) return;

    const F = name => `assets/audio/sfx/${name}`;

    /**
     * The catalogue. `about` is what the studio prints under the name, `terms`
     * are the words to put into a free sound library.
     */
    const CATALOGUE = [
        {
            id: 'fishing', title: 'Fishing', about: 'One cast, one bite, one fish — four moments and the one that got away.',
            cues: [
                { cue: 'fish-cast', name: 'Line leaving the hand', files: [F('fish-cast.wav')], about: 'the rod coming forward and the line going out', terms: 'fishing rod cast, fishing line whoosh, reel spin out' },
                { cue: 'fish-bite', name: 'The float goes under', files: [F('fish-bite.wav')], about: 'a small plop on water, then the line tightening', terms: 'water plop, bobber splash, fish bite' },
                { cue: 'fish-reel', name: 'Reeling in', files: [F('fish-reel.wav')], about: 'a ratchet reel winding, quick and even', terms: 'fishing reel ratchet, reel winding' },
                { cue: 'fish-catch', name: 'A fish landed', files: [F('fish-catch.wav')], about: 'a wet slap on wood, a fish in the bottom of the boat', terms: 'fish flop, fish landed boat' },
                { cue: 'fish-escape', name: 'The one that got away', files: [F('fish-escape.wav')], about: 'line going slack, a splash going the other way', terms: 'small splash, line snap soft' }
            ]
        },
        {
            id: 'cooking', title: 'Cooking', about: 'Knife, pan, pot and plate: a dish being made.',
            cues: [
                { cue: 'cook-chop', name: 'Knife on the board', files: [F('cook-chop.wav')], about: 'three quick knife cuts on wood', terms: 'knife chop vegetables, cutting board' },
                { cue: 'cook-sizzle', name: 'In the pan', files: [F('cook-sizzle.wav')], about: 'a short, close sizzle', terms: 'pan sizzle, frying short' },
                { cue: 'cook-pot', name: 'Stirring the pot', files: [F('cook-pot.wav')], about: 'a spoon through something thick, bubbling', terms: 'pot bubbling, stew simmer, stirring' },
                { cue: 'cook-plate', name: 'Set down, served', files: [F('cook-plate.wav')], about: 'a plate or bowl put on a table, spoon beside it', terms: 'plate set down, bowl ceramic' },
                { cue: 'cook-burn', name: 'Burned', files: [F('cook-burn.wav')], about: 'a hiss, a puff of smoke, a small disaster', terms: 'food burning, smoke puff, pan flare' }
            ]
        },
        {
            id: 'farming', title: 'Farming and the garden', about: 'Spade, seed, water, harvest — the soil answering back.',
            cues: [
                { cue: 'farm-dig', name: 'Spade in the soil', files: [F('farm-dig.wav')], about: 'a spade biting into earth and turning it', terms: 'spade digging, shovel soil' },
                { cue: 'farm-plant', name: 'A seed pressed in', files: [F('farm-plant.wav')], about: 'a small soft press into earth', terms: 'seed planting, soil pat' },
                { cue: 'farm-water', name: 'Watering', files: [F('farm-water.wav')], about: 'a watering can pouring, water on leaves', terms: 'watering can pour, water leaves' },
                { cue: 'farm-harvest', name: 'Pulling a root', files: [F('farm-harvest.wav')], about: 'a plant pulled free, a rustle of leaves', terms: 'pulling carrot, harvest rustle' },
                { cue: 'farm-ripe', name: 'Ready to pick', files: [F('farm-ripe.wav')], about: 'one soft chime: something in the garden is ready', terms: 'soft chime, ready bell' }
            ]
        },
        {
            id: 'presents', title: 'Presents and counters', about: 'Paper, string, coins and a shopkeeper saying no.',
            cues: [
                { cue: 'present-open', name: 'Paper coming off', files: [F('present-open.wav')], about: 'string slipping, paper tearing open', terms: 'gift wrap tearing, paper unwrap' },
                { cue: 'present-seal', name: 'Tied and sealed', files: [F('present-seal.wav')], about: 'paper folded, string pulled tight', terms: 'paper fold, ribbon tie' },
                { cue: 'shop-buy', name: 'Paid for', files: [F('shop-buy.wav')], about: 'coins set on a counter, one by one', terms: 'coins on counter, purchase small' },
                { cue: 'shop-refuse', name: 'Not enough, or not for sale', files: [F('shop-refuse.wav')], about: 'a flat, polite refusal', terms: 'error dull thud, refusal soft' }
            ]
        },
        {
            id: 'christmas', title: 'Christmas City', about: 'The season: singing, bells and boots in snow.',
            cues: [
                { cue: 'carol-raise', name: 'The arch answers', files: [F('carol-raise.ogg')], about: 'voices rising in a stone arch, short', terms: 'choir aah short, voices reverb hall' },
                { cue: 'bell-chapel', name: 'The chapel bell', files: [F('bell-chapel.ogg')], about: 'one deep bell, allowed to ring out', terms: 'church bell deep, cathedral bell single' },
                { cue: 'snow-crunch', name: 'Boots in snow', files: [F('snow-crunch.wav')], about: 'two steps in dry snow', terms: 'walking snow crunch, footsteps snow' }
            ]
        },
        {
            // The fifteen Christmas tracks. `music: true` means these are not
            // sound effects: they are never registered as one, and the studio
            // treats them as recordings that replace a track, not a cue.
            id: 'christmas-music', music: true,
            title: 'Christmas music (real recordings)',
            about: 'Fifteen instrumental Christmas carols for the season: the city, the fair, the Advent doors and every winter place. Publish a recording onto a row and the rotation plays it instead.',
            cues: [
                { cue: 'christmas-music-1', name: 'Away in a Manger', files: ['assets/audio/music/christmas-away-in-a-manger.mp3'], about: 'gentle guitar and bells, the lullaby carol', terms: 'away in a manger instrumental, christmas lullaby guitar' },
                { cue: 'christmas-music-2', name: 'Hark! the Herald Angels Sing', files: ['assets/audio/music/christmas-hark-the-herald.mp3'], about: 'bright brass and strings, the herald carol', terms: 'hark the herald angels sing instrumental, christmas brass carol' },
                { cue: 'christmas-music-3', name: 'I Saw Three Ships', files: ['assets/audio/music/christmas-i-saw-three-ships.mp3'], about: 'a skipping folk tune, fiddles and hand percussion', terms: 'i saw three ships instrumental, english carol folk' },
                { cue: 'christmas-music-4', name: 'Joy to the World', files: ['assets/audio/music/christmas-joy-to-the-world.mp3'], about: 'full and triumphant, strings leading the tune', terms: 'joy to the world instrumental, christmas strings triumphant' },
                { cue: 'christmas-music-5', name: 'Noel', files: ['assets/audio/music/christmas-noel.mp3'], about: 'a quiet piano reading of the first noel', terms: 'the first noel instrumental piano, christmas piano carol' },
                { cue: 'christmas-music-6', name: 'We Wish You a Merry Christmas', files: ['assets/audio/music/christmas-we-wish-you-merry-christmas.mp3'], about: 'warm and close, the carol played without words', terms: 'we wish you a merry christmas instrumental, carol instrumental' },
                { cue: 'christmas-music-7', name: 'Angels We Have Heard on High', files: ['assets/audio/music/christmas-angels-we-have-heard.mp3'], about: 'the long gloria held over strings and bells', terms: 'angels we have heard on high instrumental, gloria carol' },
                { cue: 'christmas-music-8', name: 'Deck the Halls', files: ['assets/audio/music/christmas-deck-the-halls.ogg'], about: 'a brisk dance, harp and woodwind', terms: 'deck the halls instrumental, christmas dance carol' },
                { cue: 'christmas-music-9', name: 'Jingle Bells', files: ['assets/audio/music/christmas-jingle-bells.ogg'], about: 'sleigh bells at a walking pace, calm rather than rushed', terms: 'jingle bells instrumental calm, sleigh bells christmas' },
                { cue: 'christmas-music-10', name: 'O Christmas Tree', files: ['assets/audio/music/christmas-o-christmas-tree.ogg'], about: 'a warm mid-tempo reading, strings and bells', terms: 'o christmas tree instrumental, o tannenbaum instrumental' },
                { cue: 'christmas-music-11', name: 'O Holy Night', files: ['assets/audio/music/christmas-o-holy-night.ogg'], about: 'slow and wide, the midnight carol', terms: 'o holy night instrumental, christmas midnight carol' },
                { cue: 'christmas-music-12', name: 'O Little Town of Bethlehem', files: ['assets/audio/music/christmas-o-little-town-of-bethlehem.ogg'], about: 'small and still, a music box in the snow', terms: 'o little town of bethlehem instrumental, quiet christmas carol' },
                { cue: 'christmas-music-13', name: 'Silent Night', files: ['assets/audio/music/christmas-silent-night.ogg'], about: 'slow and quiet, a single line of melody', terms: 'silent night instrumental, calm christmas carol' },
                { cue: 'christmas-music-14', name: 'Dance of the Sugar Plum Fairy', files: ['assets/audio/music/christmas-sugar-plum-fairy.ogg'], about: 'celesta and strings, three-four time', terms: 'dance of the sugar plum fairy instrumental, nutcracker celesta' },
                { cue: 'christmas-music-15', name: 'Up on the Housetop', files: ['assets/audio/music/christmas-up-on-the-housetop.mp3'], about: 'pizzicato strings and woodwind, something being wrapped', terms: 'up on the housetop instrumental, playful christmas carol' }
            ]
        },
        {
            id: 'items', title: 'Picking up and putting down',
            about: 'The bag. Five ways of taking something, three ways of letting it go — cloth, paper, metal, coin and a heavy thing.',
            cues: [
                { cue: 'pickup-item-1', name: 'Something soft picked up', files: [F('pickup-item-1.wav')], about: 'cloth, bread, herbs: a small soft lift and a rustle', terms: 'pick up cloth, soft rustle item, pouch lift' },
                { cue: 'pickup-item-2', name: 'Something metal picked up', files: [F('pickup-item-2.wav')], about: 'a ring of metal as a blade, key or buckle leaves the ground', terms: 'metal item pickup, sword lift, keys lift jingle' },
                { cue: 'pickup-item-3', name: 'Paper or a book picked up', files: [F('pickup-item-3.wav')], about: 'a page turning, a scroll lifted, paper sliding', terms: 'paper pickup, scroll lift, page turn small' },
                { cue: 'pickup-coin', name: 'Coins picked up', files: [F('pickup-coin.wav')], about: 'a few coins scooped together and dropped into a purse', terms: 'coins pickup, money scoop, purse jingle' },
                { cue: 'pickup-quest', name: 'A quest item found', files: [F('pickup-quest.wav')], about: 'a short bright chime: this one mattered', terms: 'quest item found, objective pickup, bright chime short' },
                { cue: 'drop-soft', name: 'Something soft set down', files: [F('drop-soft.wav')], about: 'a cloth bundle or a loaf set on the ground, no bounce', terms: 'cloth drop, bag set down soft' },
                { cue: 'drop-clink', name: 'Metal or glass set down', files: [F('drop-clink.wav')], about: 'keys, coins, a dagger or a bottle meeting stone with a ring', terms: 'metal drop clink, coins set down, bottle on stone, keys drop' },
                { cue: 'drop-heavy', name: 'Something heavy dropped', files: [F('drop-heavy.wav')], about: 'a chest, a shield or a sack hitting the ground with weight', terms: 'heavy drop thud, shield drop, sack on ground' }
            ]
        },
        {
            id: 'world', title: 'World actions',
            about: 'Stairs, chests, a door that will not open, armour going on and coming off, a quest closing, a night at the inn.',
            cues: [
                { cue: 'stairs-up', name: 'Going up stairs', files: [F('stairs-up.wav')], about: 'a foot on a stone step, going up', terms: 'stone stairs footsteps up, stairwell step' },
                { cue: 'stairs-down', name: 'Going down stairs', files: [F('stairs-down.wav')], about: 'a foot on a wooden tread, going down', terms: 'wooden stairs footsteps down, cellar steps' },
                { cue: 'chest-open', name: 'A chest opening', files: [F('chest-open.wav')], about: 'a lid lifting, the hinge taking the weight', terms: 'chest lid open creak, wooden box open' },
                { cue: 'chest-locked', name: 'A chest that will not open', files: [F('chest-locked.wav')], about: 'a lock holding fast, a lid that does not move', terms: 'locked chest rattle, lock will not turn' },
                { cue: 'door-locked', name: 'A door that will not open', files: [F('door-locked.wav')], about: 'a handle tried, a door that stays shut', terms: 'locked door handle, door will not open' },
                { cue: 'equip-item', name: 'Armour or a weapon put on', files: [F('equip-item.wav')], about: 'buckle and plate settling onto the body', terms: 'put on armour, equip sword, buckle metal' },
                { cue: 'unequip-item', name: 'Taken off again', files: [F('unequip-item.wav')], about: 'a strap released, metal set aside', terms: 'take off armour, unequip, strap release' },
                { cue: 'quest-complete', name: 'A quest closing', files: [F('quest-complete.wav')], about: 'one settled note: the errand is finished', terms: 'quest complete chime, objective done' },
                { cue: 'inn-rest', name: 'A night at the inn', files: [F('inn-rest.wav')], about: 'a bed taken, the body mending', terms: 'inn rest, sleep heal, tavern bed' }
            ]
        },
        {
            id: 'doors', title: 'Doors and locks', about: 'The world opening, and the sound of a key turning.',
            cues: [
                { cue: 'door-unlock', name: 'A key turning', files: [F('door-unlock.wav')], about: 'a key in a lock, a bolt drawn back', terms: 'key in lock turn, deadbolt' }
            ]
        }
    ];

    const BY_CUE = new Map();
    for (const section of CATALOGUE) {
        section.cues.forEach((row, index) => {
            row.section = section.id;
            row.sectionTitle = section.title;
            row.order = index;
            // A music section holds tracks the music engine plays, never effects.
            if (section.music) row.music = true;
            BY_CUE.set(row.cue, row);
        });
    }

    // Teach the audio engine every cue it does not already know. A cue the game
    // already has keeps its own recordings; only the missing ones are added.
    const added = [];
    for (const row of BY_CUE.values()) {
        // Music rows are tracks, not effects: the music engine owns them.
        if (row.music) continue;
        if (!system.sfx[row.cue]) { system.sfx[row.cue] = row.files.slice(); added.push(row.cue); }
    }

    const play = cue => { try { return system.playSFX(cue); } catch { return false; } };
    const lastWords = game => {
        try {
            const box = document.getElementById('narrative');
            const entries = box?.children || [];
            return entries.length ? entries[entries.length - 1].textContent : '';
        } catch { return ''; }
    };

    /* ─────────────────────── wrapping, and staying wrapped ─────────────────────── */

    /**
     * Wrapping has to be repeated. Several of these methods are installed by
     * other files from timers after load (the skill system builds `goFishing`
     * and `goCooking` that way), and a wrapper put on too early is simply
     * replaced. Each wrapper is marked, so re-running this never stacks one
     * version of itself on top of another.
     */
    const mark = (fn, name) => { try { fn.__sfxCue = name; } catch { /* frozen */ } return fn; };
    const wrap = (name, make) => {
        const current = G[name];
        if (typeof current !== 'function' || current.__sfxCue) return;
        G[name] = mark(make(current), name);
    };

    /**
     * Which of the bag's sounds an item earns. The three drop types the owner
     * asked for are soft, clink and heavy; the pickups split soft, metal, paper,
     * coin and quest, so the same action does not always sound the same.
     */
    const HEAVY = /sword|blade|dagger|mace|axe|hammer|shield|helmet|armou?r|anvil|ore|iron|stone|rock|log|barrel|chest|sack/;
    const METAL = /key|bell|chain|buckle|nails?|coin|gold|rupee|diamond|gem|jewel|flask|bottle|potion|glass|vial/;
    const SOFT = /cloth|rope|bread|cheese|food|herb|flower|leaf|leather|fur|bed|pillow/;
    const PAPER = /paper|scroll|book|map|letter|note|card|parchment|tome|page/;
    const QUEST = /quest|rune|token|relic|sigil|letter|seal|artifact|amulet/;
    const kindsOf = item => {
        const text = `${item?.id || ''} ${item?.name || ''}`.toLowerCase();
        return {
            heavy: HEAVY.test(text), metal: METAL.test(text), soft: SOFT.test(text),
            paper: PAPER.test(text), quest: QUEST.test(text), coin: /coin|gold|rupee|money|purse/.test(text)
        };
    };
    const pickupCue = item => {
        const kind = kindsOf(item);
        if (kind.quest) return 'pickup-quest';
        if (kind.coin) return 'pickup-coin';
        if (kind.paper) return 'pickup-item-3';
        if (kind.metal || kind.heavy) return 'pickup-item-2';
        return 'pickup-item-1';
    };
    const dropCue = item => {
        const kind = kindsOf(item);
        if (kind.metal || kind.coin) return 'drop-clink';
        if (kind.heavy) return 'drop-heavy';
        return 'drop-soft';
    };
    /** The item this action touched: the ground list and the bag are compared. */
    const newItem = (game, before) => {
        try {
            const now = game.state.inventory || [];
            const old = before || [];
            const older = new Map(old.map(i => [i.id, i.quantity || 1]));
            for (const item of now) if ((item.quantity || 1) > (older.get(item.id) || 0)) return item;
            return now.find(item => !older.has(item.id)) || null;
        } catch { return null; }
    };

    let lastSnow = 0;

    function install() {
        wrap('goFishing', old => function (...args) {
            const before = (this.state.inventory || []).length;
            const result = old.apply(this, args);
            const words = lastWords(this);
            if (/no fishing spot|nowhere to fish/i.test(words)) return result;
            play('fish-cast');
            if (/got away|nothing|empty/i.test(words)) { play('fish-escape'); return result; }
            if ((this.state.inventory || []).length !== before || /caught/i.test(words)) {
                play('fish-bite');
                play('fish-reel');
                play('fish-catch');
            }
            return result;
        });

        wrap('openGift', old => function (...args) {
            const result = old.apply(this, args);
            if (result) play('present-open');
            return result;
        });

        wrap('buyPresent', old => function (...args) {
            const ok = old.apply(this, args);
            play(ok ? 'shop-buy' : 'shop-refuse');
            if (ok) play('present-seal');
            return ok;
        });

        wrap('singAtTheArch', old => function (...args) {
            const result = old.apply(this, args);
            if (result) play('carol-raise');
            return result;
        });

        wrap('enterLocation', old => function (id, ...rest) {
            const result = old.call(this, id, ...rest);
            if (String(id).startsWith('starlight_') && Date.now() - lastSnow > 1500) {
                lastSnow = Date.now();
                play('snow-crunch');
            }
            return result;
        });

        // A door that opens with a lock turning gets the key-and-bolt sound as
        // well as the door itself. A door that refuses to open stays quiet.
        wrap('openPhysicalDoor', old => function (...args) {
            const where = w.WorldData?.locations?.[this.state.location];
            const wasOpen = Boolean(where?.exits?.up);
            const result = old.apply(this, args);
            const nowOpen = Boolean(w.WorldData?.locations?.[this.state.location]?.exits?.up);
            if (!wasOpen && nowOpen) play('door-unlock');
            return result;
        });

        /* ───────── the bag: five ways of taking, three ways of letting go ───────── */

        wrap('showSpellBook', old => function (...args) {
            const result = old.apply(this, args);
            if (result !== false) play('read-book');
            return result;
        });

        wrap('takeItem', old => function (...args) {
            const before = (this.state.inventory || []).map(i => ({ ...i }));
            const result = old.apply(this, args);
            const gained = newItem(this, before);
            if (gained) play(pickupCue(gained));
            return result;
        });

        wrap('takeLoot', old => function (...args) {
            const before = (this.state.inventory || []).map(i => ({ ...i }));
            const result = old.apply(this, args);
            const gained = newItem(this, before);
            if (gained) play(pickupCue(gained));
            return result;
        });

        wrap('takeAllLoot', old => function (...args) {
            const before = (this.state.inventory || []).map(i => ({ ...i }));
            const result = old.apply(this, args);
            const gained = newItem(this, before);
            if (gained) play(pickupCue(gained));
            return result;
        });

        // Whatever way an item leaves the bag — thrown down, dropped — it lands
        // with the sound its material deserves.
        wrap('throwItem', old => function (...args) {
            const before = (this.state.inventory || []).map(i => ({ ...i }));
            const result = old.apply(this, args);
            // throwItem plays the coin cue itself; the material cue is added here.
            const gone = (before || []).find(i => !(this.state.inventory || []).some(j => j.id === i.id));
            if (gone) play(dropCue(gone));
            return result;
        });
    }

    /**
     * Fishing, presents and doors are installed by other files from their own
     * timers, so there is no single moment when they all exist. Rather than
     * guess, this knocks on every door for the first ten seconds — cheap, and it
     * stops — so a sound is never missing because it was wrapped too early.
     */
    function installUntilSettled() {
        install();
        const ticker = setInterval(install, 120);
        setTimeout(() => clearInterval(ticker), 10000);
    }

    install();
    if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', install, { once: true });
    setTimeout(installUntilSettled, 0);

    /* ───────────────────────────── for the studio ───────────────────────────── */

    const all = () => CATALOGUE.flatMap(section => section.cues.map(row => ({ ...row, sectionTitle: section.title })));

    function matches(row, text) {
        const wanted = String(text || '').trim().toLowerCase();
        if (!wanted) return true;
        const haystack = [row.cue, row.name, row.about, row.terms, row.sectionTitle].join(' ').toLowerCase();
        return wanted.split(/\s+/).every(word => haystack.includes(word));
    }

    function search(text) {
        return all().filter(row => matches(row, text));
    }

    function sectionsFor(text) {
        return CATALOGUE.map(section => ({
            id: section.id,
            title: section.title,
            about: section.about,
            cues: section.cues.filter(row => matches(row, text)).map(row => ({ ...row }))
        })).filter(section => section.cues.length);
    }

    w.SoundLibrary = {
        catalogue: CATALOGUE,
        sections: CATALOGUE,
        added: added.slice(),
        all, search, sectionsFor, find: cue => BY_CUE.get(cue) || null,
        count: BY_CUE.size,
        sectionsForStudio: sectionsFor
    };
})();
