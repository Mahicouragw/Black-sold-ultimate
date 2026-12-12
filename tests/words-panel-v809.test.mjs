import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

/**
 * 8.09.0 — the double tap opens the words, not the log.
 *
 * <p>The owner asked for a small dictionary and settings card on a double tap,
 * in the language he chose, and for the text-narration panel to stay shut. These
 * cases drive the real module.
 */
const source = await readFile('words-panel-v809.js', 'utf8');

function fixture({ language = 'en' } = {}) {
    const dom = new JSDOM('<!doctype html><body><button id="real-button">Attack</button></body>', {
        url: 'https://example.test/Black-sold-ultimate/', runScripts: 'outside-only', pretendToBeVisual: true
    });
    const window = dom.window;
    window.localStorage.setItem('black_sword_game_language', language);
    window.AudioManager = { voiceEnabled: true, setVoiceEnabled(value) { this.voiceEnabled = value; } };
    window.Game = { processCommand(cmd) { this.last = cmd; return true; }, closePanels() {} };
    window.eval(source);
    return { dom, window, panel: window.WordsPanel };
}

test('the card carries the words in the chosen language', async t => {
    const { dom, window, panel } = fixture({ language: 'te' });
    t.after(() => dom.window.close());
    const sheet = panel.Panel.paint('te');
    assert.match(sheet.querySelector('#words-panel-title').textContent, /పదాలు/);
    const rows = sheet.querySelectorAll('#words-panel-list .words-row');
    assert.equal(rows.length, panel.WORDS.length);
    assert.ok(rows.length >= 12, 'a dictionary worth opening');
    assert.match(sheet.textContent, /మంత్రం/, 'the spell line is in Telugu');
    assert.doesNotMatch(sheet.textContent, /Look around where you stand/, 'no English body is left behind');
    assert.equal(window.WordsPanel.lang(), 'te');
});

test('Hindi is Hindi, and nothing is a placeholder', async t => {
    const { dom, panel } = fixture({ language: 'hi' });
    t.after(() => dom.window.close());
    const sheet = panel.Panel.paint('hi');
    assert.match(sheet.querySelector('#words-panel-title').textContent, /शब्द/);
    for (const row of panel.WORDS) {
        assert.equal(row.meaning.length, 3, `${row.word} must exist in all three languages`);
        assert.ok(row.meaning.every(line => String(line).trim().length > 3), `${row.word} has an empty line`);
    }
});

test('a double press on the world opens it; a double press on a button does not', async t => {
    const { dom, window, panel } = fixture();
    t.after(() => dom.window.close());
    const second = target => {
        const event = new window.MouseEvent('click', { bubbles: true, detail: 2 });
        target.dispatchEvent(event);
        return event;
    };
    assert.equal(panel.Panel.isOpen(), false);
    second(window.document.body);
    assert.equal(panel.Panel.isOpen(), true, 'the world answers a double press');
    panel.Panel.close();
    second(window.document.getElementById('real-button'));
    assert.equal(panel.Panel.isOpen(), false, 'a control keeps its own two presses');
});

test('the start screen is left alone', async t => {
    const { dom, window, panel } = fixture();
    t.after(() => dom.window.close());
    window.Game.state = { screen: 'title-screen' };
    window.document.body.dispatchEvent(new window.MouseEvent('click', { bubbles: true, detail: 2 }));
    assert.equal(panel.Panel.isOpen(), false);
    window.Game.state.screen = 'game-screen';
    window.document.body.dispatchEvent(new window.MouseEvent('click', { bubbles: true, detail: 2 }));
    assert.equal(panel.Panel.isOpen(), true);
});

test('the gesture interface keeps its own double tap', async t => {
    const { dom, window, panel } = fixture();
    t.after(() => dom.window.close());
    window.document.documentElement.dataset.interfaceMode = 'blind';
    assert.equal(panel.gestureMode(), true);
    assert.equal(panel.Panel.open(), false);
    const event = new window.MouseEvent('click', { bubbles: true, detail: 2 });
    window.document.body.dispatchEvent(event);
    assert.equal(panel.Panel.isOpen(), false);
});

test('the dot and the spoken word are the other two doors', async t => {
    const { dom, window, panel } = fixture();
    t.after(() => dom.window.close());
    const dot = window.document.getElementById('words-dot');
    assert.ok(dot, 'the discreet dot exists');
    dot.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert.equal(panel.Panel.isOpen(), true);
    panel.Panel.close();
    window.Game.processCommand('words');
    assert.equal(panel.Panel.isOpen(), true, 'say words and it opens');
    panel.Panel.close();
    window.Game.processCommand('look');
    assert.equal(window.Game.last, 'look', 'every other command is passed through untouched');
});

test('Escape closes it, and the voice control turns the voice off', async t => {
    const { dom, window, panel } = fixture();
    t.after(() => dom.window.close());
    panel.Panel.open();
    window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(panel.Panel.isOpen(), false);

    panel.Panel.open();
    const voice = window.document.getElementById('words-voice');
    voice.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert.equal(window.AudioManager.voiceEnabled, false);
    assert.equal(voice.getAttribute('aria-pressed'), 'false');
    voice.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    assert.equal(window.AudioManager.voiceEnabled, true);
});
