/**
 * The narrator's voice in the installed app.
 *
 * The page has no speech engine of its own inside a wrapped web view, so
 * `native-tts-v782.js` puts one where the game expects it. These tests stand a
 * fake Android engine behind it and check the three things the narrator depends
 * on: lines are read in order, each line reports its own end, and a cancelled
 * line stops instead of talking over the next one.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile(new URL('../native-tts-v782.js', import.meta.url), 'utf8');

const settle = () => new Promise(resolve => setTimeout(resolve, 30));

async function boot() {
    const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', url: 'https://game.test/' });
    const w = dom.window;
    const spoken = [];
    const events = new Map();
    const plugin = {
        speak: request => {
            spoken.push({ text: request.text, id: request.id, lang: request.lang, rate: request.rate });
            return Promise.resolve({ id: request.id });
        },
        stop: () => { spoken.push({ text: '__stop__' }); return Promise.resolve(); },
        voices: () => Promise.resolve({ voices: [
            { name: 'English India', lang: 'en-IN', network: false },
            { name: 'Hindi', lang: 'hi-IN', network: true }
        ] }),
        addListener: (name, handler) => { events.set(name, handler); return { remove() {} }; }
    };
    w.Capacitor = { platform: 'android', isNativePlatform: () => true, Plugins: { Speech: plugin } };
    w.eval(source);
    await settle();
    return { w, spoken, events };
}

test('the page gains a speech engine without TalkBack or any browser support', async () => {
    const { w } = await boot();
    assert.equal(typeof w.speechSynthesis.speak, 'function');
    assert.equal(typeof w.SpeechSynthesisUtterance, 'function');
    const utterance = new w.SpeechSynthesisUtterance('Say this');
    assert.equal(utterance.text, 'Say this');
    assert.equal(w.speechSynthesis.speaking, false);
});

test('the voices the phone reports are the voices the game is offered', async () => {
    const { w } = await boot();
    const voices = w.speechSynthesis.getVoices();
    assert.equal(voices.length, 2, 'both phone voices reach the game');
    assert.deepEqual(voices.map(voice => voice.lang).sort(), ['en-IN', 'hi-IN']);
    assert.equal(voices[0].localService, false, 'the richer network voice is picked first');
    assert.equal(voices[0].default, true, 'and it is the default voice');
    assert.equal(voices.some(voice => voice.localService), true, 'the installed voice stays available');
});

test('a network voice that cannot speak falls back to the phone voice instead of going silent', async () => {
    const { w, spoken, events } = await boot();
    const utterance = new w.SpeechSynthesisUtterance('Read this twice');
    const errors = [];
    utterance.onerror = event => errors.push(event);
    w.speechSynthesis.speak(utterance);
    await settle();
    assert.equal(spoken.length, 1);
    events.get('speechError')({ id: utterance.__id, error: 'network' });
    await settle();
    assert.equal(spoken.length, 2, 'the same line is offered again');
    assert.equal(spoken[1].text, 'Read this twice');
    events.get('speechEnd')({ id: utterance.__id });
    await settle();
    assert.equal(errors.length, 0, 'the listener is not told the line failed when it was read');
});

test('two lines are read one after the other, each with its own start and end', async () => {
    const { w, spoken, events } = await boot();
    const order = [];
    const first = new w.SpeechSynthesisUtterance('one');
    first.onstart = () => order.push('start-1');
    first.onend = () => order.push('end-1');
    const second = new w.SpeechSynthesisUtterance('two');
    second.onstart = () => order.push('start-2');
    second.onend = () => order.push('end-2');
    w.speechSynthesis.speak(first);
    w.speechSynthesis.speak(second);
    await settle();
    assert.equal(spoken.length, 1, 'the second line waits for the first');
    assert.equal(spoken[0].text, 'one');
    assert.ok(order.includes('start-1'));
    events.get('speechEnd')({ id: first.__id });
    await settle();
    assert.equal(spoken.length, 2, 'the second line starts after the first ends');
    assert.equal(spoken[1].text, 'two');
    events.get('speechEnd')({ id: second.__id });
    await settle();
    assert.equal(order.join(','), 'start-1,end-1,start-2,end-2');
    assert.equal(w.speechSynthesis.speaking, false);
});

test('the language and the rate the game asks for reach the engine', async () => {
    const { w, spoken } = await boot();
    const utterance = new w.SpeechSynthesisUtterance('telugu sentence');
    utterance.lang = 'te-IN';
    utterance.rate = 1.4;
    w.speechSynthesis.speak(utterance);
    await settle();
    assert.equal(spoken[0].lang, 'te-IN');
    assert.equal(spoken[0].rate, 1.4);
});

test('cancelling stops the line instead of letting it talk over the next one', async () => {
    const { w, spoken } = await boot();
    const ended = [];
    const first = new w.SpeechSynthesisUtterance('long line');
    first.onend = () => ended.push('first');
    const second = new w.SpeechSynthesisUtterance('never read');
    second.onend = () => ended.push('second');
    w.speechSynthesis.speak(first);
    w.speechSynthesis.speak(second);
    await settle();
    w.speechSynthesis.cancel();
    await settle();
    assert.ok(spoken.some(entry => entry.text === '__stop__'), 'the engine was told to stop');
    assert.equal(spoken.filter(entry => entry.text === 'never read').length, 0, 'the queued line is dropped');
    assert.equal(ended.length, 2, 'both lines report their end, so the game queue is not stuck');
    assert.equal(w.speechSynthesis.speaking, false);
});

test('a paused sentence is read again rather than lost', async () => {
    const { w, spoken } = await boot();
    const utterance = new w.SpeechSynthesisUtterance('half a sentence');
    w.speechSynthesis.speak(utterance);
    await settle();
    assert.equal(spoken.filter(entry => entry.text === 'half a sentence').length, 1);
    w.speechSynthesis.pause();
    await settle();
    assert.equal(w.speechSynthesis.paused, true);
    w.speechSynthesis.resume();
    await settle();
    assert.equal(spoken.filter(entry => entry.text === 'half a sentence').length, 2, 'the line is spoken again from the start');
    assert.equal(w.speechSynthesis.paused, false);
});

test('an engine that fails reports the failure instead of hanging the queue', async () => {
    const dom = new JSDOM('<!doctype html><html><body></body></html>', { runScripts: 'outside-only', url: 'https://game.test/' });
    const w = dom.window;
    w.Capacitor = {
        platform: 'android',
        isNativePlatform: () => true,
        Plugins: { Speech: {
            speak: () => Promise.reject(new Error('engine error')),
            stop: () => Promise.resolve(),
            voices: () => Promise.resolve({ voices: [] }),
            addListener: () => ({ remove() {} })
        } }
    };
    w.eval(source);
    const utterance = new w.SpeechSynthesisUtterance('impossible line');
    const seen = [];
    utterance.onerror = event => seen.push(event.error);
    utterance.onend = () => seen.push('end');
    w.speechSynthesis.speak(utterance);
    await settle();
    assert.ok(seen.includes('engine error'), 'the error is reported to the caller');
    assert.ok(seen.includes('end'), 'and the line still ends, so nothing waits forever');
    assert.equal(w.speechSynthesis.speaking, false);
});
