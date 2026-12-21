/**
 * 8.14.0 — the world behind the words.
 *
 * <p>The owner's words: "add some visuals". The story log sat on a flat card, and
 * the only picture was a strip of ASCII on top of it. This module paints the
 * place itself: a sky, far shapes and near shapes chosen from the region's own
 * character, a weather layer that moves over them — snow in the Christmas city,
 * leaves in the forest, rain on the water, dust in the desert, embers at a forge,
 * fireflies in a night wood, motes in a temple, stars in the wild — and a thin
 * vignette that answers what just happened: red when the hero is struck, gold
 * when coin or a level arrives, pale blue when experience is earned.
 *
 * <p>The rules of the house still hold, and they are not negotiable:
 *
 *   • nothing here speaks. Not one word of this file reaches the narrator or the
 *     story log. The picture is `aria-hidden` and holds no focus.
 *   • nothing here removes a control, a label, an aria-live region or a line of
 *     text. The stage is painted *behind* the words, and the words keep a panel
 *     of their own so they stay the most legible thing on the screen.
 *   • with interface mode "blind" the stage is not built at all — not hidden,
 *     not built — so a player who listens has exactly the page they had before.
 *   • a player who asked for reduced motion gets the same painting, still: no
 *     particle moves and no flare plays.
 *   • a player can switch the whole thing off in Settings, and the choice sticks.
 */
(() => {
    'use strict';

    const doc = document;
    const w = window;
    const STORE = 'black_sword_visuals_v1';
    const sceneOf = place => {
        const text = String(place || '');
        if (/christmas|snow|frost|winter|ice|advent|yule|ribbon/i.test(text)) return 'snow';
        if (/forest|wood|grove|thicket|copse|wilds|moonwood|thorn/i.test(text)) return 'forest';
        if (/cave|cavern|tunnel|mine|understone|depths|crypt|catacomb|dungeon/i.test(text)) return 'cave';
        if (/sea|island|beach|harbou?r|port|river|lake|pond|pier|coast|ocean|bay/i.test(text)) return 'water';
        if (/city|town|village|market|square|street|lane|palace|castle|citadel|keep|guild|inn|tavern|shop/i.test(text)) return 'city';
        if (/temple|shrine|cathedral|chapel|sanctum|altar|monastery|abbey/i.test(text)) return 'temple';
        if (/desert|sand|dune|waste|dust/i.test(text)) return 'sand';
        if (/volcan|fire|ember|lava|forge|furnace/i.test(text)) return 'fire';
        return 'wild';
    };

    /** What falls, drifts or rises over each kind of place. */
    const WEATHER = {
        snow: 'snow',
        forest: 'leaves',
        cave: 'dust',
        water: 'rain',
        city: 'dust',
        temple: 'motes',
        sand: 'dust',
        fire: 'embers',
        wild: 'none'
    };

    /** Night places get their own weather instead of the daytime one. */
    const NIGHT_WEATHER = { forest: 'fireflies', wild: 'fireflies' };

    /** The words that mean something happened worth lighting up. */
    const PULSES = [
        ['hit', /(?:hits you|strikes you|you are hit|claws you|bites you)/i, 380],
        ['level', /(?:level up|reached level|grows stronger)/i, 900],
        ['quest', /(?:quest (?:complete|completed|closed|finished)|errand is (?:done|finished))/i, 1200],
        ['coin', /(?:\bcoins?\b|\bgold\b|\brupees?\b)/i, 500]
    ];

    const reducedMotion = () => {
        try { return Boolean(w.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches); } catch { return false; }
    };

    const readSetting = () => {
        try { return w.localStorage?.getItem(STORE) !== 'off'; } catch { return true; }
    };
    const writeSetting = on => {
        try { w.localStorage?.setItem(STORE, on ? 'on' : 'off'); } catch { /* a browser that keeps nothing */ }
    };

    const Blind = () => doc.documentElement.dataset.interfaceMode === 'blind';

    const LivingScene = {
        name: 'living-scene',
        enabled: true,
        stage: null,
        particleCount: 0,

        /** Built only for a player who can see, and only if they have not said no. */
        wanted() { return !Blind() && this.enabled; },

        /* ── the stage itself ─────────────────────────────────────────────── */
        build() {
            const area = doc.getElementById('game-area');
            if (!area) return null;
            let stage = doc.getElementById('scene-stage');
            if (!stage) {
                stage = doc.createElement('div');
                stage.id = 'scene-stage';
                stage.setAttribute('aria-hidden', 'true');
                stage.innerHTML = `
                    <div class="scene-layer scene-sky"></div>
                    <div class="scene-layer scene-far"></div>
                    <div class="scene-layer scene-near"></div>
                    <div class="scene-layer scene-weather"></div>
                    <div class="scene-layer scene-vignette"></div>`;
                area.insertBefore(stage, area.firstChild);
            }
            this.stage = stage;
            doc.documentElement.dataset.visuals = 'on';
            return stage;
        },

        /** Take the picture away completely, leaving the page as it was. */
        strip() {
            doc.getElementById('scene-stage')?.remove();
            this.stage = null;
            this.particleCount = 0;
            doc.documentElement.dataset.visuals = 'off';
            return true;
        },

        paint() {
            if (!this.wanted()) { this.strip(); return false; }
            const stage = this.build();
            if (!stage) return false;
            const id = w.Game?.state?.location;
            const place = w.WorldData?.locations?.[id];
            const scene = sceneOf(`${place?.region || ''} ${place?.name || ''}`);
            const night = this.isNight();
            const weather = (night && NIGHT_WEATHER[scene]) || WEATHER[scene] || 'none';
            stage.dataset.scene = scene;
            stage.dataset.weather = weather;
            stage.dataset.phase = night ? 'night' : 'day';
            this.weather(weather);
            return true;
        },

        /** Night is the hours the player's own device calls night. */
        isNight() {
            const hour = new Date().getHours();
            return hour >= 19 || hour < 6;
        },

        /* ── weather ──────────────────────────────────────────────────────── */
        weather(kind) {
            const layer = this.stage?.querySelector('.scene-weather');
            if (!layer) return false;
            if (kind === 'none' || reducedMotion()) { layer.innerHTML = ''; this.particleCount = 0; return false; }
            const wanted = kind === 'rain' ? 26 : 18;
            if (layer.dataset.kind === kind && layer.childElementCount === wanted) return true;
            layer.dataset.kind = kind;
            layer.innerHTML = '';
            for (let i = 0; i < wanted; i++) {
                const piece = doc.createElement('span');
                const size = kind === 'rain' ? 1 : 2 + Math.round(Math.random() * 3);
                piece.style.width = `${size}px`;
                piece.style.height = `${size}px`;
                piece.style.left = `${Math.round(Math.random() * 100)}%`;
                piece.style.animationDuration = `${kind === 'rain' ? 1.1 + Math.random() * 0.8 : 6 + Math.random() * 9}s`;
                piece.style.animationDelay = `${(-Math.random() * 9).toFixed(2)}s`;
                if (kind === 'fireflies') piece.style.top = `${10 + Math.round(Math.random() * 70)}%`;
                layer.appendChild(piece);
            }
            this.particleCount = wanted;
            return true;
        },

        /* ── what just happened, in light ─────────────────────────────────── */
        pulse(kind) {
            const stage = this.stage;
            if (!stage || !this.wanted()) return false;
            const now = Date.now();
            this.lastPulse = this.lastPulse || {};
            if (now - (this.lastPulse[kind] || 0) < 700) return false;
            this.lastPulse[kind] = now;
            stage.classList.remove(`pulse-${kind}`);
            // Restart the animation even when the same pulse repeats.
            void stage.offsetWidth;
            stage.classList.add(`pulse-${kind}`);
            clearTimeout(this.pulseTimers?.[kind]);
            this.pulseTimers = this.pulseTimers || {};
            this.pulseTimers[kind] = setTimeout(() => stage.classList.remove(`pulse-${kind}`), 1300);
            return true;
        },

        /** Read a line of the story and answer it, once. */
        hear(text) {
            const line = String(text || '');
            if (!line || line.length > 400) return false;
            for (const [kind, pattern, gap] of PULSES) {
                if (!pattern.test(line)) continue;
                const now = Date.now();
                this.lastPulse = this.lastPulse || {};
                if (now - (this.lastPulse[kind] || 0) < gap) continue;
                return this.pulse(kind);
            }
            return false;
        },

        setEnabled(on) {
            this.enabled = Boolean(on);
            writeSetting(this.enabled);
            doc.getElementById('setting-visuals-enabled')?.setAttribute('checked', this.enabled ? 'checked' : '');
            const box = doc.getElementById('setting-visuals-enabled');
            if (box) box.checked = this.enabled;
            if (this.enabled) this.paint(); else this.strip();
            return this.enabled;
        }
    };

    /* ── wiring ─────────────────────────────────────────────────────────────── */

    const watch = () => {
        // Arriving somewhere paints the place; the words themselves are untouched.
        const game = w.Game;
        if (game && typeof game.enterLocation === 'function' && !game.__livingScene) {
            game.__livingScene = true;
            const older = game.enterLocation.bind(game);
            game.enterLocation = function (id, seen) {
                const answer = older(id, seen);
                try { LivingScene.paint(); } catch { /* a picture is not worth a broken move */ }
                return answer;
            };
        }
        const narrative = doc.getElementById('narrative');
        if (narrative && !narrative.__livingScene) {
            narrative.__livingScene = true;
            try {
                new MutationObserver(records => {
                    for (const record of records) {
                        for (const node of record.addedNodes) {
                            if (node.nodeType === 1) LivingScene.hear(node.textContent);
                        }
                    }
                }).observe(narrative, { childList: true });
            } catch { /* no observer: the picture still changes places */ }
        }
        const name = doc.getElementById('location-name');
        if (name && !name.__livingScene) {
            name.__livingScene = true;
            try {
                new MutationObserver(() => LivingScene.paint()).observe(name, { childList: true, characterData: true, subtree: true });
            } catch { /* older browser */ }
        }
        // Blind mode can be chosen at any time, and the picture leaves at once.
        try {
            new MutationObserver(() => LivingScene.paint())
                .observe(doc.documentElement, { attributes: true, attributeFilter: ['data-interface-mode', 'data-skin'] });
        } catch { /* older browser */ }
    };

    const begin = () => {
        LivingScene.enabled = readSetting();
        const box = doc.getElementById('setting-visuals-enabled');
        if (box) {
            box.checked = LivingScene.enabled;
            box.addEventListener('change', () => LivingScene.setEnabled(box.checked));
        }
        watch();
        LivingScene.paint();
        return LivingScene;
    };

    w.LivingScene = LivingScene;
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', begin, { once: true });
    else begin();
    w.addEventListener('load', () => {
        if (!LivingScene.stage || !LivingScene.stage.isConnected) LivingScene.paint();
    });
})();
