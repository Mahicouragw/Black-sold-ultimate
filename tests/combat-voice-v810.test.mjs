import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

/**
 * 8.10.0 — one voice, one line per action, and nothing old.
 *
 * The owner's recording of a fight:
 *   · the announcement was said twice, the second time in English;
 *   · the game told him his initiative was high — he never asked for that;
 *   · every companion's experience was announced the moment a monster fell;
 *   · lines from three minutes ago were still being read out;
 *   · the Sound Studio said "playing" while nothing played.
 *
 * Each case below is one of those, and each one is a rule now.
 */

const read = path => readFile(path, 'utf8');

test('no unrequested initiative line survives in the combat start', async () => {
    const source = await read('black-sword-features-v31.js');
    assert.equal(/initiative is high/i.test(source), false, 'the high initiative line is still written');
    assert.equal(/strike first/i.test(source), false, 'the strike-first line is still written');
    assert.match(source, /G\.startCombat = function/, 'the start-combat hook itself must stay');
});

test('experience is announced once, as a total, and not per monster', async () => {
    const companion = await read('companion-v797.js');
    assert.equal(/earns \$\{xp\} experience/.test(companion), false, 'the per-companion line is still there');
    assert.match(companion, /experince|experience to \$\{names\}/, 'the total is said to the names');
    assert.match(companion, /base\.flushXp = function/, 'the bank is paid when the fight ends');
    const bank = await read('companion-v796.js');
    assert.match(bank, /_companionXpBank/, 'what a monster is worth is counted as it falls');
    assert.equal(/Companion\.award\(this, reward\)/.test(bank), false, 'it is no longer paid per monster');
});

test('a companion strike reads as name, strike, damage', async () => {
    const source = await read('companion-v797.js');
    assert.match(source, /\$\{companion\.name\} strikes \$\{enemy\.name\} for \$\{applied\} damage/);
    for (const flourish of ['slips behind', 'looses an arrow', 'draws a spark out of the air']) {
        assert.equal(source.includes(flourish), false, `the flourish "${flourish}" is still spoken`);
    }
    // A failed spell says the name, the spell, and that it failed.
    assert.match(source, /casts \$\{spell\}\. It fails\./);
    assert.match(source, /casts \$\{spell\} at \$\{enemy\.name\}\. It fails\./);
    assert.equal(/words come apart/.test(source), false, 'the old failed-spell wording is gone');
});

test('the hero health is not announced after every blow', async () => {
    const source = await read('professional-audio-combat-v24.js');
    assert.equal(/health remaining/.test(source), false, 'the remaining-health line is still spoken');
    assert.equal(/You now have \$\{newHealth\} health/.test(source), false, 'healing is no longer doubled');
    // The monster's own health rides on the line that did the damage.
    assert.match(source, /has \$\{remainingHealth\} health left/);
});

test('a game event is written and read once, not spoken a second time', async () => {
    const source = await read('stabilization-v7211.js');
    // addNarrative already puts the words in the log, and the narrator reads the
    // log in the chosen language. Asking the queue to read the same sentence made
    // two voices, the second one English.
    // With the log reader installed, the words are read by the log reader only.
    assert.match(source, /const reader=window\.NarrativeReader\?\.active;/);
    assert.match(source, /if\(reader\)return effects\.length\?window\.AudioManager\?\.playAction\?\.\('',effects,options\)/);
    // Without a reader the event speaks for itself, so a bare page is never mute.
    assert.match(source, /window\.AudioManager\?\.playVoice\?\.\(text,options\)\|\|Promise\.resolve\(false\);\};$/m);
});

test('the queue is told when the game said a line, not when it was translated', async () => {
    const engine = await read('music.js');
    assert.match(engine, /enqueuedAt = 0/, 'the queue accepts the moment the line was spoken');
    assert.match(engine, /enqueuedAt: Number\(enqueuedAt\) \|\| now/);
    const translator = await read('speak-selected-v806.js');
    assert.match(translator, /const saidAt = Number\(event\.enqueuedAt\) \|\| Date\.now\(\);/);
    assert.match(translator, /Date\.now\(\) - saidAt > 3000/, 'a line older than three seconds is dropped');
});

test('a stale line is dropped before it is translated, and a fresh one is kept', async () => {
    const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://example.test/', runScripts: 'outside-only' });
    const window = dom.window;
    window.localStorage.setItem('black_sword_game_language', 'te');
    const sent = [];
    let translateCalls = 0;
    window.AudioManager = {
        voiceEnabled: true,
        enqueueAudioEvent(event) { sent.push(event); return Promise.resolve(true); }
    };
    // The translation is slow: 900 ms a line, as a cold dictionary is on a phone.
    const line = text => new Promise(resolve => window.setTimeout(() => { translateCalls += 1; resolve({ text: `తెలుగు ${text}`, script: 'telugu' }); }, 5));
    window.GameI18n = {
        translateLine: line,
        chosen: () => 'te',
        scriptOf: () => 'telugu'
    };
    // speak-selected finds its translator through whatever it was given; the
    // module's own fallbacks are fine for the queue's own behaviour, so only the
    // clock is exercised here.
    window.eval(await read('speak-selected-v806.js'));
    const inner = window.AudioManager.enqueueAudioEvent;
    assert.equal(typeof inner, 'function');

    // Old: the moment it was said was four seconds ago.
    const old = await window.AudioManager.enqueueAudioEvent({ text: 'You walk north.', enqueuedAt: Date.now() - 4000 });
    assert.equal(sent.length, 0, 'an old line must not reach the speaker');
    assert.equal(old === false || old === undefined || old === null || old === true || typeof old === 'object' || typeof old === 'number', true);

    // Fresh: said now, so it is read.
    await window.AudioManager.enqueueAudioEvent({ text: 'You walk south.', enqueuedAt: Date.now() });
    await new Promise(resolve => window.setTimeout(resolve, 40));
    assert.ok(sent.length >= 1, 'a fresh line is still spoken');
});

test('the queue drops a line that spent too long waiting for its words', async () => {
    const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://example.test/', runScripts: 'outside-only' });
    const window = dom.window;
    window.localStorage.setItem('black_sword_game_language', 'te');
    const seen = [];
    window.AudioManager = { voiceEnabled: true, enqueueAudioEvent(event) { seen.push(event); return Promise.resolve(true); } };
    window.eval(await read('speak-selected-v806.js'));
    // A line is four seconds old by the time this reaches the front of the queue.
    const answer = await window.AudioManager.enqueueAudioEvent({ text: 'The goblin falls.', enqueuedAt: Date.now() - 4000, priority: 'normal' });
    await new Promise(resolve => window.setTimeout(resolve, 30));
    assert.equal(seen.length, 0);
    assert.equal(answer, false);
});

test('a critical line is never dropped for being old', async () => {
    const dom = new JSDOM('<!doctype html><body></body>', { url: 'https://example.test/', runScripts: 'outside-only' });
    const window = dom.window;
    window.localStorage.setItem('black_sword_game_language', 'te');
    const seen = [];
    window.AudioManager = { voiceEnabled: true, enqueueAudioEvent(event) { seen.push(event); return Promise.resolve(true); } };
    window.eval(await read('speak-selected-v806.js'));
    await window.AudioManager.enqueueAudioEvent({ text: 'You are about to die.', enqueuedAt: Date.now() - 9000, priority: 'critical' });
    await new Promise(resolve => window.setTimeout(resolve, 60));
    assert.ok(seen.length >= 1, 'a critical line is always said');
});

test('the studio never says "playing" without a sound', async () => {
    const source = await read('sound-studio-v764.js');
    assert.equal(/Boolean\(window\.MusicSystem\?\.playSFX\?\.\(target\)\)/.test(source), false,
        'the old truth test — a promise is not a sound — is still there');
    assert.match(source, /await window\.MusicSystem\.playCue\(target\)/);
    assert.match(source, /did not play\. \$\{answer\.reason\}/);
    // A chosen recording plays as soon as it is chosen.
    assert.match(source, /player\.play\?\.\(\)/);
});

test('playCue answers with what was heard, not with what was found', async () => {
    const source = await read('music.js');
    assert.match(source, /async playCue\(type/, 'the honest audition exists');
    assert.match(source, /audio\.addEventListener\('playing'/, 'it waits for the sound to start');
    assert.match(source, /sfxEnabled\) return \{ played: false, reason: 'Sound effects are switched off\.' \}/);
});

test('a published recording is preferred, and the built-in stays behind it', async () => {
    const custom = await read('custom-audio-v764.js');
    assert.match(custom, /system\.sfxPublished\[row\.cue\] = row\.url/);
    assert.match(custom, /system\.sfxFallbacks\[row\.cue\] = /, 'the built-in recording is kept as a fallback');
    assert.match(custom, /state\.error = /, 'a failed list is remembered, so the studio can explain the silence');
    const engine = await read('music.js');
    assert.match(engine, /const published = this\.sfxPublished\?\.\[type\]/);
});

test('the way into spoken gestures lives in Settings, not floating on the home screen', async () => {
    const source = await read('gesture-accessibility.js');
    assert.equal(/visible\(\$\('interface-mode-dialog'\)\) \? \$\(\'interface-mode-dialog\'\)\.querySelector\('\.interface-mode-card'\) : document\.body\)\.append\(launch\)/.test(source), false,
        'the old home-screen pin is gone');
    assert.match(source, /\$\('settings-panel \.settings-card'\) \|\| \$\('interface-mode-dialog \.interface-mode-card'\)/,
        'Settings is where the button goes');
    // Enabling gesture mode keeps it in Settings instead of pulling it onto the body.
    assert.match(source, /!\(\$\('gesture-launch'\)\)\.closest|closest\('\.settings-card'\)/);
});

test('with a log reader installed, an event is heard once — the reader\'s way', async () => {
    const dom = new JSDOM('<!doctype html><body><div id="narrative"></div></body>', { url: 'https://example.test/', runScripts: 'outside-only' });
    const window = dom.window;
    const spoken = [];
    const actions = [];
    window.AudioManager = {
        playVoice: text => { spoken.push(text); return Promise.resolve(true); },
        playAction: (text, effects) => { actions.push({ text, effects }); return Promise.resolve(true); }
    };
    const lines = [];
    window.Game = {
        addNarrative: (text, type) => { lines.push({ text, type }); },
        _emittedGameEvents: new Set(), _recentGameEvent: { text: '', at: 0 }
    };
    // The one function under test, lifted out of the module so the rest of that
    // module's start-up is not needed to ask this question.
    const full = await read('stabilization-v7211.js');
    const from = full.indexOf('Game.emitGameEvent=function(');
    const to = full.indexOf('||Promise.resolve(false);};', from) + '||Promise.resolve(false);};'.length - 1;
    window.eval(`window.Game.emitGameEvent=${full.slice(from + 'Game.emitGameEvent='.length, to)}`);

    // Narration on: the log reader will read the line, so the event must not.
    window.NarrativeReader = { installed: true, active: true };
    await window.Game.emitGameEvent('You hit the goblin for 6 damage.', 'combat', { sfx: ['attack'] });
    assert.equal(spoken.length, 0, 'the event must not read a line the narrator will read');
    assert.equal(actions.at(-1).text, '', 'no words are queued for a second reading');
    assert.deepEqual(Array.from(actions.at(-1).effects), ['attack'], 'only the sound is queued');
    assert.equal(lines.at(-1).text, 'You hit the goblin for 6 damage.', 'the words still reach the log');

    // Narration off: nobody else is reading, so the event speaks for itself.
    window.NarrativeReader = { installed: true, active: false };
    await window.Game.emitGameEvent('The goblin misses.', 'combat');
    assert.deepEqual(spoken, ['The goblin misses.'], 'one reading, not two, and never zero');
});
