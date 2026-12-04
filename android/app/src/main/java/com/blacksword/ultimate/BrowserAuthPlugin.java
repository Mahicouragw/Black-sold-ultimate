package com.blacksword.ultimate;

import android.content.Intent;
import android.net.Uri;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Google sign-in through the phone's own browser.
 *
 * <p>Google refuses to run its sign-in inside a wrapped web view, and the
 * account sheet Android offers is part of the app rather than the browser. The
 * player asked for Chrome: this plugin opens the sign-in page as an ordinary
 * Chrome tab, and the page returns through the {@code blacksword://auth-callback}
 * link declared on MainActivity. The link arrives in {@link #handleOnNewIntent}
 * and is handed to the page as the {@code authCallback} event, so the game comes
 * back with the player signed in and nothing else to tap.
 *
 * <p>The token in the link is a Google ID token for this account only. It is
 * short lived, it is not stored by the app, and the page hands it straight to
 * Firebase.
 */
@CapacitorPlugin(name = "BrowserAuth")
public class BrowserAuthPlugin extends Plugin {

    private static final String SCHEME = "blacksword";
    /** The last answer, kept until the page has taken it. */
    private JSObject pending;
    /** The last link handed to the page, so a resume does not repeat it. */
    private String lastDelivered;
    /** Browsers to try, in the order a player expects to find their Google account. */
    private static final String[] BROWSERS = {"com.android.chrome", "com.chrome.beta", "org.chromium.chrome"};

    /** Open a https page in Chrome, or in any browser when Chrome is absent. */
    @PluginMethod
    public void open(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || !url.startsWith("https://")) {
            call.reject("Only a secure https page can be opened in the browser");
            return;
        }
        Intent view = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        view.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        view.addCategory(Intent.CATEGORY_BROWSABLE);
        // Chrome first: the player's accounts and their Google session live
        // there, so the account chooser is the one they expect to see.
        for (String browser : BROWSERS) {
            Intent chrome = new Intent(view);
            chrome.setPackage(browser);
            if (start(chrome)) {
                JSObject answer = new JSObject();
                answer.put("opened", browser);
                call.resolve(answer);
                return;
            }
        }
        // No Chrome, or this phone keeps Chrome hidden: any browser will do.
        if (start(view)) {
            JSObject answer = new JSObject();
            answer.put("opened", "browser");
            call.resolve(answer);
            return;
        }
        call.reject("No browser is installed on this phone");
    }

    private boolean start(Intent intent) {
        try {
            getContext().startActivity(intent);
            return true;
        } catch (Exception error) {
            return false;
        }
    }

    /** True when this phone can open a browser page. */
    @PluginMethod
    public void available(PluginCall call) {
        JSObject answer = new JSObject();
        Intent view = new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com"));
        answer.put("browser", view.resolveActivity(getContext().getPackageManager()) != null);
        call.resolve(answer);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        deliver(intent);
    }

    @Override
    protected void handleOnStart() {
        // A cold start straight from the link: the launch intent holds the answer.
        // The same launch intent is offered again on every later resume, and the
        // answer is handed over once.
        if (getActivity() != null) deliver(getActivity().getIntent());
    }

    /** Hand a blacksword:// link from the browser back to the game page. */
    private void deliver(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (data == null || !SCHEME.equalsIgnoreCase(String.valueOf(data.getScheme()))) return;
        if (!"auth-callback".equalsIgnoreCase(String.valueOf(data.getHost()))) return;
        // Android offers the launch intent again on every resume. One answer is
        // handed over once, not once per resume.
        if (data.toString().equals(lastDelivered)) return;
        lastDelivered = data.toString();
        JSObject payload = new JSObject();
        payload.put("url", data.toString());
        String token = data.getQueryParameter("id_token");
        if (token != null && !token.isEmpty()) payload.put("idToken", token);
        String error = data.getQueryParameter("error");
        if (error != null && !error.isEmpty()) payload.put("error", error);
        pending = payload;
        notifyListeners("authCallback", payload);
    }

    /** The answer to a sign-in that arrived before the game page was listening. */
    @PluginMethod
    public void getPending(PluginCall call) {
        JSObject answer = pending == null ? new JSObject() : pending;
        call.resolve(answer);
    }

    @PluginMethod
    public void clearPending(PluginCall call) {
        pending = null;
        call.resolve();
    }
}
