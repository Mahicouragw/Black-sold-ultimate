package com.blacksword.ultimate;

import android.content.Intent;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInStatusCodes;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.tasks.Task;

/**
 * Google sign-in for the installed app.
 *
 * <p>Google will not run its account chooser inside a wrapped web view — the
 * page's own button is refused there. So the app asks Android instead: the
 * player gets Google's account sheet, picks the account they want, and is back
 * in the game with a token the page hands to Firebase. The email is never kept
 * by the app; it is only read back from the account the player chose.
 *
 * <p>The page passes the web client ID from the owner's Firebase project; the
 * Android client for this package must be registered in the same project with
 * this build's signing fingerprint, which the release notes spell out.
 */
@CapacitorPlugin(name = "GoogleAuth")
public class GoogleAuthPlugin extends Plugin {

    private static final int REQUEST_SIGN_IN = 43121;

    private PluginCall waiting;
    private GoogleSignInClient client;

    @PluginMethod
    public void signIn(PluginCall call) {
        String webClientId = call.getString("clientId", "");
        if (webClientId == null || webClientId.trim().isEmpty()) {
            call.reject("No Google client configured for the app");
            return;
        }
        if (waiting != null) {
            call.reject("A Google sign-in is already open");
            return;
        }
        waiting = call;
        GoogleSignInOptions options = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestIdToken(webClientId.trim())
                .requestEmail()
                .build();
        client = GoogleSignIn.getClient(getContext(), options);
        // A stale account would be reused silently; signing out first always
        // shows the chooser, which is what "choose an account" means.
        client.signOut().addOnCompleteListener(task -> {
            try {
                getActivity().startActivityForResult(client.getSignInIntent(), REQUEST_SIGN_IN);
            } catch (Exception error) {
                PluginCall pending = waiting;
                waiting = null;
                if (pending != null) pending.reject("Google sign-in could not open on this device");
            }
        });
    }

    @PluginMethod
    public void signOut(PluginCall call) {
        if (client != null) {
            client.signOut().addOnCompleteListener(task -> call.resolve());
        } else {
            call.resolve();
        }
    }

    protected void handleOnActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode != REQUEST_SIGN_IN) return;
        PluginCall call = waiting;
        waiting = null;
        if (call == null) return;

        Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(data);
        try {
            GoogleSignInAccount account = task.getResult(ApiException.class);
            String token = account == null ? null : account.getIdToken();
            if (token == null || token.isEmpty()) {
                call.reject("Google did not return a sign-in token");
                return;
            }
            JSObject answer = new JSObject();
            answer.put("idToken", token);
            answer.put("email", account.getEmail());
            call.resolve(answer);
        } catch (ApiException error) {
            int code = error.getStatusCode();
            if (code == GoogleSignInStatusCodes.SIGN_IN_CANCELLED) {
                call.reject("Google sign-in was cancelled");
            } else if (code == com.google.android.gms.common.api.CommonStatusCodes.SIGN_IN_REQUIRED) {
                call.reject("No Google account is signed in on this device");
            } else if (code == 10) {
                // DEVELOPER_ERROR: the build's package and signing certificate are not
                // registered as an Android app in the Google project yet.
                call.reject("Google sign-in is not registered for this build yet");
            } else if (code == 7) {
                call.reject("Google sign-in needs a network connection");
            } else {
                call.reject("Google sign-in failed (" + code + ")");
            }
        }
    }
}
