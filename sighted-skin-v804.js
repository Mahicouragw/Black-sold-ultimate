/* 8.04.0 — the sighted skin.
 *
 * The owner's words: the panels were a screen-reader's tool that a sighted player
 * had to use too — plain lists in monospace, no picture, nothing that looks like a
 * game. This file gives the sighted interface a skin of its own: a hero plate in
 * the HUD with health, magic and experience run under the numbers; a painted scene
 * behind the story instead of letters; a spell book with real cards, each one
 * carrying its element, its price in magic and its efficiency rank; parchment
 * panels that slide in from the side they belong to; and banners for what the
 * world hands you.
 *
 * The rules of the house still hold:
 *   • nothing here speaks. The story log and the narrator are the only voices,
 *     and a skin that talked over them would be a second voice in the room.
 *   • nothing here removes a control, a label or an aria-live region.
 *   • the blind interface is untouched: with interface mode set to blind the
 *     skin is not applied at all, and the ASCII scene and plain type remain.
 *   • a reduced-motion player gets the same skin without the movement.
 */
(() => {
    'use strict';

    const w = window;
    const doc = document;
    const el = id => doc.getElementById(id);
    const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    /** Which painted scene belongs to a place, judged by its region and name. */
    const SCENES = [
        ['snow', /christmas|snow|frost|winter|ice|advent|yule|ribbon/i],
        ['forest', /forest|wood|grove|thicket|copse|wilds|moonwood|thorn/i],
        ['cave', /cave|cavern|tunnel|mine|understone|depths|crypt|catacomb|dungeon/i],
        ['water', /sea|island|beach|harbou?r|port|river|lake|pond|pier|coast|ocean|bay/i],
        ['city', /city|town|village|market|square|street|lane|palace|castle|citadel|keep|guild|inn|tavern|shop/i],
        ['temple', /temple|shrine|cathedral|chapel|sanctum|altar|monastery|abbey/i],
        ['sand', /desert|sand|dune|waste|dust/i],
        ['fire', /volcan|fire|ember|lava|forge|furnace/i]
    ];

    const sceneOf = place => {
        const text = String(place || '');
        for (const [scene, pattern] of SCENES) if (pattern.test(text)) return scene;
        return 'wild';
    };

    /** The element a spell is made of, for its colour and its sigil. */
    const KIND = [
        ['fire', /fire|ember|flame|burn|inferno/i],
        ['ice', /ice|frost|cold|snow|chill/i],
        ['storm', /lightning|shock|storm|thunder|bolt/i],
        ['holy', /holy|bless|supplica|sacred|divine|prayer/i],
        ['nature', /nature|thorn|beast|forest|earth|green/i],
        ['heal', /heal|mend|remedy|restore|cure/i],
        ['steel', /strike|backstab|smite|volley|shot|blade|chi|weapon|physical/i],
        ['arcane', /.*/i]
    ];
    const kindOf = (spell, type) => {
        const text = `${spell} ${type}`;
        for (const [kind, pattern] of KIND) if (pattern.test(text)) return kind;
        return 'arcane';
    };
    const SIGILS = { fire: '🔥', ice: '❄', storm: '⚡', holy: '✦', nature: '🌿', heal: '✚', steel: '⚔', arcane: '✧' };

    const Skin = {
        name: 'sighted',

        /** The skin is for the sighted interface only. */
        wanted() {
            return doc.documentElement.dataset.interfaceMode !== 'blind';
        },

        apply() {
            const on = this.wanted();
            doc.documentElement.dataset.skin = on ? this.name : 'off';
            doc.body?.classList.toggle('skin-sighted', on);
            if (on) this.paint();
            else this.strip();
            return on;
        },

        /** Take the skin off, leaving the page it covered exactly as it was. */
        strip() {
            el('skin-plate')?.remove();
            el('skin-toasts')?.remove();
            const art = el('location-art');
            art?.removeAttribute('data-scene');
            art?.removeAttribute('data-region');
            el('game-area')?.removeAttribute('data-scene');
            el('spellbook-panel')?.classList.add('hidden');
            return true;
        },

        paint() {
            this.plate();
            this.bars();
            this.scene();
        },

        /* ── the hero plate: who you are, and how much of you is left ─────── */
        plate() {
            const hud = el('hud');
            if (!hud) return false;
            const player = w.Game?.state?.player;
            let plate = el('skin-plate');
            if (!plate) {
                plate = doc.createElement('div');
                plate.id = 'skin-plate';
                plate.className = 'skin-plate';
                plate.innerHTML = `
                    <span class="skin-crest" aria-hidden="true">◆</span>
                    <span class="skin-name" id="skin-name"></span>
                    <span class="skin-level" id="skin-level"></span>
                    <span class="skin-bars" aria-hidden="true">
                        <i class="skin-bar hp"><b id="skin-hp-bar"></b><em>health</em></i>
                        <i class="skin-bar mp"><b id="skin-mp-bar"></b><em>magic</em></i>
                        <i class="skin-bar xp"><b id="skin-xp-bar"></b><em>experience</em></i>
                    </span>`;
                hud.insertBefore(plate, hud.firstChild);
            }
            const name = el('skin-name'), level = el('skin-level');
            if (name) name.textContent = String(player?.name || 'Traveller');
            if (level) level.textContent = player ? `Level ${Math.max(1, parseInt(player.level, 10) || 1)}` : '';
            // Before a hero exists there is nobody to introduce.
            plate.hidden = !player;
            return true;
        },

        /** A bar is a picture of the two numbers beside it; the numbers stay the truth. */
        bars() {
            const share = text => {
                const match = /(\d+)\s*\/\s*(\d+)/.exec(String(text || ''));
                if (!match) return 0;
                const value = Number(match[1]), most = Math.max(1, Number(match[2]));
                return Math.max(0, Math.min(100, Math.round((value / most) * 100)));
            };
            for (const [barId, readId] of [['skin-hp-bar', 'hp'], ['skin-mp-bar', 'mp'], ['skin-xp-bar', 'xp']]) {
                const bar = el(barId);
                if (!bar) continue;
                const percent = share(el(readId)?.textContent);
                bar.style.width = `${percent}%`;
                bar.parentElement?.classList.toggle('low', percent > 0 && percent <= 25);
            }
        },

        /* ── the painted place behind the story ───────────────────────────── */
        scene() {
            const art = el('location-art');
            if (!art || !this.wanted()) return false;
            const id = w.Game?.state?.location;
            const place = w.WorldData?.locations?.[id];
            const region = String(place?.region || '');
            const scene = sceneOf(`${region} ${place?.name || ''}`);
            // The painting is a background on the element the words were written
            // in: the words stay, so a screen reader still hears where the hero is
            // even if a sighted mode is chosen by someone who also listens.
            art.dataset.scene = scene;
            art.dataset.region = region;
            el('game-area')?.setAttribute('data-scene', scene);
            return scene;
        },

        /* ── the spell book: the hero's own spells, as cards ──────────────── */
        spellbook: {
            open() {
                Skin.renderSpellbook();
                const panel = el('spellbook-panel');
                if (!panel) return false;
                panel.classList.remove('hidden');
                setTimeout(() => { try { panel.querySelector('.spell-card, .close-btn')?.focus({ preventScroll: true }); } catch { /* fine */ } }, 30);
                return true;
            },
            close() {
                el('spellbook-panel')?.classList.add('hidden');
            }
        },

        renderSpellbook() {
            const list = el('spellbook-list');
            const summary = el('spellbook-summary');
            const game = w.Game;
            const player = game?.state?.player;
            if (!list || !player) return false;
            const spells = Array.isArray(player.spells) ? player.spells : [];
            const magic = `${player.mp ?? 0}/${player.maxMp ?? 0}`;
            if (summary) summary.textContent = `${player.name || 'This hero'} — ${magic} magic, ${spells.length} spell${spells.length === 1 ? '' : 's'} known.`;
            if (!spells.length) {
                list.innerHTML = '<p class="settings-note">No spells yet. A trade, a shrine or a guild can teach one.</p>';
                return false;
            }
            list.innerHTML = '';
            for (const spell of spells) {
                const info = game.getSpellEfficiency?.(spell);
                const base = Number(info?.meta?.cost) || 20;
                const discount = Number(info?.percent) || 0;
                const cost = Math.max(1, Math.ceil(base * (1 - discount / 100)));
                const type = String(info?.meta?.type || 'magic');
                const kind = kindOf(spell, type);
                const short = Number(player.mp || 0) < cost;

                const card = doc.createElement('button');
                card.type = 'button';
                card.className = `spell-card ${kind}${short ? ' short' : ''}`;
                card.dataset.spell = spell;
                card.innerHTML = `
                    <span class="spell-sigil" aria-hidden="true">${SIGILS[kind] || SIGILS.arcane}</span>
                    <span class="spell-text">
                        <strong>${esc(spell)}</strong>
                        <small>${esc(type)} · ${cost} MP${info?.rank ? ` · rank ${info.rank}` : ''}</small>
                    </span>
                    <span class="spell-cast" aria-hidden="true">cast</span>`;
                card.setAttribute('aria-label', `Cast ${spell}. ${type}. ${cost} magic${short ? '. Not enough magic right now.' : ''}`);
                card.addEventListener('click', () => {
                    w.Game?.castSpell?.(spell);
                    Skin.renderSpellbook();
                    Skin.spellbook.close();
                });
                list.appendChild(card);
            }
            return true;
        },

        /* ── a banner for what the world hands you ────────────────────────── */
        toast(text, tone = 'treasure') {
            if (!this.wanted()) return false;
            let layer = el('skin-toasts');
            if (!layer) {
                layer = doc.createElement('div');
                layer.id = 'skin-toasts';
                layer.className = 'skin-toasts';
                // Decorative: the story log has already said this out loud.
                layer.setAttribute('aria-hidden', 'true');
                doc.body?.appendChild(layer);
            }
            const note = doc.createElement('div');
            note.className = `skin-toast ${tone}`;
            note.textContent = String(text || '').slice(0, 120);
            layer.appendChild(note);
            setTimeout(() => note.classList.add('gone'), 3600);
            setTimeout(() => note.remove(), 4400);
            while (layer.children.length > 3) layer.firstElementChild.remove();
            return true;
        },

        /** Repaint whenever the world, the hero or the numbers change. */
        watch() {
            if (this._watching) return false;
            this._watching = true;

            const repaint = () => { if (this.wanted()) this.paint(); };
            if (typeof MutationObserver === 'function' && doc.body) {
                const observer = new MutationObserver(() => repaint());
                for (const id of ['hp', 'mp', 'xp']) {
                    const node = el(id);
                    if (node) observer.observe(node, { childList: true, characterData: true, subtree: true });
                }
                for (const id of ['location-name', 'location-art']) {
                    const node = el(id);
                    if (node) observer.observe(node, { childList: true, characterData: true, subtree: true });
                }
            }
            w.addEventListener('black-sword-interface-change', event => {
                this.apply();
                if (event?.detail?.mode !== 'blind') this.paint();
            });

            // What the world hands you, as a banner — never as a second voice.
            const game = w.Game;
            if (game && !game._skinToasts && typeof game.addNarrative === 'function') {
                game._skinToasts = true;
                const inner = game.addNarrative;
                game.addNarrative = function (text, type) {
                    const result = inner.call(this, text, type);
                    if (Skin.wanted() && (type === 'treasure' || type === 'level')) Skin.toast(text, 'treasure');
                    return result;
                };
            }
            return true;
        },

        init() {
            this.apply();
            this.watch();
            // The plate and the scene need the hero and the place, which arrive later.
            let tries = 0;
            const later = () => {
                if (this.wanted()) this.paint();
                if ((!w.Game?.state?.player || !w.WorldData?.locations) && ++tries < 40) setTimeout(later, 150);
            };
            setTimeout(later, 120);
            return true;
        }
    };

    w.SightedSkin = Skin;

    /** Wire the spell book's own controls, once, however late the page arrives. */
    const bind = () => {
        const button = el('btn-spellbook');
        if (button && !button.dataset.skinBound) {
            button.dataset.skinBound = '1';
            button.addEventListener('click', () => Skin.spellbook.open());
        }
        const panel = el('spellbook-panel');
        if (panel && !panel.dataset.skinBound) {
            panel.dataset.skinBound = '1';
            panel.querySelector('.close-btn')?.addEventListener('click', () => Skin.spellbook.close());
            doc.addEventListener('keydown', event => {
                if (event.key === 'Escape' && !el('spellbook-panel')?.classList.contains('hidden')) Skin.spellbook.close();
            });
        }
        return true;
    };

    const start = () => { Skin.init(); bind(); return true; };

    // The script is deferred, so the page is normally already parsed; init and
    // bind are both idempotent, which lets a test harness call them early too.
    start();
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start);
    if (w.GameBoot?.whenReady) w.GameBoot.whenReady(start);
})();
