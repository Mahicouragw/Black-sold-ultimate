package com.blacksword.ultimate;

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

        int available = engine.setLanguage(localeFrom(language));
        if (available == TextToSpeech.LANG_MISSING_DATA || available == TextToSpeech.LANG_NOT_SUPPORTED) {
            // Fall back to the device's own language rather than going silent.
            engine.setLanguage(Locale.getDefault());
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
