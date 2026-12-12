import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { setTimeout as wait } from 'node:timers/promises';

/**
 * 8.09.1 — a double press on a button opens nothing.
 *
 * The owner's report: double tapping a button made the narration panel open by
 * itself. The old guard read `event.detail`, which a phone tap does not always
 * set — so on the phone it never fired. These cases use presses with `detail: 1`
 * throughout, exactly as a phone sends them.
 */
const source = await readFile('no-double-press-v810.js', 'utf8');

function fixture({ language = 'en' } = {}) {
    const dom = new JSDOM(`<!doctype html><body>
        <button id="opens">Voice</button>
        <button id="plain">Attack</button>
        <div id="panel" class="panel hidden">The narration panel</div>
        <div id="world">the room</div>
    </body>`, { url: 'https://example.test/Black-sold-ultimate/', runScripts: 'outside-only', pretendToBeVisual: true });
    const window = dom.window;
    window.localStorage.setItem('black_sword_game_language', language);
    const clicks = { opens: 0, plain: 0 };
    const panel = window.document.getElementById('panel');
    window.document.getElementById('opens').addEventListener('click', () => {
        clicks.opens += 1;
        panel.classList.remove('hidden');
    });
    window.document.getElementById('plain').addEventListener('click', () => { clicks.plain += 1; });
    let wordsOpened = 0;
    window.WordsPanel = { Panel: { open: () => { wordsOpened += 1; return true; } } };
    window.eval(source);
    const press = (id, at = 0) => {
        const element = typeof id === 'string' ? window.document.getElementById(id) : id;
        const event = new window.MouseEvent('click', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 });
        Object.defineProperty(event, 'detail', { value: 1 });
        element.dispatchEvent(event);
        return event;
    };
    return { dom, window, clicks, panel, press, words: () => wordsOpened };
}

test('two quick presses on a button that opens a panel leave nothing open', async t => {
    const { dom, window, clicks, panel, press } = await fixture();
    t.after(() => dom.window.close());
    press('opens');
    await wait(20);
    assert.equal(panel.classList.contains('hidden'), false, 'one press works as it always did');
    press('opens');
    assert.equal(panel.classList.contains('hidden'), true, 'the double press is undone');
    assert.equal(clicks.opens, 1, 'the second press never reached the button');
    assert.deepEqual(window.NoDoublePress.Presses.last, null, 'the gesture is finished');
});

test('two quick presses on a button that opens nothing are two presses', async t => {
    const { dom, clicks, press } = await fixture();
    t.after(() => dom.window.close());
    press('plain');
    await wait(20);
    press('plain');
    assert.equal(clicks.plain, 2, 'Attack twice is two attacks, as before');
});

test('a slow second press is a new press and the panel stays', async t => {
    const { dom, window, clicks, panel, press } = await fixture();
    t.after(() => dom.window.close());
    press('opens');
    await wait(window.NoDoublePress.TAP_MS + 120);
    press('opens');
    assert.equal(clicks.opens, 2);
    assert.equal(panel.classList.contains('hidden'), false);
});

test('two quick presses on the world ask for the words card', async t => {
    const { dom, window, press, words } = await fixture();
    t.after(() => dom.window.close());
    press('world');
    await wait(20);
    press('world');
    assert.equal(words(), 1);
});

test('a double press on a panel background opens nothing at all', async t => {
    const { dom, window, panel, press, words } = await fixture();
    t.after(() => dom.window.close());
    panel.classList.remove('hidden');
    press(panel);
    await wait(20);
    press(panel);
    assert.equal(words(), 0, 'the words card does not land on a panel');
    assert.equal(panel.classList.contains('hidden'), false, 'and the panel stays as it was');
});

test('the gesture interface keeps its own double tap', async t => {
    const { dom, window, clicks, panel, press } = await fixture();
    t.after(() => dom.window.close());
    window.document.documentElement.dataset.interfaceMode = 'blind';
    press('opens');
    await wait(20);
    press('opens');
    assert.equal(clicks.opens, 2);
    assert.equal(panel.classList.contains('hidden'), false);
});

test('a press on one button then another is not a double press', async t => {
    const { dom, window, clicks, press } = await fixture();
    t.after(() => dom.window.close());
    press('opens');
    await wait(20);
    press('plain');
    assert.equal(clicks.plain, 1);
    assert.equal(window.NoDoublePress.Presses.last.target.id, 'plain');
});
