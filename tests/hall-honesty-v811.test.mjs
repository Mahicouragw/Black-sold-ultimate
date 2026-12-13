/**
 * 8.11.0 — the Game Hall tells the truth, in the player's language.
 *
 * Two complaints from the owner: the board games said the online games were "not
 * connected" when the game could reach them, and once Telugu was chosen the
 * decision buttons were still English. These cases open the real hall in a real
 * page and read what a Telugu player would see.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRuntime } from '../scripts/load-world.mjs';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const strip = source => source.split('\n').filter(line => !/^\s*import\s.*from\s/.test(line) && !/^\s*export\s/.test(line)).join('\n');

async function hall(t, { reachable = true, language = 'te' } = {}) {
    const runtime = await createRuntime();
    const { window } = runtime, { Game } = window, doc = window.document;
    window.OnlineSystem.saveGame = async () => true;
    window.OnlineSystem.syncActiveHero = () => {};
    window.OnlineSystem.dropWorldItem = async () => false;
    window.OnlineSystem.init = () => {};
    window.BSUServer.transport = reachable ? async (action) => {
        if (action === 'hall_poll') return { ok: true, players: [], invites: [], me: 'p1' };
        return { ok: true };
    } : null;
    if (reachable) window.BSUServer.user = () => ({ uid: 'p1' });
    else window.BSUServer.user = () => null;
    Game.init();
    Game.startNewHero();
    doc.getElementById('char-name').value = 'Asha';
    doc.querySelector('.race-btn[data-race="human"]').classList.add('selected');
    doc.querySelector('.class-btn[data-class="warrior"]').classList.add('selected');
    Game.createCharacter(false);
    try { window.Narration?.setLang?.(language, { announce: false }); } catch { /* optional */ }
    window.localStorage.setItem('black_sword_game_language', language);
    window.eval(strip(await readFile('game-hall.js', 'utf8')));
    window.eval(strip(await readFile('game-hall-v755.js', 'utf8')));
    const P = window.HallPlay;
    t.after(() => { P.stopTimers(); window.BSUServer.transport = null; runtime.dom.window.close(); });
    P.autoPoll = false;
    window.MusicSystem.playSFX = () => true;
    window.AudioManager.playVoice = () => Promise.resolve(true);
    doc.getElementById('game-hall-panel').classList.remove('hidden');
    return { window, doc, P, $: id => doc.getElementById(id) };
}

test('a hall that can reach the games room never says it is not connected', async t => {
    const { window, doc, P } = await hall(t, { reachable: true });
    assert.equal(P.serverReady(), true, 'the transport is enough to be ready');
    P.showSetup('snakes');
    await wait(30);
    const box = doc.getElementById('h755-players');
    assert.equal(/not answering|not connected|not available in this version/i.test(box.textContent), false,
        'no false accusation while the games room answers');
    assert.equal(window.HallPlay.offlineReason(), 'hall.needServer', 'and the fallback sentence stays a sentence');
});

test('when the hall really is offline, the words are the true ones and the language is the player\'s', async t => {
    const { window, doc, P } = await hall(t, { reachable: false, language: 'te' });
    assert.equal(P.serverReady(), false);
    P.showSetup('snakes');
    await wait(30);
    const box = doc.getElementById('h755-players');
    assert.equal(/not available in this version/i.test(box.textContent), false, 'the old blanket sentence is gone');
    const check = box.querySelector('[data-check-online]');
    assert.ok(check, 'there is a way forward beside the problem');
    assert.equal(check.textContent.trim(), 'ఆన్‌లైన్ ఆటలను తనిఖీ చేయి', 'and it is written in Telugu');
    assert.match(window.HallPlay.offlineReason(), /^hall\./, 'the reason is still a key the dictionary knows');
});

test('Accept and Decline are drawn from the dictionary, not from English literals', async () => {
    const source = await readFile('game-hall-v755.js', 'utf8');
    assert.match(source, /data-accept="\$\{esc\(i\.match_id\)\}">\$\{esc\(tr\('hall\.accept'\)\)\}/);
    assert.match(source, /data-decline="\$\{esc\(i\.match_id\)\}">\$\{esc\(tr\('hall\.decline'\)\)\}/);
    assert.match(source, /'hall\.accept': \['Accept', 'అంగీకరించు'/);
    assert.match(source, /'hall\.decline': \['Decline', 'తిరస్కరించు'/);
});
