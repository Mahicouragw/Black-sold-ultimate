/**
 * 7.86.0 — no machinery on the screen.
 *
 * The owner's complaint was blunt: players should never read the words of the
 * trade the game was built with. No "database", no "server", no "fallback", no
 * file names, no fingerprints — and the same holds in Telugu and Hindi, where a
 * translated sentence can smuggle the very word the English one lost.
 *
 * This test pins the audit that reads everything a player can see: the shipped
 * HTML, every string assigned to a text slot, every narration line, and every
 * translation dictionary. It also proves the audit is not toothless by feeding it
 * the sentences that were actually removed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    BANNED, findProblems, scriptText, stripExpressions, stripTags, sweep
} from '../scripts/audit-ui-wording.mjs';

test('no internal, development or machinery wording reaches a player', async () => {
    const { scanned, problems } = await sweep();
    assert.ok(scanned > 1500, `the sweep should read the whole game, read ${scanned}`);
    assert.deepEqual(
        problems.map(problem => `${problem.where}: "${problem.word}" in "${problem.text}"`),
        [],
        'player-facing text still names the machinery'
    );
});

test('the audit still recognises the sentences it removed', () => {
    const removed = [
        'Any online player at this location may take database-backed drops.',
        'The database is not reachable right now.',
        'The game server refused that: 403.',
        'You take Copper Ore from fallback ground loot.',
        'This build is not registered with Google yet (com.blacksword.ultimate, SHA-1 8E:BA:D5:1A).',
        'Signed in with Google. The online database cannot be reached right now.',
        'ఆన్‌లైన్ డేటాబేస్ ఇప్పుడు అందుబాటులో లేదు.',
        'गेम सर्वर ने जवाब नहीं दिया।',
        'Loading chat rooms. This is a placeholder until the API is ready.',
        'Tell the developer about error code 500 in online.js.'
    ];
    for (const text of removed) {
        assert.ok(findProblems(text).length > 0, `should have been flagged: ${text}`);
    }
});

test('the audit leaves the world\'s own words alone', () => {
    const kept = [
        'The estate agent in the market square wants three iron ingots.',
        'A mineral cache glints under the quarry wall.',
        'Your hero rests by the fire. The night passes.',
        'Chat messages automatically expire after five minutes. The game refuses links, threats, harassment, abusive content and spam.',
        'Anything lying here can be taken by any hero who passes this way, and what nobody takes fades within the hour.',
        'ఆట రికార్డులు ఇప్పుడు అందుబాటులో లేవు, కాబట్టి మీరు ఈ పరికరంలో ఆడుతున్నారు.',
        'ऑनलाइन खेल उपलब्ध नहीं है।'
    ];
    for (const text of kept) {
        assert.deepEqual(findProblems(text).map(p => p.word), [], `should have been kept: ${text}`);
    }
});

test('long markup templates are read as sentences, not as one blob', () => {
    const source = [
        'content.innerHTML=`<h4>Public Ground Loot</h4>',
        '${drops.map(d=>`<div class="row"><span>${d.name}</span></div>`).join("")}',
        '<p>Anything lying here can be taken by any hero who passes.</p>`;'
    ].join('');
    const text = scriptText(source).join(' | ');
    assert.match(text, /Public Ground Loot/);
    assert.match(text, /Anything lying here can be taken by any hero who passes\./);
    // The tag's attributes are not words a player reads.
    assert.doesNotMatch(text, /class="row"/);
});

test('expressions are removed with brace counting, so nested templates survive', () => {
    const stripped = stripExpressions('a ${list.map(x => `<b>${x}</b>`).join("")} b');
    assert.equal(stripped.trim(), 'a  b');
    assert.equal(stripTags('<p onclick="Game.take(1)">Take</p>').trim(), 'Take');
});

test('translation dictionaries are treated as player text', () => {
    const source = "'hall.error.other': ['That move was not allowed.', 'आगे बढ़ें।'],";
    const strings = scriptText(source);
    assert.ok(strings.some(text => text.includes('That move was not allowed')), 'English entry read');
    assert.ok(strings.some(text => text.includes('आगे बढ़ें')), 'Hindi entry read');
    assert.ok(findProblems("'hall.error.other': ['The game server refused that.'],").length > 0);
});

test('every banned family is covered by at least one rule', () => {
    const families = ['database', 'server', 'provider-names', 'debug-talk', 'agent-talk', 'fingerprints', 'localized-machinery', 'file-names'];
    const names = BANNED.map(rule => rule.name);
    for (const family of families) assert.ok(names.includes(family), `${family} rule must exist`);
});
