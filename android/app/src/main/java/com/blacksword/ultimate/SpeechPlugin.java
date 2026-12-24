package com.blacksword.ultimate;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Locale;
import java.util.Set;

/**
 * The phone's own voice, for narration.
 *
 * <p>A wrapped web page has no speech engine of its own, so the game's narrator
 * was silent in the app even though it spoke in a browser. Android has a speech
 * engine built in — the same one TalkBack and every other reading app uses — and
 * this exposes it to the page: one line at a time, with a start and an end for
 * each, so the game knows exactly when the narrator has finished before it plays
 * the next matching sound.
 *
 * <p>Nothing here needs TalkBack, or any accessibility service, to be switched on.
 */
@CapacitorPlugin(name = "Speech")
public class SpeechPlugin extends Plugin {

    private static final int READY_ATTEMPTS = 12;
    private static final long READY_RETRY_MS = 250;

    private final Handler main = new Handler(Looper.getMainLooper());
    private TextToSpeech engine;
    private boolean ready;

    @Override
    public void load() {
        start();
    }

    private void start() {
        engine = new TextToSpeech(getContext(), status -> {
            ready = status == TextToSpeech.SUCCESS;
            if (!ready) return;
            engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override
                public void onStart(String id) {
                    tell("speechStart", id, null, false);
                }

                @Override
                public void onDone(String id) {
                    tell("speechEnd", id, null, false);
                }

                @Override
                public void onStop(String id, boolean interrupted) {
                    // A stop means the line was cancelled; the page treats it as
                    // the end of that line either way.
                    tell("speechEnd", id, null, interrupted);
                }

                @Override
                public void onError(String id) {
                    tell("speechError", id, "engine error", false);
                }

                @Override
                public void onError(String id, int code) {
                    tell("speechError", id, "engine error " + code, false);
                }
            });
        });
    }

    private void tell(String event, String id, String error, boolean interrupted) {
        JSObject payload = new JSObject();
        payload.put("id", id);
        if (error != null) payload.put("error", error);
        if (interrupted) payload.put("interrupted", true);
        main.post(() -> notifyListeners(event, payload));
    }

    /**
     * The engine takes a moment to warm up on the first line after launch. The page
     * gets a short retry window instead of a failure it cannot do anything about.
     */
    private boolean engineReady(PluginCall call, Runnable retry, int attempt) {
        if (ready && engine != null) return true;
        if (attempt < READY_ATTEMPTS) {
            main.postDelayed(retry, READY_RETRY_MS);
            return false;
        }
        call.reject("The phone's speech engine did not start");
        return false;
    }

    @PluginMethod
    public void speak(final PluginCall call) {
        speak(call, 0);
    }

    private void speak(final PluginCall call, int attempt) {
        if (!engineReady(call, () -> speak(call, attempt + 1), attempt)) return;

        final String text = call.getString("text", "");
        if (text == null || text.trim().isEmpty()) {
            call.resolve();
            return;
        }
        final String id = call.getString("id", String.valueOf(System.nanoTime()));
        final String language = call.getString("lang", "en-US");
        final String voiceName = call.getString("voiceName", "");
        final Double rateValue = call.getDouble("rate");
        final Double pitchValue = call.getDouble("pitch");

        int available = engine.isLanguageAvailable(localeFrom(language));
        boolean missing = available == TextToSpeech.LANG_MISSING_DATA || available == TextToSpeech.LANG_NOT_SUPPORTED;
        boolean strict = Boolean.TRUE.equals(call.getBoolean("strictLanguage", false));
        if (missing && strict) {
            /**
             * 8.18.0 — a line is never read in a language it was not written in.
             *
             * <p>This used to fall back to the phone's own language, which is
             * almost always English: the owner's Telugu game was read aloud by the
             * English voice, word by word and badly, and he heard that as "only
             * the English one speaks". If the voice for this language has not been
             * installed, the honest answer is to say so and let the page offer to
             * install it — not to change his language behind his back.
             */
            JSObject answer = new JSObject();
            answer.put("spoken", false);
            answer.put("missingVoice", true);
            answer.put("language", language);
            answer.put("status", statusOf(available));
            call.resolve(answer);
            return;
        }
        if (missing) {
            // Not strict: an older caller still gets sound, in the phone's own voice.
            engine.setLanguage(Locale.getDefault());
        } else {
            engine.setLanguage(localeFrom(language));
        }
        if (voiceName != null && !voiceName.isEmpty()) {
            Voice chosen = findVoice(voiceName);
            if (chosen != null) engine.setVoice(chosen);
        }
        engine.setSpeechRate((float) clamp(rateValue == null ? 1.0 : rateValue, 0.5, 2.0));
        engine.setPitch((float) clamp(pitchValue == null ? 1.0 : pitchValue, 0.5, 1.5));

        Bundle params = new Bundle();
        params.putString(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, id);

        if (engine.speak(text, TextToSpeech.QUEUE_FLUSH, params, id) != TextToSpeech.SUCCESS) {
            call.reject("The phone's speech engine refused the line");
            return;
        }
        JSObject answer = new JSObject();
        answer.put("id", id);
        call.resolve(answer);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (engine != null) engine.stop();
        call.resolve();
    }

    @PluginMethod
    public void voices(final PluginCall call) {
        voices(call, 0);
    }

    private void voices(final PluginCall call, int attempt) {
        if (!engineReady(call, () -> voices(call, attempt + 1), attempt)) return;
        JSArray list = new JSArray();
        Set<Voice> available = engine.getVoices();
        if (available != null) {
            for (Voice voice : available) {
                if (voice == null) continue;
                JSObject entry = new JSObject();
                entry.put("name", voice.getName());
                entry.put("lang", voice.getLocale() == null ? "en-US" : voice.getLocale().toLanguageTag());
                entry.put("network", voice.isNetworkConnectionRequired());
                list.put(entry);
            }
        }
        JSObject answer = new JSObject();
        answer.put("voices", list);
        call.resolve(answer);
    }

    /** What Android says about one language: installed, downloadable, or unknown. */
    private static String statusOf(int available) {
        if (available == TextToSpeech.LANG_AVAILABLE) return "available";
        if (available == TextToSpeech.LANG_COUNTRY_AVAILABLE) return "available";
        if (available == TextToSpeech.LANG_COUNTRY_VAR_AVAILABLE) return "available";
        if (available == TextToSpeech.LANG_MISSING_DATA) return "missing-data";
        if (available == TextToSpeech.LANG_NOT_SUPPORTED) return "not-supported";
        return "unknown";
    }

    /**
     * 8.18.0 — is the voice for this language on this phone?
     *
     * <p>`missing-data` is the one that matters: the engine knows the language and
     * offers to download it, which is exactly what a player who chose Telugu needs
     * to be told, and told in his own language, once.
     */
    @PluginMethod
    public void languageStatus(final PluginCall call) {
        languageStatus(call, 0);
    }

    private void languageStatus(final PluginCall call, int attempt) {
        if (!engineReady(call, () -> languageStatus(call, attempt + 1), attempt)) return;
        String language = call.getString("language", "en-US");
        Locale wanted = localeFrom(language);
        int available = engine.isLanguageAvailable(wanted);
        int installed = 0;
        Set<Voice> voices = engine.getVoices();
        if (voices != null) {
            for (Voice voice : voices) {
                if (voice == null || voice.getLocale() == null) continue;
                if (voice.getLocale().getLanguage().equals(wanted.getLanguage())) installed++;
            }
        }
        JSObject answer = new JSObject();
        answer.put("language", language);
        answer.put("status", statusOf(available));
        answer.put("available", available >= TextToSpeech.LANG_AVAILABLE);
        answer.put("canInstall", available == TextToSpeech.LANG_MISSING_DATA || available == TextToSpeech.LANG_NOT_SUPPORTED);
        answer.put("voices", installed);
        answer.put("engine", engine.getDefaultEngine() == null ? "" : engine.getDefaultEngine());
        call.resolve(answer);
    }

    /**
     * 8.18.0 — install the voice, from inside the game.
     *
     * <p>Android keeps the voices for each language in the speech engine and lets
     * an app ask the system to fetch one. The player taps once, a system screen
     * offers the download, and the game re-checks the moment he comes back. If the
     * phone has no such screen, the voice settings are opened instead, so he is
     * never left without a next step.
     */
    @PluginMethod
    public void installVoice(PluginCall call) {
        String opened = "none";
        try {
            Intent install = new Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA);
            install.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(install);
            opened = "install";
        } catch (Exception missingInstaller) {
            opened = "none";
        }
        if ("none".equals(opened)) {
            try {
                Intent settings = new Intent("com.android.settings.TTS_SETTINGS");
                settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(settings);
                opened = "settings";
            } catch (Exception noSettings) {
                opened = "none";
            }
        }
        if ("none".equals(opened)) {
            try {
                Intent settings = new Intent(android.provider.Settings.ACTION_SETTINGS);
                settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(settings);
                opened = "settings";
            } catch (Exception noSettings) {
                opened = "none";
            }
        }
        JSObject answer = new JSObject();
        answer.put("opened", opened);
        call.resolve(answer);
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject answer = new JSObject();
        answer.put("ready", ready);
        answer.put("speaking", engine != null && engine.isSpeaking());
        call.resolve(answer);
    }

    private Voice findVoice(String name) {
        Set<Voice> available = engine.getVoices();
        if (available == null) return null;
        for (Voice voice : available) if (voice != null && name.equals(voice.getName())) return voice;
        return null;
    }

    private static Locale localeFrom(String tag) {
        try {
            Locale locale = Locale.forLanguageTag(String.valueOf(tag).replace('_', '-'));
            return locale.getLanguage().isEmpty() ? Locale.US : locale;
        } catch (Exception error) {
            return Locale.US;
        }
    }

    private static double clamp(double value, double low, double high) {
        return Math.max(low, Math.min(high, value));
    }

    @Override
    protected void handleOnDestroy() {
        if (engine != null) {
            engine.stop();
            engine.shutdown();
            engine = null;
        }
        ready = false;
    }
}
