// 8.21.0 — every hero's progress is saved with the hero and restored on load.
// Palace quests and blessings (sacred), houses, economy, spell mastery and
// achievements used to live only in memory, so a reload or sign-in lost them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const game = await readFile(new URL('../game.js', import.meta.url), 'utf8');

test('the hero save carries the sacred, housing and economy state', () => {
    const keys = /PROGRESS_KEYS:\s*\[([\s\S]*?)\]/.exec(game);
    assert.ok(keys, 'a list of per-hero progress keys exists');
    for (const key of ['sacred', 'housing', 'economy', 'spellMastery', 'achievements']) {
        assert.match(keys[1], new RegExp(`'${key}'`), `${key} is saved with the hero`);
    }
});

test('getSaveData writes the progress block, and the loader restores it', () => {
    assert.match(game, /progress:\s*this\.progressSnapshot\(\)/);
    assert.match(game, /this\.restoreProgress\(data\.progress\)/);
});

test('progress is copied as plain data, so a save never shares live objects', () => {
    assert.match(game, /JSON\.parse\(JSON\.stringify\(value\)\)/);
});
