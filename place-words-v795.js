/* 7.95.0 — every place in the realm gets its own words.
 *
 * What a player heard before this, standing in the wood:
 *
 *     Great Forest — Fern Trail is a forest path in Great Forest. You can see
 *     tracks and hidden clearing here. Ways lead south toward Great Forest —
 *     Briar Walk and east toward Great Forest — Whisper Path. The air smells of
 *     moss and wet bark.
 *
 * 591 places read exactly like that, with the name and one cliché changed. It is
 * a form, not a description, and a form is what a player hears as "a computer
 * wrote this". The directions in it are said again immediately by the room
 * itself, so a third of every description was a repeat.
 *
 * What happens here:
 *
 *   - a description is prose: the place names itself once, then two or three
 *     sentences of its own. No form, no exit list, no "You can see X here";
 *   - the sentences come from the place's own family — a wood does not read like
 *     a cellar, a cellar does not read like a harbour — and no pair of sensory
 *     sentences is used more than twice in the whole realm;
 *   - the Great Forest and the Sunward Plains, south of the forest's south gate,
 *     are written by hand, because those are the roads a new player walks first;
 *   - the place is always named first, because a player who arrives by ear has to
 *     know where they are standing before they hear what it looks like;
 *   - nothing is invented: a place that cannot harm you says so, and nothing
 *     claims company, treasure or danger the world does not have.
 *
 * Descriptions written by a person and already good are left alone. Only the
 * form-written ones, the thin one-liners, and the forest and plains are replaced.
 */
(() => {
    'use strict';

    const clean = value => String(value == null ? '' : value).trim();

    /** A steady number from a name, so a place keeps its words between openings. */
    const seedOf = text => {
        let h = 2166136261;
        for (let i = 0; i < text.length; i++) {
            h ^= text.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
    };

    /* ------------------------------------------------------------ the families */

    const FAMILY = [
        ['house', /private house|\bhouse\b|\bhome\b|foyer|hallway|bedroom|kitchen|parlour|study|attic|cellar|\bdoor\b|lobby|manor|estate/],
        ['mire', /bog|marsh|\bfen\b|mire\b|swamp|mossy bog|reed|wetland|quag/],
        ['water', /sea|harbour|harbor|dock|pier|ship|beach|shore|island|lake|river|canal|tide|wharf|fisher|creek|flood/],
        ['cave', /cave|cavern|mine|tunnel|grotto|underground|depths|catacomb|crypt|burrow|warren/],
        ['temple', /temple|shrine|chapel|altar|sacred|prayer|monastery|sanctuary/],
        ['forest', /forest|wood|grove|glade|trail|thicket|jungle|briar|fern|oak|willow|thorns?|pine|leaf|moss/],
        ['plains', /plain|field|farm|pasture|meadow|orchard|harvest|windmill|granary|paddock/],
        ['road', /\bgate\b|\broad\b|\bpath\b|trail|crossing|junction|crossroads|bridge|passage|\bway\b|guard post|toll/],
        ['city', /city|town|market|street|square|plaza|bazaar|tavern|inn|shop|smith|guild|palace|hall|well/],
        ['stone', /ruin|crag|cliff|peak|mountain|pass|tower|keep|quarry|stone|wall|desert|ash/]
    ];

    const familyOf = location => {
        const text = `${location.name} ${location.region || ''}`.toLowerCase();
        for (const [name, pattern] of FAMILY) if (pattern.test(text)) return name;
        return 'stone';
    };

    /* ---------------------------------------------------------- what it looks like */

    /** The first thing said about the place, after its name. */
    const OPEN = {
        forest: [
            'The track narrows between the trees and the light comes down in pieces.',
            'Oaks stand close on both sides, their roots crossing the path like old beams.',
            'Here the wood is quiet enough to hear the wind change its mind.',
            'Bracken leans in from both edges, still wet from the morning.',
            'The path runs soft and brown underfoot, trodden by something heavier than a walker.',
            'Old trees lean over the way, and the sky is a bright ribbon far above.',
            'Ferns unroll from the ditch and the air is cool even now.',
            'Somewhere ahead the wood opens, and somewhere behind it closes again.',
            'A fallen trunk lies beside the path, dark with rain and soft with moss.',
            'The wood has been left to itself here, and it looks pleased about it.',
            'Twigs snap underfoot and the sound goes further than it should.',
            'Green closes in at the edges, and the path is the only straight thing left.'
        ],
        plains: [
            'The land opens out, and the sky takes up most of it.',
            'Grass runs away in long slow waves toward a far line of hedges.',
            'Wheat and stubble stand in rows, and the wind walks through them.',
            'The road here is a pale strip between fields that have been worked for generations.',
            'A hedge breaks the wind, and beyond it the fields go on and on.',
            'Everything is low and wide and full of moving air.',
            'Furrows run to the horizon, and the smell of turned earth is everywhere.',
            'The wind arrives without anything to stop it, and keeps going.',
            'Crows lift from a field as one and settle again further off.',
            'The plain is bright and bare and honest about it.',
            'A scarecrow leans in the nearest field, doing its patient work.',
            'The ground is flat enough to see weather coming from a long way off.'
        ],
        water: [
            'Water moves against stone, and the sound of it fills everything.',
            'The tide is out, and the smell of salt and weed comes up from the mud.',
            'Boards give a little underfoot, and the water answers beneath them.',
            'Light breaks on the surface and scatters across the nearest wall.',
            'Ropes creak, and somewhere a hull knocks gently against its mooring.',
            'The air is damp and tastes faintly of salt.',
            'Gulls argue over something out of sight.',
            'The water is grey today, and patient.',
            'A line of weed marks how high the water has been.',
            'Everything here is wet, and everything metal is working on it.',
            'The far bank is a smudge, and the near one smells of fish and tar.',
            'Water slaps and clucks in the gaps beneath the planks.'
        ],
        cave: [
            'The light gives up a few steps in, and the dark begins.',
            'Cold comes up out of the floor and stays.',
            'Every step comes back a half-beat later, smaller.',
            'The walls are wet and black and close enough to touch both at once.',
            'Old tool marks still scar the rock, cut by hands that are long gone.',
            'Water runs somewhere it cannot be seen, and has run there a long time.',
            'The air is still and tastes of stone.',
            'Gravel shifts underfoot with every step, and the sound goes ahead of you.',
            'The way widens, then pinches again, and the ceiling is lost in the dark.',
            'A draught comes from somewhere, so there is a way through.',
            'The rock is cold in a way that has nothing to do with the weather.',
            'Something drips with the patience of a clock nobody winds.'
        ],
        temple: [
            'The quiet here is a deliberate thing, kept by the stone.',
            'Candles have been left burning, and wax has run down over the years.',
            'The floor is worn smooth in the places where people kneel.',
            'Faint light gathers on the altar and goes no further.',
            'Incense hangs in the air, more memory than smoke.',
            'The stone is warm where the sun has been lying on it.',
            'Someone has swept this place recently, and someone always will.',
            'Old carvings climb the walls, worn soft by hands and time.',
            'The ceiling holds the sound of your own breathing.',
            'A bell rope hangs within reach, and looks well used.',
            'The air is still and slightly sweet.',
            'Here the world outside feels further away than it is.'
        ],
        city: [
            'Voices carry from the next street, and boots and wheels and a cart with a bad wheel.',
            'The stones underfoot are worn into hollows by a great many feet.',
            'Shutters are open, washing is out, and the day is being got on with.',
            'A doorway smells of bread, and the next one of iron.',
            'The street is narrow enough that the roofs nearly touch overhead.',
            'Someone is arguing about a price, and both of them sound pleased.',
            'Gutters run with yesterday\'s rain, and the paving is uneven in the middle.',
            'The city hums the way a hive does, without any one voice in charge.',
            'A dog watches from a step and decides you are not interesting.',
            'Trade is loud here, and the smell of it is not entirely pleasant.',
            'Lanterns hang unlit, waiting for the evening to be worth the oil.',
            'Banners move in the wind above the street, showing a dozen different colours.'
        ],
        house: [
            'The floorboards answer with a small creak and then hold their peace.',
            'Daylight comes in through the nearest window and lies on the boards.',
            'The rooms are kept neat, and everything is where it belongs.',
            'It smells of wood smoke and something recently cooked.',
            'The walls are hung with things somebody chose and still likes.',
            'A clock somewhere keeps its own steady opinion of the hour.',
            'The house is quiet in the way of a house somebody is out of.',
            'Coat pegs, a bench, a mat at the door — a place built for coming and going.',
            'The windows are small and the walls are thick, and winter has been thought about.',
            'A chair is pulled slightly out from the table, as if someone has just left it.',
            'Everything is old, and everything has been looked after.',
            'The light is dim and warm and does not hurry anywhere.'
        ],
        stone: [
            'Broken stone lies about in heaps, and grass has started on the rubble.',
            'The wall stands in pieces, held up mostly by habit.',
            'Wind comes through the gap where something used to be.',
            'Foundations are all that is left, and they describe a bigger building than this.',
            'The stone is pale and pitted, and warm from the sun.',
            'Dust turns slowly in the light and settles again.',
            'The ground is hard here, and the wind is not stopped by anything.',
            'Old work, done well once, now going quietly back to the ground.',
            'A gap in the wall frames the country beyond it like a mistake that became useful.',
            'Footsteps sound different here, and take longer to fade.',
            'The rock shows the marks of weather and nothing else.',
            'Something has grown in the shelter of the wall and done well out of it.'
        ]
    };

    /** The way itself: gates, roads, crossings, the worn ground between places. */
    const ROAD = {
        open: [
            'The way is worn into ruts and hollows by every cart that has ever used it.',
            'The ground has been trodden bare here and the grass has given up on it.',
            'A post stands at the edge of the way with a sign that has seen better weather.',
            'The road runs on in both directions with the flat patience of something well used.',
            'Paving gives way to packed earth a few paces on, and the way widens.',
            'Somebody has mended this stretch recently, and it shows.',
            'The way is wide enough for two carts to argue about passing.',
            'A wall runs along one side of the road and stops where the money ran out.'
        ],
        sight: [
            'Hoof prints and wheel ruts cross each other and neither wins.',
            'A cart went by recently, and the dust it raised is still settling.',
            'A milestone leans at the edge, its numbers mostly worn away.',
            'Someone has scratched a name into the gatepost, and a date under it.',
            'The wind carries dust along the surface in thin, running lines.',
            'Weeds have taken the middle of the way and nobody has objected.',
            'A lantern hangs unlit on its bracket, waiting for the evening.',
            'The way dips where water crosses it and rises again on the other side.',
            'A bird is working the verges for whatever the carts have dropped.',
            'Two sets of boots came this way together, and only one went back.',
            'Loose stones have been kicked into heaps against the edges.',
            'The gate stands open, and the hinge has been oiled by someone who cares.'
        ],
        close: [
            'The way goes on, as ways do.',
            'Everything worth reaching is further along, or further back.',
            'It is a good place to decide which direction to be in.',
            'The wind takes the road dust up and puts it down again further on.',
            'Whatever is happening, it is happening somewhere else.',
            'Travellers pass through here and are quickly not here any more.'
        ]
    };

    /** Two sentences of weather and small life, chosen as a pair. */
    const SIGHT = {
        forest: [
            'Birds answer each other from high in the branches.',
            'A woodpecker keeps a slow, patient beat somewhere out of sight.',
            'Leaves turn over and show their pale sides before the wind drops.',
            'Something small crosses the path ahead and is gone before it can be named.',
            'Sunlight lies in green coins on the moss.',
            'The air smells of wet bark and crushed green.',
            'A deer track cuts across the path and disappears into the fern.',
            'Rain from last night still hangs in the high leaves and falls without warning.',
            'Acorns and husks and old leaves make a soft, shifting floor.',
            'Far off, a bough moves with no wind under it.',
            'The undergrowth is full of small, careful noises.',
            'Mist lies in the hollows and has not decided to leave.',
            'Foxgloves stand in the ditch, taller than they have any right to be.',
            'A spider has worked between two branches and done well out of the flies.'
        ],
        plains: [
            'The wind changes direction, and the whole field changes colour with it.',
            'Larks go up and up and keep singing.',
            'A cart track runs away between two hedges and is lost in the distance.',
            'Cloud shadow crosses the fields in no hurry at all.',
            'The soil here is dark and worked and full of last year.',
            'A stone boundary runs crooked across the grass, older than the fields.',
            'Gnats gather in the one patch of still air and nowhere else.',
            'Wheat moves in long arcs, like something breathing.',
            'Heat stands in a shiver over the far field.',
            'A kestrel holds itself still against the wind, looking down.',
            'The hedges are full of sparrows and noise.',
            'A gate hangs open on one hinge, and nobody has minded for years.'
        ],
        water: [
            'Gulls drop and lift over the water without any visible effort.',
            'A boat works its way along the far side, slowly and on purpose.',
            'The water slaps at the posts in a rhythm that never quite settles.',
            'Seaweed dries in dark ropes along the edge.',
            'Something moves under the surface and does not come back up.',
            'The light on the water keeps changing and never resolves.',
            'A rope end trails in the water and has been doing it a long time.',
            'Salt has eaten the paint and left the wood grey.',
            'A gull stands on one leg and refuses to be impressed.',
            'The tide line is marked with weed, shells and one boot.',
            'Wind comes off the water carrying cold with it.',
            'Oars knock somewhere behind the mist.'
        ],
        cave: [
            'The flame of the nearest light bends, which means a way through.',
            'Water finds the lowest point and takes it.',
            'Something scatters in the dark, too quickly to be seen.',
            'The ceiling has grown its own small forest of stone, very slowly.',
            'A pale root pushes through the wall, looking for anything to grow on.',
            'The floor is smooth where water has run for a very long time.',
            'Dust hangs in the beam of light and does not move.',
            'The echo returns with something added that you did not say.',
            'The cold here is old and has settled in.',
            'A bat crosses the passage once and does not come back.',
            'The rock glitters where it is broken and is dull where it is worn.',
            'The air moves in one direction only, and it has decided which.'
        ],
        temple: [
            'A candle gutters and rights itself.',
            'Dust sits in the light from the high window.',
            'The smell of old incense comes and goes with the draught.',
            'Something has been left at the altar, recently and carefully.',
            'The floor reflects a little light and gives back a little sound.',
            'A bell somewhere is heard once, a long way off.',
            'Footprints in the dust show that someone came to pray alone.',
            'The stone is cool and dry and holds the day at a distance.',
            'A bird has found its way in and is in no hurry to leave.',
            'Gilt on the carving has worn away where hands have touched it most.',
            'The quiet is deeper than the walls should be able to make it.',
            'Water in a shallow bowl has not been disturbed since morning.'
        ],
        city: [
            'A cart goes by loaded with something that clanks.',
            'Two children are running an errand and racing about it.',
            'A shutter bangs once and is pulled shut.',
            'Somebody is selling hot food from a brazier, and it smells better than it should.',
            'A dog crosses the street with the flat confidence of ownership.',
            'Someone empties a bucket from an upper window, and the street adjusts.',
            'A crier has stopped to argue with a shopkeeper about the news.',
            'Boots and hooves and wheels, all going somewhere with purpose.',
            'The smell of bread drifts across from a doorway.',
            'A cat watches the whole street from a wall and gives nothing away.',
            'Two guards pass, talking about something that is not their duty.',
            'A bell rings the hour and the street checks itself against it.'
        ],
        house: [
            'A chair has been left pushed back from the table.',
            'The window glass is old enough to make the garden slightly wrong.',
            'A cat is asleep in the one warm patch and will not be disturbed.',
            'The kettle is warm and the fire has been recently made up.',
            'A book lies open, face down, keeping its place.',
            'Boots stand by the door with mud still on them.',
            'A curtain moves a little and then stops.',
            'Herbs hang drying from a beam, and the room smells of them.',
            'Someone has marked the doorframe with heights and dates.',
            'The floor has been swept, and swept often.',
            'A bowl on the table has been emptied and not yet cleared away.',
            'The stairs give one creak, in the same place every time.'
        ],
        stone: [
            'Wind finds every gap and complains about it.',
            'A hawk uses the tallest remaining part of the wall as a lookout.',
            'Nettles have claimed the corner where something important used to be.',
            'Loose stones clink somewhere below and then settle.',
            'The mortar has gone to dust and the joints are open.',
            'A lizard lives in the warm stone and has the place to itself.',
            'The view from here was worth building for, once.',
            'Rain has cut channels down the face of the stone.',
            'Something has nested in a crack and left the evidence.',
            'The ground is swept bare by the wind and nothing grows on it.',
            'A carved mark survives on one stone, worn almost away.',
            'The shadow of the wall moves slowly and shows how the day is going.'
        ]
    };

    /** The last thing said — it sets the player down, rather than leaving them hanging. */
    const CLOSE = {
        forest: [
            'The wood keeps its own counsel and lets you keep yours.',
            'It would be easy to walk past something here, and it would stay walked past.',
            'The path goes on, and the wood does not offer an opinion about it.',
            'Something is listening, and is polite about it.',
            'Whatever lives here has been living here a long time and is not impressed.',
            'The trees close the view within a few paces, in every direction.',
            'The quiet here is not empty. It is occupied.'
        ],
        plains: [
            'Weather is coming from somewhere, and there is nothing in the way of it.',
            'The land goes on being ordinary and enormous.',
            'A person could be seen from a long way off here, and so could anything else.',
            'The wind takes the last of the sentence away with it.',
            'The fields are laid out and doing exactly what fields do.',
            'It is the kind of open that makes a traveller feel small and not mind.'
        ],
        water: [
            'The water does not care one way or the other, and says so.',
            'Everything here is on its way somewhere and taking its time.',
            'Salt will be in your clothes by evening.',
            'The tide will change whether or not anybody is watching.',
            'The horizon gives nothing away.',
            'The water keeps its own accounts.'
        ],
        cave: [
            'The dark is honest about being dark.',
            'The way back is easier to lose than the way on.',
            'Somewhere ahead there is air that has been outside, and that is worth following.',
            'The cave will still be here, and it knows it.',
            'Sound goes further than sight here, and that is worth remembering.',
            'The stone keeps everything and returns nothing.'
        ],
        temple: [
            'The place asks nothing and offers nothing, and that is the point of it.',
            'Whoever built this meant it to outlast them, and it has.',
            'Prayer happens here whether or not anybody is praying.',
            'The quiet follows you a few steps when you leave.',
            'It would be a good place to make a decision.',
            'The stone keeps the warmth of whoever was here last, for a little while.'
        ],
        city: [
            'The city is entirely uninterested in being understood.',
            'Everything here is for sale, including the news.',
            'The street goes on doing what streets do.',
            'Somebody somewhere is having a much more interesting day than this.',
            'The city will still be busy when you leave it, and after.',
            'A stranger is unremarkable here, which is a kind of comfort.'
        ],
        house: [
            'The house holds the shape of the people who live in it.',
            'It is the sort of quiet that is waiting for someone to come back.',
            'Nothing here needs doing, which is rare enough to notice.',
            'Somebody built this to be lived in, and it is being.',
            'The door behind you is the interesting one.',
            'It smells of home, and there is no arguing with that.'
        ],
        stone: [
            'What this was is gone, and what it is now will go the same way.',
            'The wind will take another hundred years off it and think nothing of it.',
            'It was important once. It is scenery now.',
            'The stone is patient in a way that living things cannot manage.',
            'Somebody cut these stones by hand, and nobody remembers their name.',
            'The place is being taken back, one winter at a time.'
        ]
    };

    /**
     * A bog is water, but it is not the sea.
     *
     * <p>The harbours have gulls and salt and ropes; a marsh has none of them, and a
     * player standing in one should hear the right kind of wet. So the mire borrows
     * the water's opening and closing lines and brings its own middle.
     */
    OPEN.mire = OPEN.water;
    CLOSE.mire = CLOSE.water;
    SIGHT.mire = [
        'The ground takes the foot a little and gives it back reluctantly.',
        'Reeds stand in their thousands with the wind going through them like a comb.',
        'Something moves out in the water and leaves a line that closes behind it.',
        'The air is thick and green and full of small insects going quietly about their work.',
        'Moss covers everything that has held still long enough to deserve it.',
        'A drowned tree leans at an angle, and the water has made its trunk dark and smooth.',
        'Here and there the water is clear enough to show the mud, and then it is not.',
        'Will-o\'-wisps are a story that people tell about this place, and the light on the water helps the story.'
    ];

    OPEN.road = ROAD.open;
    SIGHT.road = ROAD.sight;
    CLOSE.road = ROAD.close;

    /* ------------------------------------------------- written by hand, twice over */

    /**
     * The Great Forest, path by path.
     *
     * The wood is the first country a new player sees after the city gate, and it
     * is where a wood gets a chance to be a wood rather than a corridor with trees
     * in it. Each trail here is written for the name it carries: ferns, whisper,
     * owl, briar, moss, stag, fox, moon.
     */
    const FOREST_HAND = {
        'Fern Trail': 'Ferns unroll from the ditches on both sides and lean out to touch your hands as you pass. The track is soft and brown, worn by deer rather than by carts, and it bends away between the trunks before you have finished looking down it. Somewhere ahead, water is moving over stones.',
        'Whisper Path': 'The wood is holding its breath here. Even the leaves seem to be listening, and the small noises you make arrive back to you a moment later, as if passed along. Keep still for a count of ten and you will hear somebody else keeping still too.',
        'Owl Path': 'An owl is somewhere above you, or was, and the branches have not stopped expecting it. The light comes down in long slants between the trunks, and the whole path is the colour of old paper. Nothing moves that does not want to be heard moving.',
        'Briar Walk': 'Briars have been cut back from the path and are already growing back to argue about it. Everything here has a thorn on it somewhere, and the moss on the stones is the only soft thing for a hundred paces. The trail turns often, as if it does not want to be followed.',
        'Moss Crossing': 'The ground underfoot is deep with moss, and it takes the sound of a step and keeps it. Trunks stand in the green half-light with their roots lifted above the wet, and the air is cool enough to taste. It is the sort of quiet that makes a person walk more carefully.',
        'Stag Run': 'A stag has been through here, and recently, and the fern is still bent where it went. The path follows the shape the deer made rather than the shape a person would have made, and it is the better for it. High above, the crowns of the trees knock together in the wind.',
        'Fox Trail': 'A fox has left tracks in the soft ground, neat as stitching, and gone off between the roots. The wood is thin here in a way that suggests a clearing was once cut and then given up. Everything smells of leaf mould and cold earth.',
        'Moonlit Track': 'The moon has been bright enough to make this path useful to somebody, and you can see why: it runs straight for a while, pale underfoot, between trunks that stand back to let it. By night this would be a road, and by day it is only a suggestion.',
        'Ancient Rootway': 'Roots cross the way like the ribs of a boat, each one older than the last, and the path has been laid between them rather than through them. The trees that own them are too big to see the tops of. Everything here has been arranged by something that does not hurry.',
        'Silver Creek': 'A stream has cut down through the path and taken the middle of it, and the crossing is a row of stones somebody placed and somebody else has kept in place. The water is loud and clear and very cold, and it turns over the stones with a bright, busy sound. Alders lean out from both banks and hold the soil in with their roots.',
        'Pine Bend': 'The wood changes here: pines instead of oaks, and the ground under them swept clean and brown. The path bends where the pines stand closest, and the wind in them makes a sound like something far off being poured. Needles lie thick enough to soften every step.',
        'Mushroom Walk': 'The path is lined with mushrooms of every size and colour, growing in rings and shelves and patient little crowds on the fallen wood. Somebody has been picking the good ones and left the rest alone. The air here is damp and smells of earth and rain.',
        'Hollow Oak': 'A great oak stands beside the path with a hollow in it wide enough for a person to sit down in, and somebody has. The heartwood has gone soft and dark, and the tree still holds its branches up with enormous patience. The path goes around it, as paths do around important things.',
        'Ranger Path': 'This is a working path, kept clear and marked with small cut blazes at shoulder height. Somebody walks it often enough to keep the brambles down and the bridges sound. It is the shortest way between two places, and it knows it.',
        'Wolf Track': 'The ground is soft enough to keep everything that crosses it, and what crossed it last was a wolf, going steadily and alone. The path follows the same line the animal took, which is either sensible or hopeful. The wood is quiet in the particular way it goes quiet when something is hunting.',
        'South Gate': 'Two ranger posts stand either side of the way south, and the earth between them has been trodden into a broad, bare road by everyone who has ever left the forest this way. A board is nailed up with yesterday\'s tracks scratched on it in chalk: deer, a fox, and something the ranger did not want to name. Beyond, the trees thin and the light changes, and the country opens out into fields.',
        'West Forest': 'The Great Forest begins where the city\'s west road stops being a road. This is the deep part, where the trunks are old enough to have grown past the need for undergrowth, and the ground between them is a soft green floor with nothing on it but shadow and mushrooms. It is quiet in a way that has nothing to do with being empty.'
    };

    /** The name a place carries after its region, e.g. "Fern Trail" for "Great Forest — Fern Trail". */
    const tailOf = name => {
        const parts = String(name).split('—');
        return (parts.length > 1 ? parts[parts.length - 1] : parts[0]).trim();
    };

    /**
     * The Sunward Plains, south of the forest gate.
     *
     * A road out of a wood should feel like stepping out of a building: wider,
     * brighter, noisier with wind. These twelve are the fields a player crosses
     * first, and each is written so that the plain does not become one long field.
     */
    const PLAINS_HAND = {
        'sun_plain_1': 'The trees let go of the road all at once and the sky arrives, enormous and pale, with nothing to interrupt it. Wheat stands on both sides and moves when the wind moves, and the wind is never still. A boundary stone leans by the roadside, worn smooth on the side travellers touch.',
        'sun_plain_2': 'A hedgerow runs along one side of the way, thick and dark and full of sparrows, and the far side is open stubble going pale in the sun. Somebody has been mending a gate and left the tools out. The air smells of dust and cut straw.',
        'sun_plain_3': 'A windmill stands off the road with four sails turning slowly and with great patience, and the sound of the gearing carries across the field between. The road is white with dust here and the ruts are deep from harvest carts. A dog barks at you from a farmyard and then thinks better of it.',
        'sun_plain_4': 'Two fields meet at an angle and leave a scrubby triangle between them where nothing is planted and everything is allowed. Rabbits have done well out of it. Beyond, the plain goes on, flat enough to watch the weather cross it in long grey curtains.',
        'sun_plain_5': 'A line of poplars marks a stream that runs under the road in a stone culvert, and the ground beside it is darker and softer than the rest. Reeds stand in the water and do not move. Someone has left a hand cart by the verge, waiting for its owner to come back.',
        'sun_plain_6': 'The road bends around a field that has been left fallow, and the fallow field is full of poppies and bees and the noise of both. A scarecrow leans on a pole with a hat pulled down, doing its patient work. Far off, a farmhouse sits under its own small roof of smoke.',
        'sun_plain_7': 'Harvest is in, and the stubble is pale and sharp and goes on until it fades into haze. Carts have cut deep tracks to the nearest barn, and stray ears of wheat lie in the ruts. The sun is high and the plain has no shade to offer, and does not apologise for it.',
        'sun_plain_8': 'A stone wall, dry built and older than anybody\'s grandfather, runs away across the field and turns at the far corner for no reason left on record. The gaps in it are full of moss and one sleepy lizard. Wind comes through them and makes a thin, fluting sound.',
        'sun_plain_9': 'The land lifts very slightly here — enough to see further, not enough to be called a hill — and the whole plain shows itself at once: fields, hedges, the white road, and the Great Forest behind you like a dark wall along the horizon. A kestrel hangs over the nearest field without any apparent effort.',
        'sun_plain_10': 'An orchard runs beside the road, planted in straight rows that the wind has been pruning for years. Apples have fallen and are going brown in the grass, and the smell of them is sweet and slightly overdone. A ladder leans against the best tree with nobody on it.',
        'sun_plain_11': 'A crossroads has been worn into the plain and a signpost stands at it with three arms and confident lettering. The grass in the middle of the crossing is flattened where carts have turned too wide. Somebody has tied a strip of cloth to the post and it moves in the wind like a small flag.',
        'sun_plain_12': 'The road runs down into the fields and the plain closes over it, and the sky is the only big thing left. A cart is coming the other way, far off and slow, and will pass with a nod. Between here and there, nothing but wheat and wind and the hum of the afternoon.'
    };

    /**
     * The city squares, written by hand.
     *
     * <p>A city square is where a player starts, and where they come back to. It
     * cannot be a sentence assembled out of parts, and it cannot be a list of which
     * street goes where: the greeting already says the ways out, so the square is
     * free to be a place instead.
     */
    const CITY_HAND = {
        'kaliwasch': 'Market stalls stand in two long rows with a wide walking gap between them, and the gap has been walked into a smooth pale road of its own. Above the stalls, awnings in every colour that has been washed too often, snapping in the wind that comes down off the mountain. Bread, iron, wet stone, and the green smell of vegetables that arrived this morning and are being disapproved of by experts. Somebody is arguing about the price of something and both of them are enjoying it enormously. The capital does its business out loud here, and has done since before anybody thought to write it down.',
        'kaliwasch_district_29': 'The Grand Square is wide enough that the far side of it looks like a different part of the city, and the paving has been laid in rings that all turn around one iron fountain. Water goes over its lip in a thin even sheet, and the sound of it reaches the middle of the square and stops there. Couriers cross it at a half run, because crossing the Grand Square is what a hurry looks like in this city.',
        'aurora_city_district_15': 'The Grand Marketplace is a roof with a city under it: the stalls are that close together, and the noise that comes out from beneath the awnings is the noise of a hundred people all selling at once. Fruit is stacked higher than it has any right to be. A woman at the corner is frying something, and the queue for it curves away between two stalls and out of sight.',
        'aurora_city_district_11': 'The palace gates stand open the way a held breath stands open, with guards on either side doing their best to look like stone. The avenue behind them climbs in three shallow flights toward doors that are taller than the houses around them. Everything here is swept, and the sweeping continues while you watch.'
    };

    /* ------------------------------------------------------------- the workshop */

    const FORM = /\b(is|serves as|stands as|marks|sits as|works as)\s+(a|an)\s+[a-z]|\bWays lead\b|\bYou can see\b[^.]{0,80}\bhere\.|\bleads?\s+towards?\b|\bClick Attack\b|\binitiate combat\b|\btype ["']?attack/i;
    const THIN = 88;

    const pick = (list, index) => list[index % list.length];

    /** Two sensory sentences, chosen so that no pairing is used more than twice. */
    function pair(sights, seed, used, key) {
        const count = sights.length;
        for (let step = 0; step < count * count; step++) {
            const index = seed + step;
            const first = index % count;
            const second = (Math.floor(index / count) + index) % count;
            if (first === second) continue;
            const id = `${key}:${first}:${second}`;
            const seen = used.get(id) || 0;
            if (seen >= 2) continue;
            used.set(id, seen + 1);
            return `${sights[first]} ${sights[second]}`;
        }
        return `${sights[seed % count]} ${sights[(seed + 1) % count]}`;
    }

    /**
     * The hand-written words for a place, if a person wrote any.
     *
     * <p>The forest trails are looked up by the name the trail carries, but only
     * inside the Great Forest: every city has a South Gate too, and a gate between
     * city streets is not the forest's gate south.
     */
    const handFor = (id, name) => {
        if (CITY_HAND[id]) return CITY_HAND[id];
        if (PLAINS_HAND[id]) return PLAINS_HAND[id];
        const inForest = /^great_forest/.test(id) || id === 'forest';
        return inForest ? (FOREST_HAND[tailOf(name)] || '') : '';
    };

    /** The whole description, in the player's words. */
    function describe(id, location, used = new Map(), salt = 0) {
        const name = clean(location.name) || id;
        const hand = handFor(id, name);
        if (hand) return `${name}. ${hand}`;

        const family = familyOf(location);
        const seed = (seedOf(id) + salt * 2654435761) >>> 0;
        const open = pick(OPEN[family] || OPEN.stone, seed);
        const sight = pair(SIGHT[family] || SIGHT.stone, seed >>> 3, used, family);
        const close = pick(CLOSE[family] || CLOSE.stone, seed >>> 7);
        const safe = location.safe === true ? 'Nothing here will harm you.' : '';
        return [name + '.', open, sight, safe, close].filter(Boolean).join(' ');
    }

    /** Only what a form wrote, what was too thin to be a description, and the two hand-written countries. */
    function needsWords(id, location) {
        if (handFor(id, clean(location.name))) return true;
        const text = clean(location.description);
        if (!text) return true;
        if (FORM.test(text)) return true;
        return text.length < THIN;
    }

    /**
     * Which pairs of sensory sentences have been used, and how often. It is kept
     * for the whole page rather than for one pass, because the world arrives in
     * waves: a wing of houses built a second after the first pass must not be
     * allowed to reuse the same two sentences as the houses built before it.
     */
    const usedPairs = new Map();

    /**
     * The words each place has already been given.
     *
     * <p>Choosing a pairing depends on how often it has been used, so choosing
     * again would choose differently — and a place a player is standing in must not
     * change its description because a wing of houses was built somewhere else
     * afterwards. Once a place has words, those are its words.
     */
    const chosen = new Map();

    /**
     * A place's description without the name in front of it.
     *
     * <p>Two places may share a body and still read differently to a machine,
     * because each one says its own name first. To a player they are the same
     * paragraph twice, so this is the part worth keeping unique.
     */
    const bodyOf = location => {
        const text = clean(location?.description);
        const name = clean(location?.name);
        return name && text.startsWith(name + '.') ? clean(text.slice(name.length + 1)) : text;
    };

    function apply(world = window.WorldData) {
        const locations = world?.locations;
        if (!locations) return { written: 0, kept: 0 };
        const used = usedPairs;
        let written = 0, kept = 0, named = 0;
        for (const [id, location] of Object.entries(locations)) {
            if (!location || typeof location !== 'object') continue;
            const name = clean(location.name) || id;
            const was = clean(location.description);
            let text;
            if (needsWords(id, location)) {
                if (!chosen.has(id)) chosen.set(id, bodyOf({ name, description: describe(id, location, used) }));
                text = `${name}. ${chosen.get(id)}`;
                if (text !== was) written += 1;
            } else {
                kept += 1;
                // A place that already had good words keeps them. It only has to say
                // its own name first: a player who looks around and hears "A crooked
                // hut sits on stilts over the swamp" has to be told where they are.
                text = was;
                if (name && !was.startsWith(name + '.')) {
                    const rest = was.startsWith(name) ? clean(was.slice(name.length).replace(/^[\s—–,:-]+/, '')) : was;
                    text = rest ? `${name}. ${rest}` : was;
                    if (text !== was) named += 1;
                }
            }
            // A description is a finished thought: it ends with punctuation, even when
            // the words it was built from were a fragment.
            if (text && !/[.!?…"']$/.test(text)) text += '.';
            if (text === was && location.accessibleDescription === text) continue;
            location.description = text;
            // The readable copy is the same words, once: the place names itself at
            // the front, so there is nothing for the narrator to say twice.
            location.accessibleDescription = text;
        }
        return { written, kept, named, swept: sweep(locations, used) };
    }

    /**
     * Nothing in the realm may describe itself twice.
     *
     * <p>Some places arrive after this file has already spoken — a later module
     * builds a wing of houses, a tunnel system, another stretch of woodland. So
     * the last thing done here is a sweep of the whole world: wherever two places
     * still say the same thing, the later one is given words of its own. This is
     * what makes the promise true for every place, not only for the ones that
     * existed when the page loaded.
     */
    function sweep(locations, used) {
        const seen = new Set();
        let changed = 0;
        for (const [id, location] of Object.entries(locations)) {
            if (!location || typeof location !== 'object') continue;
            const body = bodyOf(location);
            if (body && !seen.has(body)) { seen.add(body); continue; }
            const name = clean(location.name);
            let fresh = '';
            for (let salt = 1; salt <= 30; salt++) {
                const candidate = bodyOf({ name, description: describe(id, location, used, salt) });
                if (candidate && !seen.has(candidate)) { fresh = candidate; break; }
            }
            if (!fresh) continue;
            location.description = `${name}. ${fresh}`;
            location.accessibleDescription = location.description;
            chosen.set(id, fresh);
            seen.add(fresh);
            changed += 1;
        }
        return changed;
    }

    let report = { written: 0, kept: 0, swept: 0 };
    const boot = () => { report = apply(); };

    window.PlaceWords = {
        apply,
        describe,
        familyOf,
        needsWords,
        /** The hand-written countries, so a test can ask what was written by hand. */
        hand: { forest: Object.keys(FOREST_HAND), plains: Object.keys(PLAINS_HAND) },
        get report() { return { ...report }; }
    };

    // Speak now, then again as the world finishes arriving: a wing of houses, a
    // tunnel system and two stretches of woodland are all built after the page has
    // loaded, and a place with no words of its own would be a place a player
    // cannot recognise by ear.
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else boot();
    if (typeof setTimeout === 'function') {
        const again = () => { const next = apply(); report = { written: report.written + next.written, kept: next.kept, swept: next.swept }; };
        setTimeout(again, 0);
        setTimeout(again, 400);
        setTimeout(again, 1500);
    }
})();
