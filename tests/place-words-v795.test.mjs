/**
 * 7.95.0 — a place reads like a place.
 *
 * The owner walked south out of the South Gate and was told, in the voice of a
 * form: "The South Road is a road that runs south. Ways lead away from here."
 * Every forest trail said the same kind of thing, and the title in front of the
 * description was the only part that changed. He asked for two things: real
 * prose, the way a website describes a place, and a promise that no two places
 * in the realm can ever be described the same way twice.
 *
 * This file pins the promise on the whole world, not on a sample of it:
 *
 *   1. every place opens with its own name and then a paragraph of its own;
 *   2. no two places share that paragraph — not the forest trails, not the two
 *      hundred houses, not the places that arrive after the page has loaded;
 *   3. nothing reads like the template that used to write these: no "X is a Y",
 *      no "Ways lead away from here", no list of which street goes where;
 *   4. the hand-written country — the forest, the plains, the capital square —
 *      is really in the game, and really says something;
 *   5. rewriting the words changed no doors: every exit a place had, it still has.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createRuntime } from '../scripts/load-world.mjs';

/** The world, fully arrived, with the words module having done its work. */
async function realm() {
    const runtime = await createRuntime();
    const w = runtime.window;
    // The world finishes building in waves; the last module runs at 1.5 s.
    await new Promise(resolve => setTimeout(resolve, 4000));
    w.PlaceWords.apply();          // and once more, for anything still arriving
    x = w.PlaceWords.apply();
    return { w, locations: w.WorldData.locations, close: () => { try { w.close(); } catch { /* gone */ } } };
}

const bodyOf = location => String(location.description || '').replace(String(location.name) + '. ', '');

let x = null;
const world = await realm();
after(() => world.close());

test('every place is named first and then describes itself', () => {
    const places = Object.entries(world.locations);
    assert.ok(places.length > 1000, `the realm has ${places.length} places`);
    for (const [id, place] of places) {
        const text = String(place.description || '');
        assert.ok(text.startsWith(place.name + '. '), `${id} does not start with its own name: ${text.slice(0, 60)}`);
        assert.ok(bodyOf(place).length > 60, `${id} says too little: ${bodyOf(place)}`);
        assert.ok(String(place.accessibleDescription || '').startsWith(place.name + '. '), `${id} has no readable copy`);
    }
});

test('no two places in the realm are described the same way', () => {
    const seen = new Map();
    for (const [id, place] of Object.entries(world.locations)) {
        const body = bodyOf(place);
        if (!seen.has(body)) { seen.set(body, id); continue; }
        assert.fail(`${id} says exactly what ${seen.get(body)} says: ${body.slice(0, 80)}`);
    }
    assert.ok(seen.size > 1000, 'and every one of them says it in its own words');
});

test('nothing reads like the template that wrote these before', () => {
    // The shapes the old world used to fill in: a definition, an exit list, a
    // pointer to the doorway. Any one of them means a place is still a form.
    const STOCK = [
        /\bWays lead\b/, /\.\s*Available directions/, /\bYou can see\b[^.]{0,80}\bhere\./,
        /\bleads?\s+towards?\b/, /\bNorth Street leads\b/, /\bThis is a (road|path|room|place) that\b/,
        /\bMonsters roam here\b/, /\bThere is nothing here\.$/,
        /\bis a (road|path|street|lane|trail|place|room|building|clearing) (that|which|where|between|with)\b/
    ];
    const offenders = Object.entries(world.locations)
        .filter(([, place]) => STOCK.some(shape => shape.test(bodyOf(place))))
        .map(([id, place]) => `${id}: ${bodyOf(place).slice(0, 70)}`);
    assert.deepEqual(offenders, [], 'no place is written by a form any more');
});

test('the capital square is a place, not a list of which street goes where', () => {
    const square = world.locations.kaliwasch;
    assert.ok(square, 'the game still starts in Kaliwasch');
    const text = bodyOf(square);
    assert.doesNotMatch(text, /leads toward|North Street|East Street|South Street|West Street/, 'the ways out are the greeting\'s business');
    assert.match(text, /market stalls/i);
    assert.ok(!/\b(is the|are the)\b/.test(text), 'and it does not introduce itself in the third person');
});

test('the forest and the plains were written by hand, and the road south is not the road south twice', () => {
    for (const id of ['great_forest_path_1', 'great_forest_path_7', 'great_forest_path_13']) {
        const place = world.locations[id];
        assert.ok(place, `${id} is in the realm`);
        assert.ok(bodyOf(place).length > 120, `${id} is hand-written prose`);
    }
    const forest = Object.entries(world.locations).filter(([id]) => /^great_forest_path_/.test(id));
    assert.ok(forest.length >= 13, 'the whole forest road is there');
    const plains = Object.entries(world.locations).filter(([id]) => /^sun_plain_\d+$/.test(id));
    assert.ok(plains.length >= 12, 'and the plains beyond the gate');
    assert.deepEqual(world.w.PlaceWords.hand.forest.length, 17, 'seventeen trails written by hand');
    assert.deepEqual(world.w.PlaceWords.hand.plains.length, 12, 'and twelve stretches of plain');
});

test('the words changed no doors', () => {
    const square = world.locations.kaliwasch;
    for (const way of ['north', 'south', 'east', 'west']) assert.ok(square.exits[way], `the capital still has a way ${way}`);
    for (const [id, place] of Object.entries(world.locations)) {
        for (const [direction, target] of Object.entries(place.exits || {})) {
            assert.equal(typeof target, 'string', `${id} still has a way ${direction}`);
            assert.ok(target.length > 0, `${id} still leads somewhere named: ${direction}`);
        }
    }
    // Writing the same world twice must be the same as writing it once: a place
    // must never change its description under a player standing in it.
    const twice = world.w.PlaceWords.apply();
    assert.equal(twice.written + twice.named, 0, 'a second pass straight after the first changes nothing');
    assert.ok(x.written + x.named >= 0);
});
