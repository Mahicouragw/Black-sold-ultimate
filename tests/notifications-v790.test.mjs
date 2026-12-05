/**
 * 7.90.0 — notifications.
 *
 * The bell panel used to be a picture of a bell: four headings and four "No
 * pending…" lines with nothing behind them. Nothing ever reached the phone, so
 * a player learned that somebody had invited them only by opening the game,
 * opening the panel, and reading it.
 *
 * What is checked here:
 *
 *   1. every row is a real question to the player's own account — the right
 *      table, the right receiver, pending only, and a message only while it can
 *      still be read;
 *   2. the two dailies are told from the player's own save, and are never
 *      invented: a claimed chest is not "waiting";
 *   3. a notice is said once, in the game when the player is in the game, and on
 *      the phone when the player is not;
 *   4. the phone side exists in Android as a real plugin: a permission the player
 *      can refuse, notices that open the part of the game they name, and one
 *      sentence a day from Android's own alarm that survives a restart;
 *   5. a browser without the app still works — nothing throws, and the panel
 *      simply says the phone is not available.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile('notifications-v790.js', 'utf8');
const page = await readFile('index.html', 'utf8');
const plugin = await readFile('android/app/src/main/java/com/blacksword/ultimate/NotificationsPlugin.java', 'utf8');
const reminders = await readFile('android/app/src/main/java/com/blacksword/ultimate/Reminders.java', 'utf8');
const receiver = await readFile('android/app/src/main/java/com/blacksword/ultimate/ReminderReceiver.java', 'utf8');
const boot = await readFile('android/app/src/main/java/com/blacksword/ultimate/ReminderBootReceiver.java', 'utf8');
const activity = await readFile('android/app/src/main/java/com/blacksword/ultimate/MainActivity.java', 'utf8');
const manifest = await readFile('android/app/src/main/AndroidManifest.xml', 'utf8');

const settle = (ms = 30) => new Promise(resolve => setTimeout(resolve, ms));
/** Every page built here is closed at the end: the module watches on a timer,
 *  and an open timer would keep the test run alive for ever. */
const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* already gone */ } }));
const THEN = '2026-11-20T06:00:00.000Z';
const today = () => new Date().toISOString().slice(0, 10);

/** Rows the fake account returns, table by table. */
function account({ friends = [], guilds = [], combat = [], rooms = [], messages = [] } = {}) {
    return {
        friends, guilds, combat, rooms, messages,
        asked: [],
        from(name) {
            const builder = {
                select() { return builder; },
                eq(col, value) { builder.filters.push(`${col}=${value}`); return builder; },
                gt(col, value) { builder.filters.push(`${col}>${value}`); return builder; },
                order() { return builder; },
                limit() { return builder; },
                filters: [],
                then(resolve) {
                    this.filters.length = 0;
                    const rows = name === 'friend_requests' ? friends
                        : name === 'guild_invites' ? guilds
                            : name === 'combat_group_invites' ? combat
                                : name === 'chat_room_invites' ? rooms
                                    : name === 'messages' ? messages : [];
                    accountRef.asked.push({ table: name, filters: [...this.query] });
                    return Promise.resolve({ data: rows, error: null }).then(resolve);
                }
            };
            // Remember the filters as they are given, not as they end up.
            builder.query = [];
            const eq = builder.eq, gt = builder.gt;
            builder.eq = (col, value) => { builder.query.push(`${col}=${value}`); return eq(col, value); };
            builder.gt = (col, value) => { builder.query.push(`${col}>${value}`); return gt(col, value); };
            let accountRef = null;
            void accountRef;
            return builder;
        }
    };
}

function world({ rows = {}, phone = null, state = {}, hidden = false } = {}) {
    const dom = new JSDOM(`<!doctype html><html><body>
        <p id="notif-summary"></p>
        <div id="notif-social"></div>
        <div id="notif-today"></div>
        <div id="notifications-panel" class="panel hidden" aria-label="Notifications"><h3>Notifications</h3></div>
        <checkbox id="nothing"></checkbox>
        <input id="settings-notifications-toggle" type="checkbox">
        <input id="settings-notifications-time" type="time" value="09:00">
        <p id="settings-notifications-status"></p>
        <button id="btn-notifications-test"></button>
        <button id="btn-notif-refresh"></button>
        <div id="social-panel" class="panel hidden" aria-label="Social hub"><h3>Hub</h3></div>
        <div id="guild-panel" class="panel hidden" aria-label="Guild"><h3>Guild</h3></div>
        </body></html>`, { runScripts: 'outside-only', url: 'https://mahicouragw.github.io/Black-sold-ultimate/' });
    const w = dom.window;
    const calls = { spoken: [], narrative: [], shown: [], scheduled: [], cancelled: 0, requested: 0 };
    const asked = [];
    const tables = {
        friend_requests: rows.friends || [],
        guild_invites: rows.guilds || [],
        combat_group_invites: rows.combat || [],
        chat_room_invites: rows.rooms || [],
        messages: rows.messages || []
    };
    const client = {
        from(name) {
            const filters = [];
            const builder = {
                select() { return builder; },
                eq(col, value) { filters.push(`${col}=${value}`); return builder; },
                gt(col, value) { filters.push(`${col}>${value}`); return builder; },
                order() { return builder; },
                limit() { return builder; },
                then(resolve) {
                    asked.push({ table: name, filters: [...filters] });
                    return Promise.resolve({ data: tables[name] || [], error: null }).then(resolve);
                }
            };
            return builder;
        }
    };
    w.OnlineSystem = {
        client,
        user: { id: 'uid-mahi', displayName: 'Mahi' }
    };
    w.Game = {
        state,
        addNarrative: text => calls.narrative.push(text),
        claimDailyTreasure: () => calls.narrative.push('chest opened')
    };
    w.GestureAccessibility = { speak: text => calls.spoken.push(text) };
    // A page a player is looking at is "visible". jsdom reports "prerender" for
    // everything, which is not a state this game is ever in.
    Object.defineProperty(w.document, 'visibilityState', { get: () => (hidden ? 'hidden' : 'visible'), configurable: true });
    if (phone) {
        w.Capacitor = {
            Plugins: {
                Notifications: {
                    request: async () => { calls.requested += 1; return { granted: phone.granted !== false }; },
                    show: async payload => { calls.shown.push(payload); return { shown: true }; },
                    scheduleDaily: async payload => { calls.scheduled.push(payload); return { armed: true }; },
                    cancelDaily: async () => ({ armed: false }),
                    cancelAll: async () => { calls.cancelled += 1; },
                    addListener: async () => ({ remove() {} }),
                    takeRoute: async () => ({ route: '' })
                }
            }
        };
    }
    w.eval(source);
    pages.push(dom);
    return { dom, w, calls, asked, tables };
}

const sender = name => ({ display_name: name });

// ── 1. Every row is a real question to the player's own account ─────────────
test('a friend request, a guild invitation, a combat invitation and a room invitation are all asked for by receiver', async () => {
    const { w, asked } = world({
        rows: {
            friends: [{ id: 'f1', sender: sender('Anita') }],
            guilds: [{ id: 'g1', sender: sender('Ravi'), guild: { name: 'Night Watch' } }],
            combat: [{ id: 'c1', sender: sender('Sameer'), group: { name: 'Red Company' } }],
            rooms: [{ id: 'r1', sender: sender('Lakshmi'), room: { name: 'Hall of Lanterns' } }]
        }
    });
    await w.Notifications.scan();
    const byTable = Object.fromEntries(asked.map(entry => [entry.table, entry.filters]));
    assert.deepEqual(byTable.friend_requests, ['receiver_id=uid-mahi', 'status=pending']);
    assert.deepEqual(byTable.guild_invites, ['receiver_id=uid-mahi', 'status=pending']);
    assert.deepEqual(byTable.combat_group_invites, ['receiver_id=uid-mahi', 'status=pending']);
    assert.deepEqual(byTable.chat_room_invites, ['receiver_id=uid-mahi', 'status=pending']);
    const titles = w.Notifications.items.map(item => item.title);
    assert.ok(titles.some(title => /Anita wants to be friends/.test(title)));
    assert.ok(titles.some(title => /Ravi invites you to Night Watch/.test(title)));
    assert.ok(titles.some(title => /Sameer invites you to fight together/.test(title)));
    assert.ok(titles.some(title => /Lakshmi invites you to Hall of Lanterns/.test(title)));
});

test('a message is a notice only while it can still be read', async () => {
    const { w, asked } = world({
        rows: { messages: [{ id: 'm1', sender: sender('Anita'), body: 'Meet me at the ferry.' }] }
    });
    await w.Notifications.scan();
    const messages = asked.find(entry => entry.table === 'messages');
    assert.ok(messages.filters.includes('receiver_id=uid-mahi'), 'only my own messages');
    const expiry = messages.filters.find(filter => filter.startsWith('expires_at>'));
    assert.ok(expiry, 'expired words are never announced');
    assert.ok(new Date(expiry.slice('expires_at>'.length)).getTime() > Date.now() - 1000);
    assert.equal(w.Notifications.items[0].body, 'Meet me at the ferry.');
});

test('a guest is never asked, because no other player can reach a guest', async () => {
    const { w, asked } = world();
    w.OnlineSystem.user = { id: 'guest-key', isAnonymous: true };
    await w.Notifications.scan();
    assert.equal(asked.length, 0, 'no request is sent at all');
});

// ── 2. The dailies come from the player's own save ─────────────────────────
test('an unclaimed chest is waiting, and a claimed one is not', async () => {
    const waiting = world({ state: { player: { level: 4 }, economy: { lastDaily: '' }, sacred: { createdAt: Date.now() - 2 * 864e5, lastDailyBlessing: 0 } } });
    await waiting.w.Notifications.scan();
    const titles = waiting.w.Notifications.items.map(item => item.title);
    assert.ok(titles.includes('Your daily chest is waiting'));
    assert.ok(titles.includes("The temple's blessing is ready"));

    const claimed = world({ state: { player: { level: 4 }, economy: { lastDaily: today() }, sacred: { createdAt: Date.now() - 2 * 864e5, lastDailyBlessing: Date.now() } } });
    await claimed.w.Notifications.scan();
    assert.equal(claimed.w.Notifications.items.length, 0, 'nothing is invented');
});

test('a hero that has not existed for a day yet is not told the blessing is ready', async () => {
    const fresh = world({ state: { player: { level: 1 }, economy: { lastDaily: today() }, sacred: { createdAt: Date.now() - 3600e3, lastDailyBlessing: 0 } } });
    await fresh.w.Notifications.scan();
    assert.equal(fresh.w.Notifications.items.length, 0);
});

// ── 3. Said once, in the right place ───────────────────────────────────────
test('a new notice is said once in the game and is not said again on the next look', async () => {
    const { w, calls, tables } = world({ rows: { friends: [{ id: 'f1', sender: sender('Anita') }] } });
    await settle(40);                     // the first look happens as the page settles
    const before = calls.spoken.length;
    tables.friend_requests.push({ id: 'f2', sender: sender('Ravi') });
    await w.Notifications.poll();
    assert.ok(calls.spoken.slice(before).some(line => /Ravi wants to be friends/.test(line)), 'said out loud once');
    const afterFirst = calls.spoken.length;
    await w.Notifications.poll();
    assert.equal(calls.spoken.length, afterFirst, 'the same request is not announced twice');
});

test('when the game is not in front, the phone is told instead of the room', async () => {
    const { w, calls } = world({
        hidden: true,
        phone: { granted: true },
        rows: { friends: [{ id: 'f1', sender: sender('Anita') }] }
    });
    await w.Notifications.poll();
    assert.equal(calls.spoken.length, 0, 'nobody is spoken to while the game is behind another app');
    assert.equal(calls.shown.length, 1);
    assert.match(calls.shown[0].title, /Anita wants to be friends/);
    assert.equal(calls.shown[0].route, 'social-panel', 'tapping it opens the panel that answers it');
});

test('the panel lists what is waiting and says how much there is', async () => {
    const { w, calls } = world({
        phone: { granted: true },
        rows: { friends: [{ id: 'f1', sender: sender('Anita') }], messages: [{ id: 'm1', sender: sender('Ravi'), body: 'Are you coming?' }] },
        state: { player: { level: 3 }, economy: { lastDaily: '' } }
    });
    await w.Notifications.poll();
    assert.equal(w.document.getElementById('notif-summary').textContent, '3 things are waiting for you.');
    assert.equal(calls.shown.length, 0, 'the phone stays quiet while the player is in the game');
    const social = w.document.getElementById('notif-social').textContent;
    assert.match(social, /Anita wants to be friends/);
    assert.match(social, /Are you coming\?/);
    assert.match(w.document.getElementById('notif-today').textContent, /daily chest is waiting/);
    // The chest row opens the chest instead of sending the player somewhere else.
    const chestButton = [...w.document.querySelectorAll('#notif-today button')][0];
    assert.equal(chestButton.textContent, 'Open the chest');
    chestButton.click();
    assert.ok(calls.narrative.includes('chest opened'));
});

test('an empty world says so instead of showing four empty headings', async () => {
    const { w } = world({ state: { player: { level: 2 }, economy: { lastDaily: today() } } });
    await w.Notifications.poll();
    assert.equal(w.document.getElementById('notif-summary').textContent, 'Nothing is waiting for you right now.');
    assert.match(w.document.getElementById('notif-social').textContent, /Nothing from other players right now/);
});

// ── 4. The phone side is real Android, not a promise ───────────────────────
test('the app asks the player before its first notice, and a refusal is respected', () => {
    assert.match(plugin, /@CapacitorPlugin\(name = "Notifications", permissions = \{/);
    assert.match(plugin, /Manifest\.permission\.POST_NOTIFICATIONS/);
    assert.match(plugin, /Build\.VERSION\.SDK_INT < 33/, 'older phones grant it at install time');
    assert.match(reminders, /if \(!allowed\(context\)\) return false;/, 'a refused notice is not posted');
    assert.match(manifest, /android\.permission\.POST_NOTIFICATIONS/);
});

test('a tap on a notice opens the part of the game it names, warm or cold', () => {
    assert.match(plugin, /handleOnNewIntent\(Intent intent\)/);
    assert.match(plugin, /notifyListeners\("action", payload\)/);
    assert.match(plugin, /public void takeRoute\(PluginCall call\)/);
    assert.match(reminders, /EXTRA_ROUTE/, 'the route travels with the tap');
    assert.match(activity, /registerPlugin\(NotificationsPlugin\.class\)/, 'the plugin is part of the app');
    assert.match(source, /addListener\?\.\('action'/, 'the page listens for that tap');
    assert.match(source, /takeRoute\?\.\(\)/, 'and picks up a tap that started the app');
});

test('one sentence a day is set with Android\'s own alarm and survives a restart', () => {
    assert.match(reminders, /setInexactRepeating\(AlarmManager\.RTC_WAKEUP/);
    assert.match(reminders, /add\(Calendar\.DAY_OF_YEAR, 1\)/, 'a time already past today waits for tomorrow');
    assert.match(receiver, /Reminders\.showDaily\(context\)/);
    assert.match(boot, /Intent\.ACTION_BOOT_COMPLETED/);
    assert.match(boot, /Intent\.ACTION_MY_PACKAGE_REPLACED/);
    assert.match(manifest, /android\.permission\.RECEIVE_BOOT_COMPLETED/);
    assert.match(manifest, /\.ReminderReceiver/, 'the receiver is declared');
    assert.match(manifest, /\.ReminderBootReceiver/, 'so is the one that re-arms it');
});

test('the daily sentence is about the day, not about a particular notice', () => {
    const sentence = /"A new day in the Black Sword world",\s*"([^"]+)"/.exec(reminders);
    assert.ok(sentence, 'the sentence is there');
    assert.match(sentence[1], /daily chest and the temple's blessing are ready/);
});

// ── 5. A browser without the app still works ──────────────────────────────
test('in a plain browser the panel still fills, and asking for the phone is refused gently', async () => {
    const { w, calls } = world({ rows: { friends: [{ id: 'f1', sender: sender('Anita') }] } });
    await w.Notifications.poll();
    assert.equal(w.document.getElementById('notif-social').textContent.includes('Anita'), true);
    const granted = await w.Notifications.test();
    assert.equal(granted, false, 'no phone, no notice');
    assert.match(w.document.getElementById('settings-notifications-status').textContent, /installed game/);
    assert.ok(calls.spoken.some(line => /installed game/.test(line)), 'and it is said, not just written');
});

test('the choice is remembered, and turning it off cancels what was set', async () => {
    const { w, calls } = world({ phone: { granted: true } });
    await w.Notifications.setEnabled(true);
    assert.ok(calls.requested >= 1, 'the player is asked');
    assert.ok(calls.scheduled.length >= 1, 'and the daily reminder is set');
    assert.equal(JSON.parse(w.localStorage.getItem('bsu_notifications_pref_v1')).enabled, true);

    await w.Notifications.setEnabled(false);
    assert.equal(calls.cancelled, 1, 'nothing is left on the phone');
    assert.equal(JSON.parse(w.localStorage.getItem('bsu_notifications_pref_v1')).enabled, false);

    // A restart of the page reads the choice back, and paints the controls.
    const again = world({ phone: { granted: true } });
    again.w.localStorage.setItem('bsu_notifications_pref_v1', JSON.stringify({ enabled: false, hour: 20, minute: 30 }));
    again.w.eval(source);
    await settle(40);                     // the page wakes and reads what it kept
    assert.equal(again.w.Notifications.enabled, false);
    assert.equal(again.w.document.getElementById('settings-notifications-time').value, '20:30');
});

test('the hour a player picks is the hour the reminder is set for', async () => {
    const { w, calls } = world({ phone: { granted: true } });
    await w.Notifications.setEnabled(true);
    await w.Notifications.setTime('20:30');
    const last = calls.scheduled.at(-1);
    assert.deepEqual({ hour: last.hour, minute: last.minute }, { hour: 20, minute: 30 });
    assert.equal(w.Notifications.timeText(), '8:30 in the evening');
});

// ── The screen keeps its promises in plain words ──────────────────────────
test('the panel and its settings use plain words and name no machinery', () => {
    const panel = page.slice(page.indexOf('id="notifications-panel"'), page.indexOf('id="voice-command-panel"'));
    const settings = page.slice(page.indexOf('id="settings-notifications-toggle"') - 400, page.indexOf('id="settings-notifications-toggle"') + 900);
    const visible = text => text.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ');
    for (const block of [visible(panel), visible(settings)]) {
        assert.ok(block.length > 100, 'the block was found');
        assert.ok(!/push|token|json|api|server|endpoint|webhook|plugin/i.test(block), 'no machinery on the screen');
    }
    assert.match(visible(settings), /Let the phone show my notifications/);
    assert.match(visible(settings), /Send a test notification/);
    assert.match(visible(panel), /Nothing from other players right now/);
});

test('the page loads the module once, and the module never talks to the database itself', () => {
    assert.equal(page.split('notifications-v790.js').length - 1, 1, 'loaded exactly once');
    assert.ok(!/fetch\(|XMLHttpRequest/.test(source), 'every read goes through the game\'s own account');
    assert.match(source, /window\.OnlineSystem/, 'which is where the rows come from');
});
