/**
 * 7.77.0 — the garden behind the market, the first row of it.
 *
 * Farming starts here, small and real: four beds behind Kaliwasch Market
 * Square, seed bought with rupees, a crop that takes real time to come up, one
 * watering, and a harvest that feeds the kitchen. Nothing here is a timer the
 * player has to sit and watch — the beds grow whether the game is open or not,
 * because growth is measured from the moment the seed went in.
 *
 * Crop → what the basket gets:
 *   wheat  → flour sack      (the kitchen's honey cakes and gingerbread)
 *   herb   → mountain flower (herb trout, mulled cider)
 *   apple  → winter apples   (mulled cider)
 *   bean   → forest ration   (hunter's broth)
 */
(() => {
    'use strict';
    const w = window, G = w.Game;
    if (!G || !w.WorldData) return;

    const MINUTE = 60 * 1000;
    const GROW_MS = 30 * MINUTE;          // real minutes from seed to ripe
    const PLOTS = 4;

    const say = (game, text, type = 'system') => game.addNarrative(text, type);
    const sfx = name => { try { w.MusicSystem?.playSFX?.(name); } catch { /* audio is optional */ } };

    const SEEDS = {
        wheat: { id: 'wheat seed', name: 'Wheat Seed', price: 5, grows: 'flour sack', qty: [2, 3], days: 'Wheat comes up in three weeks and the mill takes it, but a garden row is a garden row.' },
        herb: { id: 'herb seed', name: 'Herb Seed', price: 6, grows: 'mountain flower', qty: [2, 3], days: 'Herb seed is slow to wake and quick to bolt; pick it before the flower opens.' },
        apple: { id: 'apple seed', name: 'Apple Seed', price: 8, grows: 'winter apples', qty: [2, 3], days: 'An apple from a seed is a long promise; this is a cutting, and it answers sooner.' },
        bean: { id: 'bean seed', name: 'Bean Seed', price: 4, grows: 'forest ration', qty: [1, 2], days: 'Beans climb the pole and dry on it. Good road food.' }
    };

    // Seed on the counter of every provisions shop: the same tray the garden sells.
    const stock = w.ExpansionData?.shopStock?.provisions;
    if (Array.isArray(stock)) {
        for (const seed of Object.values(SEEDS)) {
            if (!stock.some(row => row.id === seed.id)) stock.push({ id: seed.id, price: seed.price });
        }
    }

    for (const [key, seed] of Object.entries(SEEDS)) {
        if (!w.WorldData.items[seed.id]) {
            w.WorldData.items[seed.id] = {
                id: seed.id, name: seed.name, type: 'seed', value: seed.price,
                desc: `A paper twist of ${key} seed. Plant it in the garden behind the market, water it once, and come back.`
            };
        }
    }

    /** Where a hero can put a spade in: the beds behind the market and the garden path. */
    const GARDENS = ['kaliwasch', 'kaliwasch_district_19'];
    const gardenHere = game => GARDENS.includes(game.state.location);
    /** Market squares and provisioners keep the seed tray on the counter. */
    const SEED_SELLERS = ['kaliwasch', 'kaliwasch_district_15', 'kaliwasch_market_hall', 'kaliwasch_district_5', 'kaliwasch_district_23'];

    function farmState(game) {
        const state = game.state.farm && typeof game.state.farm === 'object' ? game.state.farm : (game.state.farm = {});
        if (!Array.isArray(state.plots) || state.plots.length !== PLOTS) {
            state.plots = Array.from({ length: PLOTS }, (_, index) => state.plots?.[index] || null);
        }
        return state;
    }

    const ripeAt = plot => Number(plot.plantedAt || 0) + GROW_MS;
    const ripe = plot => Boolean(plot) && Date.now() >= ripeAt(plot);
    const stages = plot => {
        const grown = (Date.now() - Number(plot.plantedAt || 0)) / GROW_MS;
        if (grown >= 1) return 'ready to pick';
        if (grown >= 0.5) return 'in leaf';
        return 'just showing';
    };
    const wait = ms => {
        const minutes = Math.max(1, Math.ceil(ms / MINUTE));
        return minutes === 1 ? 'a minute' : `${minutes} minutes`;
    };

    function describe(game) {
        const state = farmState(game);
        const rows = state.plots.map((plot, index) => {
            if (!plot) return `Bed ${index + 1}: bare.`;
            const seed = SEEDS[plot.seed];
            const name = seed ? seed.name.replace(/ Seed$/, '') : plot.seed;
            if (ripe(plot)) return `Bed ${index + 1}: ${name}, ready to pick.`;
            return `Bed ${index + 1}: ${name}, ${stages(plot)}${plot.watered ? ', watered' : ', dry'} — ready in ${wait(ripeAt(plot) - Date.now())}.`;
        });
        return rows.join(' ');
    }

    G.showFarm = function () {
        const state = farmState(this);
        const seeds = Object.values(SEEDS).map(seed => `${seed.name} (${seed.price} rupees)`).join(', ');
        const ripeBeds = state.plots.filter(plot => ripe(plot)).length;
        say(this, `The garden behind the market: four beds, and the market's seed tray beside them. ${describe(this)} Say “plant wheat”, “water”, or “harvest”.${ripeBeds ? ' Something is ready.' : ''} Seed for sale: ${seeds}.`, 'location');
        if (ripeBeds) sfx('farm-ripe');
        return state;
    };

    G.buySeed = function (which) {
        const p = this.state.player;
        if (!p) { say(this, 'Create a hero first.', 'system'); return false; }
        if (!SEED_SELLERS.includes(this.state.location)) { say(this, 'Seed is sold at the market, beside the garden — Kaliwasch Market Square.', 'system'); return false; }
        const wanted = String(which || '').trim().toLowerCase();
        const key = Object.keys(SEEDS).find(name => name === wanted || SEEDS[name].id === wanted || SEEDS[name].name.toLowerCase() === wanted);
        if (!key) {
            say(this, `The tray holds ${Object.values(SEEDS).map(seed => seed.name).join(', ')}. Say “buy seed”, then one of those.`, 'system');
            return false;
        }
        const seed = SEEDS[key];
        if ((p.gold || 0) < seed.price) {
            say(this, `A ${seed.name} is ${seed.price} rupees and you carry ${p.gold || 0}.`, 'system');
            sfx('shop-refuse');
            return false;
        }
        p.gold -= seed.price;
        const existing = (this.state.inventory || []).find(item => item.id === seed.id);
        if (existing) existing.quantity = Number(existing.quantity || 1) + 1;
        else this.state.inventory.push({ id: seed.id, name: seed.name, type: 'seed', value: seed.price, quantity: 1, desc: w.WorldData.items[seed.id].desc });
        say(this, `You buy a ${seed.name} for ${seed.price} rupees. ${seed.days}`, 'item');
        sfx('shop-buy');
        this.updateHUD?.(); this.save?.();
        return true;
    };

    G.plantSeed = function (which, bed) {
        const p = this.state.player;
        if (!p) { say(this, 'Create a hero first.', 'system'); return false; }
        if (!gardenHere(this)) {
            say(this, `The garden is behind Kaliwasch Market Square. ${describe(this)}`, 'system');
            return false;
        }
        const state = farmState(this);
        const wanted = String(which || '').trim().toLowerCase();
        const key = Object.keys(SEEDS).find(name => name === wanted || SEEDS[name].id === wanted || SEEDS[name].name.toLowerCase() === wanted
            || (wanted.length >= 4 && SEEDS[name].id.includes(wanted)));
        if (!key) { say(this, `Plant what? ${describe(this)} Seed for sale: ${Object.values(SEEDS).map(seed => seed.name).join(', ')}.`, 'system'); return false; }

        const seed = SEEDS[key];
        const stack = (this.state.inventory || []).find(item => item.id === seed.id && Number(item.quantity || 0) > 0);
        if (!stack) { say(this, `You carry no ${seed.name}. The market's seed tray is beside the beds.`, 'system'); sfx('shop-refuse'); return false; }

        const requested = Number(bed);
        const index = Number.isInteger(requested) && requested >= 1 && requested <= PLOTS ? requested - 1 : state.plots.findIndex(plot => !plot);
        if (index < 0) { say(this, 'All four beds are taken. Harvest something first.', 'system'); return false; }
        if (state.plots[index]) { say(this, `Bed ${index + 1} already holds ${SEEDS[state.plots[index].seed]?.name || 'a crop'}. Pick it first, or name another bed.`, 'system'); return false; }

        stack.quantity -= 1;
        if (stack.quantity <= 0) this.state.inventory.splice(this.state.inventory.indexOf(stack), 1);
        state.plots[index] = { seed: key, plantedAt: Date.now(), watered: false };
        sfx('farm-dig');
        say(this, `You turn bed ${index + 1} over with the spade, break the soil, press the ${seed.name.toLowerCase()} in and close it.`, 'item');
        sfx('farm-plant');
        this.save?.();
        return true;
    };

    G.waterGarden = function (bed) {
        if (!gardenHere(this)) { say(this, 'The watering can is by the garden behind the market.', 'system'); return false; }
        const state = farmState(this);
        const requested = Number(bed);
        let watered = 0;
        for (let index = 0; index < state.plots.length; index += 1) {
            if (Number.isInteger(requested) && requested >= 1 && requested <= PLOTS && index !== requested - 1) continue;
            const plot = state.plots[index];
            if (!plot || plot.watered || ripe(plot)) continue;
            plot.watered = true;
            // A good watering brings the crop on by a third of its remaining time.
            const remaining = Math.max(0, ripeAt(plot) - Date.now());
            plot.plantedAt = Number(plot.plantedAt) - Math.round(remaining / 3);
            watered += 1;
            if (!requested) break;
        }
        if (!watered) { say(this, `Nothing here needs water. ${describe(this)}`, 'system'); return false; }
        sfx('farm-water');
        say(this, `You water ${watered === 1 ? 'the bed' : `${watered} beds`}. The soil goes dark and the smell of it comes up. ${describe(this)}`, 'item');
        this.save?.();
        return true;
    };

    G.harvestGarden = function (bed) {
        if (!gardenHere(this)) { say(this, 'There is nothing to pick here. The garden is behind Kaliwasch Market Square.', 'system'); return false; }
        const state = farmState(this);
        const requested = Number(bed);
        const picked = [];
        for (let index = 0; index < state.plots.length; index += 1) {
            if (Number.isInteger(requested) && requested >= 1 && requested <= PLOTS && index !== requested - 1) continue;
            const plot = state.plots[index];
            if (!plot || !ripe(plot)) continue;
            const seed = SEEDS[plot.seed];
            if (!seed) { state.plots[index] = null; continue; }
            const [low, high] = seed.qty;
            const count = low + Math.floor(Math.random() * (high - low + 1));
            const crop = w.WorldData.items[seed.grows];
            const existing = (this.state.inventory || []).find(item => String(item.id || item.name).toLowerCase() === seed.grows);
            if (existing) existing.quantity = Number(existing.quantity || 1) + count;
            else this.state.inventory.push({
                id: seed.grows, name: crop?.name || seed.grows, type: crop?.type || 'food',
                value: crop?.value ?? 5, quantity: count, desc: crop?.desc || ''
            });
            picked.push(`${count} ${(crop?.name || seed.grows).toLowerCase()}${count > 1 ? 's' : ''}`);
            state.plots[index] = null;
        }
        if (!picked.length) {
            say(this, `Nothing is ready. ${describe(this)}`, 'system');
            return false;
        }
        sfx('farm-harvest');
        say(this, `You pull what is ready: ${picked.join(', ')}. It goes into your bag, and the bed is bare again.`, 'treasure');
        this.updateHUD?.(); this.save?.();
        return true;
    };

    /** A quiet chime the first time a bed comes up ready in a session. */
    const chimed = new Set();
    function tick(game) {
        const state = farmState(game);
        state.plots.forEach((plot, index) => {
            if (!plot || !ripe(plot) || chimed.has(index)) return;
            chimed.add(index);
            if (game.state.location === GARDENS[0]) sfx('farm-ripe');
        });
    }

    const oldEnter = G.enterLocation;
    if (typeof oldEnter === 'function') {
        G.enterLocation = function (id, ...rest) {
            const result = oldEnter.call(this, id, ...rest);
            if (GARDENS.includes(id)) { tick(this); }
            return result;
        };
    }

    /**
     * Two buttons where the garden is: look at the beds, and pick what is ready.
     * Several files replace `updateContextActions`, so the wrapper is put back on
     * whenever it has been knocked off, exactly as the commands are.
     */
    function installContext() {
        const game = w.Game;
        const current = game.updateContextActions;
        if (typeof current !== 'function' || current.__farmContext) return;
        const wrapped = function () {
            current.call(this);
            const box = document.getElementById('context-actions');
            if (!box || !gardenHere(this)) return;
            box.insertAdjacentHTML('beforeend',
                '<button onclick="Game.showFarm()">Garden</button>'
                + '<button onclick="Game.harvestGarden()">Harvest</button>'
                + '<button onclick="Game.buySeed()">Seed tray</button>');
        };
        wrapped.__farmContext = true;
        game.updateContextActions = wrapped;
    }

    /**
     * Commands. Reinstated on a short schedule because several other files wrap
     * `processCommand` from their own timers, and the garden has to stay on top
     * of that pile to be asked at all.
     */
    function installCommand() {
        const game = w.Game;
        if (!game || game.processCommand.__farmCmd) return;
        const previous = game.processCommand;
        const mine = function (raw) {
            const text = String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
            if (/^(farm|garden|beds|garden beds)$/.test(text)) { this.showFarm(); return; }
            if (/^(seeds|seed tray|buy seeds)$/.test(text)) {
                say(this, `The seed tray: ${Object.values(SEEDS).map(seed => `${seed.name} ${seed.price} rupees — grows ${w.WorldData.items[seed.grows]?.name || seed.grows}`).join('; ')}. Say “buy seed wheat”.`, 'location');
                return;
            }
            let m = /^buy (seed|seeds)(?: (.+))?$/.exec(text);
            if (m) { this.buySeed((m[2] || '').trim()); return; }
            m = /^plant(?: seed)?(?: (.+?))?(?: in bed (\d+))?$/.exec(text);
            if (m && (m[1] || '').trim()) { this.plantSeed((m[1] || '').trim(), m[2]); return; }
            if (/^plant$/.test(text)) { this.showFarm(); return; }
            m = /^(?:water|water the garden|water beds)(?: (?:bed )?(\d+))?$/.exec(text);
            if (m) { this.waterGarden(m[1]); return; }
            m = /^(?:harvest|pick|harvest the garden)(?: (?:bed )?(\d+))?$/.exec(text);
            if (m) { this.harvestGarden(m[1]); return; }
            return previous.call(this, raw);
        };
        mine.__farmCmd = true;
        game.processCommand = mine;
    }

    installCommand();
    installContext();
    if (typeof document !== 'undefined') {
        document.addEventListener('DOMContentLoaded', () => {
            installCommand(); installContext();
            for (const delay of [300, 1200, 2500, 4000]) {
                setTimeout(installCommand, delay);
                setTimeout(installContext, delay);
            }
        });
    }
    setTimeout(() => { installCommand(); installContext(); }, 0);

    const oldGet = G.getSaveData.bind(G);
    G.getSaveData = function () { return { ...oldGet(), farm: farmState(this) }; };

    w.Farm = { seeds: SEEDS, growMs: GROW_MS, plots: PLOTS, gardens: GARDENS, state: farmState, describe, ripe, ripeAt };
})();
