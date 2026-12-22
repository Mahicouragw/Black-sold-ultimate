/**
 * 8.17.0 — the table that was never made.
 *
 * The owner's report was one sentence: notices arrive while the game is open and
 * never while it is closed. The daily reminder was a separate fault (8.16.0, the
 * alarm). This is the other half, and it was a one-line hole with a whole feature
 * behind it:
 *
 *   `server/sql/bsu_008_push_devices.sql` reads and writes `bsu_social.push_devices`
 *   in every function it defines, and nothing anywhere created that table. On a
 *   database built from these files the migration stopped at its first statement —
 *   "relation push_devices does not exist" — so `rpc_register_push` was never
 *   installed. The game asked the account to remember the phone's address, the
 *   account answered "function register_push is not available", the address stayed
 *   on the phone, and nothing on the server could ever be sent to it.
 *
 * These tests run the real SQL in a real PostgreSQL (in-process), so the hole
 * cannot come back quietly: the first test loads the files exactly as the release
 * notes tell the owner to, on a database that has nothing in it.
 */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const SQL = ['bsu_001_schema.sql', 'bsu_003_social_tables.sql', 'bsu_004_social_rules.sql',
    'bsu_005_social_functions.sql', 'bsu_008_push_devices.sql', 'bsu_009_push_selftest.sql'];

let pg;
let loaded = {};
const q = async (sql, params = []) => (await pg.query(sql, params)).rows;
const as = async (uid, sql, params = []) => {
    await q('select set_config($1, $2, false)', ['bsu.uid', uid]);
    return (await q(sql, params))[0]?.r ?? null;
};
/** An address shaped like the one Google gives: long, unbroken, no spaces. */
const ADDRESS = 'FcmToken-' + 'a1b2c3d4'.repeat(5);

before(async () => {
    pg = new PGlite();
    // Supabase's own furniture, so the deployed files run here unedited: the roles a
    // browser-facing request carries, and the schema the extensions live in.
    await pg.exec(`
        create schema if not exists extensions;
        do $$ declare name text; begin
            foreach name in array array['anon', 'authenticated', 'service_role'] loop
                if not exists (select 1 from pg_roles where rolname = name) then
                    execute format('create role %I nologin', name);
                end if;
            end loop;
        end $$;
        create or replace function extensions.gen_random_bytes(n int) returns bytea language sql as $f$
            select substring(decode(repeat(md5(random()::text), (n / 16) + 2), 'hex') from 1 for n) $f$;
    `);
    for (const file of SQL) {
        try {
            await pg.exec(await readFile(new URL(`../server/sql/${file}`, import.meta.url), 'utf8'));
            loaded[file] = '';
        } catch (thrown) {
            loaded[file] = String(thrown.message || thrown);
        }
    }
});

after(async () => { await pg?.close(); });

test('every migration the release notes tell the owner to run applies to an empty database', () => {
    for (const file of SQL) assert.equal(loaded[file], '', `${file} must apply: ${loaded[file]}`);
    assert.equal(loaded['bsu_008_push_devices.sql'], '');
});

test('the addresses have a table, and the columns the game writes are all there', async () => {
    const columns = await q(`select column_name from information_schema.columns
        where table_schema = 'bsu_social' and table_name = 'push_devices'`);
    const names = columns.map(row => row.column_name).sort();
    for (const column of ['id', 'uid', 'token', 'platform', 'created_at', 'updated_at', 'last_seen_at']) {
        assert.ok(names.includes(column), `push_devices.${column} must exist`);
    }
});

test('the table is closed: no policy, no browser privilege, one row per address', async () => {
    const [policy] = await q(`select count(*)::int as n from pg_policies
        where schemaname = 'bsu_social' and tablename = 'push_devices'`);
    assert.equal(policy.n, 0, 'a policy would open the addresses to a browser');
    const [rls] = await q(`select relrowsecurity as on from pg_class where oid = to_regclass('bsu_social.push_devices')`);
    assert.equal(rls.on, true);
    const [privilege] = await q(`select has_table_privilege('authenticated', 'bsu_social.push_devices', 'select') as can`);
    assert.equal(privilege.can, false, 'a signed-in browser must not read another player\'s phone');
});

test('an address is kept, proved, read by the sender, and forgotten', async () => {
    const saved = await as('zz-a', `select bsu_social.rpc_register_push($1::jsonb) as r`,
        [JSON.stringify({ token: ADDRESS, platform: 'android' })]);
    assert.equal(saved.saved, true);

    const again = await as('zz-a', `select bsu_social.rpc_register_push($1::jsonb) as r`,
        [JSON.stringify({ token: ADDRESS, platform: 'android' })]);
    assert.equal(again.saved, true);
    const [count] = await q(`select count(*)::int as n from bsu_social.push_devices where uid = 'zz-a'`);
    assert.equal(count.n, 1, 'the same phone is one row, not one per opening');

    const proof = await as('zz-a', `select bsu_social.rpc_push_test('{}'::jsonb) as r`);
    assert.equal(proof.requested, true, 'the settings screen can prove the way round');

    const targets = await q(`select * from public.bsu_push_targets(array['zz-a']::text[])`);
    assert.equal(targets.length, 1);
    assert.equal(targets[0].token, ADDRESS, 'the sender reads exactly what the phone gave');

    const forgotten = await as('zz-a', `select bsu_social.rpc_forget_push('{}'::jsonb) as r`);
    assert.equal(forgotten.forgotten, true);
    const [left] = await q(`select count(*)::int as n from bsu_social.push_devices where uid = 'zz-a'`);
    assert.equal(left.n, 0);
});

test('a phone that changes hands stops hearing from the account it left', async () => {
    await as('zz-old', `select bsu_social.rpc_register_push($1::jsonb) as r`, [JSON.stringify({ token: ADDRESS })]);
    await as('zz-new', `select bsu_social.rpc_register_push($1::jsonb) as r`, [JSON.stringify({ token: ADDRESS })]);
    const [holder] = await q(`select uid from bsu_social.push_devices where token = $1`, [ADDRESS]);
    assert.equal(holder.uid, 'zz-new');
    const old = await q(`select * from public.bsu_push_targets(array['zz-old']::text[])`);
    assert.equal(old.length, 0, 'the old account has nowhere to be reached any more');
});

test('one account keeps at most eight phones', async () => {
    for (let phone = 1; phone <= 10; phone += 1) {
        await as('zz-many', `select bsu_social.rpc_register_push($1::jsonb) as r`,
            [JSON.stringify({ token: `Phone-${String(phone).padStart(3, '0')}-${'x'.repeat(24)}` })]);
    }
    const [count] = await q(`select count(*)::int as n from bsu_social.push_devices where uid = 'zz-many'`);
    assert.equal(count.n, 8);
});

test('an address that is not an address is refused, and nobody is kept for nobody', async () => {
    const refused = await as('zz-a', `select bsu_social.rpc_register_push($1::jsonb) as r`,
        [JSON.stringify({ token: 'not an address at all' })]);
    assert.ok(refused && refused.__error, 'a token is a long unbroken string, or it is not kept');
    await assert.rejects(
        async () => as('', `select bsu_social.rpc_register_push($1::jsonb) as r`, [JSON.stringify({ token: ADDRESS })]),
        /sign in/i,
        'a request without a player keeps nothing'
    );
});

test('the database self-test passes and leaves nothing behind', async () => {
    const result = (await q(`select bsu_social.push_selftest() as r`))[0].r;
    assert.deepEqual(result.failed, [], `failed checks: ${JSON.stringify(result.failed)}`);
    assert.equal(result.crash, null);
    assert.ok(result.passed >= 15, `the self-test must check the whole way round, not ${result.passed} things`);
    assert.equal(result.left_behind, 0);
});

test('the game asks for exactly the names the migration installs', async () => {
    const page = await read('notifications-v790.js');
    const asked = [...page.matchAll(/client\.rpc\('([a-z_]+)'/g)].map(match => match[1]).sort();
    const migration = await read('server/sql/bsu_008_push_devices.sql');
    for (const name of asked) {
        assert.match(migration, new RegExp(`create or replace function bsu_social\\.rpc_${name}\\(`),
            `the game calls ${name}, so the database must install rpc_${name}`);
    }
    assert.ok(asked.includes('register_push'), 'the phone\'s address is kept with the account');
    assert.ok(asked.includes('push_test'), 'and the way round can be proved from Settings');
});

test('the sender has something to send to every kind of waiting thing', async () => {
    const sender = await read('server/function/bsu-push.ts');
    for (const table of ['friend_requests', 'guild_invites', 'combat_group_invites', 'chat_room_invites', 'messages']) {
        assert.ok(sender.includes(table), `${table} needs a notice, or a waiting player is never told`);
    }
    const data = await read('server/function/bsu-data.ts');
    assert.ok(data.includes("'push_test'"), 'the proof from Settings must reach the sender too');
});
