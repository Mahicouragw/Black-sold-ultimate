// 7.93.0 — the sender.
//
// 7.92.0 gave the installed game an address from Google and answered a tap on a
// notice. This is the other half: the part that posts the notice, so one arrives
// while the game is closed.
//
// What must hold:
//   - only our own server may ask for a notice to be posted;
//   - the service-account text is used and never returned, logged or spoken;
//   - the short-lived pass is made from a correctly signed request and kept;
//   - an address Google calls dead is forgotten;
//   - every notice is written in the player's words, with no machinery in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createVerify, generateKeyPairSync } from 'node:crypto';

const senderSource = await readFile(new URL('../server/function/bsu-push.ts', import.meta.url), 'utf8');
const sender = await import('data:text/javascript;base64,' + Buffer.from(senderSource).toString('base64'));

const gatewaySource = await readFile(new URL('../server/function/bsu-data.ts', import.meta.url), 'utf8');
const gateway = await import('data:text/javascript;base64,' + Buffer.from(gatewaySource).toString('base64'));

/* ------------------------------------------------------------------ helpers */

const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = pair.privateKey.export({ type: 'pkcs8', format: 'pem' });
const account = {
    projectId: 'black-sword-ultimate-43c4d',
    clientEmail: 'sender@black-sword-ultimate-43c4d.iam.gserviceaccount.com',
    privateKey: pem
};
const SERVICE_KEY = 'service-key-for-tests';
const NOW = 1800000000000;

const reply = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

/** A fetcher that records every call and answers by URL. */
function recorder(answers = {}) {
    const calls = [];
    const fetcher = async (url, options = {}) => {
        calls.push({ url, options, body: options.body });
        for (const [match, answer] of Object.entries(answers)) if (url.includes(match)) return answer(calls.length, options);
        if (url.includes('oauth2')) return reply({ access_token: 'pass-1', expires_in: 3600 });
        if (url.includes('messages:send')) return reply({ name: 'projects/black-sword-ultimate-43c4d/messages/1' });
        return reply({});
    };
    fetcher.calls = calls;
    return fetcher;
}

const post = (body, headers = {}) => new Request('https://example.test/bsu-push', {
    method: 'POST', headers: { Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body)
});

/* -------------------------------------------------------------- the wording */

test('each kind of waiting thing gets its own notice, and the tap opens that part', () => {
    const friend = sender.compose({ table: 'friend_requests', actor: 'Sana' });
    assert.equal(friend.title, 'Sana wants to be friends');
    assert.equal(friend.body, 'Open the social hub to answer.');
    assert.equal(friend.route, 'social-panel');

    assert.deepEqual(sender.compose({ table: 'guild_invites', actor: 'Sana' }),
        { title: 'Sana invites you to a guild', body: 'Open the guild hall to answer.', route: 'guild-panel' });
    assert.equal(sender.compose({ table: 'chat_room_invites', actor: 'Sana' }).route, 'chat-rooms-panel');
    assert.equal(sender.compose({ table: 'combat_group_invites', actor: 'Sana' }).route, 'combat-panel');
});

test('a message notice carries a short, flat preview of what was written', () => {
    const long = 'w'.repeat(400);
    const notice = sender.compose({ table: 'messages', actor: 'Sana', row: { body: long } });
    assert.equal(notice.title, 'Sana wrote to you');
    assert.ok(notice.body.length <= 100, 'the preview is short enough for a phone banner');
    assert.ok(notice.body.endsWith('…'));

    const lines = sender.compose({ table: 'messages', actor: 'Sana', row: { body: 'line one\n\nline two' } });
    assert.equal(lines.body, 'line one line two', 'a banner never carries a line break');

    const empty = sender.compose({ table: 'messages', actor: 'Sana', row: {} });
    assert.equal(empty.body, 'Open the social hub to read it.');
});

test('a writer with no name is still a person, never a blank', () => {
    assert.equal(sender.compose({ table: 'friend_requests', actor: '   ' }).title, 'A hero wants to be friends');
    assert.equal(sender.compose({ table: 'friend_requests' }).title, 'A hero wants to be friends');
});

test('nothing a player reads mentions the machinery behind the notice', () => {
    const tables = ['friend_requests', 'guild_invites', 'combat_group_invites', 'chat_room_invites', 'messages', 'something-new'];
    const said = tables.map((table) => sender.compose({ table, actor: 'Sana', row: { body: 'hello' } }));
    said.push(sender.proofNotice());
    for (const notice of said) {
        for (const text of [notice.title, notice.body]) {
            assert.doesNotMatch(text, /push|token|FCM|firebase|database|server|null|undefined|fallback|endpoint|API/i, text);
        }
    }
});

test('the proof notice says what a notice looks like, and opens the notice panel', () => {
    const proof = sender.proofNotice();
    assert.equal(proof.title, 'Notices are working');
    assert.equal(proof.route, 'notifications-panel');
    assert.match(proof.body, /waiting for you/);
});

/* ------------------------------------------------------------- the sign-in */

test('the service-account text is read down to the three fields that are needed', () => {
    const read = sender.readAccount(JSON.stringify({ project_id: 'x-1', client_email: account.clientEmail, private_key: pem, extra: 'ignored' }));
    assert.deepEqual(Object.keys(read).sort(), ['clientEmail', 'privateKey', 'projectId']);
    assert.equal(read.projectId, 'x-1');
    assert.equal(read.extra, undefined);
});

test('a missing or half-written service account is refused, not guessed', () => {
    assert.throws(() => sender.readAccount('not json'));
    assert.throws(() => sender.readAccount(''));
    assert.throws(() => sender.readAccount(JSON.stringify({ client_email: 'nobody', private_key: pem })));
    assert.throws(() => sender.readAccount(JSON.stringify({ client_email: account.clientEmail, private_key: 'nothing' })));
});

test('the request Google accepts is signed by the key and asks for the notice scope only', async () => {
    const jwt = await sender.mintAssertion(account, { now: NOW });
    const [head, claims, signature] = jwt.split('.');
    assert.equal(head.length && claims.length && signature.length > 0, true);
    assert.deepEqual(JSON.parse(Buffer.from(head, 'base64url').toString()),
        { alg: 'RS256', typ: 'JWT' });
    const body = JSON.parse(Buffer.from(claims, 'base64url').toString());
    assert.equal(body.iss, account.clientEmail);
    assert.equal(body.aud, 'https://oauth2.googleapis.com/token');
    assert.equal(body.scope, 'https://www.googleapis.com/auth/firebase.messaging');
    assert.equal(body.exp - body.iat, 3600, 'the request is good for one hour');
    const check = createVerify('RSA-SHA256').update(`${head}.${claims}`).verify(pair.publicKey, Buffer.from(signature, 'base64url'));
    assert.equal(check, true, 'Google can tell this came from the service account');
});

test('a sign-in that was tampered with does not verify', async () => {
    const jwt = await sender.mintAssertion(account, { now: NOW });
    const [head, claims, signature] = jwt.split('.');
    const other = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(claims, 'base64url').toString()), scope: 'https://www.googleapis.com/auth/cloud-platform' }))
        .toString('base64url');
    assert.equal(createVerify('RSA-SHA256').update(`${head}.${other}`).verify(pair.publicKey, Buffer.from(signature, 'base64url')), false);
});

test('the short-lived pass is asked for once and then kept', async () => {
    const fetcher = recorder();
    const pass = sender.createPass(account, { fetcher, now: () => NOW });
    assert.equal(await pass(), 'pass-1');
    assert.equal(await pass(), 'pass-1', 'the same pass is reused');
    const asked = fetcher.calls.filter((call) => call.url.includes('oauth2'));
    assert.equal(asked.length, 1);
    assert.match(asked[0].body, /grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer/);
    assert.match(asked[0].body, /assertion=/);
});

test('a pass that cannot be had is an error, not an empty string sent to Google', async () => {
    const fetcher = async () => reply({ error: 'invalid_grant' }, 400);
    await assert.rejects(sender.createPass(account, { fetcher, now: () => NOW })());
    const empty = async () => reply({}, 200);
    await assert.rejects(sender.createPass(account, { fetcher: empty, now: () => NOW })());
});

/* --------------------------------------------------------------- the notice */

test('one message per phone, with the route as text for the tap', () => {
    const message = sender.messageFor({ token: 'phone-1', title: ' Sana wrote to you ', body: ' hello ', route: 'social-panel' });
    assert.equal(message.token, 'phone-1');
    assert.deepEqual(message.notification, { title: 'Sana wrote to you', body: 'hello' });
    assert.deepEqual(message.data, { route: 'social-panel' });
    assert.equal(message.android.priority, 'high');
    assert.equal(typeof message.data.route, 'string', 'every data value a phone forwards is text');
});

test('an address Google calls dead is recognised, a passing failure is not', () => {
    assert.equal(sender.deadAddress(404, {}), true);
    assert.equal(sender.deadAddress(400, { error: { details: [{ errorCode: 'UNREGISTERED' }] } }), true);
    assert.equal(sender.deadAddress(400, { error: { message: 'Requested entity was not found.' } }), false);
    assert.equal(sender.deadAddress(503, { error: { status: 'UNAVAILABLE' } }), false);
});

/* -------------------------------------------------------------- the handler */

test('only our own server may ask for a notice to be posted', async () => {
    const handle = sender.createHandler({ account, tokens: async () => [{ token: 'phone-1' }], forget: async () => {}, name: async () => 'Sana', fetcher: recorder(), key: SERVICE_KEY });
    assert.equal((await handle(post({ to: 'a' }, { Authorization: 'Bearer wrong' }))).status, 401);
    assert.equal((await handle(new Request('https://example.test/bsu-push', { method: 'POST', body: '{}' }))).status, 401);
    assert.equal((await handle(post({ to: 'a' }))).status, 200);
});

test('the health answer says whether it is ready, and nothing more', async () => {
    const ready = await sender.createHandler({ account, key: SERVICE_KEY })(new Request('https://example.test/bsu-push'));
    const body = await ready.json();
    assert.deepEqual(body, { ok: true, service: 'bsu-push', ready: true });

    const empty = await sender.createHandler({ account: null, key: SERVICE_KEY })(new Request('https://example.test/bsu-push'));
    assert.deepEqual(await empty.json(), { ok: true, service: 'bsu-push', ready: false });

    const asking = await sender.createHandler({ account: null, key: SERVICE_KEY })(post({ to: 'a' }));
    assert.equal(asking.status, 503, 'without the service account nothing is pretended');
});

test('the health answer can say whether Google accepts the service account', async () => {
    const asked = (handler) => handler(new Request('https://example.test/bsu-push?check=pass'));
    const ready = await (await asked(sender.createHandler({ account, fetcher: recorder(), key: SERVICE_KEY, now: () => NOW }))).json();
    assert.deepEqual(ready, { ok: true, service: 'bsu-push', ready: true, google: 'ready' });

    const refused = await (await asked(sender.createHandler({ account, fetcher: async () => reply({ error: 'invalid_grant' }, 400), key: SERVICE_KEY, now: () => NOW }))).json();
    assert.deepEqual(refused, { ok: true, service: 'bsu-push', ready: true, google: 'unreachable' });

    const nothing = await (await asked(sender.createHandler({ account: null, key: SERVICE_KEY }))).json();
    assert.deepEqual(nothing, { ok: true, service: 'bsu-push', ready: false, google: 'no-account' });
    assert.doesNotMatch(JSON.stringify([ready, refused, nothing]), /PRIVATE KEY|sender@/);
});

test('a notice is posted once per phone and the answer counts them', async () => {
    const fetcher = recorder();
    const handle = sender.createHandler({
        account, fetcher, key: SERVICE_KEY, now: () => NOW,
        tokens: async () => [{ token: 'phone-1' }, { token: 'phone-2' }],
        forget: async () => {}, name: async () => 'Sana'
    });
    const answer = await (await handle(post({ to: 'player-2', table: 'friend_requests', from: 'player-1' }))).json();
    assert.deepEqual(answer, { ok: true, sent: 2, removed: 0, phones: 2 });
    const sent = fetcher.calls.filter((call) => call.url.includes('messages:send'));
    assert.equal(sent.length, 2);
    assert.match(sent[0].url, /projects\/black-sword-ultimate-43c4d\/messages:send$/);
    assert.equal(sent[0].options.headers.Authorization, 'Bearer pass-1');
    const message = JSON.parse(sent[0].body).message;
    assert.equal(message.notification.title, 'Sana wants to be friends');
    assert.equal(message.data.route, 'social-panel');
});

test('a phone Google says is dead is forgotten, and the others are still told', async () => {
    const fetcher = recorder({
        'messages:send': () => (fetcher.calls.filter((call) => call.url.includes('messages:send')).length === 1
            ? reply({ error: { details: [{ errorCode: 'UNREGISTERED' }] } }, 404)
            : reply({ name: 'ok' }))
    });
    const gone = [];
    const handle = sender.createHandler({
        account, fetcher, key: SERVICE_KEY, now: () => NOW,
        tokens: async () => [{ token: 'old-phone' }, { token: 'new-phone' }],
        forget: async (token) => { gone.push(token); }, name: async () => 'Sana'
    });
    const answer = await (await handle(post({ to: 'player-2', table: 'friend_requests', from: 'player-1' }))).json();
    assert.equal(answer.sent, 1);
    assert.equal(answer.removed, 1);
    assert.deepEqual(gone, ['old-phone']);
});

test('a player with no phone kept is simply not reached, and nobody is told a lie', async () => {
    const fetcher = recorder();
    const handle = sender.createHandler({ account, fetcher, key: SERVICE_KEY, tokens: async () => [], forget: async () => {}, name: async () => '', });
    const answer = await (await handle(post({ to: 'player-2', table: 'messages', from: 'player-1' }))).json();
    assert.deepEqual(answer, { ok: true, sent: 0, reason: 'no-address' });
    assert.equal(fetcher.calls.filter((call) => call.url.includes('messages:send')).length, 0);
});

test('the proof notice goes to the asking phone and says it is a test', async () => {
    const fetcher = recorder();
    const asked = [];
    const handle = sender.createHandler({
        account, fetcher, key: SERVICE_KEY, now: () => NOW,
        tokens: async (to) => { asked.push(...to); return [{ token: 'phone-1' }]; },
        forget: async () => {}, name: async () => 'Sana'
    });
    const answer = await (await handle(post({ to: ['me'], test: true }))).json();
    assert.equal(answer.sent, 1);
    assert.deepEqual(asked, ['me']);
    const message = JSON.parse(fetcher.calls.filter((call) => call.url.includes('messages:send'))[0].body).message;
    assert.equal(message.notification.title, 'Notices are working');
    assert.equal(message.data.route, 'notifications-panel');
});

test('an empty or unreadable request is refused, and a large list is cut down', async () => {
    const seen = [];
    const handle = sender.createHandler({
        account, fetcher: recorder(), key: SERVICE_KEY, now: () => NOW,
        tokens: async (to) => { seen.push(to.length); return []; }, forget: async () => {}, name: async () => ''
    });
    assert.equal((await handle(post({}))).status, 400);
    assert.equal((await handle(post({ to: [] }))).status, 400);
    assert.equal((await handle(post('{not json'))).status, 400);
    await handle(post({ to: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }));
    assert.deepEqual(seen, [5], 'one request speaks for at most five players');
});

test('the service-account text never appears in an answer', async () => {
    const handle = sender.createHandler({
        account, fetcher: recorder(), key: SERVICE_KEY, now: () => NOW,
        tokens: async () => [{ token: 'phone-1' }], forget: async () => {}, name: async () => 'Sana'
    });
    const answer = await (await handle(post({ to: 'me', table: 'messages', from: 'x' }))).text();
    assert.doesNotMatch(answer, /PRIVATE KEY|sender@|BEGIN/);
    assert.doesNotMatch(answer, /phone-1/);
});

test('the sender reaches the kept addresses through the database, not a table', () => {
    // The table is closed to every browser-facing path, so the sender asks the
    // database for the addresses and for nothing else.
    for (const entry of ['bsu_push_targets', 'bsu_push_forget', 'bsu_push_who']) {
        assert.match(senderSource, new RegExp(entry), entry + ' is used by the sender');
    }
    assert.doesNotMatch(senderSource, /\/rest\/v1\/push_devices/, 'the table is never called directly');
    assert.doesNotMatch(senderSource, /console\.(log|error|warn)/, 'nothing about a phone is ever written to a log');
});

/* --------------------------------------------------- who a write is meant for */

const player = { uid: 'player-1' };
const write = (table, values, extra = {}) => ({ kind: 'query', table, action: 'insert', values, ...extra });

test('a stored friend request is followed by a notice for the other player', () => {
    const notice = gateway.noticeRequest(player, write('friend_requests', { sender_id: 'player-1', receiver_id: 'player-2' }), { data: {} });
    assert.deepEqual(notice, { to: ['player-2'], table: 'friend_requests', from: 'player-1', row: {} });
});

test('every kind of invitation is answered the same way', () => {
    for (const table of ['guild_invites', 'combat_group_invites', 'chat_room_invites']) {
        const notice = gateway.noticeRequest(player, write(table, { receiver_id: 'player-2' }), { data: {} });
        assert.equal(notice?.to[0], 'player-2', table);
        assert.equal(notice.table, table);
    }
});

test('a message carries only its text to the notice, never the whole row', () => {
    const notice = gateway.noticeRequest(player, write('messages', { receiver_id: 'player-2', body: 'meet me at the gate', voice_id: 'v-1' }), { data: {} });
    assert.deepEqual(notice.row, { body: 'meet me at the gate' });
    const long = gateway.noticeRequest(player, write('messages', { receiver_id: 'player-2', body: 'x'.repeat(900) }), { data: {} });
    assert.equal(long.row.body.length, 300);
});

test('nothing is announced when the write failed, was a read, or was about the writer', () => {
    assert.equal(gateway.noticeRequest(player, write('friend_requests', { receiver_id: 'player-2' }), { error: { message: 'no' } }), null);
    assert.equal(gateway.noticeRequest(player, { kind: 'query', table: 'friend_requests', action: 'select' }, { data: [] }), null);
    assert.equal(gateway.noticeRequest(player, write('friend_requests', { receiver_id: 'player-1' }), { data: {} }), null);
    assert.equal(gateway.noticeRequest(player, write('game_saves', { receiver_id: 'player-2' }), { data: {} }), null);
    assert.equal(gateway.noticeRequest(player, write('friend_requests', { status: 'pending' }), { data: {} }), null);
});

test('a request written for several players speaks for five of them at most', () => {
    const rows = Array.from({ length: 9 }, (_v, index) => ({ receiver_id: 'player-' + (index + 2) }));
    const notice = gateway.noticeRequest(player, write('friend_requests', rows), { data: {} });
    assert.equal(notice.to.length, 5);
    assert.equal(new Set(notice.to).size, 5, 'nobody is told twice');
});

test('the proof notice is asked for through the settings screen and nowhere else', () => {
    const asked = { kind: 'rpc', name: 'push_test', args: {} };
    assert.deepEqual(gateway.proofRequest(player, asked, { data: { requested: true } }), { to: ['player-1'], test: true });
    assert.equal(gateway.proofRequest(player, asked, { data: { requested: false } }), null);
    assert.equal(gateway.proofRequest(player, asked, { error: { message: 'no' } }), null);
    assert.equal(gateway.proofRequest(player, { kind: 'rpc', name: 'get_my_profile' }, { data: { requested: true } }), null);
});

test('the game answers first and the notice is posted afterwards', async () => {
    const noticed = [];
    const handler = gateway.createHandler({
        db: async () => ({ data: { ok: true }, error: null }),
        verify: async () => ({ uid: 'player-1', google: true }),
        notify: async (notice) => { noticed.push(notice); }
    });
    const request = new Request('https://example.test/bsu-data', {
        method: 'POST', headers: { Authorization: 'Bearer token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'query', table: 'friend_requests', action: 'insert', values: { receiver_id: 'player-2' } })
    });
    const answer = await handler(request);
    assert.equal(answer.status, 200);
    assert.deepEqual(await answer.json(), { data: { ok: true }, error: null }, 'the writer is never made to wait for a notice');
    await new Promise((done) => setTimeout(done, 10));
    assert.equal(noticed.length, 1);
    assert.deepEqual(noticed[0].to, ['player-2']);
});

test('a write that failed says so and posts no notice', async () => {
    const noticed = [];
    const handler = gateway.createHandler({
        db: async () => ({ data: null, error: { code: '42501', message: 'refused' } }),
        verify: async () => ({ uid: 'player-1', google: true }),
        notify: async (notice) => { noticed.push(notice); }
    });
    const answer = await handler(new Request('https://example.test/bsu-data', {
        method: 'POST', headers: { Authorization: 'Bearer token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'query', table: 'friend_requests', action: 'insert', values: { receiver_id: 'player-2' } })
    }));
    assert.deepEqual(await answer.json(), { data: null, error: { code: '42501', message: 'refused' } });
    await new Promise((done) => setTimeout(done, 10));
    assert.equal(noticed.length, 0);
});

test('a notice that cannot be posted never turns a stored request into an error', async () => {
    const handler = gateway.createHandler({
        db: async () => ({ data: { ok: true }, error: null }),
        verify: async () => ({ uid: 'player-1', google: true }),
        notify: async () => { throw new Error('the notice service is not answering'); }
    });
    const answer = await handler(new Request('https://example.test/bsu-data', {
        method: 'POST', headers: { Authorization: 'Bearer token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'query', table: 'messages', action: 'insert', values: { receiver_id: 'player-2', body: 'hello' } })
    }));
    assert.equal(answer.status, 200);
    assert.deepEqual(await answer.json(), { data: { ok: true }, error: null });
});
