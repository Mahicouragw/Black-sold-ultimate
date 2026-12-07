/* 7.98.0 — a companion does not stop fighting when the first monster falls.
 *
 * The owner's report: "when one [monster] is defeated the companion should also
 * try to attack, spell, try to hit other monsters which exist". What actually
 * happened: `companionTurn()` walked the party in order and, the moment the
 * active monster's health reached zero, `break` — the other companion's swing
 * was never taken, and the monsters still queued behind the corpse were never
 * touched by anybody but the hero.
 *
 * So the turn keeps going. A companion whose target has just fallen turns on the
 * next one standing — the wounded one behind it, the one queued to step in — and
 * hits it with whatever it has: a spell if it knows an attacking one and the
 * mana for it, a weapon otherwise. When the monster steps into the fight it is
 * already wounded, and the game says so, because the game already knows how to
 * say that ("… enters battle already wounded.").
 *
 * Nothing new is invented here: the damage comes from `Companions.damageOf()`,
 * the spells from the companion's own spell list, and the target is an entry in
 * the encounter the hero is already fighting (`state.encounterTargets`, which the
 * group-combat code reads when it promotes the next monster).
 */
(() => {
    'use strict';

    const Game = () => window.Game;
    const clean = value => String(value == null ? '' : value).trim();

    const ATTACK_SPELLS = new Set([
        'power strike', 'multi strike', 'multiple strike', 'battle cry', 'fireball', 'ice storm',
        'lightning bolt', 'shock', 'spark', 'hunter’s shot', "hunter's shot", 'backstab', 'moonfire'
    ]);

    const Foes = {
        /** The monsters this fight still holds, in the order the game will meet them. */
        targets(state) {
            if (!state) return [];
            const list = Array.isArray(state.encounterTargets) ? state.encounterTargets : [];
            return list.filter(target => target && !target.defeated && (target.hp ?? target.maxHp ?? 1) > 0);
        },

        /** The monster in front of the hero, if it is still standing. */
        active(state) {
            const enemy = state?.enemy;
            return enemy && enemy.hp > 0 ? enemy : null;
        },

        /** The next monster that will step into the hero's place. */
        incoming(state) {
            const list = Array.isArray(state?.encounterTargets) ? state.encounterTargets : [];
            const queued = list.find(target => target && !target.active && !target.defeated && (target.hp ?? 1) > 0);
            if (queued) return queued;
            const name = clean((state?.sacred?.enemyQueue || [])[0]);
            if (!name) return null;
            // A queued monster the group code has not modelled yet: give it an
            // entry so the promotion finds it wounded when it arrives.
            const data = window.WorldData?.enemies?.[name] || {};
            const scale = 1 + Math.max(0, (Number(state?.player?.level) || 1) - 1) * 0.15;
            const maxHp = Math.max(1, Math.floor((Number(data.hp) || 12) * scale));
            const entry = { name, hp: maxHp, maxHp, active: false, defeated: false, damage: 0 };
            state.encounterTargets = [...(Array.isArray(state.encounterTargets) ? state.encounterTargets : []), entry];
            return entry;
        },

        /** Is this fight over as far as the party can tell? */
        none(state) {
            return !Foes.active(state) && !Foes.incoming(state) && !Foes.targets(state).length;
        },

        /** Take health off a monster that is not the one in the hero's face. */
        strike(state, target, damage) {
            const amount = Math.max(1, Math.round(Number(damage) || 1));
            target.hp = Math.max(0, (Number(target.hp) || 0) - amount);
            target.damage = (Number(target.damage) || 0) + amount;
            if (target.hp <= 0) {
                target.defeated = true;
                const queue = state.sacred?.enemyQueue;
                if (Array.isArray(queue) && queue.length) {
                    const index = queue.findIndex(name => name === target.name);
                    if (index >= 0) queue.splice(index, 1);
                }
            }
            return amount;
        }
    };

    const Turn = {
        /** Which spell, if any, a companion would reach for. */
        spellFor(companion) {
            const spells = Array.isArray(companion?.spells) ? companion.spells : [];
            const spell = spells.find(name => ATTACK_SPELLS.has(String(name).toLowerCase()));
            if (!spell) return null;
            const base = window.Companions;
            const chance = base?.spellChance?.(companion, spell) ?? 0.5;
            if ((companion.mp || 0) < 5) return null;
            return { spell, chance };
        },

        /** One companion's blow at a monster that has not reached the hero yet. */
        secondWind(game, companion, target) {
            const base = window.Companions;
            const say = (line, type = 'combat') => { try { game.addNarrative(line, type); } catch { /* no log */ } };
            const pick = this.spellFor(companion);
            let damage;
            let line;
            if (pick && Math.random() < pick.chance) {
                companion.mp = Math.max(0, (companion.mp || 0) - 5);
                damage = base?.damageOf?.(companion, { spell: true }) ?? 6;
                line = `${companion.name} casts ${pick.spell} at the ${target.name} as it comes in for {damage} damage.`;
                window.MusicSystem?.playSFX?.('magic');
            } else {
                damage = base?.damageOf?.(companion) ?? Math.max(1, Number(companion.attack) || 3);
                line = `${companion.name} turns on the ${target.name} as it comes in and hits it for {damage} damage.`;
                window.MusicSystem?.playSFX?.('attack');
            }
            const applied = Foes.strike(game.state, target, damage);
            say(line.replace('{damage}', String(applied)));
            if (target.hp <= 0) say(`The ${target.name} falls before it reaches you.`, 'treasure');
            game.updateEnemyHUD?.();
            game.updateEnemyGroupHUD?.();
            return applied;
        },

        /** The whole party's turn, with nobody left standing idle. */
        async run(game) {
            const base = window.Companions;
            if (!base) return false;
            const party = (typeof game.presentCompanions === 'function' ? game.presentCompanions() : base.companions(game))
                .filter(companion => companion && companion.hp > 0);
            if (!party.length) return false;
            const state = game.state;

            let acted = 0;
            for (const companion of party) {
                if (Foes.active(state)) {
                    base.act(game, companion);
                    acted += 1;
                } else {
                    const next = Foes.incoming(state);
                    if (!next) break;
                    this.secondWind(game, companion, next);
                    acted += 1;
                }
                game.updateHUD?.();
            }
            if (state.enemy && state.enemy.hp <= 0) await game.enemyDefeated();
            return acted > 0;
        },

        install() {
            const game = Game();
            if (!game || game.companionFoesInstalled) return Foes;
            game.companionFoesInstalled = true;
            game.companionTurn = function () {
                return this.combatSequence(async () => {
                    window.StarlightFair?.elf(this);
                    await Turn.run(this);
                });
            };
            return Foes;
        }
    };

    window.CompanionFoes = { Foes, Turn, install: () => Turn.install() };

    const begin = () => Turn.install();
    if (window.Game) begin();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    let tries = 0;
    const retry = () => {
        if (window.Game && !window.Game.companionFoesInstalled) Turn.install();
        if (window.Game?.companionFoesInstalled) return;
        if (++tries > 60) return;
        setTimeout(retry, 250);
    };
    setTimeout(retry, 250);
})();
