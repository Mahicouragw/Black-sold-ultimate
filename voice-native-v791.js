/* 7.91.0 — the microphone works inside the installed game.
 *
 * The voice button used the browser's own speech recognition, which a wrapped
 * page does not have. Inside the app the button therefore said "not supported by
 * this browser" and nothing else, while the phone underneath had a perfectly good
 * recogniser.
 *
 * On a phone the button now asks Android to listen, in the language the player
 * chose for commands. The microphone is asked for at the moment of the first tap —
 * not at start-up, not in the background — and a refusal is answered with one
 * sentence and the typed command box, which keeps working.
 *
 * A browser without the app is untouched: there the browser's own recognition is
 * still what runs.
 */
(() => {
    'use strict';

    const plugin = () => {
        const found = window.Capacitor?.Plugins?.SpeechInput;
        return found && typeof found.start === 'function' ? found : null;
    };

    const clean = value => String(value == null ? '' : value).trim();
    const el = id => document.getElementById(id);

    const NativeVoice = {
        listening: false,
        wired: false,

        button() {
            return el('btn-voice-command');
        },

        status(text) {
            const box = el('voice-command-status');
            if (box) box.textContent = text;
        },

        /** The one sentence a refusal deserves, said and shown. */
        refused() {
            const line = 'The phone has not allowed the microphone for this game. You can allow it in the phone\'s settings, or type your command instead.';
            this.status(line);
            try { window.GestureAccessibility?.speak?.(line, true, 'system'); } catch { /* optional */ }
        },

        async toggle() {
            const service = plugin();
            const commands = window.VoiceCommands;
            if (!service || !commands) return;
            if (this.listening) {
                try { await service.stop(); } catch { /* already stopped */ }
                this.wireEnd();
                return;
            }
            try {
                const answer = await service.start({ language: commands.language || 'en-IN' });
                if (answer?.refused) { this.refused(); return; }
                if (answer?.available === false) {
                    const line = 'This phone has no speech recogniser. The typed command box still works.';
                    this.status(line);
                    try { window.GestureAccessibility?.speak?.(line, true, 'system'); } catch { /* optional */ }
                    return;
                }
                this.listening = true;
                const button = this.button();
                if (button) button.textContent = 'Listening…';
                this.status('Listening for one game command…');
            } catch {
                this.status('Listening could not start. The typed command box still works.');
            }
        },

        wireEnd() {
            this.listening = false;
            const button = this.button();
            if (button) button.textContent = '🎙 Voice';
        },

        /** Exactly what the browser version did with a heard command. */
        heard(raw) {
            const commands = window.VoiceCommands;
            if (!commands) return;
            const text = clean(raw);
            if (!text) {
                this.status('I did not catch a command. Tap the microphone and say it once more.');
                return;
            }
            const command = commands.translate(text);
            const box = el('cmd-input');
            if (box) box.value = command;
            this.status(`Heard: ${text}. Command: ${command}.`);
            el('voice-command-panel')?.classList.add('hidden');
            try { window.Game?.processCommand?.(command); } catch { /* the game will say */ }
        },

        wire() {
            if (this.wired) return this;
            const service = plugin();
            if (!service || !window.VoiceCommands) return this;
            this.wired = true;
            const commands = window.VoiceCommands;
            commands.toggle = () => { void this.toggle(); };
            try {
                service.addListener('result', payload => {
                    this.wireEnd();
                    this.heard(payload?.text);
                });
                service.addListener('error', payload => {
                    this.wireEnd();
                    const line = clean(payload?.detail) || 'Listening stopped. Tap the microphone to try again, or type the command.';
                    this.status(line);
                    try { window.GestureAccessibility?.speak?.(line, true, 'system'); } catch { /* optional */ }
                });
                service.addListener('endOfSpeech', () => this.wireEnd());
            } catch { /* listeners are a courtesy; the button still works */ }
            return this;
        },

        start() {
            // The voice module builds itself on DOM ready; wait for it rather than
            // guess at the order the two scripts happened to load in.
            let tries = 0;
            const attempt = () => {
                if (this.wire().wired) return;
                if (++tries > 40) return;
                setTimeout(attempt, 250);
            };
            attempt();
        }
    };

    window.NativeVoice = NativeVoice;

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => NativeVoice.start());
    else NativeVoice.start();
})();
