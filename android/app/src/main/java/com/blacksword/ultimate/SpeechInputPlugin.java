package com.blacksword.ultimate;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.util.ArrayList;

/**
 * Speaking a command, through the phone's own speech recogniser.
 *
 * <p>A wrapped page has no browser speech recognition: the game's microphone
 * button could therefore only ever say "not supported by this browser" inside the
 * installed app. This hands the job to Android, which has had a recogniser all
 * along and can be told which language to listen for.
 *
 * <p>The microphone is asked for at the moment the player taps the button — never
 * at start-up, and never in the background. A refusal costs nothing: the typed
 * command box beside the button still works, and the game says so in one sentence
 * rather than showing an error.
 */
@CapacitorPlugin(name = "SpeechInput", permissions = {
    @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO })
})
public class SpeechInputPlugin extends Plugin implements RecognitionListener {

    private SpeechRecognizer recognizer;

    private void ensureRecognizer() {
        if (recognizer != null) return;
        recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
        recognizer.setRecognitionListener(this);
    }

    private JSObject report() {
        JSObject out = new JSObject();
        out.put("available", SpeechRecognizer.isRecognitionAvailable(getContext()));
        out.put("granted", getPermissionState("microphone") == PermissionState.GRANTED);
        return out;
    }

    /** Whether this phone can listen at all, and whether the player has agreed. */
    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(report());
    }

    /** Start listening. The microphone is asked for here, on the first tap. */
    @PluginMethod
    public void start(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "microphoneCallback");
            return;
        }
        listen(call);
    }

    @PermissionCallback
    private void microphoneCallback(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            JSObject out = report();
            out.put("refused", true);
            call.resolve(out);
            return;
        }
        listen(call);
    }

    private void listen(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Voice input needs the game to be open.");
            return;
        }
        final String language = call.getString("language", "en-IN");
        activity.runOnUiThread(() -> {
            try {
                if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
                    JSObject out = report();
                    out.put("available", false);
                    call.resolve(out);
                    return;
                }
                ensureRecognizer();
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, language);
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
                recognizer.startListening(intent);
                JSObject out = report();
                out.put("listening", true);
                call.resolve(out);
            } catch (Exception error) {
                call.reject("Voice input could not start on this phone.", error);
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Activity activity = getActivity();
        if (activity != null && recognizer != null) {
            activity.runOnUiThread(() -> { try { recognizer.stopListening(); } catch (Exception ignored) { } });
        }
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (recognizer != null) {
            try { recognizer.destroy(); } catch (Exception ignored) { }
            recognizer = null;
        }
    }

    /* ---------- what the recogniser says back ---------- */

    private void send(String event, String text, String detail) {
        JSObject out = new JSObject();
        out.put("text", text == null ? "" : text);
        if (detail != null) out.put("detail", detail);
        notifyListeners(event, out);
    }

    @Override
    public void onResults(Bundle results) {
        ArrayList<String> heard = results == null ? null : results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        send("result", heard == null || heard.isEmpty() ? "" : heard.get(0), null);
    }

    @Override
    public void onError(int error) {
        String message;
        switch (error) {
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                message = "I did not catch a command. Tap the microphone and say it once more, or type it.";
                break;
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                message = "The phone has not allowed the microphone for this game yet.";
                break;
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                message = "Listening needs a connection just now. The typed command box still works.";
                break;
            default:
                message = "Listening stopped. Tap the microphone to try again, or type the command.";
        }
        send("error", "", message);
    }

    @Override
    public void onEndOfSpeech() {
        send("endOfSpeech", "", null);
    }

    @Override
    public void onReadyForSpeech(Bundle params) { }

    @Override
    public void onBeginningOfSpeech() { }

    @Override
    public void onRmsChanged(float rmsdB) { }

    @Override
    public void onBufferReceived(byte[] buffer) { }

    @Override
    public void onEvent(int eventType, Bundle params) { }

    @Override
    public void onPartialResults(Bundle partialResults) { }
}
