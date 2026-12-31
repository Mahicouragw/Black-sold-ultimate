/**
 * Black Sword Ultimate v8.24.0 — prayer and the temple's revival.
 *
 *   · Arko heroes come back at the Grand Temple the moment they fall: full
 *     health, full magic, and one carried item is lost. Nothing else is asked.
 *   · In battle, a hero at 30 percent health or below may pray. Once a day,
 *     the heavens answer one of three ways, chosen at random: four angels join
 *     the fight, health is restored in full, or magic is restored in full.
 *     Otherwise the answer is simply silence. Above 30 percent, prayer does nothing.
 *   · In the Grand Temple there is one button, Pray. It is answered once a day,
 *     in plain words, with no game rules spoken aloud.
 *
 * Everything the player hears goes through Narration (English, Telugu, Hindi).
 * Loaded after the files it refines, so it has the last word.
 */
(function () {
    'use strict';
    const N = window.Narration;
    const G = window.Game;
    if (!N || !G) return;

    const DAY = 24 * 60 * 60 * 1000;
    const LOW = 0.30;
    const TURNS = 5;

    N.add({
        'revive.back': [
            'Auralis brings you back to the Grand Temple. You are whole again: full health and full magic.',
            'ఆరాలిస్ మిమ్మల్ని గ్రాండ్ టెంపుల్‌కు తిరిగి తీసుకువస్తాడు. మీరు మళ్లీ పూర్తిగా ఉన్నారు: పూర్తి ఆరోగ్యం, పూర్తి మంత్రశక్తి.',
            'ऑरालिस आपको ग्रैंड टेंपल में वापस लाते हैं। आप फिर से पूरे हैं: पूरा स्वास्थ्य और पूरी जादुई शक्ति।'
        ],
        'revive.lost': [
            'Missing from your bag: {item}.',
            'మీ సంచిలో లేనిది: {item}.',
            'आपके थैले से गायब: {item}।'
        ],
        'revive.lostNothing': [
            'Nothing was missing from your bag.',
            'మీ సంచిలో ఏదీ తప్పిపోలేదు.',
            'आपके थैले से कुछ गायब नहीं हुआ।'
        ],
        'pray.notYet': [
            'You are not yet worn down enough to call on the heavens. Keep fighting.',
            'మీరు ఇంకా ఆకాశాన్ని పిలిచేంతగా అలసిపోలేదు. పోరాటం కొనసాగించండి.',
            'अभी आप स्वर्ग को पुकारने जितने थके नहीं हैं। लड़ते रहिए।'
        ],
        'pray.usedToday': [
            'You have already prayed today. The heavens will hear you again tomorrow.',
            'ఈ రోజు మీరు ఇప్పటికే ప్రార్థించారు. రేపు మళ్లీ వినబడుతుంది.',
            'आज आप पहले ही प्रार्थना कर चुके हैं। कल फिर सुनी जाएगी।'
        ],
        'pray.battleSilence': [
            'You pray with what strength you have left. No answer comes. The battle goes on.',
            'మిగిలిన బలంతో ప్రార్థించారు. సమాధానం రాలేదు. యుద్ధం కొనసాగుతుంది.',
            'जो ताकत बची थी, उससे प्रार्थना की। कोई जवाब नहीं आया। लड़ाई जारी है।'
        ],
        'pray.battleHeal': [
            'You pray through the pain. Warmth spreads through your body and your wounds close. You are whole again.',
            'నొప్పిని భరిస్తూ ప్రార్థించారు. వెచ్చదనం శరీరమంతా వ్యాపించింది, గాయాలు మూసుకున్నాయి. మీరు మళ్లీ పూర్తిగా ఉన్నారు.',
            'दर्द सहते हुए प्रार्थना की। गर्माहट पूरे शरीर में फैली, घाव भर गए। आप फिर पूरे हो गए।'
        ],
        'pray.battleMana': [
            'You pray, and your mind grows still. Your magic returns to you in full.',
            'ప్రార్థిస్తూ మనసు శాంతించింది. మీ మంత్రశక్తి పూర్తిగా తిరిగి వచ్చింది.',
            'प्रार्थना करते हुए मन शांत हुआ। आपकी जादुई शक्ति पूरी लौट आई।'
        ],
        'pray.battleAngels': [
            'Four angels descend from the heavens: {names}. They will fight beside you for {turns} rounds.',
            'నలుగురు దేవదూతలు ఆకాశం నుండి దిగివచ్చారు: {names}. వారు {turns} రౌండ్ల పాటు మీ పక్కన పోరాడతారు.',
            'चार देवदूत स्वर्ग से उतरे: {names}। वे {turns} दौर तक आपके साथ लड़ेंगे।'
        ],
        'pray.temple': [
            'You kneel at the altar and speak what is on your heart. The room is quiet for a long while. Then a draft moves through the hall, and you rise.',
            'మీరు బలిపీఠం ముందు మోకరిల్లి మనసులో ఉన్నది చెప్పారు. గది చాలాసేపు నిశ్శబ్దంగా ఉంది. తర్వాత హాల్‌లో చల్లటి గాలి కదిలింది, మీరు లేచారు.',
            'आप वेदी के सामने घुटनों के बल बैठकर मन की बात कहते हैं। कमरा देर तक शांत रहता है। फिर हॉल में हवा का झोंका आता है, और आप उठ खड़े होते हैं।'
        ],
        'pray.templeUsed': [
            'The altar is quiet today. You have already knelt here. Come back tomorrow.',
            'ఈ రోజు బలిపీఠం నిశ్శబ్దంగా ఉంది. మీరు ఇప్పటికే ఇక్కడ ప్రార్థించారు. రేపు రండి.',
            'आज वेदी शांत है। आप यहाँ पहले ही घुटने टेक चुके हैं। कल आइए।'
        ],
        'btn.pray': ['Pray', 'ప్రార్థించు', 'प्रार्थना करें']
    });

    const say = (game, text, type = 'system', options = {}) =>
        game.emitGameEvent ? game.emitGameEvent(text, type, options) : game.addNarrative(text, type);
    const sfx = name => { try { window.MusicSystem?.playSFX?.(name); } catch { /* sound is optional */ } };
    const sacred = game => game.state.sacred || (game.state.sacred = {});
    const refresh = game => { game.updateHUD?.(); game.updateEnemyHUD?.(); game.updateContextActions?.(); };
    const inTemple = game => game.state.location === 'grand_temple' || /temple$/.test(String(game.state.location || ''));

    /** One carried item is lost. Quest items, artifacts, legendary items and what is worn are never taken. */
    function loseOneItem(game) {
        const p = game.state.player;
        const worn = new Set([p.weapon, p.armor, p.helmet, p.gloves, p.boots, p.accessory].filter(Boolean));
        const eligible = (game.state.inventory || []).filter(i => i.quantity > 0 && !['quest', 'artifact'].includes(i.type) && !i.legendary && !worn.has(i.name));
        if (!eligible.length) return null;
        const item = eligible[Math.floor(Math.random() * eligible.length)];
        item.quantity -= 1;
        game.state.inventory = game.state.inventory.filter(i => i.quantity > 0);
        return item.name;
    }

    /** The hero is brought back in the temple: full health, full magic, one item lost. */
    G.restoreAtTemple = function () {
        const p = this.state.player;
        p.hp = p.maxHp; p.mp = p.maxMp;
        p.dead = false; p.permadead = false; p.pendingTempleRevival = false;
        this.state.location = 'grand_temple';
        const lost = loseOneItem(this);
        say(this, N.t('revive.back'), 'green-light', { critical: true });
        say(this, lost ? N.t('revive.lost', { item: lost }) : N.t('revive.lostNothing'), 'item');
        sfx('heal');
        refresh(this);
        this.save?.();
        return lost;
    };

    /** The older divine revival is the same rule: one item, full health and magic. */
    G.divineRevive = function () {
        if (!this.state.player?.pendingTempleRevival) return;
        this.restoreAtTemple();
    };

    /** The one temple prayer: once a day, answered in plain words, no rules spoken. */
    function templePray(game) {
        const s = sacred(game), now = Date.now();
        if (s.lastTemplePrayerAt && now - s.lastTemplePrayerAt < DAY) { say(game, N.t('pray.templeUsed')); return false; }
        s.lastTemplePrayerAt = now;
        say(game, N.t('pray.temple'), 'magic');
        game.save?.();
        return true;
    }

    /** Battle: at 30 percent or lower, once a day, one of three answers or silence. */
    function battlePray(game) {
        const p = game.state.player, s = sacred(game), now = Date.now();
        if (p.hp / p.maxHp > LOW) { say(game, N.t('pray.notYet')); return false; }
        if (s.lastBattlePrayerAt && now - s.lastBattlePrayerAt < DAY) { say(game, N.t('pray.usedToday')); return false; }
        s.lastBattlePrayerAt = now;
        const angelsHere = Number(s.angels?.turns) > 0;
        const roll = Math.random();
        if (roll < 0.25 && !angelsHere) {
            s.angels = { turns: TURNS, since: now };
            s.angelsBattle = true;
            const names = window.PrayerAngels?.ANGELS?.map(a => N.t('angel.' + a.id)) || [];
            say(game, N.t('pray.battleAngels', { names: N.list ? N.list(names) : names.join(', '), turns: TURNS }), 'green-light', { critical: true });
        } else if (roll < 0.5) {
            p.hp = p.maxHp;
            say(game, N.t('pray.battleHeal'), 'green-light', { critical: true });
            sfx('heal');
        } else if (roll < 0.75) {
            p.mp = p.maxMp;
            say(game, N.t('pray.battleMana'), 'green-light', { critical: true });
            sfx('heal');
        } else {
            say(game, N.t('pray.battleSilence'));
        }
        refresh(game);
        game.save?.();
        if (game.state.inCombat && game.state.enemy && game.state.enemy.hp > 0) game.enemyAttack?.();
        return true;
    }

    const oldPray = G.pray.bind(G);
    G.pray = async function (choice = '') {
        const p = this.state.player;
        if (!p) return oldPray(choice);
        if (p.pendingTempleRevival) return oldPray(choice);
        if (this.state.inCombat && this.state.enemy && p.hp > 0) return battlePray(this);
        if (inTemple(this)) return templePray(this);
        return oldPray(choice);
    };

    // The temple's other offers (blessing choices, daily blessing, temple heal) are gone:
    // the only temple action is Pray.
    G.showPrayerChoices = function () { return templePray(this); };
    G.claimDailyTempleBlessing = function () { return templePray(this); };
    G.claimPermanentTempleBlessing = function () { return templePray(this); };
    G.templeHeal = function () { return templePray(this); };

    const oldContext = G.updateContextActions.bind(G);
    G.updateContextActions = function () {
        if (!inTemple(this)) return oldContext();
        const box = document.getElementById('context-actions');
        if (!box) return undefined;
        box.innerHTML = `<button type="button" onclick="Game.pray()">${N.t('btn.pray')}</button>`;
        return undefined;
    };

    window.PrayerRules = { LOW, TURNS, DAY };
})();
