import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

/* 8.22.0 — the voice follows the words, and a menu cannot choose by itself. */

async function runtime(t, language = 'te') {
    const r = await createRuntime(); t.after(() => r.dom.window.close());
    await wait(50);
    r.window.Narration.setLang(language, { announce: false });
    await wait(30);
    return r.window;
}

test('an English line is read with an English voice, even when Telugu is chosen', async t => {
    const w = await runtime(t, 'te');
    assert.equal(w.AudioManager.speechLanguage('You are at: Kaliwasch Market Square.'), 'en-US');
});

test('a Telugu line is read with a Telugu voice, and Hindi with a Hindi voice', async t => {
    const w = await runtime(t, 'en');
    assert.equal(w.AudioManager.speechLanguage('కొత్త సాహసానికి కొనసాగండి'), 'te-IN');
    assert.equal(w.AudioManager.speechLanguage('नए साहस की ओर बढ़ें'), 'hi-IN');
});

test('a line with no letters keeps the chosen language voice', async t => {
    const w = await runtime(t, 'te');
    assert.equal(w.AudioManager.speechLanguage('12 42'), 'te-IN');
});

test('the narrator settings no longer speak a test line', async t => {
    const w = await runtime(t, 'en');
    const { UI } = w.GestureAccessibility;
    UI.preferences();
    const labels = UI.menu.choices.map(c => c.label);
    assert.equal(labels.some(label => /test/i.test(label)), false, 'no test option');
    assert.ok(labels.includes('Turn narration on'));
    assert.equal(UI.menu.choices[0].label, 'Turn narration on', 'the first item is a real choice');
});

test('a double tap right after a menu opens does not choose its first item', async t => {
    const w = await runtime(t, 'en');
    const { UI } = w.GestureAccessibility;
    let chosen = 0;
    UI.open('Test menu', [{ label: 'First', run: () => chosen++ }]);
    UI.choose();
    assert.equal(chosen, 0, 'the early double tap is ignored');
    UI.openedAt = Date.now() - 2000;
    UI.choose();
    assert.equal(chosen, 1, 'a deliberate double tap chooses');
});
