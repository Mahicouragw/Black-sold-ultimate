/* 7.97.0 — the party, in one breath, and handing something over without typing.
 *
 * Two things of my own, both for the same player: the one who is listening, or
 * who has one thumb on a bus.
 *
 * **The party line.** In a fight there is a moment where the only question is
 * "how is everybody?" — and the answer is spread over three companions, a panel
 * and a health bar a screen reader cannot see. "party" answers it in one breath:
 * *"You 42 of 80, hurt. Anu 60 of 90. Ravi 12 of 90, badly hurt."* It says who
 * needs help first, it is one sentence, and it is the same sentence whether you
 * read it or hear it.
 *
 * **Giving by hand.** 7.96.0 let a companion be handed a weapon, but only by
 * typing `give Iron Sword to Anu` — which is fine for a player who types and no
 * use at all to a player who does not. Every companion in the panel now has a
 * **Give something** button that lists what is actually in the pack, and one tap
 * hands it over: a sword is worn, armour is put on, food and potions are kept for
 * when they are needed, anything else is carried.
 *
 * And a third, because it belongs with them: **you can heal a companion**. "heal
 * Anu" uses your own healing spell or the best thing in your pack on the
 * companion instead of yourself, with the same sound and the same number.
 */
(() => {
    'use strict';

    const clean = value => String(value == null ? '' : value).trim();
    const el = id => document.getElementById(id);
    const Game = () => window.Game;

    const HEALING_SPELLS = ['heal', 'healing spell', 'healing', 'mend'];

    const Kit = {
        /** One breath: who is standing, who is hurt, who is nearly gone. */
        partyLine(game = Game()) {
            const hero = game?.state?.player;
            const base = window.Companions;
            if (!hero || !base) return '';
            const list = base.companions(game);
            const read = (label, hp, maxHp) => {
                const value = Math.max(0, Math.round(Number(hp) || 0));
                const top = Math.max(1, Math.round(Number(maxHp) || 1));
                const share = value / top;
                const note = value <= 0 ? 'down' : share <= 0.25 ? 'nearly gone' : share <= 0.5 ? 'badly hurt' : share <= 0.8 ? 'hurt' : '';
                return `${label} ${value} of ${top}${note ? `, ${note}` : ''}`;
            };
            const parts = [read('You', hero.hp, hero.maxHp)];
            for (const companion of list) parts.push(read(companion.name, companion.hp, companion.maxHp));
            if (!list.length) return `${parts[0]}. You are alone.`;
            const worst = list.filter(companion => companion.hp <= companion.maxHp * 0.25 && companion.hp > 0).map(companion => companion.name);
            const down = list.filter(companion => companion.hp <= 0).map(companion => companion.name);
            const tail = down.length ? ` ${down.join(' and ')} ${down.length === 1 ? 'is' : 'are'} down.`
                : worst.length ? ` ${worst.join(' and ')} need${worst.length === 1 ? 's' : ''} help first.`
                    : ' Everyone is on their feet.';
            return `${parts.join(', ')}.${tail}`;
        },

        say(game, line, type = 'system') {
            try { game?.addNarrative?.(line, type); } catch { /* no log yet */ }
            return line;
        },

        /** "party" — one sentence, out loud, in a fight or out of one. */
        report(game = Game()) {
            const line = this.partyLine(game);
            if (!line) return '';
            return this.say(game, line);
        },

        /** Use the hero's own mending on a companion who needs it. */
        healCompanion(word, game = Game()) {
            const base = window.Companions;
            if (!base) return false;
            const list = base.companions(game);
            const ask = clean(word).toLowerCase();
            const target = list.find(companion => ask && companion.name.toLowerCase().includes(ask))
                || list.find(companion => ask && companion.name.toLowerCase().split(/\s+/).some(part => part.length > 2 && ask.includes(part)))
                || list.slice().sort((a, b) => (a.hp / a.maxHp) - (b.hp / b.maxHp))[0];
            if (!target) {
                this.say(game, 'There is no companion to mend.');
                return true;
            }
            base.ensure(target);
            if (target.hp >= target.maxHp) {
                this.say(game, `${target.name} is not hurt.`);
                return true;
            }
            const missing = target.maxHp - target.hp;
            const hero = game.state.player;
            const spell = (hero?.spells || []).find(name => HEALING_SPELLS.includes(String(name).toLowerCase()));
            const inventory = game.state.inventory || [];
            const potion = inventory.find(entry => entry.quantity > 0 && /potion|elixir|tonic|draught/i.test(`${entry.name} ${entry.type || ''}`));

            if (spell && Number(hero.mp) >= 6) {
                const cost = 6;
                const amount = Math.min(missing, Math.round(10 + Number(hero.int || 10) + Math.random() * 8));
                hero.mp = Math.max(0, Number(hero.mp) - cost);
                target.hp = Math.min(target.maxHp, target.hp + amount);
                window.MusicSystem?.playSFX?.('heal');
                game.updateHUD?.();
                game.save?.();
                this.say(game, `You cast ${spell} on ${target.name} and restore ${amount} health. ${target.hp} of ${target.maxHp} now.`, 'magic');
                return true;
            }
            if (potion) {
                potion.quantity -= 1;
                if (potion.quantity <= 0) game.state.inventory = inventory.filter(entry => entry.quantity > 0);
                const amount = Math.min(missing, Math.max(8, Math.round(Number(potion.heal) || 18)));
                target.hp = Math.min(target.maxHp, target.hp + amount);
                window.MusicSystem?.playSFX?.('heal');
                game.updateHUD?.();
                game.save?.();
                this.say(game, `You give ${potion.name} to ${target.name}. It restores ${amount} health: ${target.hp} of ${target.maxHp} now.`, 'magic');
                return true;
            }
            this.say(game, `You have nothing to mend ${target.name} with — no healing spell you can cast and no potion in the pack.`);
            return true;
        },

        /** Everything in the pack that could be handed over, once each. */
        carried(game = Game()) {
            const seen = new Map();
            for (const entry of game?.state?.inventory || []) {
                if (!entry || !clean(entry.name) || Number(entry.quantity) <= 0) continue;
                if (seen.has(entry.name)) continue;
                seen.set(entry.name, entry);
            }
            return [...seen.values()];
        },

        /** Build the "Give something" chooser for one companion, in the panel. */
        giveList(companion, game = Game()) {
            const box = el('companion-give');
            if (!box) return [];
            box.innerHTML = '';
            const items = this.carried(game);
            if (!items.length) {
                const empty = document.createElement('p');
                empty.className = 'settings-note';
                empty.textContent = 'Your pack is empty. Nothing to hand over just now.';
                box.appendChild(empty);
                box.hidden = false;
                return [];
            }
            const title = document.createElement('p');
            title.className = 'settings-note';
            title.textContent = `Give something from the pack to ${companion.name}:`;
            box.appendChild(title);
            for (const item of items) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'menu-btn';
                button.textContent = `${item.name}${Number(item.quantity) > 1 ? ` (${item.quantity})` : ''}`;
                button.addEventListener('click', () => {
                    const base = window.Companions;
                    base?.give?.(game, companion, item.name);
                    box.hidden = true;
                });
                box.appendChild(button);
            }
            const cancel = document.createElement('button');
            cancel.type = 'button';
            cancel.className = 'menu-btn close-btn';
            cancel.textContent = 'Not now';
            cancel.addEventListener('click', () => { box.hidden = true; });
            box.appendChild(cancel);
            box.hidden = false;
            try { box.querySelector('button')?.focus?.(); } catch { /* no focus to move */ }
            return items;
        },

        /** Add a button to every companion row, once. */
        decorate(game = Game()) {
            const box = el('companion-list');
            const base = window.Companions;
            if (!box || !base) return;
            const rows = [...box.querySelectorAll('.companion-row')];
            const list = base.companions(game);
            rows.forEach((row, index) => {
                if (row.dataset.actions) return;
                row.dataset.actions = '1';
                const companion = list[index];
                if (!companion) return;
                const bar = document.createElement('div');
                bar.className = 'companion-actions';
                const give = document.createElement('button');
                give.type = 'button';
                give.className = 'small-action-btn';
                give.textContent = '🎁 Give something';
                give.addEventListener('click', () => this.giveList(companion, game));
                const heal = document.createElement('button');
                heal.type = 'button';
                heal.className = 'small-action-btn';
                heal.textContent = '🩹 Mend them';
                heal.addEventListener('click', () => this.healCompanion(companion.name, game));
                bar.appendChild(give);
                bar.appendChild(heal);
                row.appendChild(bar);
            });
        },

        install() {
            const game = Game();
            if (!game || game.companionKitInstalled) return this;
            game.companionKitInstalled = true;

            const oldOpen = window.Companions?.open?.bind(window.Companions);
            if (oldOpen) {
                window.Companions.open = function (...args) {
                    const answer = oldOpen(...args);
                    Kit.decorate();
                    return answer;
                };
            }

            const oldCommand = game.processCommand.bind(game);
            game.processCommand = function (command) {
                const c = clean(command).toLowerCase();
                if (/^(party|party status|how is everyone|who is hurt|status of the party)$/.test(c)) {
                    Kit.report(this);
                    return undefined;
                }
                const mend = c.match(/^(?:heal|mend|patch up|bandage)\s+(.+)$/);
                if (mend) {
                    const name = mend[1].replace(/^(up\s+)?/, '');
                    if (!/^(me|myself|self|hero)$/.test(name)) { Kit.healCompanion(name, this); return undefined; }
                }
                return oldCommand(command);
            };
            return this;
        }
    };

    window.CompanionKit = Kit;

    function start() {
        Kit.install();
        setTimeout(() => {
            window.FeatureIntro?.offer?.({
                id: 'party-797',
                title: '🩺 The party, in one breath',
                body: 'Say "party" and hear how everyone is standing in one sentence — you, then each companion, and who needs help first. '
                    + 'It works in a fight and on the road, and it is the same sentence whether you read it or hear it.',
                action: 'Say it now',
                run: () => Kit.report()
            });
        }, 105000);
        setTimeout(() => {
            window.FeatureIntro?.offer?.({
                id: 'companion-kit-797',
                title: '🎁 Handing something over',
                body: 'Companions now have strength, dexterity, intelligence and wisdom of their own, and those grow when they do. '
                    + 'You can hand them anything — a sword, armour, food, a potion — with one tap from the companions panel, '
                    + 'and mend one of them yourself with "heal Anu".',
                action: 'Open the companions',
                run: () => window.Companions?.open?.()
            });
        }, 125000);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
