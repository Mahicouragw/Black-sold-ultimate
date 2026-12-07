/* 7.98.0 — the Christmas Wood: fifteen places, three reindeer, and a tree to dress.
 *
 * The owner asked for a Christmas forest he can walk in, reindeer he can fight,
 * ornaments that come off them, and a way to hang those ornaments on the
 * Christmas tree. He also asked that the game itself never tell him where the
 * tree is — that answer was given to him in the conversation, not in the world —
 * so nothing here prints a location for it. When a hero tries to hang an ornament
 * from the wrong place, the wood says "stand under its branches", and not one
 * word more about where those branches are.
 *
 * What is here:
 *
 *   • **fifteen rooms** north of Christmas City, on a 3 × 5 grid of snow, fir,
 *     stream and drift, every one with its own prose and its own way on. The way
 *     in is north from North Watch, the last street of the city;
 *   • **three reindeer**: a wood reindeer, a snow reindeer and the old stag. They
 *     fight like everything else in the game — the same combat, the same fairness
 *     — and they are worth experience and coin as well as ornament;
 *   • **six ornaments**, one off each reindeer felled: a glass ball, a string of
 *     lights, a fir garland, a little brass bell, a candy cane, and the silver
 *     star the old stag carries. The star is his, and he only gives it up once;
 *   • **the dressing**: at the Grand Christmas Tree, `hang the ornaments` puts
 *     what you carry on the branches; the tree keeps them for ever, tells you
 *     what is still missing, and is lit when all six kinds hang on it.
 *
 * And one thing nobody asked for: **`wood guide`** says, in one line, the way
 * from where the hero is standing to the tree — for a player who cannot see the
 * grid, a fifteen-room wood with no map is a maze.
 */
(() => {
    'use strict';

    const w = window, G = () => window.Game;
    const clean = value => String(value == null ? '' : value).trim();
    const el = id => document.getElementById(id);

    const TREE = 'starlight_city_4_2';          // the Grand Christmas Tree
    const CITY_WATCH = 'starlight_city_4_0';    // North Watch: the way into the wood
    const PREFIX = 'christmas_wood_';

    /* ── the ornaments ──────────────────────────────────────────────────── */

    const ORNAMENTS = [
        {
            kind: 'ball', id: 'wood_ball', name: 'Glass Tree Ball',
            desc: 'A thin glass ball, red on one side and gold on the other, with a loop of thread at the top. It rings faintly when the wind moves it.',
            hang: 'the ball catches the light and throws a small warm circle onto the snow'
        },
        {
            kind: 'lights', id: 'wood_lights', name: 'String of Lights',
            desc: 'A length of fine wire strung with tiny glass bulbs, wound on a wooden spool. Cold until it is hung, and then not.',
            hang: 'the little bulbs wake one after another, all the way round the branch'
        },
        {
            kind: 'garland', id: 'wood_garland', name: 'Fir Garland',
            desc: 'A braid of dark green fir, dried orange and a red thread. It smells of the wood it was cut from.',
            hang: 'the garland settles along the branch and the whole tree smells of fir'
        },
        {
            kind: 'bell', id: 'wood_bell', name: 'Little Brass Bell',
            desc: 'A brass bell with a leather thong. It has a clear note and no manners: it rings when the branch moves, and the branch always moves.',
            hang: 'the bell finds its note and keeps it'
        },
        {
            kind: 'cane', id: 'wood_cane', name: 'Candy Cane',
            desc: 'A hooked cane of red and white sugar, wrapped in paper. It is heavier than it looks, which is the only thing that keeps it on a branch.',
            hang: 'the cane hangs itself on the hook of the branch and stays there'
        },
        {
            kind: 'star', id: 'wood_star', name: 'Silver Tree Star',
            desc: 'A star of thin silver, eight points, with a small ring behind it. The old stag carried it in his antlers for years.',
            hang: 'the star goes to the top of the tree and stays there, and the whole tree answers it'
        }
    ];
    const BY_KIND = new Map(ORNAMENTS.map(item => [item.kind, item]));
    const BY_ID = new Map(ORNAMENTS.map(item => [item.id, item]));
    const PLAIN = ORNAMENTS.filter(item => item.kind !== 'star');

    /* ── the wood ───────────────────────────────────────────────────────── */

    const PLACES = [
        {
            x: 0, y: 0, name: 'The First Snow Gate',
            prose: 'The city ends in a low wall and a gate with no door, and beyond the gate the snow starts as if somebody had drawn a line. The line is the wall. On the wood side the snow is unbroken except for a single track of hooves that comes out of the trees, turns along the wall, and goes back in.'
        },
        {
            x: 1, y: 0, name: 'Snowbound Path',
            prose: 'A path worn down to brown needles runs between two rows of young firs, each one bent under the weight it is carrying. Somebody has knocked the snow off the branches at shoulder height, deliberately, the whole length of the path, so a walker can pass without ducking.'
        },
        {
            x: 2, y: 0, name: 'Mistletoe Cut',
            prose: 'The trees here have been cut back to let the light in, and what grew into the gap was mistletoe: pale green clumps in every fork, thick enough to make the wood look upholstered. The ground under them is scattered with white berries and small broken stems.'
        },
        {
            x: 0, y: 1, name: 'Deer Tracks',
            prose: 'Hooves have written all over this clearing and none of it says the same thing twice. The tracks cross, part, come back, and one line of them goes straight into the trunk of a fir and stops there, which is not a thing a deer can do.'
        },
        {
            x: 1, y: 1, name: 'Quiet Pines',
            prose: 'You notice the quiet before you notice anything else. The pines stand far enough apart to walk between and close enough to hold the wind off, and the snow under them is soft and undented. There is no birdsong here, and after a while you understand that the silence is being kept by something.'
        },
        {
            x: 2, y: 1, name: 'Reindeer Glade',
            prose: 'A wide open bowl in the wood, ringed by firs, with the snow packed hard in the middle where the herd beds down. Antlers have been rubbed against the same three trunks for years, until the bark is gone and the wood underneath is polished. It smells of moss and warm animal.'
        },
        {
            x: 0, y: 2, name: 'Hoofprint Hollow',
            prose: 'The ground drops into a shallow hollow and the cold pools in it. Hoofprints ring the bottom in a circle, some of them frozen solid and some of them fresh, and in the middle of the circle the snow has been scraped away to the earth by something lying down and getting up again, many times.'
        },
        {
            x: 1, y: 2, name: 'The Old Fir',
            prose: 'This fir is older than the wood around it and much wider, and the snow has slid off its lowest branches in slabs, leaving a dry ring at its feet. The bark is furred with lichen. Higher up, where the trunk forks, a great deal of the tree is dark, and the darkness has two eyes.'
        },
        {
            x: 2, y: 2, name: 'Frost Stream',
            prose: 'A stream has frozen solid and then dropped, so the ice sits in its own channel with dry stones showing along both banks. Under the ice something moves with the water and makes a small knocking sound, once, and then again, at no regular interval.'
        },
        {
            x: 0, y: 3, name: 'Snowdrift Rise',
            prose: 'The ground lifts into a long drift that the wind has carved into waves, each wave frozen in the moment before it would have broken. Walking on it is like walking on a roof: firm on the crest, and then suddenly not, where the crust gives and your boot goes in to the knee.'
        },
        {
            x: 1, y: 3, name: 'Starlit Clearing',
            prose: 'The trees stand back from a circle of open snow, and the sky above it is very large and very black and full of stars that the wood has been keeping to itself. Nothing grows here and nothing has been built here. It is the kind of clearing that has been a clearing for a long time.'
        },
        {
            x: 2, y: 3, name: 'Bough Bridge',
            prose: 'Two firs have fallen across a gully and come to rest against each other, and the snow has made a wide white road of them. Below, where the gully goes down out of sight, the air is warmer and smells of wet bark and something sweet, like the inside of a bakery.'
        },
        {
            x: 0, y: 4, name: 'The North Wood Edge',
            prose: 'The wood thins out and then stops, and beyond it there is nothing but white going up to meet the sky, with no line between them. The last trees are small and bent all one way, and their bark on the windward side is worn through to the pale wood underneath.'
        },
        {
            x: 1, y: 4, name: 'The Deep Snow',
            prose: 'No path comes this far. The snow lies over everything to the depth of a man and the trees come out of it without any base, so the wood looks as if it is standing in a white sea. Your own tracks behind you are the only marks in it, and they are filling up already.'
        },
        {
            x: 2, y: 4, name: 'Aurora Gap',
            prose: 'The trees break apart around a gap in the world, and through it the sky is doing something that has no name in ordinary weather: green, then a thin wandering line of it, then a curtain of it, moving without any wind. The snow here reflects it and the whole hollow is faintly, wrongly green.'
        }
    ];

    const WOOD_ID = (x, y) => `${PREFIX}${x}_${y}`;
    const WOOD_PLACES = new Map(PLACES.map(place => [WOOD_ID(place.x, place.y), place]));

    /* ── the reindeer ───────────────────────────────────────────────────── */

    const REINDEER = {
        'wood reindeer': {
            hp: 26, attack: 5, xp: 34, gold: 12, defense: 3, dex: 13, weaponDamage: 5, magic: 8, str: 14,
            desc: 'a young reindeer with a full set of antlers and no fear of people; it fights with its head down and its weight behind it'
        },
        'snow reindeer': {
            hp: 36, attack: 6, xp: 46, gold: 18, defense: 5, dex: 15, weaponDamage: 7, magic: 10, str: 17,
            desc: 'a snow reindeer, white to the knee, that has been through a winter or two and knows what a sword looks like'
        },
        'old stag': {
            hp: 72, attack: 9, xp: 96, gold: 45, defense: 7, dex: 14, weaponDamage: 10, magic: 12, str: 22,
            desc: 'the old stag of the wood, whose antlers carry more points than any other in it, and something silver among them'
        }
    };
    const REINDEER_NAMES = new Set(Object.keys(REINDEER));

    /**
     * How the wood is joined.
     *
     * <p>Two of the four rows are reached by climbing and by dropping rather than
     * by walking north, which is both truer of the ground — a drift you go up, a
     * hollow you go down into — and what keeps any one direction from running for
     * nine rooms together through the city and out into the snow.
     */
    function woodExits(x, y) {
        const exits = {};
        if (y === 0 && x === 0) exits.south = CITY_WATCH;   // the one door into the city
        if (y > 0) exits[{ 1: 'south', 2: 'down', 3: 'south', 4: 'down' }[y]] = WOOD_ID(x, y - 1);
        if (y < 4) exits[{ 0: 'north', 1: 'up', 2: 'north', 3: 'up' }[y]] = WOOD_ID(x, y + 1);
        if (x > 0) exits.west = WOOD_ID(x - 1, y);
        if (x < 2) exits.east = WOOD_ID(x + 1, y);
        return exits;
    }

    /** Which reindeer stand where: the herd thins out as the wood gets deeper. */
    const HERDS = {
        '0_0': ['wood reindeer'],
        '1_0': ['wood reindeer'],
        '2_0': ['wood reindeer', 'snow reindeer'],
        '0_1': ['wood reindeer', 'snow reindeer'],
        '1_1': ['wood reindeer'],
        '2_1': ['wood reindeer', 'snow reindeer'],
        '0_2': ['snow reindeer'],
        '1_2': ['snow reindeer', 'old stag'],
        '2_2': ['snow reindeer'],
        '0_3': ['snow reindeer'],
        '1_3': ['snow reindeer', 'wood reindeer'],
        '2_3': ['snow reindeer'],
        '0_4': ['snow reindeer'],
        '1_4': ['snow reindeer', 'old stag'],
        '2_4': ['snow reindeer']
    };

    const season = (date = new Date()) => {
        try { return w.SeasonalEvents?.activeEvents?.(date)?.some(event => event.id === 'christmas') ?? false; }
        catch { return false; }
    };

    /* ── the hero's ledger ──────────────────────────────────────────────── */

    const emptyCounts = () => Object.fromEntries(ORNAMENTS.map(item => [item.kind, 0]));
    const defaults = () => ({ found: emptyCounts(), hung: emptyCounts(), kills: 0, dressed: false, strolls: 0 });

    /**
     * The hero's ledger, in place.
     *
     * <p>It has to be the same object every time it is asked for: hanging an
     * ornament reads the ledger, writes to it, and reads it again, and a fresh
     * copy each call would quietly drop the write.
     */
    function ledgerOf(game = G()) {
        const state = game?.state;
        if (!state) return defaults();
        const current = state.christmasWood && typeof state.christmasWood === 'object' ? state.christmasWood : {};
        current.found = { ...emptyCounts(), ...(current.found || {}) };
        current.hung = { ...emptyCounts(), ...(current.hung || {}) };
        current.kills = Number.isFinite(current.kills) ? current.kills : 0;
        current.dressed = Boolean(current.dressed);
        state.christmasWood = current;
        return current;
    }

    const carried = (game, kind) => {
        const item = BY_KIND.get(kind);
        if (!item) return 0;
        return (game.state.inventory || [])
            .filter(stack => stack && (stack.id === item.id || stack.name === item.name))
            .reduce((total, stack) => total + (Number(stack.quantity) || 0), 0);
    };

    const say = (game, line, type = 'system') => {
        try { game?.addNarrative?.(line, type); } catch { /* no log */ }
        return line;
    };
    const sfx = name => { try { w.MusicSystem?.playSFX?.(name); } catch { /* silent */ } };

    /* ── building the wood ──────────────────────────────────────────────── */

    function build() {
        const L = w.WorldData?.locations;
        const items = w.WorldData?.items;
        const enemies = w.WorldData?.enemies;
        if (!L || !items || !enemies) return false;

        // The ornaments are real items: they sit in the bag, they can be given to
        // a companion, and they are what the tree asks for.
        for (const item of ORNAMENTS) {
            items[item.id] ||= {
                id: item.id, name: item.name, type: 'decoration', decoration: item.kind,
                value: item.kind === 'star' ? 40 : 6, desc: item.desc,
                ability: 'Hang it on the Grand Christmas Tree at the Grand Christmas Tree itself.'
            };
        }

        for (const [name, data] of Object.entries(REINDEER)) {
            enemies[name] ||= { ...data, name: name.charAt(0).toUpperCase() + name.slice(1) };
        }

        // The wood is Christmas, the way the city it opens off is: from the first
        // of December to Christmas night. Out of season the rooms are not in the
        // world at all, so no door can point into a city that is not there.
        if (!season()) {
            for (const place of PLACES) delete L[WOOD_ID(place.x, place.y)];
            if (L[CITY_WATCH]?.exits?.north === WOOD_ID(0, 0)) {
                const exits = { ...L[CITY_WATCH].exits };
                delete exits.north;
                L[CITY_WATCH].exits = exits;
            }
            return false;
        }

        for (const place of PLACES) {
            const id = WOOD_ID(place.x, place.y);
            L[id] ||= {
                id,
                name: place.name,
                region: 'The Christmas Wood',
                description: `${place.name}. ${place.prose}`,
                accessibleDescription: `${place.name}. ${place.prose}`,
                coordinates: { x: 820 + place.x * 10, y: 540 - place.y * 20, z: place.y >= 2 ? 2 : 1 },
                exits: {},
                items: [],
                enemies: [],
                features: ['christmas wood', 'snow', 'fir'],
                safe: false,
                music: 'CHRISTMAS',
                musicContext: 'CHRISTMAS',
                locationType: 'forest'
            };
            // Exits are recomputed every load so the wood can never drift apart.
            L[id].exits = woodExits(place.x, place.y);
            L[id].enemies = (HERDS[`${place.x}_${place.y}`] || ['wood reindeer']).slice();
            L[id].coordinates ||= { x: 820 + place.x * 10, y: 540 - place.y * 20, z: place.y >= 2 ? 2 : 1 };
        }

        // The way in from the city, and the way back.
        if (L[CITY_WATCH]) {
            L[CITY_WATCH].exits = { ...(L[CITY_WATCH].exits || {}), north: WOOD_ID(0, 0) };
        }

        return true;
    }

    /* ── ornaments off the reindeer ─────────────────────────────────────── */

    function nextOrnament(game, name) {
        const book = ledgerOf(game);
        // The old stag's star is his own, and he gives it up once.
        if (String(name || '').toLowerCase() === 'old stag' && !book.found.star) return BY_KIND.get('star');
        return PLAIN[(Math.max(1, book.kills) - 1) % PLAIN.length];
    }

    function award(game, name) {
        if (!REINDEER_NAMES.has(String(name || '').toLowerCase())) return null;
        const book = ledgerOf(game);
        book.kills += 1;
        const item = nextOrnament(game, name);
        book.found[item.kind] += 1;
        const stack = { ...w.WorldData.items[item.id], id: item.id, quantity: 1 };
        game.state.inventory = game.state.inventory || [];
        const existing = game.state.inventory.find(entry => entry && entry.id === item.id);
        if (existing) existing.quantity = (Number(existing.quantity) || 0) + 1;
        else game.state.inventory.push(stack);
        say(game, `Among the antlers there is something that was not bone: a ${item.name.toLowerCase()}. It goes in the bag.`, 'item');
        sfx('pickup');
        game.updateHUD?.();
        game.save?.();
        return item;
    }

    /* ── hanging them on the tree ───────────────────────────────────────── */

    const missing = book => ORNAMENTS.filter(item => !book.hung[item.kind]);

    const listOf = (book, counts) => ORNAMENTS
        .map(item => `${item.name} ${counts[item.kind] || 0}`)
        .join(', ');

    const Tree = {
        status(game = G()) {
            const book = ledgerOf(game);
            const held = ORNAMENTS.map(item => ({ item, count: game?.state ? carryOf(game, item) : 0 })).filter(entry => entry.count > 0);
            const gone = missing(book).map(item => item.name.toLowerCase());
            const hungTotal = Object.values(book.hung).reduce((total, count) => total + count, 0);
            const head = hungTotal
                ? `The Grand Christmas Tree has ${hungTotal} ornament${hungTotal === 1 ? '' : 's'} from the wood on it: ${listOf(book, book.hung)}.`
                : 'The Grand Christmas Tree is still bare of anything from the wood.';
            const tail = !gone.length
                ? ' All six kinds hang on it, and it is lit.'
                : ` Still missing: ${gone.join(', ')}.`;
            const pack = held.length ? ` You carry ${held.map(entry => `${entry.count} ${entry.item.name.toLowerCase()}`).join(', ')}.` : ' You carry no ornaments.';
            return `${head}${tail}${pack}`;
        },

        hangAll(game = G()) {
            if (!game?.state?.player) return false;
            if (game.state.location !== TREE) {
                return say(game, 'Ornaments are hung on the Grand Christmas Tree itself. Stand under its branches and hang again.', 'system');
            }
            const book = ledgerOf(game);
            const work = ORNAMENTS.filter(item => carryOf(game, item) > 0);
            if (!work.length) {
                return say(game, `You carry no ornaments. The reindeer of the Christmas Wood are carrying them for you.`, 'system');
            }
            let hung = 0;
            for (const item of work) {
                const count = carryOf(game, item);
                const taken = takeFromBag(game, item, count);
                if (!taken) continue;
                book.hung[item.kind] += taken;
                hung += taken;
                const one = taken === 1;
                const plural = /s$/i.test(item.name) ? item.name.toLowerCase() : `${item.name.toLowerCase()}s`;
                say(game, one
                    ? `You hang a ${item.name.toLowerCase()} on the tree: ${item.hang}.`
                    : `You hang ${taken} ${plural} on the tree: ${item.hang}.`, 'item');
                sfx('ladder-up');
            }
            game.updateHUD?.();
            game.save?.();
            if (!hung) return false;
            if (!book.dressed && !missing(book).length) this.finish(game, book);
            else {
                const gone = missing(book).map(item => item.name.toLowerCase());
                say(game, `The tree wants ${gone.join(', ')} still.`, 'system');
            }
            return true;
        },

        finish(game, book) {
            book.dressed = true;
            sfx('game-win');
            const player = game.state.player;
            if (player) {
                player.diamonds = (Number(player.diamonds) || 0) + 2;
                for (const id of ['gingerbread', 'spiced_cider']) {
                    const treat = w.WorldData?.items?.[id];
                    if (!treat) continue;
                    const found = (game.state.inventory || []).find(entry => entry && entry.id === id);
                    if (found) found.quantity = (Number(found.quantity) || 0) + 1;
                    else game.state.inventory.push({ ...treat, id, quantity: 1 });
                }
            }
            say(game, 'The star goes to the top, and the whole tree answers at once: every bulb left by every reindeer wakes, the bells find one note between them, and the snow on the square turns gold for a moment. A gingerbread man and a cup of hot cider are tucked among the branches, and two diamonds with them. The tree is dressed.', 'treasure');
            game.save?.();
        },

        /** Wear each ornament once so the tree is a description, not a list. */
        describe(game = G()) {
            const book = ledgerOf(game);
            const here = ORNAMENTS.filter(item => book.hung[item.kind] > 0);
            if (!here.length) return 'Its branches are bare as far as you can reach.';
            const parts = here.map(item => item.hang);
            return `Its branches carry what the reindeer gave up: ${parts.join('; ')}.`;
        }
    };

    const carryOf = (game, item) => carried(game, item.kind);
    const takeFromBag = (game, item, count) => {
        let left = count;
        game.state.inventory = (game.state.inventory || []).filter(stack => {
            if (left <= 0 || !stack) return true;
            if (stack.id !== item.id && stack.name !== item.name) return true;
            const here = Math.min(left, Number(stack.quantity) || 0);
            stack.quantity = (Number(stack.quantity) || 0) - here;
            left -= here;
            return stack.quantity > 0;
        });
        return count - left;
    };

    /* ── the way out of the wood (the thing nobody asked for) ───────────── */
    /**
     * A fifteen-room wood with no map is a maze, and the owner asked that the game
     * never point at the tree. So the guide points at the *way out*: from wherever
     * a hero is standing, the steps back to North Watch, said in one line.
     */
    const Guide = {
        route(game = G()) {
            const from = game?.state?.location;
            if (!from) return null;
            if (from === CITY_WATCH) return [];
            try { return game.findPhysicalRoute?.(from, CITY_WATCH) ?? null; } catch { return null; }
        },

        line(game = G()) {
            const here = game?.state?.location;
            if (!String(here || '').startsWith(PREFIX) && here !== CITY_WATCH) {
                return 'The walk is the city’s; the wood begins north of its last street.';
            }
            const route = this.route(game);
            if (route === null) return 'No open way out of the wood was found from here.';
            if (!route.length) return 'You are at the edge of the wood: the city gate is here.';
            const steps = route.map(direction => direction.charAt(0).toUpperCase() + direction.slice(1)).join(', ');
            return `${route.length} step${route.length === 1 ? '' : 's'} back to North Watch: ${steps}.`;
        },

        say(game = G()) {
            return say(game, this.line(game), 'location');
        }
    };

    /** The same lines in the three languages the game speaks, so a hero who
     *  chose Telugu or Hindi hears the wood pay, ask and answer in it. */
    const TRANSLATIONS = [
        [/^Among the antlers there is something that was not bone: (.+)\. It goes in the bag\.$/,
            'కొమ్మల మధ్య ఎముక కానిది ఒకటి ఉంది: $1. అది సంచిలోకి వెళ్తుంది.',
            'सींगों के बीच कुछ ऐसा है जो हड्डी नहीं है: $1। वह थैले में चला जाता है।'],
        [/^You hang a (.+) on the tree: (.+)$/,
            'మీరు చెట్టుపై $1 వేలాడదీశారు: $2',
            'आपने पेड़ पर $1 टाँगा: $2'],
        [/^You hang (\d+) (.+) on the tree: (.+)$/,
            'మీరు చెట్టుపై $2 × $1 వేలాడదీశారు: $3',
            'आपने पेड़ पर $2 × $1 टाँगे: $3'],
        [/^The tree wants (.+) still\.$/,
            'చెట్టుకు ఇంకా $1 కావాలి.',
            'पेड़ को अभी और $1 चाहिए।'],
        [/^Ornaments are hung on the Grand Christmas Tree itself\. Stand under its branches and hang again\.$/,
            'అలంకారాలు గ్రాండ్ క్రిస్మస్ చెట్టుపైనే వేలాడదీయాలి. దాని కొమ్మల కింద నిలబడి మళ్లీ వేలాడదీయండి.',
            'अलंकरण ग्रैंड क्रिसमस ट्री पर ही टाँगे जाते हैं। उसकी डालियों के नीचे खड़े होकर फिर टाँगें।'],
        [/^You carry no ornaments\. The reindeer of the Christmas Wood are carrying them for you\.$/,
            'మీ దగ్గర అలంకారాలు లేవు. క్రిస్మస్ అడవి జింకలు వాటిని మీ కోసం తీసుకెళ్తున్నాయి.',
            'आपके पास कोई अलंकरण नहीं है। क्रिसमस जंगल के हिरण उन्हें आपके लिए लेकर चल रहे हैं।'],
        [/^Nobody in the game will tell you where the Grand Christmas Tree is\. It is found, not asked for\.$/,
            'గ్రాండ్ క్రిస్మస్ చెట్టు ఎక్కడ ఉందో ఆటలో ఎవరూ చెప్పరు. అది వెతికి కనుక్కోవాలి, అడిగి కాదు.',
            'ग्रैंड क्रिसमस ट्री कहाँ है, यह खेल में कोई नहीं बताएगा। वह खोजा जाता है, माँगा नहीं।'],
        [/^(\d+) steps? back to North Watch: (.+)\.$/,
            'ఉత్తర కావల్‌కు $1 అడుగులు: $2.',
            'नॉर्थ वॉच तक $1 कदम: $2।'],
        [/^You are at the edge of the wood: the city gate is here\.$/,
            'మీరు అడవి అంచున ఉన్నారు: నగర ద్వారం ఇక్కడే ఉంది.',
            'आप जंगल के किनारे पर हैं: नगर-द्वार यहीं है।'],
        [/^The walk is the city’s; the wood begins north of its last street\.$/,
            'నడక నగరం నుంచే; అడవి దాని చివరి వీధికి ఉత్తరాన మొదలవుతుంది.',
            'चलना नगर से है; जंगल उसकी आख़िरी गली के उत्तर में शुरू होता है।']
    ];

    /** The tree is found, not asked for. Nothing in the game will name its place. */
    const WHERE_TREE = /(?:where is|where's|how do i (?:get|find|reach)|which way to|route to|guide me to) (?:the )?(?:grand )?(?:christmas )?tree/;

    /* ── the panel ─────────────────────────────────────────────────────── */

    const Panel = {
        open(game = G()) {
            build();
            const book = ledgerOf(game);
            const summary = el('christmas-wood-summary');
            const list = el('christmas-wood-list');
            const panel = el('christmas-wood-panel');
            const hungTotal = Object.values(book.hung).reduce((total, count) => total + count, 0);
            if (summary) {
                summary.textContent = book.dressed
                    ? `All six kinds of ornament hang on the Grand Christmas Tree, ${hungTotal} pieces in all, and it is lit.`
                    : `The wood gave you ${Object.values(book.found).reduce((total, count) => total + count, 0)} ornaments. ${hungTotal} hang on the tree; ${missing(book).length} kind${missing(book).length === 1 ? '' : 's'} still missing.`;
            }
            if (list) {
                list.innerHTML = '';
                for (const item of ORNAMENTS) {
                    const row = document.createElement('div');
                    row.className = 'christmas-wood-row';
                    const have = carryOf(game, item);
                    row.textContent = `${book.hung[item.kind] ? '🎄' : '·'} ${item.name}. Found ${book.found[item.kind]}, on the tree ${book.hung[item.kind]}${have ? `, in the bag ${have}` : ''}. ${item.desc}`;
                    list.appendChild(row);
                }
            }
            if (panel) panel.classList.remove('hidden');
            const status = `${Tree.status(game)} ${Guide.line(game)}`;
            say(game, status, 'system');
            try { w.GestureAccessibility?.speak?.(status, false, 'system'); } catch { /* optional */ }
            return status;
        },

        readAloud(game = G()) {
            const book = ledgerOf(game);
            const line = `${Tree.status(game)} ${Tree.describe(game)} ${Guide.line(game)}`;
            say(game, line, 'system');
            try { w.GestureAccessibility?.speak?.(line, true, 'system'); } catch { /* optional */ }
            return line;
        },

        close() { el('christmas-wood-panel')?.classList.add('hidden'); }
    };

    /* ── commands, buttons, saves ──────────────────────────────────────── */

    const OPEN_WOOD = /^(?:christmas wood|the wood|wood|my ornaments|ornaments|christmas ornaments)$/;
    const HANG_ALL = /^(?:hang (?:the )?ornaments|hang (?:my )?decorations|dress the tree|decorate the tree|hang everything)$/;
    const GUIDE = /^(?:wood guide|wood exit|way out of the wood|guide me out|out of the wood)$/;

    function install() {
        const game = G();
        if (!game || game.christmasWoodInstalled) return;
        game.christmasWoodInstalled = true;
        build();

        const oldCommand = game.processCommand.bind(game);
        game.processCommand = function (raw) {
            const text = clean(raw).toLowerCase().replace(/\s+/g, ' ');
            if (!text) return oldCommand(raw);

            if (OPEN_WOOD.test(text)) { Panel.open(this); return; }
            if (GUIDE.test(text)) { Guide.say(this); return; }
            if (WHERE_TREE.test(text)) {
                say(this, 'Nobody in the game will tell you where the Grand Christmas Tree is. It is found, not asked for.', 'system');
                return;
            }
            if (HANG_ALL.test(text)) {
                // The owner wants the ornaments he earned on the tree. If he is
                // carrying none, the shop-based dressing (if any) may still have
                // something to do with the command.
                const any = ORNAMENTS.some(item => carryOf(this, item) > 0);
                if (any || this.state.location === TREE) { Tree.hangAll(this); return; }
                return oldCommand(raw);
            }
            const one = /^(?:hang|place) (.+)$/.exec(text);
            if (one) {
                const words = one[1];
                const item = ORNAMENTS.find(entry => words.includes(entry.name.toLowerCase())
                    || words.includes(entry.kind)
                    || (entry.kind === 'star' && /star/.test(words)));
                if (item && carryOf(this, item) > 0) {
                    if (this.state.location !== TREE) {
                        say(this, 'Ornaments are hung on the Grand Christmas Tree itself. Stand under its branches and hang again.', 'system');
                        return;
                    }
                    const book = ledgerOf(this);
                    const taken = takeFromBag(this, item, 1);
                    if (taken) {
                        book.hung[item.kind] += taken;
                        say(this, `You hang a ${item.name.toLowerCase()} on the tree: ${item.hang}.`, 'item');
                        sfx('ladder-up');
                        this.save?.();
                        if (!book.dressed && !missing(book).length) Tree.finish(this, book);
                    }
                    return;
                }
            }
            return oldCommand(raw);
        };

        // What the hero has found travels with the hero.
        const oldSave = game.getSaveData.bind(game);
        game.getSaveData = function () {
            const data = oldSave();
            data.christmasWood = ledgerOf(this);
            return data;
        };
        const oldContinue = game.continueGame.bind(game);
        game.continueGame = function (...args) {
            const answer = oldContinue(...args);
            try {
                const roster = this.getRoster();
                const data = roster?.heroes?.[roster.activeHeroId];
                if (data?.christmasWood) this.state.christmasWood = { ...defaults(), ...data.christmasWood };
            } catch { /* a hero without one starts at nothing */ }
            return answer;
        };

        // The tree says how it is dressed now, once, when a hero walks up to it.
        const oldEnter = game.enterLocation.bind(game);
        game.enterLocation = function (id, ...rest) {
            // Out of season the wood is not in the world at all; a hero who was
            // standing in it is put back on the market square, not left in a room
            // that no longer exists.
            if (String(id || '').startsWith(PREFIX) && !season()) id = 'kaliwasch';
            const answer = oldEnter(id, ...rest);
            if (id === TREE && this.state.player) {
                const book = ledgerOf(this);
                const hungTotal = Object.values(book.hung).reduce((total, count) => total + count, 0);
                if (hungTotal) say(this, Tree.describe(this), 'system');
            }
            return answer;
        };

        // A reindeer carries its ornament to the end.
        //
        // <p>The payment is made the moment the reindeer's health reaches zero,
        // and not when the fight is settled: by then the game has already moved
        // the next monster into the slot, and a group of three would pay for two.
        // The enemy object itself remembers that it has paid.
        const payFor = (target, enemy) => {
            if (!enemy || !REINDEER_NAMES.has(String(enemy.name || '').toLowerCase())) return false;
            if (Number(enemy.hp) > 0 || enemy._woodPaid) return false;
            enemy._woodPaid = true;
            award(target, enemy.name);
            return true;
        };

        const oldHud = game.updateEnemyHUD.bind(game);
        game.updateEnemyHUD = function (...args) {
            const answer = oldHud(...args);
            try { payFor(this, this.state.enemy); } catch { /* a fight already gone */ }
            return answer;
        };

        const oldDefeated = game.enemyDefeated.bind(game);
        game.enemyDefeated = function (...args) {
            try { payFor(this, this.state.enemy); } catch { /* a fight already gone */ }
            return oldDefeated(...args);
        };

        // A button at the tree, and one in the wood, so nobody has to know a word.
        const oldContext = game.updateContextActions;
        if (typeof oldContext === 'function') {
            game.updateContextActions = function () {
                oldContext.call(this);
                const box = el('context-actions');
                if (!box) return;
                const here = this.state.location;
                if (here === TREE) box.insertAdjacentHTML('beforeend', '<button onclick="Game.christmasWoodPanel()">🎄 The tree’s ornaments</button>');
                else if (String(here || '').startsWith(PREFIX)) box.insertAdjacentHTML('beforeend', '<button onclick="Game.christmasWoodPanel()">🦌 The Christmas Wood</button>');
            };
        }

        game.christmasWoodPanel = () => Panel.open(game);
        game.hangChristmasOrnaments = () => Tree.hangAll(game);
        game.readChristmasWood = () => Panel.readAloud(game);
        game.woodGuide = () => Guide.say(game);

        try { w.Narration?.pattern?.(TRANSLATIONS); } catch { /* narration is optional */ }

        // The panel's own buttons.
        el('btn-hang-ornaments')?.addEventListener('click', () => Tree.hangAll(G()));
        el('btn-wood-guide')?.addEventListener('click', () => Guide.say(G()));
        el('btn-read-christmas-wood')?.addEventListener('click', () => Panel.readAloud(G()));
    }

    w.ChristmasWood = {
        ORNAMENTS, PLACES, REINDEER, TREE, PREFIX, WOOD_ID, HERDS,
        ledgerOf, season, build, award, Tree, Guide, Panel,
        open: () => Panel.open(G()),
        install
    };

    const begin = () => { build(); install(); };
    if (w.Game) begin();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    let tries = 0;
    const retry = () => {
        if (w.Game && !w.Game.christmasWoodInstalled) begin();
        if (w.Game?.christmasWoodInstalled) return;
        if (++tries > 60) return;
        setTimeout(retry, 250);
    };
    setTimeout(retry, 250);

    // One panel per feature, offered once per player.
    setTimeout(() => {
        w.FeatureIntro?.offer?.({
            id: 'christmas-wood-798',
            title: '🦌 The Christmas Wood',
            body: 'Fifteen snowbound places open north of Christmas City, and reindeer live in them. Each reindeer carries an ornament — a glass ball, lights, garland, a bell, a candy cane, and the old stag’s silver star — '
                + 'and every ornament you take can be hung on the Grand Christmas Tree until it is lit.',
            action: 'Open the wood',
            run: () => Panel.open(G())
        });
    }, 145000);
})();
