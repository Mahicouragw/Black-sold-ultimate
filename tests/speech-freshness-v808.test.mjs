import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

/**
 * 8.08.0 — a queue that cannot run behind the game.
 *
 * <p>The owner's words: a fast round of decorating the tree, the dog barking and
 * the narration used to pile up, and the game went on reading "పప్పా పప్పా" a
 * minute later. A line that waited more than three seconds is no longer news.
 * These cases drive the real `music.js` and count what is left in the queue.
 */
async function managerFixture() {
    const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://example.test/Black-sold-ultimate/', runScripts: 'outside-only', pretendToBeVisual: true });
    const window = dom.window;
    window.Audio = class {
        constructor() { this.dataset = {}; this.paused = true; this.volume = 1; this.currentTime = 0; this.duration = 0.01; this.loop = false; this.listeners = {}; }
        addEventListener(type, listener) { (this.listeners[type] ||= new Set()).add(listener); }
        removeEventListener(type, listener) { if (listener) this.listeners[type]?.delete(listener); }
        removeAttribute() {} load() {} pause() { this.paused = true; } play() { this.paused = false; return Promise.resolve(); }
    };
    window.AudioContext = class {
        constructor() { this.state = 'running'; this.destination = {}; }
        createGain() { return { gain: { value: 1 }, connect() {} }; }
        createBufferSource() { return { buffer: null, playbackRate: { value: 1 }, connect() {}, disconnect() {}, addEventListener() {}, start() {}, stop() {} }; }
        decodeAudioData() { return Promise.resolve({ duration: 0.01 }); }
        resume() { return Promise.resolve(); }
        suspend() { return Promise.resolve(); }
    };
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    window.speechSynthesis = {
        getVoices: () => [{ name: 'English India', lang: 'en-IN' }],
        // Nothing finishes on its own: the queue keeps what the test puts in it.
        speak() {}, cancel() {}, addEventListener() {}
    };
    window.fetch = async () => ({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) });
    window.eval(await readFile('music.js', 'utf8'));
    return { dom, window, manager: window.AudioManager };
}

/** Put one line in the queue without letting the worker take it. */
function queue(manager, text, options = {}) {
    manager.voiceProcessing = true;
    const answered = manager.playVoice(text, options);
    manager.voiceProcessing = false;
    return answered;
}

test('a queued line carries the moment it was offered', async t => {
    const { dom, manager } = await managerFixture();
    t.after(() => dom.window.close());
    manager.init();
    manager.setVoiceEnabled(true, false);
    const before = Date.now();
    queue(manager, 'The tree takes the bell.');
    const [item] = manager.speechQueue;
    assert.ok(item, 'the line is in the queue');
    assert.ok(item.enqueuedAt >= before, 'the line remembers when it arrived');
});

test('lines older than three seconds are dropped before the next one is read', async t => {
    const { dom, manager } = await managerFixture();
    t.after(() => dom.window.close());
    manager.init();
    manager.setVoiceEnabled(true, false);
    queue(manager, 'The dog barks.');
    queue(manager, 'A bell goes on the tree.');
    queue(manager, 'The red ribbon goes on the tree.');
    const now = Date.now() + 5000;
    const dropped = manager.dropStale(now);
    assert.equal(dropped, 2, 'the two oldest lines are history');
    assert.equal(manager.speechQueue.length, 1, 'the newest line is still said once');
    assert.match(manager.speechQueue[0].text, /red ribbon/);
});

test('a fresh line behind the stale ones is kept, and the stale ones go', async t => {
    const { dom, manager } = await managerFixture();
    t.after(() => dom.window.close());
    manager.init();
    manager.setVoiceEnabled(true, false);
    queue(manager, 'Old news one.');
    queue(manager, 'Old news two.');
    const fresh = { text: 'You are at the tree.' };
    manager.speechQueue.push({
        text: fresh.text, language: 'en-IN', lang: 'en-US', priority: 'normal', pitch: 1, rate: 1,
        enqueuedAt: Date.now() + 4000, resolve() {}, cancelled: false, cancelSpeech: null, cancelEffect: null
    });
    assert.equal(manager.dropStale(Date.now() + 4100), 2);
    assert.equal(manager.speechQueue.length, 1);
    assert.match(manager.speechQueue[0].text, /tree/);
});

test('when everything is stale the oldest line is still said', async t => {
    const { dom, manager } = await managerFixture();
    t.after(() => dom.window.close());
    manager.init();
    manager.setVoiceEnabled(true, false);
    queue(manager, 'One.');
    queue(manager, 'Two.');
    // No fresh line behind them: the newest one is still spoken, the rest go.
    assert.equal(manager.dropStale(Date.now() + 60000), 1);
    assert.equal(manager.speechQueue.length, 1);
    assert.match(manager.speechQueue[0].text, /Two/);
});

test('a critical line is never thrown away as stale', async t => {
    const { dom, manager } = await managerFixture();
    t.after(() => dom.window.close());
    manager.init();
    manager.setVoiceEnabled(true, false);
    const line = (text, priority, age) => ({
        text, language: 'en-IN', lang: 'en-US', priority, pitch: 1, rate: 1,
        enqueuedAt: Date.now() - age, resolve() {}, cancelled: false, cancelSpeech: null, cancelEffect: null
    });
    manager.speechQueue.push(line('You have fallen.', 'critical', 12000));
    manager.speechQueue.push(line('Old blow.', 'normal', 9000));
    manager.speechQueue.push(line('Now.', 'normal', 0));
    manager.dropStale(Date.now() + 8000);
    assert.equal(manager.speechQueue.length, 2, 'the fall is still said');
    assert.match(manager.speechQueue[0].text, /fallen/);
});

test('the default window is the three seconds the owner asked for', async t => {
    const { dom, manager } = await managerFixture();
    t.after(() => dom.window.close());
    manager.init();
    manager.setVoiceEnabled(true, false);
    queue(manager, 'Two seconds old.');
    manager.speechQueue[0].enqueuedAt = Date.now() - 2000;
    manager.speechQueue.push({
        text: 'Newest.', language: 'en-IN', lang: 'en-US', priority: 'normal', pitch: 1, rate: 1,
        enqueuedAt: Date.now(), resolve() {}, cancelled: false, cancelSpeech: null, cancelEffect: null
    });
    // 8.23.0 — only the current event is read: an older line waiting behind a newer one is not read, whatever its age.
    assert.equal(manager.dropStale(), 1, 'a line older than the newest is not read');
    // A lone line is read even when it is old: nothing newer has replaced it.
    manager.speechQueue[0].enqueuedAt = Date.now() - 3100;
    assert.equal(manager.dropStale(), 0, 'a lone old line is still read');
    queue(manager, 'Older than three seconds.');
    manager.speechQueue[0].enqueuedAt = Date.now() - 3100;
    assert.equal(manager.dropStale(), 1, 'three seconds and more is history');
});
