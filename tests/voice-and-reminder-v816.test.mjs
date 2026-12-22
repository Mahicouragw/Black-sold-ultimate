/**
 * 8.16.0 — the four things the owner said were not happening.
 *
 * (1) A reminder that arrives with the game closed, and arrives in Telugu.
 * (2) A Telugu sentence read by a Telugu voice, never by the English one.
 * (3) No level, experience or gold announced in the middle of a fight — the
 *     battle ends first, and then it says what it gave, in the chosen language.
 * (4) Nothing older than three seconds is still said after a newer line.
 *
 * These are promises about files, because that is where they are kept: the alarm
 * in Reminders.java, the language and the three seconds in music.js, the silence
 * in the middle of the battle in game.js, and the words after it in the battle
 * settlement. The behaviour they produce is covered by the world tests.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const TELUGU = /[\u0C00-\u0C7F]/;

test('the daily reminder is one alarm at a time, of the kind Android does not delay', async () => {
    const reminders = await read('android/app/src/main/java/com/blacksword/ultimate/Reminders.java');
    assert.match(reminders, /setAlarmClock/, 'the reminder must be armed with the clock alarm Android exempts from Doze');
    assert.match(reminders, /setExactAndAllowWhileIdle/, 'a phone that refuses a clock alarm still gets an exact one');
    assert.doesNotMatch(
        reminders,
        /alarms\.setInexactRepeating\(AlarmManager\.RTC_WAKEUP, nextTime/,
        'an inexact repeating alarm is the one Android defers for days, which is the bug'
    );
    assert.match(reminders, /static boolean catchUp\(Context context\)/, 'a reminder the phone lost must be drawn when the game is opened');
    assert.match(reminders, /lastShown/, 'a day is drawn once, never twice');
});

test('the reminder is armed again after the phone restarts and after it fires', async () => {
    const receiver = await read('android/app/src/main/java/com/blacksword/ultimate/ReminderReceiver.java');
    assert.match(receiver, /Reminders\.rearm\(context\)/, 'each morning sets the next morning');
    const boot = await read('android/app/src/main/java/com/blacksword/ultimate/ReminderBootReceiver.java');
    assert.match(boot, /BOOT_COMPLETED/);
    assert.match(boot, /MY_PACKAGE_REPLACED/);
    const activity = await read('android/app/src/main/java/com/blacksword/ultimate/MainActivity.java');
    assert.match(activity, /Reminders\.catchUp\(this\)/, 'opening the game must not lose the day the alarm was killed on');
});

test('the reminder speaks Telugu when Telugu is chosen', async () => {
    const reminders = await read('android/app/src/main/java/com/blacksword/ultimate/Reminders.java');
    const telugu = reminders.match(/"([^"]*[\u0C00-\u0C7F][^"]*)"/g) || [];
    assert.ok(telugu.length >= 2, 'the title and the sentence both exist in Telugu');
    assert.match(reminders, /setLanguage/, 'the chosen language is kept with the reminder');
    const plugin = await read('android/app/src/main/java/com/blacksword/ultimate/NotificationsPlugin.java');
    assert.match(plugin, /call\.getString\("language", "en"\)/, 'the page hands the language over');
    assert.match(plugin, /public void catchUp\(PluginCall call\)/);
});

test('the page asks for the reminder in the language the player chose', async () => {
    const page = await read('notifications-v790.js');
    assert.match(page, /language: String\(window\.Narration\?\.lang\?\.\(\) \|\| 'en'\)\.slice\(0, 2\)/);
    assert.match(page, /async catchUp\(\)/, 'the page asks the phone to draw a reminder it lost');
    assert.match(page, /this\.enabled\) \{ this\.scheduleDaily\(\); void this\.catchUp\(\); \}/);
    assert.match(page, /phoneReady/, 'a refusal on the phone is remembered, not assumed away');
});

test('a line is read in the language it is written in, never by the English voice', async () => {
    const music = await read('music.js');
    assert.match(music, /speechLanguage\(text = ''\)/, 'one place decides the language of a line');
    // Telugu script wins even when nobody passed a language.
    assert.match(music, /\\u0C00-\\u0C7F/);
    assert.match(music, /\\u0900-\\u097F/);
    assert.match(music, /language: language \|\| this\.speechLanguage\(text\)/, 'the queue keeps the language it decided');
    assert.doesNotMatch(
        music,
        /utterance\.voice = [^;]*\|\| voices\[0\]/,
        'voices[0] is the phone\'s first voice and nearly always English: it must never be the fallback for another language'
    );
    assert.match(music, /utterance\.voice = named \|\| exact\[0\] \|\| base\[0\] \|\| null/);

    const stabilisation = await read('stabilization-v7211.js');
    assert.doesNotMatch(
        stabilisation,
        /language='en-US'/,
        'a default of en-US here silently turned every Telugu announcement into an English one'
    );
});

test('three seconds is the rule for the same sentence, and for an old one', async () => {
    const music = await read('music.js');
    assert.match(music, /this\.recentVoice\.get\(text\) < 3000/, 'the same sentence inside three seconds is the same news twice');
    assert.match(music, /dropStale\(now = Date\.now\(\), staleAfter = 3000\)/, 'an older line is dropped once a newer one is waiting');
});

test('a level is never announced in the middle of a fight', async () => {
    const game = await read('game.js');
    const levelUp = game.slice(game.indexOf('    levelUp(quiet) {'), game.indexOf('    levelUp(quiet) {') + 1200);
    assert.match(levelUp, /this\.state\.pendingLevelUp = p\.level/, 'during a battle the level is kept, not spoken');
    assert.match(levelUp, /if \(this\.state\.inCombat\)/, 'the battle is what decides');
    assert.ok(
        levelUp.indexOf('pendingLevelUp') < levelUp.indexOf('LEVEL UP'),
        'the battle check comes before any announcement'
    );
});

test('the battle says what it gave, after it is over, in the chosen language', async () => {
    const settlement = await read('battle-summary-cleantext-v12.js');
    for (const key of ['battle.won', 'battle.reward', 'battle.level']) {
        assert.ok(settlement.includes(`'${key}'`), `${key} is registered in every language`);
    }
    assert.match(settlement, /window\.Narration\?\.t/, 'the settlement asks the narrator for the words');
    assert.match(settlement, /this\.state\.pendingLevelUp=0/, 'the settlement is the one that says the level, so the deferred one is cleared');
    const teluguLines = settlement.match(/'[^']*[\u0C00-\u0C7F][^']*'/g) || [];
    assert.ok(teluguLines.length >= 3, 'the victory, the rewards and the level all exist in Telugu');
    // English is unchanged, word for word: the log and its older tests still read true.
    assert.ok(settlement.includes('`You defeated ${defeatedGroup}.`'));
    assert.ok(settlement.includes('`Level up! ${p.name} reached level ${p.level}.`'));
});

test('a level from a battle that never speaks one is still said, once, afterwards', async () => {
    const module = await read('battle-quiet-v816.js');
    assert.match(module, /pendingLevelUp/);
    assert.match(module, /QUIET_AFTER_BATTLE_MS = 2200/, 'it waits for the settlement sentence instead of talking over it');
    assert.match(module, /battle\.levelOnly/);
    assert.match(module, /[\u0C00-\u0C7F]/, 'and it says it in Telugu');
    assert.doesNotMatch(module, /addEventListener\('keydown'/, 'it adds no control of its own');

    const html = await read('index.html');
    assert.ok(html.includes('battle-quiet-v816.js'));
    for (const worker of ['sw.js', 'service-worker.js']) {
        const text = await read(worker);
        assert.ok(text.includes('battle-quiet-v816.js'), `${worker} must carry the new file to an installed game`);
    }
});

test('8.16.0 was a real release: the version moved, and the phone can be updated to it', async () => {
    // Later releases move the number again; what must stay true is that 8.16.0 was
    // shipped as a version and that every place naming the version agrees.
    const version = JSON.parse(await read('version.json'));
    const [major, minor] = String(version.version_name).split('.').map(Number);
    assert.ok(major > 8 || (major === 8 && minor >= 16), `the version must include 8.16.0, not ${version.version_name}`);
    assert.ok(Number(version.version_code) >= 92);
    assert.match(version.changelog, TELUGU, 'the changelog is written in the language he reads');
    const scriptVersion = (await read('version.js')).match(/APP_VERSION = '([^']+)'/)[1];
    assert.equal(scriptVersion, version.version_name, 'the page and the update file must not disagree');
    const gradle = await read('android/app/build.gradle');
    assert.ok(Number(gradle.match(/versionCode (\d+)/)[1]) >= 92);
    assert.ok(gradle.includes(`versionName "${version.version_name}"`), 'the installed app must carry the same version');
    assert.ok((await read('sw.js')).includes(`black-sword-v${version.version_name}`), 'the service worker cache follows the version');
});
