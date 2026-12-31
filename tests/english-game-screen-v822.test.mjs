import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

/* 8.22.0 — a player who chose English stays in English on the game screen.
 * Telugu and Hindi may appear only as the names in the language picker. */

const TELUGU = /[\u0C00-\u0C7F]/;
const HINDI = /[\u0900-\u097F]/;

async function startEnglishHero(t) {
    const r = await createRuntime(); t.after(() => r.dom.window.close());
    await wait(50);
    const w = r.window, d = w.document, G = w.Game;
    w.OnlineSystem.saveGame = async () => true;
    w.OnlineSystem.syncActiveHero = () => {};
    w.OnlineSystem.dropWorldItem = async () => false;
    w.Narration.setLang('en', { announce: false });
    await wait(50);
    G.startNewHero();
    d.getElementById('char-name').value = 'Englishman';
    d.querySelector('[data-race="human"]').classList.add('selected');
    d.querySelector('[data-class="warrior"]').classList.add('selected');
    G.createCharacter(false);
    w.InterfaceMode.apply('blind');
    await wait(100);
    G.processCommand('look');
    G.processCommand('where am i');
    await wait(100);
    return { w, d };
}

test('an English player sees no Telugu or Hindi on the game screen, except the language names', async t => {
    const { w, d } = await startEnglishHero(t);
    assert.equal(w.Narration.lang(), 'en');
    const texts = [...d.querySelectorAll('button, #narrative, #narrative *, #context-actions, #game-actions')]
        .map(element => element.textContent || '')
        .filter(text => TELUGU.test(text) || HINDI.test(text));
    const allowed = texts.every(text => /తెలుగు \(Telugu\)|हिन्दी \(Hindi\)/.test(text));
    assert.ok(allowed, `unexpected non-English text: ${texts.filter(text => !/\(Telugu\)|\(Hindi\)/.test(text)).join(' | ')}`);
    const story = d.getElementById('narrative')?.textContent || '';
    assert.match(story, /You are at:/, 'the story is in English');
});

test('switching back to English restores English labels on the title screen', async t => {
    const r = await createRuntime(); t.after(() => r.dom.window.close());
    await wait(50);
    const w = r.window, d = w.document;
    w.Narration.setLang('te', { announce: false }); await wait(120);
    w.Narration.setLang('en', { announce: false }); await wait(120);
    assert.equal(d.getElementById('btn-new').textContent.trim(), '🎮 Continue to new adventure');
    assert.equal(d.getElementById('btn-heroes').textContent.trim(), '🧙 My Heroes');
});
