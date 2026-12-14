/**
 * 8.12.0 — the Christmas gift quest: search, fetch, return, hand over.
 *
 * <p>The owner's brief: a gift quest that is harder but fair — the player has to
 * find out *where* the thing grows, go and fetch it, come back and hand it over —
 * and the game must never tell them the location. Not in the quest text, not in
 * the journal, not in a hint, not in the reward line. A riddle narrows it; walking
 * finds it.
 *
 * <p>Three people hold the three parts of the answer, in three places a new hero
 * already knows: the market of Kaliwasch, the Grand Temple, and the West Forest.
 * Only when all three parts are held does the fir mean anything — before that the
 * hero "would not know this tree from any other", which is both true and the
 * reason the fetch cannot be done first.
 *
 * <p>The sprig is cut with a blade, carried as a quest item (so a temple revival
 * can never take it), and handed over in the market. The quest lives in
 * `state.quests`, so it saves with the hero and survives a reload.
 */
(() => {
    'use strict';

    const ID = 'winter_gift';
    const GIVER = 'kaliwasch';          // the market square, where the gift-maker works
    const SOURCE = 'starlight_pond';    // where the fir grows; never printed as an answer
    const SPRIG = 'winter_fir_sprig';

    /**
     * The three parts of the answer. Each is said once, by one person, in one
     * place. None of them names the place the fir grows in.
     */
    const HINTS = [
        {
            where: 'kaliwasch',
            line: 'A fishwife wipes her hands on her apron. "Cold water, deep as a held breath, with the sky lying on it — the fir only grows where water keeps the sky. Follow the carols when you hear them."'
        },
        {
            where: 'grand_temple',
            line: 'The temple priest does not look up from the flames. "The city that never lets Christmas end has a pond the fishermen will not cross after dark. They tie ribbons on the safe holes. Where the ribbons are knotted, the water is quiet — and the fir stands at the edge of it."'
        },
        {
            where: 'forest',
            line: 'A woodcutter rests his axe on a stump. "Fir, not oak. It will not break by hand, and it will not break for a fist — carry a blade. Cut one green sprig, no more, and keep it whole on the road home. A dry sprig is no gift."'
        }
    ];

    const quest = () => window.Game?.state?.quests?.find(row => row.id === ID) || null;
    const done = () => Boolean(window.Game?.state?.completedQuests?.includes(ID));
    const game = () => window.Game;
    const say = (text, type = 'npc') => {
        const G = game();
        if (!G) return;
        try { G.addNarrative(text, type); } catch { /* the log is gone */ }
    };
    const where = () => String(game()?.state?.location || '');

    /** How many parts of the answer the hero holds. */
    const hints = () => (quest()?.objectives?.[0]?.current) || 0;

    /** The stage, read from the quest itself so a reload cannot lose it. */
    function stage() {
        if (done()) return 'done';
        const row = quest();
        if (!row) return 'none';
        if (row.stage === 'deliver') return 'deliver';
        return hints() >= HINTS.length ? 'fetch' : 'search';
    }

    function begin() {
        const G = game();
        if (!G) return false;
        if (done()) {
            say('Narsi the gift-maker is wrapping a parcel in brown paper. "You already found it for me. This year the lanterns will not go out."', 'npc');
            return true;
        }
        if (quest()) {
            say('"Still looking?" Narsi ties a knot in a red thread. "Ask the three who walk the roads — the fishwife at the market, the priest at the temple, the woodcutter in the west forest. Each knows one part of it, and none of them knows the whole."', 'npc');
            return true;
        }
        G.state.quests.push({
            id: ID,
            name: 'The Gift That Must Be Found',
            description: 'Narsi the gift-maker has one order left before the winter lanterns are lit, and it cannot be bought: a single green sprig from a fir that grows where the water goes quiet. He will not say where. Three people who walk the roads each know one part of the answer.',
            epilogue: 'Narsi sets the sprig in the lantern, and the market square fills with a green and gold light. The lanterns are lit on time this year, and the gift-maker tells the story to anyone who will listen.',
            stage: 'search',
            objectives: [
                {
                    type: 'secret',
                    count: HINTS.length,
                    current: 0,
                    // The journal says how the search stands, never where it ends.
                    line: 'Ask the three who walk the roads — the market, the temple, the west forest. Each knows one part.'
                }
            ],
            reward: { xp: 400, gold: 250 }
        });
        say('Narsi the gift-maker looks up from a table of half-wrapped parcels. "One order left, and it cannot be bought. A green sprig of fir, cut clean, from where the water goes quiet. I will not tell you where — ask the three who walk the roads. The market, the temple, the west forest. Each knows one part."', 'npc');
        say('Ask about the gift where people gather. Type "ask about the gift" to ask, and "cut fir" when you stand before it.', 'system');
        G.save?.();
        return true;
    }

    function ask() {
        const found = HINTS.findIndex(hint => hint.where === where());
        if (found < 0) {
            if (!quest() && !done()) {
                say('Nobody here knows about a gift. The gift-maker works in the market of Kaliwasch.', 'system');
                return false;
            }
            say('Nobody here holds a part of that answer. The market, the temple of Auralis, and the west forest are where the three are found.', 'system');
            return false;
        }
        const row = quest();
        if (!row) {
            say('The gift-maker has not asked you for anything yet. Find him in the market of Kaliwasch.', 'system');
            return false;
        }
        const hint = HINTS[found];
        // Each part is said once, and each place holds exactly one part.
        row.heard = Array.isArray(row.heard) ? row.heard : [];
        if (row.heard.includes(found)) {
            say(hint.line, 'npc');
            return true;
        }
        row.heard.push(found);
        row.objectives[0].current = row.heard.length;
        say(hint.line, 'npc');
        if (row.heard.length >= HINTS.length) {
            row.stage = 'fetch';
            row.objectives[0].line = 'The three parts are held. Go where the clue leads, cut one green sprig with a blade, and carry it back to the market.';
            say('You hold all three parts of the answer now. The fir will be where the water keeps the sky.', 'system');
        } else {
            say(`${row.heard.length} of ${HINTS.length} parts of the answer.`, 'system');
        }
        game().save?.();
        return true;
    }

    function cut() {
        const G = game();
        if (!G) return false;
        if (done()) { say('That errand is finished. The lantern is already lit.', 'system'); return false; }
        const row = quest();
        if (!row) { say('You are not carrying anyone\'s errand. The gift-maker works in the market.', 'system'); return false; }
        if (where() !== SOURCE) {
            // Not here. Deliberately unhelpful: the answer is not in the game's mouth.
            say('There is no fir here to cut — only what grows wherever you are standing.', 'system');
            return false;
        }
        if (row.stage !== 'fetch' && hints() < HINTS.length) {
            say('A fir stands at the edge of the ice, thick with green. You would not know this tree from any other — ask the three who walk the roads first.', 'system');
            return false;
        }
        if (G.state.inventory.some(item => item.id === SPRIG)) {
            say('You already carry one sprig. One is the gift; a second would only dry on the road.', 'system');
            return false;
        }
        const blade = String(G.state.player?.weapon || G.state.player?.equipped?.weapon || '');
        if (!blade || /fist|none/i.test(blade)) {
            say('The wood will not break by hand. Carry a blade, and cut one green sprig — no more.', 'system');
            return false;
        }
        G.state.inventory.push({
            id: SPRIG,
            name: 'Winter Fir Sprig',
            type: 'quest',
            quest: ID,
            description: 'One green sprig, cut clean at the stem. It smells of cold resin. The gift-maker asked for it whole.',
            quantity: 1
        });
        row.stage = 'deliver';
        row.objectives[0].line = 'One green sprig, cut clean. Carry it whole back to the gift-maker in the market.';
        say('You cut one green sprig at the stem and wrap it in cloth. It smells of cold resin. Carry it whole.', 'item');
        try { window.MusicSystem?.playSFX?.('pickup'); } catch { /* sound is optional */ }
        G.save?.();
        return true;
    }

    function handOver() {
        const G = game();
        if (!G) return false;
        if (done()) { say('Narsi has his sprig, and the lanterns are lit.', 'system'); return false; }
        const row = quest();
        const index = G.state.inventory.findIndex(item => item.id === SPRIG);
        if (!row || index < 0) {
            say('There is nothing in your hands to give. The gift-maker asked for a green sprig of fir.', 'system');
            return false;
        }
        if (where() !== GIVER) {
            say('The gift-maker is not here. Carry the sprig to the market of Kaliwasch.', 'system');
            return false;
        }
        const sprig = G.state.inventory[index];
        if (sprig.quantity > 1) sprig.quantity -= 1;
        else G.state.inventory.splice(index, 1);

        G.state.completedQuests.push(ID);
        G.state.quests = G.state.quests.filter(entry => entry.id !== ID);
        G.state.player.xp += row.reward?.xp || 0;
        G.state.player.gold += row.reward?.gold || 0;

        say(row.epilogue, 'treasure');
        if (G.state.player.xp >= G.state.player.xpToNext && typeof G.levelUp === 'function') G.levelUp();
        try { window.MusicSystem?.playSFX?.('quest-complete'); } catch { /* sound is optional */ }
        G.updateHUD?.();
        G.save?.();
        return true;
    }

    const install = () => {
        const G = game();
        if (!G || G.giftQuestInstalled) return false;
        G.giftQuestInstalled = true;

        const oldCommand = G.processCommand;
        G.processCommand = function (raw) {
            const text = String(raw || '').trim().toLowerCase();
            // Not the bare word `gift`: the diamond presents already own it, and
            // `christmas gift` belongs to Santa. This errand answers to its own
            // words only.
            if (/^(gift errand|gift-maker|gift maker|narsi|winter gift|ask narsi|ask the gift-maker)$/.test(text)) {
                if (where() !== GIVER && !quest() && !done()) {
                    say('The gift-maker works in the market of Kaliwasch. He has an order he cannot buy.', 'system');
                    return;
                }
                if (!quest() && !done()) return begin();
                return begin();
            }
            if (/^ask (about )?(the )?gift$/.test(text) || /^ask (about )?(the )?(sprig|fir)$/.test(text)) return ask();
            if (/^(cut|take|search for|search) (one |a |the )?(green )?(sprig|fir|fir sprig)$/.test(text) || /^search (the )?(fir|ice|pond|edge)$/.test(text)) return cut();
            if (/^(give|hand over|hand|deliver) (the )?(sprig|fir|fir sprig)$/.test(text)) return handOver();
            return oldCommand.call(this, raw);
        };

        return true;
    };

    window.GiftQuest = {
        ID, GIVER, SOURCE, SPRIG, HINTS,
        install,
        begin, ask, cut, handOver,
        get stage() { return stage(); },
        get hints() { return hints(); },
        get quest() { return quest(); }
    };

    const begin_ = () => install();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin_);
    else begin_();
    window.addEventListener('load', begin_);
})();
