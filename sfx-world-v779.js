/**
 * 7.79.0 — the moments that had no sound.
 *
 * The game owns a deep shelf of recordings, but several ordinary actions were
 * silent: going up and down stairs, opening a chest, a door that will not open
 * because the key is missing, putting a piece of armour on or taking it off, the
 * moment a quest closes, and a night's rest at the inn. Walking, doors that do
 * open, picking things up, eating and drinking already had their own recordings
 * and are left exactly as they were.
 *
 * Every cue below is a row in the Sound Studio under **World actions**, on a
 * borrowed recording until the owner publishes a better one.
 */
(() => {
    'use strict';

    const w = window, G = w.Game;
    const system = w.MusicSystem;
    if (!G || !system) return;

    const play = cue => { try { return system.playSFX(cue); } catch { return false; } };
    const mark = (fn, name) => { try { fn.__worldCue = name; } catch { /* frozen */ } return fn; };
    const wrap = (name, make) => {
        const current = G[name];
        if (typeof current !== 'function' || current.__worldCue) return;
        G[name] = mark(make(current), name);
    };
    const place = (game) => w.WorldData?.locations?.[game?.state?.location] || null;

    function install() {
        /* ── stairs ─────────────────────────────────────────────────────────── */
        // A step sounds when the hero arrives, not when the key is pressed, and
        // movement finishes on the game's own timer. The arrival is the reliable
        // moment: `_lastMoveResult` is written just before `enterLocation`, so the
        // direction of the step that actually happened is read from it.
        if (typeof G.enterLocation === 'function' && !G.enterLocation.__stairCue) {
            const originalEnter = G.enterLocation;
            const enterForStairs = function enterLocation(locId, ...rest) {
                const result = originalEnter.call(this, locId, ...rest);
                try {
                    const last = this._lastMoveResult;
                    if (last?.moved && last.to === locId && last.from !== locId) {
                        const direction = String(last.direction || '').toLowerCase();
                        if (direction === 'up') play('stairs-up');
                        else if (direction === 'down') play('stairs-down');
                    }
                } catch { /* a step is never worth an error */ }
                return result;
            };
            enterForStairs.__stairCue = true;
            G.enterLocation = enterForStairs;
        }

        /* ── chests ─────────────────────────────────────────────────────────── */
        const chests = w.WorldChests;
        if (chests && typeof chests.openChest === 'function' && !chests.openChest.__worldCue) {
            const original = chests.openChest;
            chests.openChest = mark(function openChest(location, options = {}) {
                const before = (() => {
                    try {
                        const found = chests.chestAt?.(location);
                        return found ? { opened: Boolean(found.stored?.opened), def: found.def } : null;
                    } catch { return null; }
                })();
                const result = original.call(this, location, options);
                if (options?.silent) return result;
                const after = (() => {
                    try {
                        const found = chests.chestAt?.(location);
                        return found ? Boolean(found.stored?.opened) : false;
                    } catch { return false; }
                })();
                if (before && !before.opened && after) play('chest-open');
                else if (before && !before.opened && !after && before.def?.locked) play('chest-locked');
                return result;
            }, 'openChest');
        }

        /* ── a door that stays shut ─────────────────────────────────────────── */
        wrap('openPhysicalDoor', old => function (...args) {
            const loc = place(this);
            const before = Boolean(loc?.exits?.up);
            const result = old.apply(this, args);
            const now = Boolean(place(this)?.exits?.up);
            if (!before && !now && (loc?.houseExterior || loc?.privateOwnerDoor)) play('door-locked');
            return result;
        });

        /* ── equipment ──────────────────────────────────────────────────────── */
        const worn = game => {
            const p = game?.state?.player;
            if (!p) return '';
            return ['weapon', 'armor', 'accessory', 'shield', 'helmet', 'trinket', 'cloak', 'ring', 'boots', 'back']
                .map(slot => p[slot] || '')
                .join('|');
        };
        wrap('equipItem', old => function (...args) {
            const before = worn(this);
            const result = old.apply(this, args);
            if (worn(this) !== before) play('equip-item');
            return result;
        });
        wrap('unequipItem', old => function (...args) {
            const before = worn(this);
            const result = old.apply(this, args);
            if (worn(this) !== before) play('unequip-item');
            return result;
        });

        /* ── a night at the inn ─────────────────────────────────────────────── */
        wrap('restAtTavern', old => function (...args) {
            const p = this.state?.player;
            const before = p ? `${p.gold}|${p.hp}|${p.mp}` : '';
            const result = old.apply(this, args);
            const after = p ? `${p.gold}|${p.hp}|${p.mp}` : '';
            if (after && after !== before && p && p.hp === p.maxHp) play('inn-rest');
            return result;
        });
    }

    install();
    if (typeof document !== 'undefined') {
        document.addEventListener('DOMContentLoaded', install, { once: true });
        // Several of these methods are rebuilt by other files from their own
        // timers; knocking again for a few seconds keeps the wrappers on top.
        let tries = 0;
        const ticker = setInterval(() => { install(); if (++tries > 80) clearInterval(ticker); }, 120);
    }

    w.WorldSounds = { install, cues: ['stairs-up', 'stairs-down', 'chest-open', 'chest-locked', 'door-locked', 'equip-item', 'unequip-item', 'quest-complete', 'inn-rest'] };
})();
