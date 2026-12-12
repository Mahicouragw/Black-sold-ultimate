/* 8.09.0 — three names to choose from, made when the screen opens.
 *
 * The owner's rule for a new adventure: "పేర్లు ఆటోమేటిక్గా జనరేట్ అవ్వాలి, హీరో
 * ఎంచుకోవాలి" — the names come by themselves and the player picks one, instead of
 * pressing a button to be given a single name he did not ask for.
 *
 * The chips are filled from `Game.suggestHeroNames()` — the same names the old
 * button made, so there is one list in the game, not two. Picking a chip writes
 * the name into the field and lets the game do its own check, exactly as if the
 * player had typed it.
 */
(() => {
    'use strict';

    const COUNT = 3;

    const TEXT = {
        label: ['Choose a name:', 'ఒక పేరు ఎంచుకో:', 'एक नाम चुनो:'],
        roll: ['New names', 'కొత్త పేర్లు', 'नए नाम']
    };

    const clean = value => String(value == null ? '' : value).trim();
    const lang = () => {
        let value = '';
        try { value = clean(window.Narration?.lang?.()); } catch { /* no narrator */ }
        if (!value) { try { value = clean(localStorage.getItem('black_sword_game_language')); } catch { /* private mode */ } }
        value = value.slice(0, 2).toLowerCase();
        return ['te', 'hi'].includes(value) ? value : 'en';
    };
    const at = row => row[{ en: 0, te: 1, hi: 2 }[lang()] ?? 0];

    const Chips = {
        /** The row of chips, once, under the name field. */
        row() {
            const field = document.getElementById('char-name');
            if (!field) return null;
            let row = document.getElementById('name-choices');
            if (row) return row;
            row = document.createElement('div');
            row.id = 'name-choices';
            row.className = 'name-choices';
            field.insertAdjacentElement('afterend', row);
            return row;
        },

        /** Fill the row: a label, three names, and a way to ask for three more. */
        paint() {
            const row = this.row();
            if (!row) return null;
            const game = window.Game;
            row.innerHTML = '';
            const label = document.createElement('span');
            label.className = 'name-choices-label';
            label.textContent = at(TEXT.label);
            row.append(label);
            let names = [];
            try { names = game?.suggestHeroNames?.(COUNT) || []; } catch (error) { names = []; }
            for (const name of names) {
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.className = 'name-chip';
                chip.textContent = name;
                chip.addEventListener('click', () => this.pick(name));
                row.append(chip);
            }
            const again = document.createElement('button');
            again.type = 'button';
            again.id = 'name-choices-again';
            again.className = 'name-chip name-chip-more';
            again.textContent = at(TEXT.roll);
            again.addEventListener('click', () => this.paint());
            row.append(again);
            return row;
        },

        /** A name the player chose, written into the one real field. */
        pick(name) {
            const field = document.getElementById('char-name');
            if (!field || !clean(name)) return false;
            field.value = name;
            field.dispatchEvent(new Event('input', { bubbles: true }));
            try {
                window.OnlineSystem?.scheduleHeroNameCheck?.(name, window.Game?.state?.pendingHeroId);
            } catch { /* a guest without a server */ }
            try { window.Game?.updateCharButton?.(); } catch { /* nothing to update */ }
            return true;
        },

        /** Show the chips when the character screen is the screen. */
        refresh() {
            const screen = document.getElementById('char-screen');
            const showing = screen && (screen.classList.contains('active') || screen.classList.contains('screen'));
            if (!showing) return null;
            return this.paint();
        }
    };

    function hook() {
        const game = window.Game;
        if (!game || game.__nameChoicesHooked) return;
        const inner = game.showScreen?.bind(game);
        if (typeof inner === 'function') {
            game.showScreen = function (id, ...rest) {
                const result = inner.call(this, id, ...rest);
                if (id === 'char-screen') setTimeout(() => Chips.refresh(), 0);
                return result;
            };
        }
        const start = game.startNewHero?.bind(game);
        if (typeof start === 'function') {
            game.startNewHero = function (...args) {
                const result = start.apply(this, args);
                setTimeout(() => Chips.refresh(), 0);
                return result;
            };
        }
        game.__nameChoicesHooked = true;
    }

    window.NameChoices = { Chips, TEXT, COUNT, hook, refresh: () => Chips.refresh(), pick: name => Chips.pick(name) };
    hook();
    document.addEventListener('DOMContentLoaded', hook);
})();
