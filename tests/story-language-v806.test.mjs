/**
 * 8.06.0 — a Telugu story is a Telugu story.
 *
 * The opening story and the palace announcements are recordings, and the
 * recordings are in English. With Telugu chosen the owner heard English over a
 * Telugu screen. Here the same words are spoken in the chosen language, and the
 * English recording is kept only for English — with one honest exception: if
 * the spoken line cannot be given at all, the recording plays rather than the
 * story falling silent.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { createRuntime } from '../scripts/load-world.mjs';

async function ready(t, { language = 'en', spoken = true } = {}) {
    const r = await createRuntime();
    t.after(() => r.dom.window.close());
    await wait(0);
    const w = r.window;
    const said = [];
    w.Narration.setLang(language);
    w.SayLanguage = {
        lang: () => language,
        line: async text => text,
        speak: async text => { said.push(text); return spoken; }
    };
    const audios = [];
    w.StoryIntro.state.audioFactory = src => {
        const element = {
            src, volume: 1, handlers: {},
            addEventListener(name, handler) { (this.handlers[name] ||= []).push(handler); },
            fire(name) { for (const handler of this.handlers[name] || []) handler(); },
            play() { setTimeout(() => this.fire('ended'), 0); return Promise.resolve(); }
        };
        audios.push(element);
        return element;
    };
    return { w, story: w.StoryIntro, said, audios };
}

test('with Telugu chosen the opening story is spoken, not the English recording', async t => {
    const { story, said, audios } = await ready(t, { language: 'te' });
    const done = await story.play();
    await wait(10);
    assert.equal(done, true);
    assert.equal(said.length, story.INTRO.length, 'every line is spoken');
    assert.equal(said.join('\n'), story.INTRO.map(line => line.text).join('\n'), 'the same words, in the chosen language');
    assert.equal(audios.length, 0, 'the English recording is not played');
});

test('a palace announcement follows the chosen language too', async t => {
    const { story, said, audios } = await ready(t, { language: 'hi' });
    assert.equal(await story.playQuest('royal_hunt'), true);
    await wait(10);
    assert.equal(said.length, 1);
    assert.match(said[0], /Royal Forest Hunt/);
    assert.equal(audios.length, 0);
});

test('with English chosen the recordings play exactly as before', async t => {
    const { story, said, audios } = await ready(t, { language: 'en' });
    await story.play();
    await wait(10);
    assert.equal(said.length, 0, 'nothing is spoken over the recording');
    assert.equal(audios.length, story.INTRO.length);
});

test('if the words cannot be spoken at all, the recording plays rather than silence', async t => {
    const { story, audios } = await ready(t, { language: 'te', spoken: false });
    await story.play();
    await wait(15);
    assert.equal(audios.length, story.INTRO.length, 'a silent story would be worse');
});
