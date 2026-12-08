/* 8.00.0 — one tree, every ornament.
 *
 * The Grand Christmas Tree is dressed by two systems: the shop's own dressing
 * (`christmas-decor-v772.js`: tree balls, lights, garland, bells) and the
 * ornaments the reindeer carry out of the wood (`christmas-wood-v798.js`). Each
 * answered a different command, and "use christmas tree" only ever asked the
 * first one — so a hero holding a string of lights off a reindeer was told that
 * they carried no decorations, and the only piece that hung by name was the one
 * the shop sold as "Christmas Bell".
 *
 * Here the tree is one place again:
 *   use christmas tree        — hang everything, from both sides, once
 *   hang <anything you carry> — hang that piece, and only that piece
 *   christian tree            — read the whole tree, both dressings
 */
(() => {
    'use strict';

    const Game = () => window.Game;
    const clean = value => String(value == null ? '' : value).trim();
    const wood = () => window.ChristmasWood;
    const TREE = 'starlight_city_4_2';

    const bag = game => (Array.isArray(game?.state?.inventory) ? game.state.inventory : []);
    const say = (game, line, type = 'system') => { try { game?.addNarrative?.(line, type); } catch { /* no log */ } };
    const count = (game, id) => bag(game).filter(entry => entry && entry.id === id).reduce((total, entry) => total + (Number(entry.quantity) || 0), 0);

    const Tree = {
        /** Ornaments from the wood that are actually in the bag. */
        woodHeld(game) {
            const source = wood()?.ORNAMENTS;
            if (!Array.isArray(source)) return [];
            return source
                .map(item => ({ item, count: count(game, item.id) }))
                .filter(entry => entry.count > 0);
        },

        /** Decorations the shop sells, in the bag, that the wood did not carry. */
        shopHeld(game) {
            const woodIds = new Set((wood()?.ORNAMENTS || []).map(item => item.id));
            return bag(game).filter(entry => entry && entry.quantity > 0 && entry.type === 'decoration' && !woodIds.has(entry.id));
        },

        /** The ornament a word is asking for, from either side of the tree. */
        find(game, words) {
            const wanted = clean(words).toLowerCase().replace(/^(the|a|an)\s+/, '');
            if (!wanted) return null;
            for (const item of (wood()?.ORNAMENTS || [])) {
                const name = item.name.toLowerCase();
                if (wanted === name || wanted === item.id || name.includes(wanted) || wanted.includes(name)) return { kind: 'wood', item };
            }
            for (const entry of this.shopHeld(game)) {
                const name = clean(entry.name).toLowerCase();
                if (wanted === name || wanted.includes(name) || name.includes(wanted)) return { kind: 'shop', item: entry };
            }
            return null;
        },

        /** Hang one piece of the wood's ornaments — and only that piece. */
        hangWood(game, item, many = false) {
            const W = wood();
            if (!W?.Tree) return false;
            if (game.state.location !== TREE) {
                say(game, 'Ornaments are hung on the Grand Christmas Tree itself. Stand under its branches and hang again.', 'system');
                return false;
            }
            const have = count(game, item.id);
            if (!have) {
                say(game, `You carry no ${item.name.toLowerCase()}. The reindeer of the Christmas Wood carry them.`, 'system');
                return false;
            }
            const take = many ? have : 1;
            let left = take;
            game.state.inventory = bag(game).filter(entry => {
                if (left <= 0 || !entry || entry.id !== item.id) return true;
                const used = Math.min(left, Number(entry.quantity) || 0);
                entry.quantity = (Number(entry.quantity) || 0) - used;
                left -= used;
                return entry.quantity > 0;
            });
            const book = W.ledgerOf ? W.ledgerOf(game) : null;
            if (!book) return false;
            const placed = take - left;
            book.hung[item.kind] = (Number(book.hung[item.kind]) || 0) + placed;
            const plural = /s$/i.test(item.name) ? item.name.toLowerCase() : `${item.name.toLowerCase()}s`;
            say(game, placed === 1
                ? `You hang a ${item.name.toLowerCase()} on the tree: ${item.hang}.`
                : `You hang ${placed} ${plural} on the tree: ${item.hang}.`, 'item');
            window.MusicSystem?.playSFX?.('ladder-up');
            game.updateHUD?.();
            game.save?.();
            const missing = (W.ORNAMENTS || []).filter(entry => !book.hung[entry.kind]);
            if (!book.dressed && !missing.length) W.Tree.finish(game, book);
            else if (missing.length) say(game, `The tree wants ${missing.map(entry => entry.name.toLowerCase()).join(', ')} still.`, 'system');
            return true;
        },

        /** Hang everything the hero carries, from both sides. */
        use(game) {
            const state = game?.state;
            if (!state) return false;
            const base = this.baseUse;

            // Away from the tree the shop's own line already says where it stands
            // and whether the fair is open; keep it.
            if (state.location !== TREE) return typeof base === 'function' ? base.call(game) : false;

            const woodHeld = this.woodHeld(game);
            const shopHeld = this.shopHeld(game);
            if (!woodHeld.length && !shopHeld.length) {
                // Nothing on either side: the shop's own line lists what the
                // tree still wants, piece by piece. Say that, not a summary.
                return typeof base === 'function' ? base.call(game) : false;
            }
            let hung = 0;
            for (const entry of woodHeld) if (this.hangWood(game, entry.item, true)) hung += entry.count;
            if (shopHeld.length && typeof base === 'function') {
                try { if (base.call(game)) hung += 1; } catch { /* the shop dressing's own path */ }
            }
            return hung > 0;
        },

        install() {
            const game = Game();
            if (!game || game.treeHangInstalled) return false;
            game.treeHangInstalled = true;

            this.baseUse = game.useChristmasTree?.bind(game) || null;

            game.useChristmasTree = function () { return Tree.use(this); };

            const oldCommand = game.processCommand?.bind(game);
            if (oldCommand) {
                game.processCommand = function (raw) {
                    const text = clean(raw).toLowerCase().replace(/\s+/g, ' ');
                    if (!text) return oldCommand(raw);

                    const useAll = /^(?:use |decorate |dress )?(?:the )?christmas tree$|^decorate the tree$|^dress the tree$|^hang (?:all|everything|decorations?)$/.exec(text);
                    if (useAll) { Tree.use(this); return undefined; }

                    const hang = /^(?:hang|place|put)\s+(.+)$/.exec(text);
                    const use = /^use\s+(.+)$/.exec(text);
                    const words = hang ? hang[1] : (use && !/^(?:potion|bread|food|key|item|spell|map)/i.test(use[1]) ? use[1] : null);
                    if (words) {
                        const found = Tree.find(this, words);
                        if (found?.kind === 'wood') { Tree.hangWood(this, found.item); return undefined; }
                        if (found?.kind === 'shop' && this.state.location === TREE) { Tree.use(this); return undefined; }
                    }

                    const answer = oldCommand(raw);

                    // Reading the tree now reads both dressings.
                    if (/^(?:christmas tree|tree|tonight.s dressing|christmas tree task)$/.test(text) && wood()?.Tree && this.state.location === TREE) {
                        say(this, wood().Tree.status(this), 'system');
                    }
                    return answer;
                };
            }

            // The tree's own button.
            const button = document.getElementById('btn-use-christmas-tree');
            if (button) button.addEventListener('click', () => Tree.use(Game()));

            return true;
        }
    };

    window.TreeHang = { TREE, Tree, install: () => Tree.install() };

    const begin = () => Tree.install();
    if (window.Game) begin();
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin);
    else begin();
    let tries = 0;
    const retry = () => {
        if (window.Game && !window.Game.treeHangInstalled) Tree.install();
        if (window.Game?.treeHangInstalled) return;
        if (++tries > 60) return;
        setTimeout(retry, 250);
    };
    setTimeout(retry, 250);
})();
