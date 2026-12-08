/* 8.01.0 — every water has its own fish.
 *
 * The reported bug: cast a line at the Christmas pond and the only thing that
 * ever comes out of it is Silver Trout. It was true everywhere. `Game.fish()`
 * chose the catch from the *name of the place* — an underground place gave a cave
 * eel, an island place gave a storm tuna, and everything else gave a Silver Trout,
 * with a golden carp at 5% and a pearl shell at 10%. One spot, one fish, forever.
 *
 * Now each water has a hand-written catch table: what lives there, how likely it
 * is, and what it is worth. A rare fish is rare, not impossible; fishing skill
 * nudges the better fish up; and the pond in Christmas City — ice water under the
 * ribbon holes — has six kinds of its own, none of them a Silver Trout.
 */
(() => {
    'use strict';

    const Game = () => window.Game;
    const clean = value => String(value == null ? '' : value).trim();

    /* The fish. Each is a real item: food that heals, and a fishmonger's price. */
    const FISH = {
        // Christmas ice water.
        'frost perch': { name: 'Frost Perch', value: 46, heal: 26, desc: 'A perch with scales like window ice, caught through a ribboned hole.' },
        'ribbon char': { name: 'Ribbon Char', value: 64, heal: 34, desc: 'A red-bellied char from the Ribbon Ice Pond; its fins look tied with thread.' },
        'snow pike': { name: 'Snow Pike', value: 88, heal: 44, desc: 'A long pale pike that hunts under the ice and fights the line hard.' },
        'lantern eel': { name: 'Lantern Eel', value: 120, heal: 52, desc: 'A thin eel with a cold green light in its throat. Hard to hold, harder to land.' },
        'silver-fin trout': { name: 'Silver-fin Trout', value: 40, heal: 24, desc: 'A trout from cold moving water, silver along the flank.' },
        'midwinter sturgeon': { name: 'Midwinter Sturgeon', value: 260, heal: 70, desc: 'An old sturgeon that has wintered under this pond for a hundred years. A prize.' },
        // Silver River.
        'silver trout': { name: 'Silver Trout', value: 35, heal: 35, desc: 'A clean Silver River trout.' },
        'river dace': { name: 'River Dace', value: 22, heal: 16, desc: 'A small quick dace, bright as a new coin.' },
        'stone loach': { name: 'Stone Loach', value: 26, heal: 18, desc: 'A whiskered loach from under the river stones.' },
        'mottled bass': { name: 'Mottled Bass', value: 58, heal: 30, desc: 'A broad bass with a dark mottled back, taken where the current slows.' },
        'pearl shell': { name: 'Pearl Shell', value: 90, heal: 8, desc: 'A river shell with a pearl growing in it.' },
        'golden carp': { name: 'Golden Carp', value: 240, heal: 60, desc: 'A carp of pure gold, said to bring a household a year of luck.' },
        // Sea and island water.
        'storm tuna': { name: 'Storm Tuna', value: 130, heal: 70, desc: 'A heavy tuna from black island water; it runs when the storm is near.' },
        'sea mackerel': { name: 'Sea Mackerel', value: 44, heal: 26, desc: 'A banded mackerel, quick and common on the island lines.' },
        'salt cod': { name: 'Salt Cod', value: 60, heal: 34, desc: 'A thick cod from cold salt water.' },
        'reef wrasse': { name: 'Reef Wrasse', value: 38, heal: 22, desc: 'A bright wrasse from the rocks beside the dock.' },
        'storm marlin': { name: 'Storm Marlin', value: 300, heal: 80, desc: 'A marlin that leaps in the rain. Landing one is a story for a year.' },
        // Caves and underground water.
        'cave eel': { name: 'Cave Eel', value: 52, heal: 28, desc: 'A blind pale eel from black water under the rock.' },
        'blind loach': { name: 'Blind Loach', value: 30, heal: 18, desc: 'A small white loach that has never seen light.' },
        'underground trout': { name: 'Underground Trout', value: 70, heal: 36, desc: 'A trout grown silver in the dark, with no eyes worth the name.' },
        'pale lobster': { name: 'Pale Lobster', value: 150, heal: 48, desc: 'A ghost-white lobster from a flooded tunnel.' },
        // Any water at all.
        'old boot': { name: 'Old Boot', value: 1, heal: 0, desc: 'A boot. Someone fished it out before and threw it back.' },
        'water weed': { name: 'Water Weed', value: 3, heal: 2, desc: 'A handful of river weed, good for nothing but the pot.' }
    };

    /* What lives where: [id, weight]. Weight is a plain number of chances. */
    const TABLE = [
        { test: /ribbon ice pond|starlight|christmas|snow|frost|ice/i,
          // The ice gives its own fish, and a trout as well: the kitchen's herb
          // trout is made from trout, and the fair's cook must be able to cook.
          fish: [['frost perch', 30], ['silver-fin trout', 22], ['ribbon char', 16], ['silver trout', 14], ['snow pike', 10], ['lantern eel', 5], ['midwinter sturgeon', 2], ['old boot', 2]] },
        { test: /underground|cave|tunnel|mine/i,
          fish: [['cave eel', 30], ['blind loach', 28], ['underground trout', 22], ['pale lobster', 8], ['water weed', 10], ['old boot', 2]] },
        { test: /island|sea|shore|dock|ferry|harbour|harbor|pier|ocean|tide/i,
          fish: [['sea mackerel', 30], ['reef wrasse', 22], ['salt cod', 18], ['storm tuna', 16], ['pearl shell', 8], ['storm marlin', 3], ['old boot', 3]] },
        { test: /silver river|river|stream|brook|creek|lake|pond|fall/i,
          fish: [['silver trout', 30], ['river dace', 26], ['stone loach', 20], ['mottled bass', 14], ['pearl shell', 6], ['golden carp', 2], ['old boot', 2]] }
    ];
    const DEFAULT_TABLE = [['silver trout', 30], ['river dace', 24], ['stone loach', 20], ['mottled bass', 16], ['water weed', 8], ['old boot', 2]];

    const Fishing = {
        FISH,
        tableFor(location) {
            const text = `${clean(location?.name)} ${clean(location?.region)} ${clean(location?.id)}`.toLowerCase();
            return TABLE.find(row => row.test.test(text))?.fish || DEFAULT_TABLE;
        },

        /** Give the fish their item rows, once. */
        installItems() {
            const items = window.WorldData?.items;
            if (!items) return 0;
            let made = 0;
            for (const [id, fish] of Object.entries(FISH)) {
                if (items[id]) { items[id].catchable = true; continue; }
                items[id] = {
                    id, name: fish.name, type: 'food', effect: fish.heal ? 'heal' : 'none',
                    value: fish.value, heal: fish.heal, desc: fish.desc,
                    ability: fish.heal ? `Restores ${fish.heal} HP when eaten. Worth ${fish.value} rupees to a fishmonger.` : 'Nothing but weight.',
                    catchable: true
                };
                made++;
            }
            return made;
        },

        /** One cast: which fish, and how the line reads. */
        roll(location, skill = 0) {
            const table = this.tableFor(location);
            const bonus = Math.max(0, Math.min(0.45, (Number(skill) || 0) * 0.02));
            const weighted = table.map(([id, weight]) => {
                const fish = FISH[id] || {};
                // Skill makes the better fish likelier, never the boot.
                const rare = (fish.value || 0) >= 100 || id === 'golden carp' || id === 'storm marlin' || id === 'midwinter sturgeon';
                return [id, Math.max(0.5, weight * (rare ? 1 + bonus * 2 : 1))];
            });
            const total = weighted.reduce((sum, [, weight]) => sum + weight, 0);
            let ticket = Math.random() * total;
            for (const [id, weight] of weighted) {
                ticket -= weight;
                if (ticket <= 0) return id;
            }
            return weighted[weighted.length - 1][0];
        },

        /** Which fish this water gives on this cast. The caller puts it in the bag. */
        catchAt(game) {
            const state = game?.state;
            if (!state) return null;
            const location = window.WorldData?.locations?.[state.location];
            this.installItems();
            const id = this.roll(location, state.fishing?.skill || 0);
            const fish = window.WorldData?.items?.[id] || {};
            return { id, name: fish.name || id, value: Number(fish.value) || 0 };
        }
    };

    const Install = {
        install() {
            const game = Game();
            if (!game || game.fishingTableInstalled) return false;
            game.fishingTableInstalled = true;
            Fishing.installItems();

            const base = game.fish?.bind(game);
            if (!base) return false;

            /* The game's own cast stays in charge of bait, the skill count and the
             * save. Two calls are borrowed for the length of one cast: the item that
             * goes into the bag is the fish this water grows, and the base line —
             * which names the fish it thought it had caught — is held back so the
             * catch is said once, correctly. A cast that lands nothing (no bait, no
             * water, a blocked spot) keeps the game's own refusal, word for word. */
            game.fish = function () {
                const self = this;
                const give = this.addItemToInventory;
                const say = this.addNarrative;
                const held = [];
                let caught = null;

                this.addNarrative = (text, type) => { held.push([text, type]); };
                this.addItemToInventory = function (id, item) {
                    if (!caught) {
                        caught = Fishing.catchAt(self);
                        return give.call(self, caught.id, window.WorldData?.items?.[caught.id]);
                    }
                    return give.apply(self, arguments);
                };

                let answer;
                try {
                    answer = base();
                } finally {
                    this.addItemToInventory = give;
                    this.addNarrative = say;
                }

                if (!caught) {
                    for (const [text, type] of held) say.call(this, text, type);
                    return answer;
                }

                const state = this.state;
                const left = (state.inventory || [])
                    .filter(item => /fishing bait/i.test(clean(item?.id)))
                    .reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
                const fishing = state.fishing || { skill: 0, catches: 0 };
                const refill = left === 0 ? ' Buy more bait at a provision shop before casting again.' : '';
                // The same words a screen reader has always heard for a catch, with
                // the fish that this water actually grows in them.
                say.call(this, `Fishing catch: ${caught.name}. Bait remaining: ${left}.${refill} Fishing skill ${fishing.skill || 0}; total catches ${fishing.catches || 0}.`, 'treasure');
                return caught;
            };

            return true;
        }
    };

    window.FishingTable = { Fishing, install: () => Install.install() };

    const begin = () => Install.install();
    if (window.Game) begin();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    let tries = 0;
    const retry = () => {
        if (window.Game && !window.Game.fishingTableInstalled) Install.install();
        if (window.Game?.fishingTableInstalled) return;
        if (++tries > 60) return;
        setTimeout(retry, 250);
    };
    setTimeout(retry, 250);
})();
