import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

/**
 * 8.09.0 — three names to choose from, made when the screen opens.
 *
 * <p>The owner's rule for a new adventure: the names come by themselves and the
 * hero picks one. These cases drive the real module and the real generator.
 */
const source = await readFile('name-choices-v809.js', 'utf8');
const gameSource = await readFile('game.js', 'utf8');

async function fixture({ language = 'en' } = {}) {
    const dom = new JSDOM(`<!doctype html><body>
        <div id="char-screen" class="screen active">
            <input id="char-name" value="">
            <button id="btn-generate-name" type="button">Generate</button>
        </div></body>`, { url: 'https://example.test/Black-sold-ultimate/', runScripts: 'outside-only', pretendToBeVisual: true });
    const window = dom.window;
    window.localStorage.setItem('black_sword_game_language', language);
    let checked = [];
    window.OnlineSystem = { scheduleHeroNameCheck: (name) => checked.push(name) };
    window.Game = {
        state: { pendingHeroId: 'hero_1' },
        getRoster: () => ({ heroes: {}, activeHeroId: null }),
        updateCharButton() { this.updated = (this.updated || 0) + 1; },
        // The two name methods are taken from the real game source so this test
        // cannot pass on a copy that the game no longer has.
        suggestHeroName: null,
        suggestHeroNames: null
    };
    const start = gameSource.indexOf('    suggestHeroName(race, cls, used) {');
    assert.ok(start > 0, 'the generator is where this test thinks it is');
    const tailAt = gameSource.indexOf('\n    },', gameSource.indexOf('return names;', start));
    assert.ok(tailAt > start, 'both name methods are together');
    const methods = gameSource.slice(start, tailAt + 7);
    // The two methods are method shorthand, so they are evaluated as an object
    // literal — the same shape they have inside the real Game object.
    const api = window.eval(`({\n${methods}\n})`);
    window.Game.suggestHeroName = api.suggestHeroName.bind(window.Game);
    window.Game.suggestHeroNames = api.suggestHeroNames.bind(window.Game);
    window.eval(source);
    return { dom, window, checked: () => checked };
}

test('the character screen opens with three names, all different', async t => {
    const { dom, window } = await fixture();
    t.after(() => dom.window.close());
    const row = window.NameChoices.refresh();
    assert.ok(row, 'the chips are on the screen');
    const chips = [...row.querySelectorAll('.name-chip:not(.name-chip-more)')];
    assert.equal(chips.length, 3);
    const names = chips.map(chip => chip.textContent.trim());
    assert.equal(new Set(names).size, 3, 'three names, not one name three times');
    names.forEach(name => assert.ok(name.length >= 3 && name.length <= 20, name));
});

test('picking a name writes it into the one real field', async t => {
    const { dom, window, checked } = await fixture();
    t.after(() => dom.window.close());
    const row = window.NameChoices.refresh();
    const chip = row.querySelector('.name-chip');
    const name = chip.textContent.trim();
    let input = 0;
    window.document.getElementById('char-name').addEventListener('input', () => { input += 1; });
    chip.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert.equal(window.document.getElementById('char-name').value, name);
    assert.equal(input, 1, 'the game sees a typed name, not a silent assignment');
    assert.deepEqual(checked(), [name], 'the name is checked the same way a typed one is');
});

test('a new hero is offered new names, and the row is not built twice', async t => {
    const { dom, window } = await fixture();
    t.after(() => dom.window.close());
    window.NameChoices.refresh();
    const first = [...window.document.querySelectorAll('.name-chip:not(.name-chip-more)')].map(c => c.textContent);
    window.document.getElementById('name-choices-again').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert.equal(window.document.querySelectorAll('#name-choices').length, 1, 'one row only');
    const second = [...window.document.querySelectorAll('.name-chip:not(.name-chip-more)')].map(c => c.textContent);
    assert.equal(second.length, 3);
    assert.notDeepEqual(second, first, 'asking again gives a different three');
});

test('the label is in the chosen language', async t => {
    const { dom, window } = await fixture({ language: 'te' });
    t.after(() => dom.window.close());
    const row = window.NameChoices.refresh();
    assert.match(row.querySelector('.name-choices-label').textContent, /ఎంచుకో/);
});
