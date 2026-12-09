/* 8.05.0 — how a sighted player does things.
 *
 * The owner's question, in their words: the panels were full of named buttons,
 * but how does a person actually *act* — walk forward and back, turn left and
 * right, pull a lever, open a door, close it again? A list of fifty buttons is
 * not a game; it is a form that happens to be about a world.
 *
 * So the sighted field gets the three things a game has and this one did not:
 *
 *   1. **A body that faces somewhere.** The hero has a facing, north by default.
 *      Forward walks the way they face, Back retreats, Turn left and Turn right
 *      rotate them and say what lies that way. The compass pad is still there
 *      underneath, unchanged, for anyone who thinks in absolute directions.
 *   2. **One Interact.** It does the obvious thing where the hero stands — the
 *      door, the lever, the prayer, the shop, the fire — by pressing the place's
 *      own named action, and in battle it takes the first blow. The named
 *      buttons stay beside it, so nothing has to be guessed.
 *   3. **A drawer for the rest.** The long tail of place buttons folds into one
 *      "All actions" drawer, which still exists in the page: nothing is removed,
 *      it is only put away.
 *
 * Controls: buttons, the keyboard (arrows / W A S D, F to interact) and words
 * ("forward", "back", "turn left", "turn right", "interact"), all in English,
 * Telugu and Hindi. The pad and the keys belong to the sighted interface only;
 * with the spoken interface chosen nothing here is built and no key is taken.
 * The words are additive everywhere, so a spoken player who says "turn left"
 * is understood too, and a blind player's `left` still means west.
 */
(() => {
    'use strict';

    const w = window;
    const doc = document;
    const el = id => doc.getElementById(id);
    const game = () => w.Game;

    const ROWS = {
        'field.forward': ['Forward', 'ముందుకు', 'आगे'],
        'field.back': ['Back', 'వెనుకకు', 'पीछे'],
        'field.left': ['Turn left', 'ఎడమవైపు తిరగండి', 'बाएँ मुड़ें'],
        'field.right': ['Turn right', 'కుడివైపు తిరగండి', 'दाएँ मुड़ें'],
        'field.interact': ['Interact', 'ఇక్కడి చర్య', 'यहाँ की क्रिया'],
        'field.allActions': ['All actions', 'అన్ని చర్యలు', 'सभी क्रियाएँ'],
        'field.walkTurn': ['Walk and turn', 'నడక మరియు తిరగడం', 'चलना और मुड़ना'],
        'field.facing': ['Facing {dir}', '{dir} వైపు', '{dir} की ओर'],
        'field.turn': ['You turn to face {dir}.', 'మీరు {dir} వైపు తిరుగుతారు.', 'आप {dir} की ओर मुड़ते हैं।'],
        'field.turnLeads': ['{Dir} leads to {place}.', '{Dir} {place} కు దారి తీస్తుంది.', '{Dir} {place} की ओर जाता है।'],
        'field.turnNothing': ['Nothing lies {dir} of here.', 'ఇక్కడి నుండి {dir} వైపు ఏమీ లేదు.', 'यहाँ से {dir} की ओर कुछ नहीं है।'],
        'field.helpTitle': ['🎮 Moving and acting', '🎮 నడక మరియు చర్య', '🎮 चलना और क्रिया'],
        'field.helpBody': [
            'Forward (↑ or W) steps the way you face; Back (↓ or S) steps away; Turn left (← or A) and Turn right (→ or D) quarter-turn you and say what lies that way. Interact (F) does what the place offers — a door, a lever, a prayer, a shop. The compass beside them walks absolute directions, and All actions holds every other button.',
            'ముందుకు (↑ లేదా W) మీరు చూస్తున్న వైపు నడుస్తుంది; వెనుకకు (↓ లేదా S) వెనక్కి నడుస్తుంది; ఎడమవైపు తిరగండి (← లేదా A) మరియు కుడివైపు తిరగండి (→ లేదా D) మీరు నాలుగింటా ఒక వంతు తిరిగి, ఆ వైపు ఏమి ఉందో చెబుతాయి. ఇక్కడి చర్య (F) ఈ చోటు ఇచ్చే పని చేస్తుంది — తలుపు, లివర్, ప్రార్థన, దుకాణం. పక్కనున్న దిక్కుల చక్రం స్థిర దిక్కులకు, "అన్ని చర్యలు" మిగిలిన ప్రతి బటన్‌ను ఉంచుతుంది.',
            'आगे (↑ या W) आपके मुख की ओर चलता है; पीछे (↓ या S) पीछे हटता है; बाएँ मुड़ें (← या A) और दाएँ मुड़ें (→ या D) आपको एक चौथाई घुमाते हैं और बताते हैं उस ओर क्या है। यहाँ की क्रिया (F) वह करती है जो यह स्थान देता है — दरवाज़ा, लीवर, प्रार्थना, दुकान। पास का दिशा-चक्र स्थिर दिशाओं के लिए है, और "सभी क्रियाएँ" बाकी हर बटन रखती है।'
        ]
    };
    try { w.Narration?.add?.(ROWS); } catch { /* the narrator is optional in a bare page */ }

    const t = (key, params = {}) => {
        const narration = w.Narration;
        if (narration?.t && narration?.has?.(key)) return narration.t(key, params);
        const row = ROWS[key];
        if (!row) return key;
        const lang = String(narration?.lang?.() || 'en').slice(0, 2);
        const index = ['en', 'te', 'hi'].indexOf(lang);
        const template = row[index < 0 ? 0 : index] || row[0];
        return template.replace(/\{(\w+)\}/g, (whole, name) => {
            if (name === 'dir' || name === 'Dir') {
                const word = String(narration?.dir?.(params.dir) || params.dir || '');
                return name === 'Dir' ? word.charAt(0).toUpperCase() + word.slice(1) : word;
            }
            return params[name] == null ? '' : String(params[name]);
        });
    };

    const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
    const OPPOSITE = {
        north: 'south', south: 'north', east: 'west', west: 'east',
        northeast: 'southwest', southwest: 'northeast', northwest: 'southeast', southeast: 'northwest',
        up: 'down', down: 'up'
    };

    /** Which way the hero is turned. Stored with the save, so it survives a reload. */
    const facing = () => {
        const raw = String(game()?.state?.facing || '').toLowerCase();
        if (COMPASS.includes(raw)) return raw;
        if (raw === 'down') return 'south';
        return 'north';
    };

    /**
     * A quarter turn, the way a person turns to look right: north → east → south
     * → west. The four diagonal faces are reached with the compass pad, and a
     * diagonal turns out onto the next cardinal in that same direction.
     */
    const turned = (from, side) => {
        const cardinals = ['north', 'east', 'south', 'west'];
        const index = cardinals.indexOf(from);
        if (index >= 0) return cardinals[(index + (side === 'right' ? 1 : 3)) % 4];
        const diagonal = {
            northeast: side === 'right' ? 'east' : 'north',
            southeast: side === 'right' ? 'south' : 'east',
            southwest: side === 'right' ? 'west' : 'south',
            northwest: side === 'right' ? 'north' : 'west'
        };
        return diagonal[from] || (side === 'right' ? 'east' : 'west');
    };

    /** The sighted interface is the one with the skin on it. */
    const wearingSkin = () => {
        const root = doc.documentElement;
        if (root.dataset.skin) return root.dataset.skin === 'sighted';
        return root.dataset.interfaceMode !== 'blind';
    };

    const Field = {
        _originals: null,
        _started: false,

        /* ── the pad ─────────────────────────────────────────────────────── */
        build() {
            const bar = doc.querySelector('.action-bar');
            if (!bar) return null;
            let pad = el('skin-controls');
            if (!pad) {
                pad = doc.createElement('div');
                pad.id = 'skin-controls';
                pad.className = 'skin-controls';
                pad.innerHTML = `
                    <span id="skin-facing" class="skin-facing" aria-hidden="true"></span>
                    <div class="skin-cross" role="group" aria-label="${t('field.walkTurn')}">
                        <button id="btn-skin-forward" class="skin-key skin-key-up" type="button"></button>
                        <button id="btn-skin-back" class="skin-key skin-key-down" type="button"></button>
                        <button id="btn-skin-left" class="skin-key skin-key-left" type="button"></button>
                        <button id="btn-skin-right" class="skin-key skin-key-right" type="button"></button>
                        <button id="btn-skin-interact" class="skin-key skin-interact" type="button"></button>
                    </div>`;
                bar.insertBefore(pad, bar.firstChild);
                this.bind();
            }
            this.labels();
            return pad;
        },

        bind() {
            const on = (id, action) => {
                const button = el(id);
                if (button && !button.dataset.bound) {
                    button.dataset.bound = '1';
                    button.addEventListener('click', action);
                }
            };
            on('btn-skin-forward', () => this.walk(facing()));
            on('btn-skin-back', () => this.walk(OPPOSITE[facing()] || 'south'));
            on('btn-skin-left', () => this.turn('left'));
            on('btn-skin-right', () => this.turn('right'));
            on('btn-skin-interact', () => this.interact());
            if (!this._watching) {
                this._watching = true;
                // The place changes what Interact will do, so its label follows.
                const box = el('context-actions');
                if (typeof MutationObserver === 'function' && box) {
                    new MutationObserver(() => this.labels()).observe(box, { childList: true, subtree: true, characterData: true });
                }
            }
        },

        /** The name of the first thing the place offers to a hand, if anything. */
        offered() {
            const button = doc.querySelector('#context-actions button');
            return button ? String(button.textContent || '').trim() : '';
        },

        labels() {
            const set = (id, text, glyph) => {
                const button = el(id);
                if (!button) return;
                button.textContent = `${glyph} ${text}`.trim();
                button.setAttribute('aria-label', text);
            };
            set('btn-skin-forward', t('field.forward'), '▲');
            set('btn-skin-back', t('field.back'), '▼');
            set('btn-skin-left', t('field.left'), '◀');
            set('btn-skin-right', t('field.right'), '▶');

            const interact = el('btn-skin-interact');
            if (interact) {
                const offered = this.offered();
                const word = t('field.interact');
                interact.textContent = offered ? `${word} — ${offered}` : word;
                interact.setAttribute('aria-label', offered ? `${word}: ${offered}` : word);
            }
            const chip = el('skin-facing');
            if (chip) chip.textContent = t('field.facing', { dir: facing() });
            const summary = el('skin-actions-summary');
            if (summary) summary.textContent = `${t('field.allActions')} (${this.countInDrawer()})`;
            const cross = doc.querySelector('.skin-cross');
            if (cross) cross.setAttribute('aria-label', t('field.walkTurn'));
        },

        countInDrawer() {
            const box = el('skin-actions');
            return box ? box.querySelectorAll('.action-btn, details, .menu-btn').length : 0;
        },

        /* ── the actions themselves ──────────────────────────────────────── */
        walk(direction) {
            const g = game();
            if (!g) return false;
            if (typeof g.processCommand === 'function') g.processCommand(direction);
            else g.move?.(direction);
            return true;
        },

        turn(side) {
            const g = game();
            if (!g?.state) return false;
            const next = turned(facing(), side);
            g.state.facing = next;
            const place = w.WorldData?.locations?.[g.state.location];
            const destination = place?.exits?.[next] ? w.WorldData?.locations?.[place.exits[next]] : null;
            const line = `${t('field.turn', { dir: next })} ${destination
                ? t('field.turnLeads', { dir: next, place: destination.name })
                : t('field.turnNothing', { dir: next })}`;
            g.addNarrative?.(line, 'system');
            this.labels();
            return true;
        },

        /** One hand, doing whatever this place actually offers. */
        interact() {
            const g = game();
            if (!g) return false;
            if (doc.querySelector('.panel:not(.hidden), .interface-mode-dialog:not(.hidden)')) return false;
            if (g.state?.inCombat) {
                const blow = doc.querySelector('.combat-action-btn');
                if (blow) { blow.click(); return true; }
                return false;
            }
            const offered = doc.querySelector('#context-actions button');
            if (offered) { offered.click(); return true; }
            if (typeof g.look === 'function') { g.look(); return true; }
            g.processCommand?.('look around');
            return true;
        },

        /* ── the drawer ──────────────────────────────────────────────────── */
        drawer() {
            const bar = doc.querySelector('.action-bar');
            if (!bar) return null;
            let box = el('skin-actions');
            if (box) return box;
            const pad = el('skin-controls');
            // The compass is a control, not a place action: it stays on the field.
            const keep = child => child === pad || child.classList?.contains('dpad');
            this._originals = [...bar.children].filter(child => !keep(child));
            box = doc.createElement('details');
            box.id = 'skin-actions';
            box.className = 'skin-actions';
            const summary = doc.createElement('summary');
            summary.id = 'skin-actions-summary';
            box.appendChild(summary);
            for (const child of this._originals) box.appendChild(child);
            bar.appendChild(box);
            this.labels();
            return box;
        },

        /** The controls, written down where a player already looks for help. */
        help() {
            const panel = el('help-panel');
            if (!panel || el('skin-controls-help')) return false;
            const box = doc.createElement('details');
            box.id = 'skin-controls-help';
            box.className = 'skin-controls-help';
            const summary = doc.createElement('summary');
            summary.textContent = t('field.helpTitle');
            const words = doc.createElement('p');
            words.className = 'settings-note';
            words.textContent = t('field.helpBody');
            box.append(summary, words);
            const close = panel.querySelector('.close-btn');
            if (close) panel.insertBefore(box, close);
            else panel.appendChild(box);
            return true;
        },

        /* ── keyboard ────────────────────────────────────────────────────── */
        keys() {
            if (this._keysBound) return false;
            this._keysBound = true;
            const MAP = {
                arrowup: 'forward', w: 'forward',
                arrowdown: 'back', s: 'back',
                arrowleft: 'left', a: 'left',
                arrowright: 'right', d: 'right',
                f: 'interact'
            };
            doc.addEventListener('keydown', event => {
                if (!wearingSkin() || !this._started) return;
                if (event.ctrlKey || event.altKey || event.metaKey) return;
                const target = event.target;
                if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
                const action = MAP[String(event.key || '').toLowerCase()];
                if (!action) return;
                // In battle the game's own keys belong to the fight.
                if (game()?.state?.inCombat) return;
                event.preventDefault?.();
                event.stopPropagation?.();
                event.stopImmediatePropagation?.();
                if (action === 'forward') this.walk(facing());
                else if (action === 'back') this.walk(OPPOSITE[facing()] || 'south');
                else if (action === 'interact') this.interact();
                else this.turn(action);
            }, true);
            return true;
        },

        /* ── words ───────────────────────────────────────────────────────── */
        words() {
            const g = game();
            if (!g || g._fieldControlWords || typeof g.processCommand !== 'function') return false;
            g._fieldControlWords = true;
            const inner = g.processCommand;
            const MAP = {
                forward: ['walk', 'forward'], ahead: ['walk', 'forward'],
                back: ['walk', 'back'], backward: ['walk', 'back'], backwards: ['walk', 'back'],
                'turn left': ['turn', 'left'], 'left turn': ['turn', 'left'],
                'turn right': ['turn', 'right'], 'right turn': ['turn', 'right'],
                interact: ['interact']
            };
            g.processCommand = function (command) {
                const text = String(command || '').trim().toLowerCase().replace(/\s+/g, ' ');
                const hit = MAP[text];
                if (hit) {
                    if (hit[0] === 'walk') Field.walk(hit[1] === 'back' ? (OPPOSITE[facing()] || 'south') : facing());
                    else if (hit[0] === 'turn') Field.turn(hit[1]);
                    else Field.interact();
                    return true;
                }
                return inner.call(this, command);
            };
            return true;
        },

        /* ── putting it on, taking it off ────────────────────────────────── */
        apply() {
            if (!wearingSkin()) { this.strip(); return false; }
            this._started = true;
            this.build();
            this.drawer();
            this.help();
            this.keys();
            this.words();
            this.labels();
            return true;
        },

        strip() {
            this._started = false;
            const bar = doc.querySelector('.action-bar');
            const pad = el('skin-controls');
            const box = el('skin-actions');
            el('skin-actions')?.remove();
            el('skin-controls-help')?.remove();
            pad?.remove();
            if (bar && this._originals) {
                const extras = [...bar.children].filter(child => child.id !== 'skin-controls' && child.id !== 'skin-actions');
                bar.replaceChildren(...this._originals, ...extras);
            }
            return true;
        },

        init() {
            try { this.apply(); } catch { /* a bare page is not a broken game */ }
            if (this._inited) return true;
            this._inited = true;
            w.addEventListener('black-sword-interface-change', () => this.apply());
            doc.addEventListener('game-hero-ready', () => this.apply());
            // The game builds its action bar during start-up; catch it either way.
            let tries = 0;
            const later = () => {
                if (wearingSkin()) this.apply();
                if (++tries < 30) setTimeout(later, 200);
            };
            setTimeout(later, 200);
            return true;
        }
    };

    w.FieldControls = Field;
    // The script is deferred, so the page is normally parsed already; running now
    // and again when the document settles costs nothing and covers both.
    Field.init();
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', () => Field.init());
})();
