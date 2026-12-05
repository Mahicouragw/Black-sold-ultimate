// ============================================================
// Black Sword Ultimate v20 — Achievements & Badges 🏆
// ============================================================
// Blind-first milestone system. Every unlock is announced aloud
// via the narrative log and pays gold. Progress persists
// with the hero. Type "achievements" (or "badges") anytime.
// ============================================================
(function () {
    const apply = () => {
        if (!window.Game || !window.WorldData || !Game.enemyDefeated) return false;

        // A hero's badges are restored with the hero. Until that has happened the
        // state is empty, so every badge looks newly earned — which is why an old
        // hero used to hear a list of achievements read out on every start, and was
        // paid for them again. Nothing unlocks before the ledger is back.
        let restored = false;

        const ensureState = () => {
            if (!Array.isArray(Game.state.achievements)) Game.state.achievements = [];
            if (!Game.state.achievementStats || typeof Game.state.achievementStats !== 'object') Game.state.achievementStats = { arenaWinsTotal: 0 };
        };
        ensureState();

        const clearedAreas = (s) => {
            const book = s.slainEnemies || {};
            return Object.keys(book).filter(loc =>
                typeof Game.areaClearedInfo === 'function' ? Game.areaClearedInfo(loc) : false
            ).length;
        };

        const ACHIEVEMENTS = [
            { id: 'first-blood',  name: 'First Blood',     desc: 'Defeat your first monster.',                       when: s => (s.kills || 0) >= 1, gold: 80 },
            { id: 'hunter',       name: 'Hunter',          desc: 'Defeat 25 monsters.',                              when: s => (s.kills || 0) >= 25, gold: 450, ruby: 1 },
            { id: 'slayer',       name: 'Slayer',          desc: 'Defeat 100 monsters.',                             when: s => (s.kills || 0) >= 100, gold: 1400, ruby: 2, goldRuby: 1 },
            { id: 'peace-1',      name: 'Peacebringer',    desc: 'Fully clear 1 area of monsters.',                  when: s => clearedAreas(s) >= 1, gold: 300 },
            { id: 'peace-5',      name: 'Area Guardian',   desc: 'Fully clear 5 areas.',                             when: s => clearedAreas(s) >= 5, gold: 900, ruby: 1 },
            { id: 'peace-10',     name: 'World Cleanser',  desc: 'Fully clear 10 areas.',                            when: s => clearedAreas(s) >= 10, gold: 2200, ruby: 2, diamond: 1 },
            { id: 'level-5',      name: 'Rising Hero',     desc: 'Reach level 5.',                                   when: s => (s.player?.level || 1) >= 5, gold: 400 },
            { id: 'level-10',     name: 'Veteran Hero',    desc: 'Reach level 10.',                                  when: s => (s.player?.level || 1) >= 10, gold: 1000, ruby: 1 },
            { id: 'quest-3',      name: 'Quest Seeker',    desc: 'Complete 3 quests.',                               when: s => (s.completedQuests || []).length >= 3, gold: 500 },
            { id: 'quest-all',    name: 'Story Master',    desc: 'Complete every quest.',                            when: s => (s.completedQuests || []).length >= (WorldData.quests || []).length, gold: 2500, goldRuby: 1, diamond: 1 },
            { id: 'hoard',        name: 'Dragon Hoard',    desc: 'Hold 1000 gold coins at once.',                    when: s => (s.player?.gold || 0) >= 1000, gold: 250, ruby: 1 },
            { id: 'gem',          name: 'Gem Collector',   desc: 'Own at least one diamond.',                        when: s => (s.player?.diamonds || 0) >= 1, gold: 600 },
            { id: 'arena-1',      name: 'Arena Challenger',desc: 'Win 1 wave in the Arena of Echoes.',               when: s => (s.achievementStats?.arenaWinsTotal || 0) >= 1, gold: 200 },
            { id: 'arena-5',      name: 'Arena Legend',    desc: 'Win 5 waves in the Arena of Echoes.',              when: s => (s.achievementStats?.arenaWinsTotal || 0) >= 5, gold: 800, ruby: 1 },
            { id: 'explorer-20',  name: 'Pathfinder',      desc: 'Visit 20 different places.',                       when: s => (s.visited || []).length >= 20, gold: 350 },
        ];

        function unlock(a) {
            Game.state.achievements.push(a.id);
            const p = Game.state.player;
            const gold = a.gold || 200;
            if (p) {
                p.gold = (p.gold || 0) + gold;
                if (a.ruby) p.rubies = (p.rubies || 0) + a.ruby;
                if (a.goldRuby) p.goldRubies = (p.goldRubies || 0) + a.goldRuby;
                if (a.diamond) p.diamonds = (p.diamonds || 0) + a.diamond;
            }
            const extra = [a.ruby && `${a.ruby} ruby`, a.goldRuby && `${a.goldRuby} gold ruby`, a.diamond && `${a.diamond} diamond`].filter(Boolean).join(', ');
            Game.addNarrative(`Achievement unlocked: ${a.name} — ${a.desc}. Reward: ${gold} gold${extra ? '; ' + extra : ''}.`, 'treasure');
            MusicSystem.playSFX('levelup');
            Game.save();
        }

        function evaluate() {
            if (!restored) return;
            ensureState();
            const s = Game.state;
            if (!s.player) return;
            ACHIEVEMENTS.forEach(a => {
                if (s.achievements.includes(a.id)) return;
                try { if (a.when(s)) unlock(a); } catch (e) { /* condition not ready yet */ }
            });
        }

        // Snappy evaluation right after battles (kills, clears, hoard, quests,
        // gems, level-ups all flow through enemyDefeated or its aftermath).
        const oldDefeated = Game.enemyDefeated.bind(Game);
        Game.enemyDefeated = function () {
            ensureState();
            if (this.state.arena?.active && this.state.enemy?.name === 'arena foe') {
                this.state.achievementStats.arenaWinsTotal++;
            }
            // enemyDefeated is async (it settles rewards and promotes the next
            // monster). Returning its promise keeps callers correctly awaited;
            // dropping it broke the surviving-monster turn.
            const settled = Promise.resolve(oldDefeated());
            settled.finally(() => setTimeout(evaluate, 60));
            return settled;
        };

        // Movement covers explorer/progress checks.
        const oldEnter = Game.enterLocation.bind(Game);
        Game.enterLocation = function (id) { oldEnter(id); evaluate(); };

        // Periodic sweep as a safety net (gold from shops, quests, etc.).
        setInterval(evaluate, 15000);

        // `achievements` command — spoken-friendly list.
        Game.showAchievements = function () {
            ensureState();
            const s = this.state;
            const rows = ACHIEVEMENTS.map(a => {
                const got = s.achievements.includes(a.id);
                return `${got ? '✅' : '🔒'} ${a.name} — ${a.desc}`;
            });
            this.addNarrative(`🏆 Achievements: ${s.achievements.length} of ${ACHIEVEMENTS.length} unlocked.\n${rows.join('\n')}`, 'treasure');
        };

        const oldCommand = Game.processCommand.bind(Game);
        Game.processCommand = function (cmd) {
            const c = (cmd || '').toLowerCase().trim();
            if (/^(achievements|achievement|badges|trophies|medals)$/.test(c)) { this.showAchievements(); return; }
            oldCommand(cmd);
        };

        // Persist with the hero save / restore on continue.
        const oldSave = Game.getSaveData.bind(Game);
        Game.getSaveData = function () {
            const d = oldSave();
            d.achievements = this.state.achievements || [];
            d.achievementStats = this.state.achievementStats || { arenaWinsTotal: 0 };
            return d;
        };
        const oldContinue = Game.continueGame.bind(Game);
        Game.continueGame = function () {
            const loaded = oldContinue();
            try {
                const saved = JSON.parse(localStorage.getItem(this.state.saveKey) || '{}');
                this.state.achievements = saved.achievements || [];
                this.state.achievementStats = saved.achievementStats || { arenaWinsTotal: 0 };
            } catch (e) { /* fresh ledger */ }
            // A hero that was restored can earn what it has not earned yet; a hero
            // that was not restored has nothing to judge.
            restored = Boolean(loaded && this.state.player);
            if (restored) evaluate();
            return loaded;
        };

        /** The badges written in this hero's own save, or null when the hero has
         *  never been saved (a brand new hero, whose ledger is honestly empty). */
        const savedLedger = game => {
            try {
                const raw = localStorage.getItem(game.state.saveKey);
                if (!raw) return null;
                const saved = JSON.parse(raw);
                return Array.isArray(saved?.achievements) ? saved.achievements : [];
            } catch { return []; }
        };

        // A brand new hero is saved for the first time when their adventure
        // begins. That is the moment their (empty) ledger becomes the one to
        // judge, so the first save of a hero that has no save yet opens the gate.
        const oldSaveHero = Game.save.bind(Game);
        Game.save = function () {
            const firstSave = !restored && Boolean(this.state.player && this.state.activeHeroId)
                && savedLedger(this) === null;
            const result = oldSaveHero();
            if (firstSave) { restored = true; evaluate(); }
            return result;
        };

        // The list itself is readable by the hub panel, so the badges live where a
        // player looks for them instead of scrolling past in the story log.
        Game.achievementList = () => ACHIEVEMENTS.map(a => ({ id: a.id, name: a.name, desc: a.desc, gold: a.gold || 200 }));
        Game.achievementsRestored = () => restored;
        console.log('v20 Achievements active —', ACHIEVEMENTS.length, 'badges');
        return true;
    };

    if (!apply()) {
        document.addEventListener('DOMContentLoaded', apply);
        GameBoot.whenReady(apply);
    }
})();
