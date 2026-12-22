package com.blacksword.ultimate;

import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

/**
 * The shell around the game.
 *
 * <p>Three things happen here that a browser cannot do: the update system is
 * given the chance to clean up and to look for a newer build, the page is told
 * it may play sound without a tap first (the opening story asks for music
 * immediately, and a wrapped page is otherwise silent until the player touches
 * something), and the native plugins are registered. The browser sign-in plugin
 * is what lets Google run in Chrome and come back to the app by itself, and the
 * notifications plugin is what lets the phone say that something is waiting.
 */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdatePlugin.class);
        registerPlugin(GoogleAuthPlugin.class);
        registerPlugin(BrowserAuthPlugin.class);
        registerPlugin(SpeechPlugin.class);
        // Notices that arrive while the game is behind another app, and the once
        // a day reminder that Android wakes the app for.
        registerPlugin(NotificationsPlugin.class);
        // The phone's own speech recogniser, with the microphone asked for only at
        // the moment the player taps the voice button.
        registerPlugin(SpeechInputPlugin.class);
        super.onCreate(savedInstanceState);

        UpdateManager.AppActivityHolder.set(this);

        // A notice from the server is drawn by Android while no page is running, so
        // the row it belongs to has to exist before anything else happens.
        Reminders.prepare(this);
        // A reminder the phone forgot is drawn the moment the game is opened, so a
        // day is never lost to a battery saver that killed the alarm.
        Reminders.catchUp(this);

        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            WebSettings settings = webView.getSettings();
            // The opening story plays its music as soon as the page loads.
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setDomStorageEnabled(true);
            settings.setJavaScriptEnabled(true);
        }

        UpdateManager.get(this).onAppStarted();
    }

    @Override
    public void onResume() {
        super.onResume();
        UpdateManager.AppActivityHolder.set(this);
        // Returning from the "install unknown apps" screen resumes the download.
        UpdateManager.get(this).onAppResumed();
    }

    @Override
    public void onDestroy() {
        UpdateManager.AppActivityHolder.set(null);
        super.onDestroy();
    }
}
