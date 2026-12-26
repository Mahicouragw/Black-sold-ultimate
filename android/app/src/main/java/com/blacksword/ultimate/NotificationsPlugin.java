package com.blacksword.ultimate;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.os.Build;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Notifications the phone shows while the player is not looking at the game.
 *
 * <p>Two things live here, and they answer two different questions:
 *
 * <ul>
 *   <li><b>Something just arrived.</b> Another player sent a request, an
 *       invitation or a message. The game hands one sentence to {@link #show}
 *       and the phone shows it even when the game is behind another app, so the
 *       player learns about it without opening anything.</li>
 *   <li><b>A new day has begun.</b> {@link #scheduleDaily} asks Android to wake
 *       the app once a day at the hour the player chose, so the daily chest and
 *       the temple's blessing are never silently missed. This keeps working with
 *       the game closed, and after the phone restarts.</li>
 * </ul>
 *
 * <p>A tap on a notice opens the game at the part that answers it: the route the
 * page asked for comes back to the game as the {@code action} event, or through
 * {@link #takeRoute} when Android had to start the app from cold.
 */
@CapacitorPlugin(name = "Notifications", permissions = {
    @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public class NotificationsPlugin extends Plugin {

    /** The part of the game a tap asked for, until the page takes it. */
    private String lastRoute;

    @Override
    public void load() {
        Activity activity = getActivity();
        read(activity == null ? null : activity.getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        read(intent);
    }

    /**
     * Take the route out of an intent.
     *
     * <p>The extra is removed once read, so a resume does not report the same tap
     * again and reopen a panel the player has already left.
     */
    private void read(Intent intent) {
        if (intent == null) return;
        String route = intent.getStringExtra(Reminders.EXTRA_ROUTE);
        if (route != null && !route.isEmpty()) {
            intent.removeExtra(Reminders.EXTRA_ROUTE);
        } else {
            // A notice that came from the server while the game was closed is drawn
            // by Android, and a tap brings the app up with the part of the game we
            // asked for. It is kept as it came, because the same tap is also read
            // by the page's own listener; whichever arrives first, the player lands
            // in the right place.
            route = intent.getStringExtra(Reminders.EXTRA_PUSH_ROUTE);
            if (route == null || route.isEmpty()) return;
        }
        lastRoute = route;
        JSObject payload = new JSObject();
        payload.put("route", route);
        notifyListeners("action", payload);
    }

    private JSObject state() {
        boolean granted = Reminders.allowed(getContext());
        JSObject out = new JSObject();
        out.put("granted", granted);
        // Older phones grant this at install time, so there is nothing to ask.
        out.put("canAsk", Build.VERSION.SDK_INT >= 33 && !granted);
        android.content.SharedPreferences store = Reminders.store(getContext());
        out.put("armed", store.getBoolean("armed", false));
        out.put("hour", store.getInt("hour", 9));
        out.put("minute", store.getInt("minute", 0));
        out.put("language", store.getString("language", "en"));
        out.put("lastShown", store.getInt("lastShown", 0));
        out.put("today", Reminders.today());
        return out;
    }

    /** Whether the phone will show a notice at all, and the reminder's time. */
    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(state());
    }

    /** Ask once. A refusal is an answer, not a failure. */
    @PluginMethod
    public void request(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED) {
            call.resolve(state());
            return;
        }
        requestPermissionForAlias("notifications", call, "permissionCallback");
    }

    @PermissionCallback
    private void permissionCallback(PluginCall call) {
        call.resolve(state());
    }

    /** One sentence about something that has just arrived. */
    @PluginMethod
    public void show(PluginCall call) {
        String title = call.getString("title", "Black Sword");
        String body = call.getString("body", "");
        String tag = call.getString("tag", "");
        String route = call.getString("route", "");
        boolean posted = Reminders.post(getContext(), title, body, tag, route);
        JSObject out = new JSObject();
        out.put("shown", posted);
        call.resolve(out);
    }

    /** A notice named by its tag is taken away when it no longer matters. */
    @PluginMethod
    public void cancel(PluginCall call) {
        String tag = call.getString("tag", "");
        android.app.NotificationManager manager =
            (android.app.NotificationManager) getContext().getSystemService(android.content.Context.NOTIFICATION_SERVICE);
        if (manager != null && !tag.isEmpty()) manager.cancel(Math.abs(tag.hashCode()));
        call.resolve();
    }

    @PluginMethod
    public void cancelAll(PluginCall call) {
        android.app.NotificationManager manager =
            (android.app.NotificationManager) getContext().getSystemService(android.content.Context.NOTIFICATION_SERVICE);
        if (manager != null) manager.cancelAll();
        call.resolve();
    }

    /**
     * The daily reminder, at the hour the player chose, in the language they read.
     *
     * <p>This answers honestly: {@code armed} is true only when Android accepted an
     * alarm. A phone that has not allowed notices reports {@code granted:false} so
     * the page can say what is missing instead of promising a notice that will
     * never come.
     */
    @PluginMethod
    public void scheduleDaily(PluginCall call) {
        Integer hour = call.getInt("hour", 9);
        Integer minute = call.getInt("minute", 0);
        String language = call.getString("language", "en");
        Reminders.setLanguage(getContext(), language);
        boolean armed = Reminders.armDaily(getContext(), hour == null ? 9 : hour, minute == null ? 0 : minute);
        JSObject out = new JSObject();
        out.put("armed", armed);
        out.put("granted", Reminders.allowed(getContext()));
        out.put("hour", hour == null ? 9 : hour);
        out.put("minute", minute == null ? 0 : minute);
        out.put("language", language);
        call.resolve(out);
    }

    /** A test notice 30 minutes from now, so the player can close the game and hear it. */
    @PluginMethod
    public void scheduleTest(PluginCall call) {
        Integer minutes = call.getInt("minutes", 30);
        long when = Reminders.scheduleTest(getContext(), minutes == null ? 30 : minutes);
        JSObject out = new JSObject();
        out.put("armed", when > 0);
        out.put("at", when);
        out.put("granted", Reminders.allowed(getContext()));
        call.resolve(out);
    }

    /** The reminder the phone forgot, drawn now if today's has not arrived. */
    @PluginMethod
    public void catchUp(PluginCall call) {
        boolean shown = Reminders.catchUp(getContext());
        JSObject out = new JSObject();
        out.put("shown", shown);
        call.resolve(out);
    }

    @PluginMethod
    public void cancelDaily(PluginCall call) {
        Reminders.cancelDaily(getContext());
        JSObject out = new JSObject();
        out.put("armed", false);
        call.resolve(out);
    }

    /** A tap that started the app from cold, taken exactly once. */
    @PluginMethod
    public void takeRoute(PluginCall call) {
        JSObject out = new JSObject();
        out.put("route", lastRoute == null ? "" : lastRoute);
        lastRoute = null;
        call.resolve(out);
    }
}
