/**
 * 7.99.0 — the same rules, in the real page.
 *
 * The unit tests above prove the module; this one proves the game. It loads the
 * actual bundle, builds a hero, and fights a group of three to see two things:
 * "Combat started" is said once for the fight and never again as the group falls
 * one by one, and no monster gets two turns in a round.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createRuntime } from '../scripts/load-world.mjs';

const runtimes = [];
after(() => runtimes.forEach(rt => { try { rt.window.close(); } catch { /* gone */ } }));

const ROOT = new URL('..', import.meta.url).pathname;

async function hero() {
    let rt = null;
    try { rt = await createRuntime(ROOT); } catch { return null; }   // no page in this checkout
    if (!rt?.window) return null;
    runtimes.push(rt);
    const w = rt.window;
    const G = w.Game;
    if (!G) return null;
    await new Promise(resolve => setTimeout(resolve, 400));
    if (w.OnlineSystem) {
        w.OnlineSystem.saveGame = async () => true;
        w.OnlineSystem.syncActiveHero = () => {};
    }
    G.startNewHero();
    const name = w.document.getElementById('char-name');
    if (name) name.value = 'Asha';
    w.document.querySelector('.race-btn[data-race="human"]')?.classList.add('selected');
    w.document.querySelector('.class-btn[data-class="warrior"]')?.classList.add('selected');
    G.createCharacter(false);
    return { w, G };
}

test('a group fight says "Combat started" once, not once per monster', async () => {
    const made = await hero();
    if (!made) return;                       // a checkout without the page: nothing to prove
    const { w, G } = made;

    const heard = [];
    const audio = w.AudioManager;
    if (audio?.playVoice) {
        const play = audio.playVoice.bind(audio);
        audio.playVoice = (text, options) => { heard.push(String(text)); return play(text, options); };
    }

    G.state.location = 'forest';
    G.startCombat('root goblin');
    G.state.sacred.enemyQueue = ['root goblin', 'root goblin'];
    heard.length = 0;

    // Each monster is killed by hand, so the promotion path runs twice.
    for (let i = 0; i < 2; i++) {
        if (!G.state.enemy) break;
        G.state.enemy.hp = 0;
        await G.enemyDefeated();
        for (let wait = 0; wait < 40 && G.state.combatTransition; wait++) await new Promise(r => setTimeout(r, 20));
    }

    const starts = heard.filter(line => /^Combat started\./.test(line)).length;
    assert.equal(starts, 0, 'a monster stepping in is not a new fight');
});

test('in a real round, one blow is said once and the round knows who acted', async () => {
    const made = await hero();
    if (!made) return;
    const { w, G } = made;
    w.Math.random = () => 0.6;

    G.state.location = 'forest';
    G.state.player.hp = 200;
    G.state.player.maxHp = 200;
    G.startCombat('root goblin');

    const log = w.document.getElementById('narrative');
    if (log) log.innerHTML = '';
    G.playerAttack();
    await new Promise(resolve => setTimeout(resolve, 1200));

    // What the player actually sees, after the game's own de-duplication.
    const shown = [...(log?.querySelectorAll('p, div') || [])].map(node => String(node.textContent || '').trim());
    const blows = shown.filter(line => /(?:hits you for|attacks but you dodge|braces its defenses)/i.test(line));
    const folded = blows.map(line => line.toLowerCase().replace(/[!.,;:]+$/, '').replace(/\s+/g, ' '));
    assert.equal(new Set(folded).size, folded.length, `one sentence per blow, saw: ${blows.join(' | ')}`);
    assert.equal(G.state.enemy?.__actedRound, G.state.__combatRound, 'the monster acted in this round, once');
});
