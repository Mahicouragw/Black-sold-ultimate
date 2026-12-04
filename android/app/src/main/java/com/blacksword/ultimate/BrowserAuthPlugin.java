package com.blacksword.ultimate;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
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
    /** Where the answer is kept so a killed game process does not lose it. */
    private static final String STORE = "blacksword_browser_auth";
    /** The last answer, kept until the page has taken it. */
    private JSObject pending;
    /** The last link handed to the page, so a resume does not repeat it. */
    private String lastDelivered;

    private SharedPreferences store() {
        return getContext().getSharedPreferences(STORE, Context.MODE_PRIVATE);
    }

    /**
     * Remember the answer on disk as well as in memory.
     *
     * <p>Android may kill the game while Chrome is in front — a long account
     * chooser, a low-memory phone, a player who answers a call. The link then
     * arrives at a freshly started app that has no memory of the request, and the
     * answer used to be lost with it: the player came back to a game that was
     * still signed out and said nothing. Written down here, the answer is found
     * again by {@link #getPending} on the next start.
     */
    private void remember(JSObject payload, String link) {
        pending = payload;
        lastDelivered = link;
        try {
            store().edit()
                .putString("payload", payload == null ? null : payload.toString())
                .putString("link", link)
                .apply();
        } catch (Exception error) {
            // Storage refused: the answer is still in memory for this run.
        }
    }

    /** The answer kept on disk, if the page has not taken it yet. */
    private void loadRemembered() {
        if (pending != null) return;
        try {
            SharedPreferences prefs = store();
            String link = prefs.getString("link", null);
            String saved = prefs.getString("payload", null);
            if (link == null || saved == null) return;
            lastDelivered = link;
            pending = new JSObject(saved);
        } catch (Exception error) {
            pending = null;
        }
    }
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
        // handed over once, not once per resume — and that is remembered across
        // a restart too, so a relaunch cannot exchange the same answer twice.
        if (data.toString().equals(lastDelivered)) return;
        JSObject payload = new JSObject();
        payload.put("url", data.toString());
        // The answer may arrive as a query (?id_token=…) or a fragment
        // (#id_token=…). A fragment is not a query parameter to Android, and
        // reading only the query silently produced an answer with no token in it,
        // which the page could only treat as "still waiting for Google".
        String token = firstNonNull(data.getQueryParameter("id_token"), fragmentParameter(data, "id_token"));
        if (token != null && !token.isEmpty()) payload.put("idToken", token);
        String error = firstNonNull(data.getQueryParameter("error"), fragmentParameter(data, "error"));
        if (error != null && !error.isEmpty()) payload.put("error", error);
        // A provider that answers with an authorization code is a different flow;
        // say so instead of pretending nothing arrived.
        String code = firstNonNull(data.getQueryParameter("code"), fragmentParameter(data, "code"));
        if (code != null && !code.isEmpty() && token == null) payload.put("code", code);
        remember(payload, data.toString());
        notifyListeners("authCallback", payload);
    }

    private static String firstNonNull(String first, String second) {
        return first != null && !first.isEmpty() ? first : second;
    }

    /** Read a value that came after the # in the link, as browsers send tokens. */
    private static String fragmentParameter(Uri data, String name) {
        String fragment = data.getFragment();
        if (fragment == null || fragment.isEmpty()) return null;
        for (String pair : fragment.split("&")) {
            int split = pair.indexOf('=');
            String key = split < 0 ? pair : pair.substring(0, split);
            if (!name.equals(key)) continue;
            String value = split < 0 ? "" : pair.substring(split + 1);
            try {
                return Uri.decode(value);
            } catch (Exception error) {
                return value;
            }
        }
        return null;
    }

    /** The answer to a sign-in that arrived before the game page was listening. */
    @PluginMethod
    public void getPending(PluginCall call) {
        loadRemembered();
        JSObject answer = pending == null ? new JSObject() : pending;
        call.resolve(answer);
    }

    @PluginMethod
    public void clearPending(PluginCall call) {
        pending = null;
        try {
            store().edit().remove("payload").apply();
        } catch (Exception error) {
            // Nothing stored: nothing to clear.
        }
        call.resolve();
    }
}
