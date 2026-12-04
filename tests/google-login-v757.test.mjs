// v7.57 — a player who signed in with Google must never be shown as "Guest mode",
// and the cloud save goes to the online database. The whole game runs here against a real
// in-process PostgreSQL loaded with the live project's SQL (helpers/online-test-backend.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { webcrypto } from 'node:crypto';
import { createRuntime } from '../scripts/load-world.mjs';
import { createDatabase, transportFor, createFakeSdk, googleUser } from './helpers/online-test-backend.mjs';

const backendSource = readFileSync('online-backend.js', 'utf8');
const db = await createDatabase();
test.after(() => db.close());
const sql = async (text, params) => (await db.query(text, params)).rows;
const unreachable = async () => { throw new Error('fetch failed'); };

async function start(t, { user, transport = transportFor(db) } = {}) {
    const runtime = await createRuntime();
    const { window, dom } = runtime;
    t.after(() => dom.window.close());
    const sdk = createFakeSdk(user);
    // Browsers on https have these; the test page (jsdom) does not bring them along.
    if (!window.crypto.subtle) Object.defineProperty(window.crypto, 'subtle', { value: webcrypto.subtle, configurable: true });
    if (!window.TextEncoder) window.TextEncoder = TextEncoder;
    window.localStorage.removeItem('black_sword_guest_key');
    window.eval(backendSource);
    window.BLACK_SWORD_BACKEND_CONFIG = { provider: 'firebase', firebase: { projectId: 'test' }, firebaseSdk: sdk, transport, pollMs: 3600000, gameServerUrl: '' };
    const O = window.OnlineSystem;
    O.ready = false; O.client = null; O.user = null; O.linked = false; O.profile = null; O.subscription = null;
    t.after(() => { try { O.client?.removeChannel?.(O.subscription); } catch { /* not subscribed */ } });
    return { window, O, sdk };
}
const statusLine = window => window.document.getElementById('title-account-status').textContent;

test('a returning Google player is shown as signed in with Google, not as a guest', async t => {
    const { window, O } = await start(t, { user: googleUser('uid-mahi', 'Mahi') });
    await O.init();
    assert.equal(O.user.id, 'uid-mahi');
    assert.equal(O.linked, true);
    assert.equal(O.ready, true);
    assert.match(O.status, /Google/);
    assert.doesNotMatch(statusLine(window), /Guest mode/i);
    assert.equal(window.document.getElementById('btn-google-signin').hidden, true, 'the Google button is not offered again');
    assert.match(O.getPlayerCode(), /^KND-/);
    assert.equal((await sql(`select count(*)::int as n from bsu_social.profiles where id = 'uid-mahi'`))[0].n, 1, 'the profile was created in the database');
});

test('if the database cannot be reached, a Google player is still not called a guest', async t => {
    const { window, O } = await start(t, { user: googleUser('uid-mahi', 'Mahi'), transport: unreachable });
    await O.init();
    assert.equal(O.linked, true);
    assert.equal(O.ready, false, 'online features stay off, the game plays from the device');
    assert.match(O.status, /Signed in with Google/);
    assert.doesNotMatch(statusLine(window), /Guest mode/i);
    assert.equal(window.document.getElementById('btn-google-signin').hidden, true);
    // Hero names can still be chosen while the database is away.
    assert.equal(await O.checkHeroNameAvailability('Mahi the Brave'), true);
});

test('the new status line exists in English, Telugu and Hindi', async t => {
    const { window, O } = await start(t, { user: googleUser('uid-mahi', 'Mahi'), transport: unreachable });
    const seen = {};
    for (const lang of ['en', 'te', 'hi']) {
        window.Narration.lang = () => lang;
        O.ready = false;
        await O.init();
        seen[lang] = O.status;
    }
    assert.match(seen.en, /^Signed in with Google\./);
    assert.match(seen.te, /Google తో సైన్ ఇన్/);
    assert.match(seen.hi, /Google से साइन इन/);
    assert.equal(new Set(Object.values(seen)).size, 3);
});

test('a guest is an online guest; after the Google redirect the same player is linked', async t => {
    const { window, O, sdk } = await start(t, { user: null });
    await O.init();
    assert.equal(O.linked, false);
    assert.equal(O.ready, true);
    assert.match(O.status, /Online guest/);
    assert.equal(window.document.getElementById('btn-google-signin').hidden, false);
    const guestId = O.user.id;
    // 7.87.0: the website leaves for Google and comes back. The answer waits on
    // the returned page, which is exactly what this call plays out.
    sdk.redirectUser = googleUser('uid-google', 'Mahi');
    assert.equal(await O.consumeGoogleRedirect(), true, 'the return is recognised');
    assert.equal(O.user.id, 'uid-google');
    assert.notEqual(O.user.id, guestId);
    assert.equal(O.linked, true);
    assert.doesNotMatch(O.status, /Guest mode/i);
    assert.doesNotMatch(statusLine(window), /Guest mode/i);
    assert.equal(window.document.getElementById('btn-google-signin').hidden, true);
});

test('the automatic cloud save is written to the online database and can be read back', async t => {
    const { window, O } = await start(t, { user: googleUser('uid-mahi', 'Mahi') });
    await O.init();
    const { Game, document, BSUServer } = window;
    Game.startNewHero();
    document.getElementById('char-name').value = 'Mahi';
    document.querySelector('.race-btn[data-race="human"]').classList.add('selected');
    document.querySelector('.class-btn[data-class="warrior"]').classList.add('selected');
    assert.notEqual(Game.createCharacter(false), false);
    await wait(50);
    assert.equal(BSUServer.canCall(), false, 'there is no separate game server');
    assert.equal(BSUServer.cloudReady(), true);
    BSUServer.state.lastCloudAt = 0;
    assert.equal(await BSUServer.flushCloud(), true);
    assert.equal((await sql(`select jsonb_typeof(save_data->'heroes') as kind from bsu_social.game_saves where user_id = 'uid-mahi'`))[0].kind, 'object');
    const cloud = await O.loadCloudSave();
    const heroes = Object.values(cloud.save_data.heroes);
    assert.equal(heroes.length, 1);
    assert.equal(heroes[0].player.name, 'Mahi');
    assert.equal((await sql(`select display_name from bsu_social.profiles where id = 'uid-mahi'`))[0].display_name, 'Mahi', 'other players see the hero name');
});

test('gameplay status separates device connectivity from a confirmed service session without moving focus', async t => {
    const {window,O} = await start(t,{user:googleUser('hud-user','Asha')});
    const hud=window.document.getElementById('online-status');
    const initializing=O.init(); assert.match(hud.textContent,/Connecting/);
    await initializing; assert.match(hud.textContent,/Connected to online services/);
    assert.equal(hud.getAttribute('aria-live'),'off');
    const focused=window.document.activeElement;
    Object.defineProperty(window.navigator,'onLine',{value:false,configurable:true});
    window.dispatchEvent(new window.Event('offline')); assert.equal(hud.textContent,'Playing locally');
    Object.defineProperty(window.navigator,'onLine',{value:true,configurable:true});
    window.dispatchEvent(new window.Event('online')); assert.equal(hud.textContent,'Playing locally');
    await O.loadProfile(false); assert.match(hud.textContent,/Connected/);
    assert.equal(window.document.activeElement,focused);
});

test('Settings rechecks the same player once without switching screens or accepting stale results', async t => {
    const {window,O}=await start(t,{user:googleUser('check-user','Asha')});
    await O.init(); const d=window.document, btn=d.querySelector('#check-online-service');
    O.showSettings(); const screen=window.Game.state.screen, hero=window.Game.state.player;
    let resolve,calls=0;
    O.client.rpc=()=>{calls++;return new Promise(r=>{resolve=r;});};
    btn.click(); btn.click(); assert.equal(calls,1);
    window.dispatchEvent(new window.Event('offline'));
    resolve({data:{id:'check-user'}}); await wait(0);
    assert.match(d.querySelector('#service-check-result').textContent,/not confirmed/);
    assert.equal(O.confirmedServiceUser,null);
    btn.click();resolve({data:[{id:'check-user'}]});await wait(0);
    assert.match(d.querySelector('#online-status').textContent,/Connected/);
    assert.equal(window.Game.state.screen,screen);assert.equal(window.Game.state.player,hero);
    assert.equal(btn.hasAttribute('aria-disabled'),false);
});

test('every normal save keeps the device copy and asks the account for a write', async t => {
    // 7.66.0 removed the manual "Save to Cloud" button: saving is automatic, so
    // this test follows the save that actually happens while playing.
    const {window,O}=await start(t,{user:googleUser('backup-check','Asha')});
    await O.init(); const G=window.Game, d=window.document;
    assert.equal(d.getElementById('btn-cloud-save'),null,'no manual save button exists');
    assert.equal(d.getElementById('cloud-save-result'),null,'and no manual status line');
    G.state.activeHeroId='hero-check'; G.state.player={name:'Asha'};
    G.getSaveData=()=>({player:{name:'Asha'},location:'forest'});
    const uploads=[];
    O.saveGame=async data=>{uploads.push(data);return true;};
    assert.equal(G.save(),true,'the save succeeded');
    const device=JSON.parse(window.localStorage.getItem(G.state.rosterKey));
    assert.equal(device.heroes['hero-check'].location,'forest','the device copy is written first');
    assert.equal(uploads.length,1,'the same save also goes to the account');
    assert.equal(uploads[0].heroes['hero-check'].location,'forest','the cloud write carries the roster');
    // A failed or slow cloud write must never cost the player the device copy.
    O.saveGame=async()=>false;
    G.state.location='temple';
    G.getSaveData=()=>({player:{name:'Asha'},location:'temple'});
    assert.equal(G.save(),true,'the device still saves');
    assert.equal(JSON.parse(window.localStorage.getItem(G.state.rosterKey)).heroes['hero-check'].location,'temple','the newest device copy wins locally');
});
