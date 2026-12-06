/* 7.96.0 — Help, in the social hub, in words a player can use.
 *
 * The owner's report: the game has grown a great deal — companions, spells,
 * guilds, the realm map, chat, PIN recovery, gestures — and none of it is
 * explained anywhere a player would look. A new player is left to find out by
 * being told "you cannot do that" often enough.
 *
 * So Help has a home in the social hub, where the owner asked for it, and it
 * says what the game can do without saying what the game is made of: no code, no
 * settings names, no "module". Every topic can be read aloud, because half the
 * players are listening rather than looking, and the same words are one command
 * away ("help companions") for a player who types.
 *
 * The people in the world can be asked as well: Help will hand the question to
 * whoever is standing here, and they answer from their own trade.
 */
(() => {
    'use strict';

    const clean = value => String(value == null ? '' : value).trim();
    const el = id => document.getElementById(id);

    const TOPICS = [
        {
            id: 'start',
            title: '🚪 Getting started',
            words: 'You play one hero. Walk with the direction buttons or by typing north, south, east, west, and Look to hear where you are again. '
                + 'Everything you type is also a button somewhere, so you never need to remember a command. '
                + 'Your progress is saved as you go: close the game whenever you like and it will be where you left it.'
        },
        {
            id: 'looking',
            title: '🧭 Looking and walking',
            words: 'Look describes the room you are in. Where Am I says which way the nearest landmarks are and how many steps they are. '
                + 'The ways out are always part of the answer, so you are never stuck without knowing what can be done next. '
                + 'Walking into a new place for the first time writes it on your map.'
        },
        {
            id: 'fighting',
            title: '⚔️ Fighting',
            words: 'A fight starts when a monster finds you, when a quest asks for one, or when you hunt. Attack hits the monster in front of you. '
                + 'Defend raises your guard. Flee tries to get you out, and a failed flee costs a round — so if your health is low, flee early rather than bravely. '
                + 'You can also attack a named monster when there are several: attack the wolf.'
        },
        {
            id: 'magic',
            title: '✨ Spells',
            words: 'Spells cost magic points and can fail — the better you know a spell, the less often it fails. Cast them by name: cast heal, cast shock, cast light orbs. '
                + 'Healing takes a round, so heal before you need it. Magic comes back when you rest, sleep at an inn, or pray at a temple.'
        },
        {
            id: 'things',
            title: '🎒 Items, gold and shops',
            words: 'Items shows what you carry; use, wear or drink what you need. Shops are in the towns: buy, sell, and the smith will mend what is worn. '
                + 'Gold is for the smith and the inn. Nothing in the game is sold for real money, and nothing about it is decided by who paid.'
        },
        {
            id: 'companions',
            title: '🛡️ Companions',
            words: 'Companions travel with you, fight beside you, and grow. Say companions to see them: their health, their weapon, their spells and where they are. '
                + 'You can give a companion a weapon (give sword to Anu), ask them to stay where they are (stay here), and call them back (follow me). '
                + 'If you are ever separated, ask where are you and they will tell you where they stand, how far away they are, and how to get there. '
                + 'They heal themselves when they are badly hurt, and they are never lost for good.'
        },
        {
            id: 'map',
            title: '🗺️ The realm map',
            words: 'Every place you walk into for the first time is written on your map, once, with a small chime. '
                + 'The map counts how many of the realm’s places you have found. Nothing is won or spent by it — it is only a record of how far you have walked.'
        },
        {
            id: 'people',
            title: '🤝 People, chat and friends',
            words: 'The social hub is where friends, messages and achievements live. Chat expires after five minutes and is filtered: links, threats and spam are refused. '
                + 'You can play entirely without signing in — signing in only adds chat, friends and a hero that follows you to another phone. '
                + 'If you lose your way back into your account, there is a recovery PIN you can set in settings.'
        },
        {
            id: 'hearing',
            title: '🔊 Playing by ear',
            words: 'The game can be played entirely by listening. Gesture mode turns the screen into swipes and holds with spoken answers; every panel says what it is when it opens. '
                + 'If a line goes by too fast, say again and the last few lines are repeated. '
                + 'Narration, its speed and its volume are in settings, next to the gesture controls.'
        },
        {
            id: 'stuck',
            title: '🧰 If something goes wrong',
            words: 'If a command does nothing, say help and the same things are reachable as buttons. If the game ever seems stuck mid-fight, Look will say whether a fight is still going on. '
                + 'Nothing is lost by closing and opening the game: the hero is saved before every answer you are given.'
        }
    ];

    const byId = id => TOPICS.find(topic => topic.id === id || topic.title.toLowerCase().includes(String(id || '').toLowerCase()));

    const Help = {
        topics: TOPICS,
        last: '',

        /** Say a line, in the panel and out loud, without writing it in the story. */
        say(line) {
            this.last = clean(line);
            const answer = el('help-answer');
            if (answer) answer.textContent = this.last;
            try { window.GestureAccessibility?.speak?.(this.last, false, 'system'); } catch { /* optional */ }
            return this.last;
        },

        /** Say it and write it: what a player typed deserves an answer in the log. */
        narrate(line) {
            this.say(line);
            try { window.Game?.addNarrative?.(this.last, 'system'); } catch { /* no log yet */ }
            return this.last;
        },

        /** One topic, in the panel and out loud. */
        show(topic) {
            const found = byId(topic) || byId('start');
            const panel = el('help-panel');
            if (!found) {
                this.narrate('There is no help on that. Say help to hear the list of topics.');
                return '';
            }
            this.fillTopics();
            if (panel) panel.classList.remove('hidden');
            return this.narrate(`${found.title.replace(/^\S+\s/, '')}. ${found.words}`);
        },

        fillTopics() {
            const box = el('help-topics');
            if (!box) return;
            box.innerHTML = '';
            for (const topic of TOPICS) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'menu-btn help-topic';
                button.dataset.topic = topic.id;
                button.textContent = topic.title;
                button.addEventListener('click', () => this.show(topic.id));
                box.appendChild(button);
            }
        },

        /** The whole thing, for a player who wants it all at once. */
        readAloud() {
            const all = TOPICS.map(topic => `${topic.title.replace(/^\S+\s/, '')}. ${topic.words}`).join(' ');
            const line = `Help. There are ${TOPICS.length} topics: ${TOPICS.map(topic => topic.id).join(', ')}. ${all}`;
            try { window.GestureAccessibility?.speak?.(line, false, 'system'); } catch { /* optional */ }
            const answer = el('help-answer');
            if (answer) answer.textContent = all;
            this.last = line;
            return line;
        },

        /** The list of topics, said plainly. */
        index() {
            const line = `Help. Say help and a topic: ${TOPICS.map(topic => topic.id).join(', ')}. Every one of them is also a button in the social hub.`;
            this.narrate(line);
            return line;
        },

        /** Ask whoever is standing here; they answer from their own trade. */
        askHere() {
            const game = window.Game;
            const people = game?.roomNpcs?.() || [];
            if (!people.length) {
                const line = 'There is nobody here to ask. Towns are full of people who will answer, and the Help panel knows the rest.';
                this.narrate(line);
                return line;
            }
            const person = people[0];
            const answer = this.forNpc(person);
            const line = `${person.name} says: ${answer}`;
            this.narrate(line);
            return line;
        },

        /** What a person would tell you about their own corner of the world. */
        forNpc(person) {
            const name = clean(person?.name).toLowerCase();
            const trade = clean(person?.role || person?.occupation || '').toLowerCase();
            const text = `${name} ${trade}`;
            if (/smith|forge|weapon|armour|armor/.test(text)) return 'Iron is honest work. Wear the best you can afford before you go into the wood, and bring it back to me when it is worn.';
            if (/healer|priest|temple|monk|nun/.test(text)) return 'Rest is a spell too. Pray here and your strength returns; if you are badly hurt, heal before the fight and not during it.';
            if (/merchant|shop|trader|vendor|market/.test(text)) return 'Buy what you will use before winter, not what looks fine on the shelf. And never carry more gold than you can run with.';
            if (/guard|captain|soldier|knight/.test(text)) return 'Watch the roads after dark. If something is bigger than you, run — there is no shame in it, and the road will still be here tomorrow.';
            if (/inn|tavern|keeper|barkeep/.test(text)) return 'Sit a while. A bed costs little, and a hero who has slept fights twice as well as one who has not.';
            if (/child|boy|girl|kid/.test(text)) return 'They say there is a map in the game now that counts every place you have been. I would go everywhere, if my mother let me.';
            return 'Ask me about my trade and I will tell you what I know. The rest of the world is in the Help panel, in the social hub — even I use it.';
        },

        wire() {
            el('btn-open-help')?.addEventListener?.('click', () => this.show('start'));
            el('btn-read-help')?.addEventListener?.('click', () => this.readAloud());
            el('btn-help-ask-npc')?.addEventListener?.('click', () => this.askHere());
            el('help-panel')?.querySelector?.('.close-btn')?.addEventListener?.('click', () => el('help-panel')?.classList.add('hidden'));
            this.fillTopics();
            const summary = el('social-help-summary');
            if (summary) summary.textContent = `Help: ${TOPICS.length} topics — walking, fighting, spells, items, companions, the map, people, playing by ear, and what to do if something goes wrong.`;
            const social = el('social-help-topics');
            if (social && !social.dataset.filled) {
                social.dataset.filled = '1';
                for (const topic of TOPICS) {
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.className = 'small-action-btn';
                    button.textContent = topic.title;
                    button.addEventListener('click', () => this.show(topic.id));
                    social.appendChild(button);
                }
            }
            return this;
        },

        /** The command side: help, help companions, what can I do. */
        command(text) {
            const c = clean(text).toLowerCase();
            const rest = c.replace(/^help\b/, '').trim().replace(/^(me\s+)?(with\s+)?/, '');
            if (!rest) { this.index(); return true; }
            const topic = byId(rest) || TOPICS.find(entry => entry.id.startsWith(rest) || entry.title.toLowerCase().includes(rest));
            if (topic) { this.show(topic.id); return true; }
            this.narrate(`Nothing in help is called "${rest}". Say help to hear the topics.`);
            return true;
        }
    };

    window.HelpCentre = Help;

    /** The command side, wired once. Kept apart from the page wiring so a test can install it. */
    Help.install = function () {
        Help.wire();
        const game = window.Game;
        if (!game || game.helpInstalled) return Help;
        game.helpInstalled = true;
        const oldCommand = game.processCommand.bind(game);
        game.processCommand = function (command) {
            const c = clean(command).toLowerCase();
            if (c === 'help' || c.startsWith('help ') || c === 'what can i do' || c === 'how do i play') {
                return Help.command(c === 'what can i do' || c === 'how do i play' ? 'help' : c);
            }
            return oldCommand(command);
        };
        return Help;
    };

    function start() {
        Help.install();
        // The help of a game is a feature like any other: introduced once.
        setTimeout(() => {
            window.FeatureIntro?.offer?.({
                id: 'help-796',
                title: '❓ Help, in the social hub',
                body: 'The whole game is written down in plain words — walking, fighting, spells, items, companions, the map, people, playing by ear. '
                    + 'Open the social hub and look under Help, or just say help.',
                action: 'Open help',
                run: () => Help.show('start')
            });
        }, 25000);
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
