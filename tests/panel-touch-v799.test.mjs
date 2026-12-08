/**
 * 7.99.0 — a double tap is nothing to a sighted player.
 *
 * The owner: "సైటెడ్ వాళ్ళు … గేమ్ టాక్బ్యాక్ ఏం అవసరం ఉండదు" — sighted players play
 * the game the way a game is played, and a second tap must not open a narration
 * panel by itself. The gesture interface keeps its double tap: there it is the
 * layer's own word for "choose".
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile('panel-touch-v799.js', 'utf8');
const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

function page({ mode = 'sighted' } = {}) {
    const dom = new JSDOM(`<!doctype html><html data-interface-mode="${mode}"><body>
        <div class="panel"><button id="open-inventory">Bag</button><p id="text">words</p></div>
    </body></html>`, { runScripts: 'outside-only', url: 'https://mahicouragw.github.io/Black-sold-ultimate/' });
    const w = dom.window;
    pages.push(dom);
    w.eval(source);
    return { w, d: dom.window.document };
}

function press(d, element, detail) {
    const event = new d.defaultView.MouseEvent('click', { bubbles: true, cancelable: true, detail });
    let reached = false;
    element.addEventListener('click', () => { reached = true; }, { once: true });
    element.dispatchEvent(event);
    return { reached, event };
}

test('the second half of a double press never reaches the control', () => {
    const { w, d } = page();
    const button = d.getElementById('open-inventory');
    assert.equal(w.PanelTouch.Touches.swallow({ detail: 2, target: button, preventDefault() {}, stopPropagation() {} }), true);
    const second = press(d, button, 2);
    assert.equal(second.reached, false, 'the control never heard it');
});

test('a single press is left alone', () => {
    const { d } = page();
    const button = d.getElementById('open-inventory');
    const first = press(d, button, 1);
    assert.equal(first.reached, true, 'one press is one press');
});

test('two separate presses in a row are two presses, not a double click', () => {
    const { d } = page();
    const button = d.getElementById('open-inventory');
    let presses = 0;
    button.addEventListener('click', () => { presses += 1; });
    press(d, button, 1);
    press(d, button, 1);
    assert.equal(presses, 2, 'a player pressing Attack twice attacks twice');
});

test('text and empty space are not controls, and keep the browser\'s own behaviour', () => {
    const { w, d } = page();
    const paragraph = d.getElementById('text');
    assert.equal(w.PanelTouch.Touches.swallow({ detail: 2, target: paragraph, preventDefault() {}, stopPropagation() {} }), false);
});

test('in the gesture interface the double tap belongs to the gesture layer', () => {
    const { w, d } = page({ mode: 'blind' });
    const button = d.getElementById('open-inventory');
    assert.equal(w.PanelTouch.blind(), true);
    assert.equal(w.PanelTouch.Touches.swallow({ detail: 2, target: button, preventDefault() {}, stopPropagation() {} }), false);
    const second = press(d, button, 2);
    assert.equal(second.reached, true, 'blind players keep their double tap');
});

test('a double click on a panel is cancelled in the sighted interface', () => {
    const { d } = page();
    const panel = d.querySelector('.panel');
    const event = new d.defaultView.MouseEvent('dblclick', { bubbles: true, cancelable: true, detail: 2 });
    panel.dispatchEvent(event);
    assert.equal(event.defaultPrevented, true);
});
