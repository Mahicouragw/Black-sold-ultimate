/**
 * 8.03.0 — the Bell Book: finding a person, searching a bag, and settling a trade.
 *
 * The owner's three requests were one request: before anything can be sent, the
 * game must help find the person — by typing or by speaking, among friends or
 * among everyone — and then help choose the thing, out of hundreds in a bag and
 * thousands in the world. A blank box wanting an exact hero name was the bug.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile('bell-book-v803.js', 'utf8');
const page = await readFile('index.html', 'utf8');
const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

const HEROES = [
    { id: 'raven-id', display_name: 'Raven', level: 11, current_location: 'Kaliwasch', last_seen: new Date().toISOString() },
    { id: 'ravenclaw-id', display_name: 'Ravenclaw', level: 4, current_location: 'Seabreeze City', last_seen: new Date(Date.now() - 7200e3).toISOString() },
    { id: 'asha-id', display_name: 'Asha', level: 19, current_location: 'Moonwood', last_seen: new Date(Date.now() - 900e3).toISOString() },
    { id: 'greta-id', display_name: 'Greta', level: 3, current_location: 'Christmas City', last_seen: new Date(Date.now() - 60e3).toISOString() }
];

/** A stand-in for the Supabase client: one chainable query per table, plus rpc. */
function client(log = {}) {
    const calls = [];
    const make = rows => {
        const state = { rows: [...rows] };
        const api = {
            select() { return api; },
            eq(col, value) { state.rows = state.rows.filter(row => row[col] === value); return api; },
            neq(col, value) { state.rows = state.rows.filter(row => row[col] !== value); return api; },
            in(col, values) { state.rows = state.rows.filter(row => values.includes(row[col])); return api; },
            ilike(col, pattern) {
                const needle = String(pattern).replace(/%/g, '').toLowerCase();
                state.rows = state.rows.filter(row => String(row[col] || '').toLowerCase().includes(needle));
                return api;
            },
            or(expression) {
                const parts = String(expression).split(',').map(part => /^(\w+)\.eq\.(.+)$/.exec(part.trim())).filter(Boolean);
                state.rows = state.rows.filter(row => parts.some(([, column, value]) => String(row[column]) === String(value)));
                return api;
            },
            order() { return api; },
            limit(count) { state.rows = state.rows.slice(0, count); return api; },
            then(resolve, reject) { return Promise.resolve({ data: state.rows, error: null }).then(resolve, reject); }
        };
        return api;
    };
    return {
        calls,
        from(table) {
            if (table === 'friend_requests') return make([{ sender_id: 'me', receiver_id: 'raven-id', status: 'accepted' }, { sender_id: 'nobody', receiver_id: 'me', status: 'pending' }]);
            return make(HEROES);
        },
        async rpc(name, args) { calls.push({ name, args }); return { data: log.failRpc ? null : 'offer-1', error: log.failRpc ? { message: 'no hero found' } : null }; }
    };
}

function world({ gold = 200, inventory = null, failRpc = false, offers = [] } = {}) {
    const dom = new JSDOM(page.replace(/<script[^>]+src="[^"]+"[^>]*><\/script>/g, ''), {
        runScripts: 'outside-only',
        url: 'https://mahicouragw.github.io/Black-sold-ultimate/'
    });
    const w = dom.window;
    pages.push(dom);
    const said = [];
    const sent = [];
    const bag = inventory || [
        { id: 'silver_trout', name: 'Silver Trout', quantity: 3, type: 'food' },
        { id: 'ruby_gem', name: 'Ruby Gem', quantity: 1, type: 'treasure' },
        { id: 'chocolate', name: 'Chocolate', quantity: 2, type: 'food' },
        { id: 'longsword', name: 'Longsword', quantity: 1, type: 'weapon' }
    ];
    w.WorldData = {
        items: {
            silver_trout: { name: 'Silver Trout' },
            frost_perch: { name: 'Frost Perch' },
            ruby_gem: { name: 'Ruby Gem' },
            healing_potion: { name: 'Healing Potion' },
            longsword: { name: 'Longsword' },
            chocolate: { name: 'Chocolate' }
        },
        locations: {}
    };
    w.Game = {
        state: { player: { gold }, inventory: bag, location: 'starlight_square' },
        addNarrative(text) { said.push(String(text)); },
        processCommand() {},
        updateHUD() {},
        save() { return true; },
        escapeHTML(text) { return String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
    };
    const lines = {};
    w.Narration = {
        lang: () => 'en',
        add(entries) { Object.assign(lines, entries); },
        t(key, params = {}) {
            const row = lines[key];
            const template = Array.isArray(row) ? row[0] : String(key);
            return template.replace(/\{(\w+)\}/g, (whole, name) => (params[name] === undefined ? '' : String(params[name])));
        },
        say(text) { said.push(String(text)); return Promise.resolve(true); }
    };
    w.MusicSystem = { playSFX() {} };
    w.OnlineSystem = {
        ready: true,
        user: { id: 'me' },
        client: client({ failRpc }),
        async sendFriendRequest(name) { sent.push(name); return true; },
        async cacheCloudSave() { return true; }
    };
    if (offers.length) w.OnlineSystem.client.rpc = async (name, args) => {
        w.OnlineSystem.client.calls.push({ name, args });
        if (name === 'list_trade_offers') return { data: offers, error: null };
        return { data: 'ok', error: null };
    };
    w.eval(source);
    return { w, d: w.document, said, sent, bag, calls: w.OnlineSystem.client.calls };
}

const click = node => node?.dispatchEvent(new node.ownerDocument.defaultView.MouseEvent('click', { bubbles: true }));
const type = (node, value) => {
    node.value = value;
    node.dispatchEvent(new node.ownerDocument.defaultView.Event('input', { bubbles: true }));
};
// The searches are debounced by 180 ms, so a typed word needs a moment to land.
const settle = () => new Promise(resolve => setTimeout(resolve, 260));

// ── 1. Finding a person ────────────────────────────────────────────────
test('the trade panel opens on the hero search, and lists heroes by name and level', async () => {
    const { d, w } = world();
    click(d.getElementById('btn-hub-send-trade'));
    assert.equal(d.getElementById('trade-dialog').classList.contains('hidden'), false);
    await settle();
    const people = [...d.querySelectorAll('#trade-people .person')];
    assert.ok(people.length >= 3, 'heroes are listed without typing anything');
    const first = people[0];
    assert.match(first.textContent, /Raven/);
    assert.match(first.textContent, /Level 11/, 'a hero is known by name and level');
    assert.doesNotMatch(first.innerHTML, /[0-9a-f]{8}-[0-9a-f]{4}/i, 'never a uuid');
    assert.doesNotMatch(d.getElementById('trade-people').textContent, /KND-/i, 'never an account mark');
    assert.equal(w.BellBook.Trade.step, 1);
});

test('a misspelling still finds the person', async () => {
    const { d, w } = world();
    w.BellBook.Trade.open();
    await settle();
    type(d.getElementById('trade-search'), 'Ravn');
    await settle();
    const names = [...d.querySelectorAll('#trade-people .person strong')].map(node => node.textContent);
    assert.ok(names.includes('Raven'), `Ravn found Raven (found: ${names.join(', ')})`);
});

test('friends and everyone are two different rooms', async () => {
    const { d, w } = world();
    w.BellBook.Trade.open();
    await settle();
    click(d.getElementById('trade-filter-friends'));
    await settle();
    assert.equal(d.getElementById('trade-filter-friends').getAttribute('aria-pressed'), 'true');
    const friends = [...d.querySelectorAll('#trade-people .person strong')].map(node => node.textContent);
    assert.deepEqual(friends, ['Raven'], 'only the accepted friend is in that room');
    click(d.getElementById('trade-filter-all'));
    await settle();
    const everyone = [...d.querySelectorAll('#trade-people .person strong')].map(node => node.textContent);
    assert.ok(everyone.length > 1, 'everyone is the wider room');
});

test('the microphone fills the same search box a keyboard would', async () => {
    const { d, w } = world();
    class Ears {
        constructor() { Ears.last = this; }
        start() { this.onresult?.({ results: [[{ transcript: 'ravenclaw' }]] }); }
    }
    w.SpeechRecognition = Ears;
    w.BellBook.Trade.open();
    await settle();
    click(d.getElementById('trade-voice'));
    await settle();
    assert.equal(d.getElementById('trade-search').value, 'ravenclaw', 'the spoken name lands in the box');
    const names = [...d.querySelectorAll('#trade-people .person strong')].map(node => node.textContent);
    assert.deepEqual(names, ['Ravenclaw'], 'and the search ran on it');
});

test('a device without a microphone says so in game words, and typing still works', async () => {
    const { d, w } = world();
    delete w.SpeechRecognition;
    delete w.webkitSpeechRecognition;
    w.BellBook.Trade.open();
    await settle();
    click(d.getElementById('trade-voice'));
    assert.match(d.getElementById('trade-line').textContent, /cannot hear you/i);
});

// ── 2. Laying out a trade ──────────────────────────────────────────────
test('a trade walks hero, give, ask, seal — and the offer carries both sides', async () => {
    const { d, w, calls, said } = world();
    click(d.getElementById('btn-hub-send-trade'));
    await settle();
    click([...d.querySelectorAll('#trade-people .person')].find(node => /Raven/.test(node.textContent)));
    assert.equal(w.BellBook.Trade.step, 2);
    assert.match(d.getElementById('trade-chosen').textContent, /Raven — Level 11/);

    // the bag, found by a part of the name
    type(d.getElementById('trade-offer-search'), 'trout');
    await settle();
    click(d.querySelector('#trade-offer-results .thing'));
    assert.deepEqual(Array.from(w.BellBook.Trade.offer, entry => `${entry.quantity} ${entry.name}`), ['1 Silver Trout']);
    type(d.getElementById('trade-gold'), '25');
    assert.equal(w.BellBook.Trade.gold, 25);

    click(d.getElementById('trade-next-offer'));
    assert.equal(w.BellBook.Trade.step, 3);
    type(d.getElementById('trade-ask-search'), 'potion');
    await settle();
    click([...d.querySelectorAll('#trade-ask-results .thing')].find(node => /Healing Potion/.test(node.textContent)));
    click(d.getElementById('trade-next-ask'));
    assert.equal(w.BellBook.Trade.step, 4);
    assert.match(d.getElementById('trade-summary').textContent, /1 Silver Trout, 25 gold/);
    assert.match(d.getElementById('trade-summary').textContent, /1 Healing Potion/);

    click(d.getElementById('btn-trade-send'));
    await settle();
    const offer = calls.find(call => call.name === 'create_trade_offer');
    assert.ok(offer, 'the offer went to the server');
    assert.equal(offer.args.target_hero, 'Raven');
    assert.deepEqual(Array.from(offer.args.offered, item => [item.id, item.quantity]), [['silver_trout', 1]]);
    assert.deepEqual(Array.from(offer.args.requested, item => [item.id, item.quantity]), [['healing_potion', 1]]);
    assert.equal(offer.args.gold_offered, 25);
    assert.ok(said.some(line => /Word of the trade goes out along the road to Raven/.test(line)), 'the world says what happened');
    assert.equal(d.getElementById('trade-dialog').classList.contains('hidden'), true);
});

test('nothing is sent with an empty cloth', async () => {
    const { d, w, calls } = world();
    w.BellBook.Trade.open();
    await settle();
    click(d.querySelector('#trade-people .person'));
    click(d.getElementById('trade-next-offer'));
    assert.equal(w.BellBook.Trade.step, 2, 'it did not move on');
    assert.match(d.getElementById('trade-line').textContent, /at least one thing/);
    assert.equal(calls.some(call => call.name === 'create_trade_offer'), false);
});

test('the gold field cannot promise more than the purse holds', async () => {
    const { d, w } = world({ gold: 40 });
    w.BellBook.Trade.open();
    await settle();
    click(d.querySelector('#trade-people .person'));
    type(d.getElementById('trade-gold'), '900');
    assert.equal(w.BellBook.Trade.gold, 40);
    assert.match(d.getElementById('trade-line').textContent, /purse holds 40/);
});

test('a trade the world refuses is said in the world\u2019s words, not a database error', async () => {
    const { d, w } = world();
    w.OnlineSystem.client.rpc = async () => ({ data: null, error: { message: 'No hero found with that name' } });
    w.BellBook.Trade.open();
    await settle();
    click(d.querySelector('#trade-people .person'));
    click(d.querySelector('#trade-offer-results .thing'));
    click(d.getElementById('trade-next-offer'));
    click(d.getElementById('trade-next-ask'));
    click(d.getElementById('btn-trade-send'));
    await settle();
    assert.match(d.getElementById('trade-line').textContent, /No hero of that name walks the world/);
    assert.doesNotMatch(d.getElementById('trade-line').textContent, /error|pgrst|rpc/i);
});

test('a player who speaks commands can name what they want too', async () => {
    const { w, said } = world();
    w.Trading = {
        draft: { heroName: 'Raven', items: [{ id: 'ruby_gem', name: 'Ruby Gem', quantity: 1 }], gold: 5 },
        busy: false,
        say(text) { said.push(String(text)); },
        requireOnline() { return true; },
        describeDraft() { return 'Trade with Raven.'; },
        async send() { return false; }
    };
    w.Game.processCommand('trade want potion');
    assert.deepEqual(Array.from(w.Trading.draft.wants, entry => entry.name), ['Healing Potion']);
    assert.match(w.Trading.describeDraft(), /You ask for 1 Healing Potion\./);
});

test('the friend command opens the same book with the spoken name already searched', async () => {
    const { w, d } = world();
    w.Game.processCommand('friend greta');
    await settle();
    assert.equal(d.getElementById('friend-dialog').classList.contains('hidden'), false);
    assert.equal(d.getElementById('friend-search').value, 'greta');
});

test('the share command hands over the two addresses', async () => {
    const { w, d } = world();
    w.Game.processCommand('share');
    assert.equal(d.getElementById('share-panel').classList.contains('hidden'), false);
    assert.match(d.getElementById('share-link-play').value, /mahicouragw\.github\.io/);
});

// ── 3. Offers waiting ─────────────────────────────────────────────────
test('an offer at your door can be accepted from the panel, and the world says so', async () => {
    const offers = [{
        id: 'offer-9', direction: 'incoming', other_hero: 'Greta',
        offer_items: [{ id: 'chocolate', name: 'Chocolate', quantity: 2 }], request_items: [],
        offer_gold: 10, request_gold: 0, status: 'pending'
    }];
    const { d, w, calls, said } = world({ offers });
    w.BellBook.Trade.open();
    await settle();
    const card = d.querySelector('#trade-offers .offer');
    assert.match(card.textContent, /Greta offers you 2 Chocolate and 10 gold/);
    click(card.querySelector('[data-accept]'));
    await settle();
    const accept = calls.find(call => call.name === 'accept_trade_offer');
    assert.equal(accept.args.offer_id, 'offer-9');
    assert.ok(said.some(line => /The trade is settled/.test(line)));
});

test('an offer can be declined, and it leaves the book', async () => {
    const offers = [{ id: 'offer-3', direction: 'incoming', other_hero: 'Asha', offer_items: [], request_items: [], offer_gold: 0, request_gold: 0 }];
    const { d, w, calls, said } = world({ offers });
    w.BellBook.Trade.open();
    await settle();
    click(d.querySelector('#trade-offers [data-decline]'));
    await settle();
    assert.equal(calls.find(call => call.name === 'respond_trade_offer').args.decision, 'decline');
    assert.ok(said.some(line => /declined/.test(line)));
});

// ── 4. Gifts ──────────────────────────────────────────────────────────
test('a gift is a chocolate found by name, wrapped and sent', async () => {
    const { d, w, calls, said, bag } = world();
    click(d.getElementById('btn-hub-send-gift'));
    await settle();
    click([...d.querySelectorAll('#gift-people .person')].find(node => /Greta/.test(node.textContent)));
    assert.equal(w.BellBook.Gift.step, 2);
    const sweets = [...d.querySelectorAll('#gift-sweets .chip')].map(node => node.textContent);
    assert.ok(sweets.some(name => /Chocolate/.test(name)), 'the sweet counter is one press away');
    click([...d.querySelectorAll('#gift-sweets .chip')].find(node => /Chocolate/.test(node.textContent)));
    assert.equal(w.BellBook.Gift.step, 3);
    click(d.getElementById('btn-gift-send'));
    await settle();
    const offer = calls.find(call => call.name === 'create_trade_offer');
    assert.deepEqual(Array.from(offer.args.offered, item => item.id), ['chocolate']);
    assert.equal(bag.find(entry => entry.id === 'chocolate').quantity, 1, 'one chocolate left the bag');
    assert.ok(said.some(line => /wraps your Chocolate a second time/.test(line)));
});

test('a gift can be any named thing in the bag, not only a sweet', async () => {
    const { d, w, calls } = world();
    w.BellBook.Gift.open();
    await settle();
    click([...d.querySelectorAll('#gift-people .person')].find(node => /Raven/.test(node.textContent)));
    type(d.getElementById('gift-item-search'), 'longswrd');
    await settle();
    const names = [...d.querySelectorAll('#gift-item-results .thing strong')].map(node => node.textContent);
    assert.ok(names.includes('Longsword'), 'a misspelling still finds the sword');
    click([...d.querySelectorAll('#gift-item-results .thing')].find(node => /Longsword/.test(node.textContent)));
    click(d.getElementById('btn-gift-send'));
    await settle();
    assert.deepEqual(Array.from(calls.find(call => call.name === 'create_trade_offer').args.offered, item => item.id), ['longsword']);
});

// ── 5. Friendship ─────────────────────────────────────────────────────
test('a friend request needs a chosen hero, then sends exactly that hero', async () => {
    const { d, w, sent, said } = world();
    click(d.getElementById('btn-hub-add-friend'));
    await settle();
    assert.equal(d.getElementById('btn-friend-send').disabled, true, 'nothing is sent before a name is chosen');
    click([...d.querySelectorAll('#friend-people .person')].find(node => /Asha/.test(node.textContent)));
    assert.match(d.getElementById('friend-chosen').textContent, /Asha — Level 19/);
    assert.equal(d.getElementById('btn-friend-send').disabled, false);
    click(d.getElementById('btn-friend-send'));
    await settle();
    assert.deepEqual(sent, ['Asha']);
    assert.ok(said.some(line => /Your name is written into the book for Asha/.test(line)));
});

test('the friend search has its own voice button', async () => {
    const { d, w } = world();
    class Ears { start() { this.onresult?.({ results: [[{ transcript: 'greta' }]] }); } }
    w.SpeechRecognition = Ears;
    w.BellBook.Friend.open();
    await settle();
    click(d.getElementById('friend-voice'));
    await settle();
    assert.equal(d.getElementById('friend-search').value, 'greta');
    assert.deepEqual([...d.querySelectorAll('#friend-people .person strong')].map(node => node.textContent), ['Greta']);
});

// ── 6. The link to hand to a friend ───────────────────────────────────
test('the game can hand a player its own address, ready to copy', async () => {
    const { d, w } = world();
    let copied = '';
    w.navigator.clipboard = { writeText: async text => { copied = text; } };
    w.BellBook.Share.open();
    assert.equal(d.getElementById('share-link-play').value, 'https://mahicouragw.github.io/Black-sold-ultimate/');
    assert.equal(d.getElementById('share-link-app').value, 'https://github.com/Mahicouragw/Black-sold-ultimate/releases/download/android-latest/BlackSwordUltimate.apk');
    click(d.getElementById('share-copy-app'));
    await settle();
    assert.match(copied, /BlackSwordUltimate\.apk$/);
    assert.match(d.getElementById('share-status').textContent, /Copied/);
});

// ── 7. Offline is a closed road, not a crash ───────────────────────────
test('with no connection the book says the road is closed and sends nothing', async () => {
    const { d, w, calls } = world();
    w.OnlineSystem.ready = false;
    w.BellBook.Trade.open();
    await settle();
    assert.match(d.getElementById('trade-people').textContent, /road is closed/i);
    w.BellBook.Trade.hero = { display_name: 'Raven', level: 11 };
    w.BellBook.Trade.offer = [{ id: 'ruby_gem', name: 'Ruby Gem', quantity: 1 }];
    await w.BellBook.Trade.send();
    assert.equal(calls.length, 0, 'nothing was sent into a closed road');
    assert.match(d.getElementById('trade-line').textContent, /road is closed/i);
});

test('loading the book a second time does not double every door', async () => {
    const { w, d } = world();
    w.eval(source); // as an old cached copy arriving again would
    assert.equal(w.Game._bellBookBound, true, 'the page is bound once');
    click(d.getElementById('btn-hub-send-trade'));
    await settle();
    assert.equal(d.getElementById('trade-dialog').classList.contains('hidden'), false);
});

test('the three languages are registered for every line the book speaks', () => {
    const { w } = world();
    const lines = {};
    w.Narration.add = entries => Object.assign(lines, entries);
    w.eval(source);
    for (const key of ['bell.tradeSent', 'bell.giftSent', 'bell.settled', 'bell.friendSent', 'bell.offline']) {
        assert.ok(Array.isArray(lines[key]) && lines[key].length === 3, `${key} has English, Telugu and Hindi`);
        assert.match(lines[key][1], /[\u0C00-\u0C7F]/, `${key} Telugu`);
        assert.match(lines[key][2], /[\u0900-\u097F]/, `${key} Hindi`);
    }
});
