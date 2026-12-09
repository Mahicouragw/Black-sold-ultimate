/**
 * 8.04.0 — the sighted skin.
 *
 * The owner asked for a site that looks like a real game for a player who can
 * see it, without taking anything away from the spoken interface. These tests
 * hold both halves: the plate, the painted scene, the spell book and the banners
 * appear for a sighted player, and none of it touches a blind one.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const source = await readFile('sighted-skin-v804.js', 'utf8');
const styles = await readFile('styles.css', 'utf8');
const page = await readFile('index.html', 'utf8');
const pages = [];
after(() => pages.forEach(dom => { try { dom.window.close(); } catch { /* gone */ } }));

function world({ mode = 'sighted', spells = ['Fireball', 'Minor Heal', 'Power Strike'], mp = 40, maxMp = 60 } = {}) {
    const dom = new JSDOM(page.replace(/<script[^>]+src="[^"]+"[^>]*><\/script>/g, ''), {
        runScripts: 'outside-only',
        url: 'https://mahicouragw.github.io/Black-sold-ultimate/'
    });
    const w = dom.window;
    pages.push(dom);
    if (mode) w.document.documentElement.dataset.interfaceMode = mode;

    const casts = [];
    const added = [];
    w.WorldData = {
        locations: {
            starlight_square: { name: 'Starlight Bell Court', region: 'Christmas City' },
            moonwood_1: { name: 'Moonwood', region: 'Great Forest' },
            tunnel_2: { name: 'Understone Tunnel', region: 'Understone Tunnel' },
            seabreeze_port: { name: 'Seabreeze Harbour', region: 'Seabreeze City' },
            kaliwasch: { name: 'Kaliwasch City', region: 'Kaliwasch' }
        },
        items: {}
    };
    w.Game = {
        state: {
            location: 'starlight_square',
            player: { name: 'Asha', level: 11, mp, maxMp, spells: [...spells] },
            inventory: []
        },
        addNarrative(text, type) { added.push({ text, type }); },
        castSpell(name) { casts.push(name); return true; },
        getSpellEfficiency(name) {
            const cost = { fireball: 25, 'minor heal': 14, 'power strike': 15 }[name.toLowerCase()] || 20;
            return { key: name.toLowerCase(), rank: 2, percent: 10, meta: { cost, type: name === 'Fireball' ? 'fire damage' : name === 'Minor Heal' ? 'healing' : 'physical damage' } };
        },
        updateHUD() {},
        save() {}
    };
    w.eval(source);
    return { w, d: w.document, casts, added };
}

const text = (d, id) => d.getElementById(id)?.textContent || '';

// ── 1. Who gets the skin ───────────────────────────────────────────────
test('a sighted player gets the skin, and a blind player is left exactly as they were', () => {
    const sighted = world({ mode: 'sighted' });
    assert.equal(sighted.d.documentElement.dataset.skin, 'sighted');
    assert.equal(sighted.d.body.classList.contains('skin-sighted'), true);
    assert.ok(sighted.d.getElementById('skin-plate'), 'the hero plate is built');

    const blind = world({ mode: 'blind' });
    assert.equal(blind.d.documentElement.dataset.skin, 'off');
    assert.equal(blind.d.body.classList.contains('skin-sighted'), false);
    assert.equal(blind.d.getElementById('skin-plate'), null, 'no plate is put in a spoken interface');
});

test('the skin follows a change of interface mode without a reload', () => {
    const { w, d } = world({ mode: 'blind' });
    assert.equal(d.documentElement.dataset.skin, 'off');
    d.documentElement.dataset.interfaceMode = 'sighted';
    w.dispatchEvent(new w.CustomEvent('black-sword-interface-change', { detail: { mode: 'sighted' } }));
    assert.equal(d.documentElement.dataset.skin, 'sighted');
    assert.ok(d.getElementById('skin-plate'));

    d.documentElement.dataset.interfaceMode = 'blind';
    w.dispatchEvent(new w.CustomEvent('black-sword-interface-change', { detail: { mode: 'blind' } }));
    assert.equal(d.documentElement.dataset.skin, 'off');
    assert.equal(d.body.classList.contains('skin-sighted'), false);
    assert.equal(d.getElementById('skin-plate'), null, 'the plate is taken away, not merely hidden');
    assert.equal(d.getElementById('game-area').hasAttribute('data-scene'), false);
    assert.equal(d.getElementById('location-art').hasAttribute('data-scene'), false, 'the painting is gone');
    assert.equal(d.getElementById('location-art').getAttribute('aria-hidden'), 'true', 'the page is left as it was authored');
});

// ── 2. The hero plate ──────────────────────────────────────────────────
test('the plate carries the hero, their level and three bars of the real numbers', () => {
    const { w, d } = world();
    assert.equal(text(d, 'skin-name'), 'Asha');
    assert.equal(text(d, 'skin-level'), 'Level 11');
    // the bars read the same numbers a screen reader reads
    d.getElementById('hp').textContent = '45/90';
    d.getElementById('mp').textContent = '30/60';
    d.getElementById('xp').textContent = '10/100';
    w.SightedSkin.bars();
    assert.equal(d.getElementById('skin-hp-bar').style.width, '50%');
    assert.equal(d.getElementById('skin-mp-bar').style.width, '50%');
    assert.equal(d.getElementById('skin-xp-bar').style.width, '10%');
    // a number the game has not filled in yet paints nothing rather than lying
    d.getElementById('mp').textContent = '—';
    w.SightedSkin.bars();
    assert.equal(d.getElementById('skin-mp-bar').style.width, '0%');
});

test('the plate follows the numbers when the game changes them', async () => {
    const { w, d } = world();
    d.getElementById('hp').textContent = '20/100';
    await new Promise(resolve => setTimeout(resolve, 30));
    assert.equal(d.getElementById('skin-hp-bar').style.width, '20%');
    assert.equal(d.getElementById('skin-hp-bar').parentElement.classList.contains('low'), true);
    w.SightedSkin.bars();
    assert.equal(d.getElementById('skin-hp-bar').style.width, '20%');
});

test('the plate is decoration, not a second voice', () => {
    const { d } = world();
    const plate = d.getElementById('skin-plate');
    assert.equal(plate.querySelector('.skin-bars').getAttribute('aria-hidden'), 'true');
    assert.equal(plate.querySelector('.skin-crest').getAttribute('aria-hidden'), 'true');
    assert.equal(plate.hasAttribute('aria-live'), false);
    assert.equal(d.querySelectorAll('#hud [aria-live]:not([aria-live="off"])').length, 0);
});

// ── 3. The painted place ───────────────────────────────────────────────
test('each kind of place gets its own painted scene', () => {
    const { w, d } = world();
    const art = d.getElementById('location-art');
    const scenes = { starlight_square: 'snow', moonwood_1: 'forest', tunnel_2: 'cave', seabreeze_port: 'water', kaliwasch: 'city' };
    for (const [place, expected] of Object.entries(scenes)) {
        w.Game.state.location = place;
        w.SightedSkin.scene();
        assert.equal(art.dataset.scene, expected, `${place} is painted as ${expected}`);
        assert.equal(d.getElementById('game-area').dataset.scene, expected);
    }
});

test('the painted scene changes nothing a screen reader was told about the page', () => {
    const { d } = world();
    const art = d.getElementById('location-art');
    // The page itself marks the letters as decoration; the skin must not touch that.
    assert.equal(art.getAttribute('aria-hidden'), 'true');
    assert.equal(art.getAttribute('data-scene'), 'snow');
    assert.equal(d.getElementById('location-name').getAttribute('aria-hidden'), null, 'the name of the place is still read');
});

test('the scene is painted only for a sighted player', () => {
    const blind = world({ mode: 'blind' });
    assert.equal(blind.d.getElementById('location-art').dataset.scene, undefined);
    assert.equal(blind.d.getElementById('game-area').dataset.scene, undefined);
});

// ── 4. The spell book ──────────────────────────────────────────────────
test('the spell book shows the hero’s own spells as cards with their price and rank', () => {
    const { d } = world();
    d.getElementById('btn-spellbook').dispatchEvent(new d.defaultView.MouseEvent('click', { bubbles: true }));
    assert.equal(d.getElementById('spellbook-panel').classList.contains('hidden'), false);
    const cards = [...d.querySelectorAll('#spellbook-list .spell-card')];
    assert.equal(cards.length, 3);
    const fire = cards.find(card => /Fireball/.test(card.textContent));
    assert.match(fire.textContent, /fire damage/);
    assert.match(fire.textContent, /23 MP/, 'the price carries the efficiency discount');
    assert.match(fire.textContent, /rank 2/);
    assert.ok(fire.classList.contains('fire'), 'a fire spell is drawn in fire');
    assert.equal(fire.getAttribute('aria-label'), 'Cast Fireball. fire damage. 23 magic');
});

test('pressing a spell card casts that spell and closes the book', () => {
    const { d, casts } = world();
    d.getElementById('btn-spellbook').dispatchEvent(new d.defaultView.MouseEvent('click', { bubbles: true }));
    const card = [...d.querySelectorAll('.spell-card')].find(node => /Minor Heal/.test(node.textContent));
    card.dispatchEvent(new d.defaultView.MouseEvent('click', { bubbles: true }));
    assert.deepEqual(casts, ['Minor Heal']);
    assert.equal(d.getElementById('spellbook-panel').classList.contains('hidden'), true);
});

test('a spell whose price is more than the hero’s magic is marked, never taken away', () => {
    const { d } = world({ mp: 4, maxMp: 60 });
    d.getElementById('btn-spellbook').dispatchEvent(new d.defaultView.MouseEvent('click', { bubbles: true }));
    const fire = [...d.querySelectorAll('.spell-card')].find(node => /Fireball/.test(node.textContent));
    assert.equal(fire.classList.contains('short'), true);
    assert.equal(fire.disabled, false, 'the hero can still try; the world says why it fails');
    assert.match(fire.getAttribute('aria-label'), /Not enough magic right now/);
});

test('a hero with no spells is told so in the book, not left with a blank page', () => {
    const { d, w } = world({ spells: [] });
    w.Game.state.player.spells = [];
    w.SightedSkin.renderSpellbook();
    assert.match(d.getElementById('spellbook-list').textContent, /No spells yet/);
});

// ── 5. Banners ─────────────────────────────────────────────────────────
test('what the world hands you is a banner for a sighted player, and silence for anyone else', () => {
    const sighted = world();
    sighted.w.Game.addNarrative('You find a Ruby Gem.', 'treasure');
    const layer = sighted.d.getElementById('skin-toasts');
    assert.ok(layer, 'the banner layer exists');
    assert.match(layer.textContent, /Ruby Gem/);
    assert.equal(layer.getAttribute('aria-hidden'), 'true', 'the story log already said it');

    sighted.w.Game.addNarrative('A quiet moment.', 'system');
    assert.equal(layer.children.length, 1, 'only real gains are celebrated');

    const blind = world({ mode: 'blind' });
    blind.w.Game.addNarrative('You find a Ruby Gem.', 'treasure');
    assert.equal(blind.d.getElementById('skin-toasts'), null);
});

// ── 6. The stylesheet stays in its own room ────────────────────────────
test('every skin rule is scoped to the sighted skin', () => {
    const marker = styles.indexOf('THE SIGHTED SKIN');
    const block = styles.slice(styles.indexOf('html[data-skin="sighted"] {', marker)).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.ok(block.length > 4000, 'the skin is really in the stylesheet');

    // Every top-level rule in the block either sits under html[data-skin="sighted"]
    // or is a media query that holds only such rules.
    const rules = [];
    let depth = 0;
    let prelude = '';
    for (const char of block) {
        if (char === '{') {
            if (depth === 0) rules.push({ prelude: prelude.trim(), body: '' });
            depth += 1;
            prelude = '';
        } else if (char === '}') {
            depth = Math.max(0, depth - 1);
            prelude = '';
        } else if (depth === 0) {
            prelude += char;
        } else if (depth === 1 && rules.length) {
            rules[rules.length - 1].body += char;
        }
    }
    assert.ok(rules.length > 40, 'the skin has real rules');
    for (const rule of rules) {
        if (rule.prelude.startsWith('@keyframes')) {
            assert.match(rule.prelude, /@keyframes skin[A-Za-z]+/, 'the skin\u2019s own animations only');
            continue;
        }
        if (rule.prelude.startsWith('@media')) {
            assert.match(rule.prelude, /prefers-reduced-motion|max-width/, `unexpected media query ${rule.prelude}`);
            const inner = [...rule.body.matchAll(/([^{}]+)\{/g)].map(match => match[1].trim()).filter(Boolean);
            for (const selector of inner) {
                assert.match(selector, /^html\[data-skin="sighted"\]/, `${selector} would leak into another layout`);
            }
            continue;
        }
        assert.match(rule.prelude, /^html\[data-skin="sighted"\]/, `${rule.prelude} would leak into another layout`);
    }
    assert.doesNotMatch(block, /\[data-interface-mode/, 'the skin never restyles the spoken layout directly');
});

test('a player who asks for less movement gets a still skin', () => {
    assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
    const block = styles.slice(styles.indexOf('@media (prefers-reduced-motion: reduce)'));
    assert.match(block, /animation-duration: \.001ms !important/);
    assert.match(block, /transition-duration: \.001ms !important/);
});

test('on a wide screen the chronicle and the console stand side by side, and fold to one column on a phone', () => {
    const marker = styles.indexOf('THE SIGHTED SKIN');
    const block = styles.slice(styles.indexOf('html[data-skin="sighted"] {', marker));
    assert.match(block, /html\[data-skin="sighted"\] #game-screen \{[^}]*display: grid/);
    assert.match(block, /html\[data-skin="sighted"\] #game-area \{[^}]*grid-column: 1/);
    assert.match(block, /html\[data-skin="sighted"\] \.command-section \{[^}]*grid-column: 2/);
    const narrow = /@media \(max-width: 980px\) \{([\s\S]*?)\n\}/.exec(block);
    assert.ok(narrow, 'a narrow screen gets its own rules');
    assert.match(narrow[1], /#game-screen \{ display: flex; flex-direction: column/, 'one column on a phone');
});

test('the title becomes a card for the eye without hiding its words', () => {
    const marker = styles.indexOf('THE SIGHTED SKIN');
    const block = styles.slice(styles.indexOf('html[data-skin="sighted"] {', marker));
    assert.match(block, /html\[data-skin="sighted"\] \.title-banner::after/);
    const preRule = /html\[data-skin="sighted"\] \.title-banner pre \{([^}]*)\}/.exec(block);
    assert.ok(preRule, 'the letters of the title are still styled');
    assert.doesNotMatch(preRule[1], /display:\s*none/, 'a screen reader must still meet the title');
    assert.match(preRule[1], /clip-path:\s*inset\(50%\)/, 'the eye skips the box of letters');
});

test('the skin styles the panels the player uses, including the three side sheets', () => {
    for (const id of ['inventory-panel', 'quests-panel', 'notifications-panel', 'hub-panel', 'voice-command-panel', 'spellbook-panel']) {
        assert.match(styles, new RegExp(`html\\[data-skin="sighted"\\] #${id}`), `${id} is dressed`);
    }
});
