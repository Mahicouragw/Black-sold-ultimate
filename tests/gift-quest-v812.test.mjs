/**
 * 8.12.0 — the Christmas gift quest, and the secret it must keep.
 *
 * The owner's brief: search for the source, fetch it, return it, hand it over —
 * harder but fair, and never reveal where the thing grows. These cases run the
 * real page: a hero in the market, three people to ask, and one fir at the edge
 * of the ice.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRuntime } from '../scripts/load-world.mjs';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function hero(t) {
    const runtime = await createRuntime();
    const { window } = runtime, { Game } = window, doc = window.document;
    window.OnlineSystem.saveGame = async () => true;
    window.OnlineSystem.syncActiveHero = () => {};
    window.OnlineSystem.dropWorldItem = async () => false;
    window.OnlineSystem.init = () => {};
    Game.init();
    Game.startNewHero();
    doc.getElementById('char-name').value = 'Gift Tester';
    doc.querySelector('.race-btn[data-race="human"]').classList.add('selected');
    doc.querySelector('.class-btn[data-class="warrior"]').classList.add('selected');
    Game.createCharacter(false);
    Game.state.quests = [];
    window.InterfaceMode.apply('sighted');
    Game.state.location = 'kaliwasch';
    Game.enterLocation('kaliwasch');
    const said = [];
    Game.addNarrative = (text, type) => said.push({ text: String(text), type });
    t.after(() => runtime.dom.window.close());
    return { window, Game, doc, said, last: () => said.at(-1)?.text || '' };
}

test('the gift-maker begins the errand, and the quest never names the place', async t => {
    const { Game, said, window } = await hero(t);
    Game.processCommand('gift errand');
    const quest = Game.state.quests.find(row => row.id === 'winter_gift');
    assert.ok(quest, 'the quest is taken');
    assert.equal(quest.objectives[0].current, 0);
    const everything = [quest.name, quest.description, quest.epilogue, quest.objectives[0].line, ...said.map(line => line.text)].join(' ');
    assert.equal(/starlight|ribbon|ice pond|christmas city/i.test(everything), false,
        'nothing the quest says names the place');
    assert.match(everything, /water goes quiet|water keeps the sky|water/i, 'the riddle is the only direction given');
    assert.equal(window.GiftQuest.SOURCE, 'starlight_pond', 'the module still knows where it is');
});

test('three people hold three parts, said once each, and none names the place', async t => {
    const { Game, said, window } = await hero(t);
    Game.processCommand('gift errand');
    const places = ['kaliwasch', 'grand_temple', 'forest'];
    for (const place of places) {
        Game.state.location = place;
        said.length = 0;
        Game.processCommand('ask about the gift');
    }
    const quest = Game.state.quests.find(row => row.id === 'winter_gift');
    assert.equal(quest.objectives[0].current, 3, 'all three parts are held');

    // Asking twice at one place repeats that one part and does not count twice.
    Game.state.location = 'kaliwasch';
    Game.processCommand('ask about the gift');
    assert.equal(Game.state.quests.find(row => row.id === 'winter_gift').objectives[0].current, 3, 'no part counts twice');

    // The three lines, as a player would hear them.
    const lines = (await hero(t)).window.GiftQuest.HINTS.map(hint => hint.line).join(' ');
    assert.equal(/starlight|ribbon ice|pond,|christmas city/i.test(lines.replace(/ribbons are knotted/gi, '')), false,
        'no hint names the place');
});

test('the fir cannot be cut before the answer is held', async t => {
    const { Game, last } = await hero(t);
    Game.processCommand('gift errand');
    Game.state.location = 'starlight_pond';
    Game.processCommand('cut fir');
    assert.equal(Game.state.inventory.some(item => item.id === 'winter_fir_sprig'), false, 'nothing is taken yet');
    assert.match(last(), /would not know this tree/i);
});

test('a blade cuts one sprig, and only one', async t => {
    const { Game, last } = await hero(t);
    Game.processCommand('gift errand');
    for (const place of ['kaliwasch', 'grand_temple', 'forest']) {
        Game.state.location = place;
        Game.processCommand('ask about the gift');
    }
    Game.state.location = 'starlight_pond';
    Game.state.player.weapon = 'Iron Sword';
    Game.processCommand('cut fir');
    const sprigs = Game.state.inventory.filter(item => item.id === 'winter_fir_sprig');
    assert.equal(sprigs.length, 1, 'one sprig is cut');
    assert.equal(sprigs[0].type, 'quest', 'it is a quest item, so a revival cannot take it');
    assert.match(last(), /cut one green sprig|Carry it whole/i);
    Game.processCommand('cut fir');
    assert.equal(Game.state.inventory.filter(item => item.id === 'winter_fir_sprig').length, 1, 'a second is refused');
});

test('without a blade the wood will not break', async t => {
    const { Game, last } = await hero(t);
    Game.processCommand('gift errand');
    for (const place of ['kaliwasch', 'grand_temple', 'forest']) {
        Game.state.location = place;
        Game.processCommand('ask about the gift');
    }
    Game.state.location = 'starlight_pond';
    Game.state.player.weapon = '';
    Game.processCommand('cut fir');
    assert.equal(Game.state.inventory.some(item => item.id === 'winter_fir_sprig'), false);
    assert.match(last(), /will not break by hand/i);
});

test('the sprig is handed over in the market, once, and the quest closes', async t => {
    const { Game, said, last } = await hero(t);
    Game.processCommand('gift errand');
    for (const place of ['kaliwasch', 'grand_temple', 'forest']) {
        Game.state.location = place;
        Game.processCommand('ask about the gift');
    }
    Game.state.location = 'starlight_pond';
    Game.state.player.weapon = 'Iron Sword';
    Game.processCommand('cut fir');

    // Handing it over anywhere else is refused.
    Game.state.location = 'forest';
    Game.processCommand('give sprig');
    assert.equal(Game.state.inventory.some(item => item.id === 'winter_fir_sprig'), true, 'still carried');

    const gold = Game.state.player.gold, xp = Game.state.player.xp, level = Game.state.player.level;
    Game.state.location = 'kaliwasch';
    said.length = 0;
    Game.processCommand('give sprig');
    assert.equal(Game.state.inventory.some(item => item.id === 'winter_fir_sprig'), false, 'the sprig is given');
    assert.equal(Game.state.completedQuests.includes('winter_gift'), true, 'the quest is finished');
    assert.equal(Game.state.quests.some(row => row.id === 'winter_gift'), false, 'and leaves the journal');
    assert.equal(Game.state.player.gold - gold, 250, 'the gift-maker pays');
    // Experience may carry the hero over a level, which spends it; either the
    // experience or the level shows what the errand was worth.
    assert.ok(Game.state.player.xp >= xp + 400 || Game.state.player.level > level, 'and the hero learns from it');
    assert.match(said.map(line => line.text).join(' '), /lantern/i, 'the epilogue is the lanterns');

    // A second attempt finds nothing to give.
    Game.processCommand('give sprig');
    assert.match(last(), /has his sprig|lanterns are lit/i, 'and a second giving is refused plainly');
});

test('the journal shows how the search stands, never where it ends', async t => {
    const { Game, window } = await hero(t);
    Game.processCommand('gift errand');
    Game.state.location = 'forest';
    Game.processCommand('ask about the gift');
    const entries = Game.questJournalEntries();
    const gift = entries.find(entry => entry.name === 'The Gift That Must Be Found');
    assert.ok(gift, 'the quest is in the journal');
    const text = [gift.description, ...gift.steps].join(' ');
    assert.match(text, /Ask the three who walk the roads/);
    assert.match(text, /1 of 3/);
    assert.equal(/starlight|ice pond/i.test(text), false, 'the journal never names the place');
    assert.equal(typeof window.GiftQuest.stage, 'string');
});
