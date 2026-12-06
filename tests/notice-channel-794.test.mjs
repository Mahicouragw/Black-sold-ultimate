/**
 * 7.94.0 — the notice that has to be seen.
 *
 * 7.93.0 made a notice arrive with the game closed. Arriving is not the same as
 * being noticed: Android files every notice under a "channel", and a quiet
 * channel means a line in the shade with no banner and no sound. The first
 * build made that channel quiet, and Android never lets a channel's importance
 * be changed afterwards — so the notice needs a channel of its own, made loud
 * from the first moment, and named in the manifest so that a notice Android
 * draws by itself (while no page is running) lands in it.
 *
 * What is pinned here:
 *
 *   1. the channel the manifest names is the channel the app makes;
 *   2. that channel is loud, and the daily reminder keeps its own quiet one, so
 *      turning game notices off never silences the reminder;
 *   3. the notice has a mark of its own instead of a blank square;
 *   4. the app makes the channel at start, before a notice could ever arrive;
 *   5. the sender never names a channel of its own, so an install that has not
 *      made this one yet still receives its notice.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';

const manifest = await readFile('android/app/src/main/AndroidManifest.xml', 'utf8');
const reminders = await readFile('android/app/src/main/java/com/blacksword/ultimate/Reminders.java', 'utf8');
const activity = await readFile('android/app/src/main/java/com/blacksword/ultimate/MainActivity.java', 'utf8');
const sender = await readFile('server/function/bsu-push.ts', 'utf8');
const icon = await readFile('android/app/src/main/res/drawable/ic_notice.xml', 'utf8');

const metaData = (name) => {
    const found = new RegExp(`<meta-data\\s+android:name="${name}"\\s+android:value="([^"]+)"`).exec(manifest)
        || new RegExp(`<meta-data\\s+android:name="${name}"\\s+android:resource="([^"]+)"`).exec(manifest);
    return found ? found[1] : '';
};
const constant = (name) => {
    const found = new RegExp(`${name}\\s*=\\s*"([^"]+)"`).exec(reminders);
    return found ? found[1] : '';
};

test('the channel a notice drawn by Android lands in is the channel the app makes', () => {
    const named = metaData('com.google.firebase.messaging.default_notification_channel_id');
    assert.ok(named, 'the manifest names a channel for notices from the server');
    assert.equal(named, constant('CHANNEL_NOTICES'), 'the manifest and the app agree on one channel');
});

test('that channel is loud: a banner, a sound and a vibration', () => {
    const loud = /CHANNEL_NOTICES, "Game notices",\s*\n?\s*"[^"]*",\s*NotificationManager\.IMPORTANCE_HIGH/.exec(reminders);
    assert.ok(loud, 'the notices channel is made at high importance');
    assert.doesNotMatch(reminders, /CHANNEL_NOTICES,\s*"Game notices",[\s\S]{0,200}IMPORTANCE_DEFAULT/,
        'a notice about another player is never filed under a quiet channel');
});

test('the daily reminder keeps a channel of its own, and stays gentle', () => {
    assert.equal(constant('CHANNEL_DAILY'), 'blacksword_daily');
    assert.match(reminders, /CHANNEL_DAILY, "Daily reminder",[\s\S]{0,200}IMPORTANCE_DEFAULT/,
        'the reminder is a nudge, not an alarm');
    assert.notEqual(constant('CHANNEL_NOTICES'), constant('CHANNEL_DAILY'),
        'turning game notices off must not silence the daily reminder');
});

test('the first, quiet channel is removed, so Settings shows one row and not two', () => {
    assert.match(reminders, /CHANNEL_NOTICES_OLD\s*=\s*"blacksword_notices"/);
    assert.match(reminders, /deleteNotificationChannel\(CHANNEL_NOTICES_OLD\)/);
    assert.match(reminders, /static void prepare\(Context context\)/, 'and it happens in one place');
});

test('the app makes the channel at start, before a notice could arrive', () => {
    assert.match(activity, /Reminders\.prepare\(this\)/,
        'a notice drawn while no page runs still finds its channel');
    const call = activity.indexOf('Reminders.prepare(this)');
    const plugins = activity.indexOf('registerPlugin(NotificationsPlugin.class)');
    assert.ok(call > plugins, 'the channel is made after the plugins exist, near the start of the app');
});

test('the notice carries a mark of its own instead of a blank square', () => {
    const named = metaData('com.google.firebase.messaging.default_notification_icon');
    assert.equal(named, '@drawable/ic_notice');
    assert.match(reminders, /setSmallIcon\(R\.drawable\.ic_notice\)/,
        'a notice the game draws itself uses the same mark');
    return access('android/app/src/main/res/drawable/ic_notice.xml');
});

test('the mark is a silhouette Android can draw in one colour', () => {
    assert.match(icon, /<vector[^>]*android:width="24dp"/);
    assert.doesNotMatch(icon, /<text|android:text/, 'a mark is a shape, never writing');
    const fills = icon.match(/android:fillColor="([^"]+)"/g) || [];
    assert.ok(fills.length >= 3, 'the sword has a blade, a guard and a grip');
    for (const fill of fills) assert.match(fill, /#FFFFFFFF/, 'every part is the same plain white');
});

test('the sender names no channel of its own, so a phone without this one still hears it', () => {
    assert.doesNotMatch(sender, /channel_id/,
        'a notice sent to a channel that does not exist yet would be dropped silently');
    assert.match(sender, /notification: \{ title: clean\(title\)[^}]*body: clean\(body\)/);
});

test('the sound a notice asks for is the phone\'s own, not one we ship', () => {
    assert.match(sender, /sound: 'default'/);
    assert.match(sender, /default_vibrate_timings: true/);
});

test('a tap on a notice that Android drew opens the part of the game it names', async () => {
    const plugin = await readFile('android/app/src/main/java/com/blacksword/ultimate/NotificationsPlugin.java', 'utf8');
    assert.match(reminders, /EXTRA_PUSH_ROUTE\s*=\s*"route"/,
        'the sender names the part of the game "route", so the tap brings that name back');
    assert.match(plugin, /getStringExtra\(Reminders\.EXTRA_PUSH_ROUTE\)/,
        'a tap that starts the app from cold is read as well as one that only wakes it');
    assert.match(plugin, /lastRoute = route;/, 'and kept until the page asks for it');
    // Whichever path arrives first, both end in the same place.
    assert.match(plugin, /notifyListeners\("action", payload\)/);
    const takeRoute = /@PluginMethod\s*public void takeRoute[\s\S]{0,400}lastRoute = null;/.exec(plugin);
    assert.ok(takeRoute, 'the route is taken once, so a resume does not reopen a panel');
});
