/**
 * 8.16.0 — nothing about a level is said in the middle of a fight.
 *
 * <p>The owner heard "level up" land between two blows. It arrives before the
 * battle is over, it sits on top of an attack, and it never says what the battle
 * actually gave him. Three rules follow from that, and this file is the one place
 * they are kept:
 *
 * <ol>
 *   <li>while {@code state.inCombat} is true no level is spoken — {@code Game.levelUp}
 *       records the level and says nothing (8.16.0 in game.js);</li>
 *   <li>the moment the battle is settled, the level is spoken once, in the
 *       language the player chose, together with the level itself — the settlement
 *       in battle-summary does that, and it clears the record when it has;</li>
 *   <li>a level from a battle that was settled the older way, which never speaks
 *       a level at all, is spoken here a moment later, so it is never lost.</li>
 * </ol>
 *
 * <p>It draws nothing, it adds no control, it writes nothing into the story log
 * on its own — every word goes through the one event queue the rest of the game
 * uses, so the three second rule and one-voice rule apply to it like everything
 * else.
 */
(function () {
    'use strict';
    if (typeof window === 'undefined' || window.BattleQuiet) return;

    const G = () => window.Game;
    const T = (key, english, values) => {
        const t = window.Narration?.t;
        if (typeof t !== 'function') return english;
        try { const said = t(key, values); return said && said !== key ? said : english; } catch { return english; }
    };
    try {
        window.Narration?.add?.({
            'battle.levelOnly': [
                'Level up! You are now level {level}.',
                'స్థాయి పెరిగింది! మీరు ఇప్పుడు స్థాయి {level}.',
                'स्तर बढ़ा! अब आप स्तर {level} पर हैं।'
            ]
        });
    } catch { /* the page has no narrator; the English line is still true */ }

    const QUIET_AFTER_BATTLE_MS = 2200;
    let wasFighting = false;
    let timer = 0;
    let timerToken = 0;

    /** Say a level once, in the chosen language, through the normal queue. */
    function say(level) {
        const game = G();
        if (!game || !level) return false;
        const text = T('battle.levelOnly', `Level up! You are now level ${level}.`, { level });
        try {
            if (typeof game.emitGameEvent === 'function') {
                game.emitGameEvent(text, 'treasure', { eventId: `battle-quiet:level:${level}:${Date.now()}` });
                return true;
            }
            game.addNarrative?.(text, 'treasure');
            return true;
        } catch { return false; }
    }

    function tick() {
        const state = G()?.state;
        if (!state) return;
        const fighting = Boolean(state.inCombat);
        if (wasFighting && !fighting) {
            const level = Number(state.pendingLevelUp) || 0;
            state.pendingLevelUp = 0;
            if (level) {
                // The settlement speaks first when it has something to say; this
                // waits for that sentence to finish rather than talking over it.
                const token = ++timerToken;
                clearTimeout(timer);
                timer = setTimeout(() => {
                    if (token !== timerToken) return;
                    say(level);
                }, QUIET_AFTER_BATTLE_MS);
            }
        }
        wasFighting = fighting;
    }

    function start() {
        if (!G()) return;
        setInterval(tick, 400);
    }

    window.BattleQuiet = { tick, say, start, QUIET_AFTER_BATTLE_MS };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
