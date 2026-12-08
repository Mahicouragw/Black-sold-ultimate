/* 8.01.0 — the Christmas map gets a real fight.
 *
 * The Christmas City wilds carried one monster, the glass-frost prowler, at
 * twelve health. A hero who walked out of the city at level six killed it in one
 * blow. The owner asked for the Christmas map to be worth walking into: monsters
 * of a hundred to three hundred health, and blows that are felt.
 *
 * Five of them now hold the wild blocks and the Christmas Wood, in a rising order
 * so the near streets are passable and the far snow is not:
 *
 *   | foe                  | health | blow | where                            |
 *   | Glass-frost Stalker  |    110 |   14 | the near wild blocks            |
 *   | Ribbon Wraith        |    150 |   18 | the middle blocks, the wood      |
 *   | Mistletoe Marauder   |    190 |   22 | the wood's deeper rows          |
 *   | Frostbell Revenant   |    240 |   26 | the wood, the far snow          |
 *   | Aurora Wyrm          |    300 |   32 | the deep wood only              |
 *
 * Health is the hundred-to-three-hundred the owner asked for. Their blows are
 * *not* three hundred — that would end a hero in one turn and no fight would be
 * played. A blow lands for 14 to 32 against a hero of fifty to a hundred and
 * twenty health, which is a fight that has to be fought, not watched.
 */
(() => {
    'use strict';

    const Game = () => window.Game;
    const clean = value => String(value == null ? '' : value).trim();

    const FOES = {
        'glass-frost stalker': {
            name: 'Glass-frost Stalker', hp: 110, attack: 14, defense: 12, xp: 150, gold: 95,
            magic: 4, weaponDamage: 14, level: 6,
            desc: 'A prowler grown tall on frozen lantern light. Its coat is clear as window glass and cracks when it moves.',
            abilities: ['cracked pounce', 'iceshard rake']
        },
        'ribbon wraith': {
            name: 'Ribbon Wraith', hp: 150, attack: 18, defense: 14, xp: 210, gold: 135,
            magic: 22, weaponDamage: 18, level: 8,
            desc: 'Someone who froze waiting under the bell court, still wearing the red ribbon they were given. It unwinds the ribbon and the cold comes with it.',
            abilities: ['ribbon bind', 'cold breath']
        },
        'mistletoe marauder': {
            name: 'Mistletoe Marauder', hp: 190, attack: 22, defense: 18, xp: 290, gold: 180,
            magic: 10, weaponDamage: 22, level: 10,
            desc: 'A woodcutter who went into the pines for one green bough and came out with berries in his eyes. The hook is still in his hand.',
            abilities: ['hooked swing', 'berry blindness']
        },
        'frostbell revenant': {
            name: 'Frostbell Revenant', hp: 240, attack: 26, defense: 22, xp: 390, gold: 240,
            magic: 30, weaponDamage: 26, level: 12,
            desc: 'A bell-ringer who stayed to ring the last hour of the year. The bell is frozen to its hand and rings when it strikes.',
            abilities: ['bell toll', 'rime grasp']
        },
        'aurora wyrm': {
            name: 'Aurora Wyrm', hp: 300, attack: 32, defense: 26, xp: 520, gold: 330,
            magic: 48, weaponDamage: 32, level: 14,
            desc: 'A long pale wyrm that swims through the green light of the northern sky and drops into the snow to hunt. Old hunters say it is the year itself, hungry at its end.',
            abilities: ['aurora breath', 'skyfall coil']
        }
    };

    /* Which room holds which foe. The near blocks stay walkable for a new hero. */
    const NEAR = ['starlight_city_2_1', 'starlight_city_2_2'];
    const MIDDLE = ['starlight_city_3_1', 'starlight_city_3_2'];
    const DEEP = ['starlight_city_3_3', 'starlight_city_3_4'];

    const Foes = {
        FOES,

        /** Install the monster rows. */
        installFoes() {
            const enemies = window.WorldData?.enemies;
            if (!enemies) return 0;
            let made = 0;
            for (const [id, foe] of Object.entries(FOES)) {
                if (enemies[id]) continue;
                enemies[id] = { ...foe };
                made++;
            }
            return made;
        },

        /** Put them where they belong, without doubling a pool entry. */
        place() {
            const locations = window.WorldData?.locations;
            if (!locations) return 0;
            const put = (id, ...foes) => {
                const location = locations[id];
                if (!location) return 0;
                location.enemies = Array.isArray(location.enemies) ? location.enemies : [];
                let added = 0;
                for (const foe of foes) {
                    if (location.enemies.includes(foe)) continue;
                    location.enemies.push(foe);
                    added++;
                }
                return added;
            };
            let added = 0;
            for (const id of NEAR) added += put(id, 'glass-frost stalker', 'ribbon wraith');
            for (const id of MIDDLE) added += put(id, 'ribbon wraith', 'mistletoe marauder');
            for (const id of DEEP) added += put(id, 'mistletoe marauder', 'frostbell revenant', 'aurora wyrm');

            // The Christmas Wood: its own rows, deeper as the wood goes north.
            const wood = Object.keys(locations).filter(id => /^christmas_wood_/.test(id));
            // North is the second number: the wood is walked from the gate inward.
            const depth = id => {
                const match = /^christmas_wood_(\d)_(\d)$/.exec(id);
                return match ? Number(match[2]) * 10 + Number(match[1]) : 0;
            };
            wood.sort((a, b) => depth(a) - depth(b));
            wood.forEach((id, index) => {
                if (index < 4) added += put(id, 'ribbon wraith');
                else if (index < 9) added += put(id, 'mistletoe marauder', 'frostbell revenant');
                else added += put(id, 'frostbell revenant', 'aurora wyrm');
            });
            return added;
        },

        /** Read a foe's health and blow for the log, e.g. used by tests. */
        read(id) {
            const foe = window.WorldData?.enemies?.[clean(id).toLowerCase()];
            return foe ? { hp: foe.hp, attack: foe.attack, defense: foe.defense, xp: foe.xp, gold: foe.gold } : null;
        }
    };

    const Install = {
        install() {
            const game = Game();
            if (!game || game.christmasFoesInstalled) return false;
            game.christmasFoesInstalled = true;
            const made = Foes.installFoes();
            const placed = Foes.place();
            return { made, placed };
        }
    };

    window.ChristmasFoes = { Foes, install: () => Install.install() };

    const begin = () => Install.install();
    if (window.Game && window.WorldData) begin();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    let tries = 0;
    const retry = () => {
        if (window.WorldData && !window.Game?.christmasFoesInstalled) Install.install();
        if (window.Game?.christmasFoesInstalled) return;
        if (++tries > 60) return;
        setTimeout(retry, 250);
    };
    setTimeout(retry, 250);
})();
