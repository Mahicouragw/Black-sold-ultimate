// One account, one hero per name — enforced in the database itself.
//
// The owner's account had six heroes and five of them were copies: the same
// name saved again from a guest slot, a cloud slot and a second device. These
// checks write rosters straight into the table, the way every device does, and
// then look at what the table really holds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from './helpers/online-test-backend.mjs';

const db = await createDatabase();
test.after(() => db.close());
const sql = async (text, params) => (await db.query(text, params)).rows;

const hero = (name, level, xp = 0, at = 0) => ({
    player: { name, level, xp, hp: 20, maxHp: 20 },
    inventory: [{ id: 'bread', quantity: level }],
    location: 'kaliwasch',
    savedAt: at
});
const save = async (uid, data) => {
    await sql('insert into bsu_social.game_saves(user_id, save_data) values ($1, $2::jsonb) on conflict (user_id) do update set save_data = excluded.save_data', [uid, JSON.stringify(data)]);
    return (await sql('select save_data from bsu_social.game_saves where user_id = $1', [uid]))[0].save_data;
};

test('two heroes with the same name collapse to the one furthest along', async () => {
    const saved = await save('dupe-1', {
        version: 2,
        owner: 'dupe-1',
        activeHeroId: 'guest_abc_hero_small',
        heroes: {
            guest_abc_hero_small: hero('Mahi Couragw', 3, 40, 1000),
            hero_big: hero('Mahi Couragw', 5, 204, 2000)
        }
    });
    const names = Object.keys(saved.heroes);
    assert.equal(names.length, 1, 'one hero is left');
    assert.equal(names[0], 'hero_big', 'the higher level is kept');
    assert.equal(saved.heroes.hero_big.inventory[0].quantity, 5, 'and its own progress comes with it');
    assert.equal(saved.activeHeroId, 'hero_big', 'the active hero points at the survivor');
});

test('a lower level does not win even when it was saved later', async () => {
    const saved = await save('dupe-2', {
        version: 2,
        owner: 'dupe-2',
        activeHeroId: 'new',
        heroes: {
            old: hero('Asha', 9, 100, 1000),
            new: hero('Asha', 4, 999, 9000)
        }
    });
    assert.deepEqual(Object.keys(saved.heroes), ['old'], 'level is what survives, not the clock');
});

test('equal level and experience fall back to the newest copy', async () => {
    const saved = await save('dupe-3', {
        version: 2,
        owner: 'dupe-3',
        heroes: {
            early: hero('Ravi', 2, 10, 1000),
            late: hero('Ravi', 2, 10, 5000)
        }
    });
    assert.deepEqual(Object.keys(saved.heroes), ['late']);
});

test('different names are left alone, and an unnamed hero is never merged', async () => {
    const saved = await save('dupe-4', {
        version: 2,
        owner: 'dupe-4',
        heroes: {
            a: hero('Asha', 4),
            b: hero('Ravi', 3),
            c: { player: { level: 1 }, inventory: [] },
            d: { player: { level: 1 }, inventory: [] }
        }
    });
    assert.deepEqual(Object.keys(saved.heroes).sort(), ['a', 'b', 'c', 'd'], 'nothing is thrown away');
});

test('names are compared without regard to case or stray spaces', async () => {
    const saved = await save('dupe-5', {
        version: 2,
        owner: 'dupe-5',
        heroes: {
            one: hero('  Mahi Couragw ', 6),
            two: hero('mahi couragw', 2)
        }
    });
    assert.deepEqual(Object.keys(saved.heroes), ['one'], 'the same name however it is typed');
});

test('an active hero that does not exist is pointed back at a real one', async () => {
    const saved = await save('dupe-6', {
        version: 2,
        owner: 'dupe-6',
        activeHeroId: 'gone',
        heroes: { here: hero('Mahi', 7) }
    });
    assert.equal(saved.activeHeroId, 'here', 'the game opens a hero that exists');
});

test('the surviving name is registered so no other player can take it', async () => {
    await save('owner-a', { version: 2, owner: 'owner-a', heroes: { h: hero('Goldfish', 8) } });
    const rows = await sql("select normalized_name, owner_id, hero_slot from bsu_social.hero_names where normalized_name = 'goldfish'");
    assert.equal(rows.length, 1, 'the name is owned once');
    assert.equal(rows[0].owner_id, 'owner-a');
    assert.equal(rows[0].hero_slot, 'h');
    // Another player cannot silently take it by saving a hero with that name.
    await save('owner-b', { version: 2, owner: 'owner-b', heroes: { x: hero('goldfish', 9) } });
    const after = await sql("select owner_id from bsu_social.hero_names where normalized_name = 'goldfish'");
    assert.equal(after.length, 1, 'still one owner');
    assert.equal(after[0].owner_id, 'owner-a', 'and it is still the first owner');
});

test('the repair pass can be run over the whole table', async () => {
    const result = await sql('select bsu_social.tidy_all_rosters() as checked');
    assert.ok(Number(result[0].checked) > 0, 'it walks over every save and reports how many it checked');
});
