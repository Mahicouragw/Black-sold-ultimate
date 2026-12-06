package com.blacksword.ultimate;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import java.util.Calendar;

/**
 * The one place the app draws a notification, and the one place it sets the
 * daily reminder.
 *
 * <p>A player should never have to open the game to be told that something is
 * waiting. Two kinds of notice leave this class:
 *
 * <ul>
 *   <li>a notice about something that has just arrived — another player's
 *       request, an invitation, a message. It names who and what, and tapping it
 *       opens the part of the game that answers it;</li>
 *   <li>the daily reminder, one sentence a day at the hour the player chose. It
 *       is set with Android's own alarm, so it arrives whether the game is open
 *       or closed, and it is armed again after the phone restarts.</li>
 * </ul>
 *
 * <p>Nothing here talks to a server: the phone is asked to remember one time of
 * day, and Android wakes the app to say it.
 */
final class Reminders {

    /**
     * Notices about other players.
     *
     * <p>The name has a "2" in it for a reason. Android keeps a channel's
     * importance for ever: once a channel has been made, changing the importance
     * in a later build has no effect at all. The first channel was made quiet (a
     * notice arrived in the shade with no banner), so a notice that comes from
     * the server now has a channel of its own that can be loud from the start —
     * a banner over whatever the player is doing, with sound and vibration.
     */
    static final String CHANNEL_NOTICES = "blacksword_notices_v2";
    /** The channel the first build made, kept only so it can be removed. */
    private static final String CHANNEL_NOTICES_OLD = "blacksword_notices";
    /** The once-a-day reminder. */
    static final String CHANNEL_DAILY = "blacksword_daily";

    static final String EXTRA_ROUTE = "blacksword_notice_route";
    /**
     * The part of the game a notice from the server asks for.
     *
     * <p>A notice that Android draws by itself keeps the values we sent with it,
     * and a tap hands them back to the app as they were named — so this is the
     * plain word "route", the same word the sender uses.
     */
    static final String EXTRA_PUSH_ROUTE = "route";
    static final String EXTRA_TAG = "blacksword_notice_tag";

    static final String STORE = "blacksword_notifications";

    static final int REQUEST_DAILY = 4711;
    static final int ID_DAILY = 4712;

    private Reminders() {
    }

    static SharedPreferences store(Context context) {
        return context.getSharedPreferences(STORE, Context.MODE_PRIVATE);
    }

    /** Whether the player has let the app post notifications. */
    static boolean allowed(Context context) {
        if (Build.VERSION.SDK_INT < 33) return true;      // asked at install time on older phones
        return context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED;
    }

    private static NotificationManager manager(Context context) {
        return (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
    }

    private static void ensureChannel(Context context, String id, String name, String description, int importance) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = manager(context);
        if (manager == null) return;
        if (manager.getNotificationChannel(id) != null) return;
        NotificationChannel channel = new NotificationChannel(id, name, importance);
        channel.setDescription(description);
        channel.enableVibration(true);
        // A notice about another player is worth a banner over whatever is on the
        // screen; that is what "high" means to Android.
        channel.setShowBadge(true);
        manager.createNotificationChannel(channel);
    }

    /**
     * Make sure the notices channel exists, and is the loud one.
     *
     * <p>Called when the app starts, before the page has done anything, because a
     * notice that comes from the server is drawn by Android itself while the game
     * is closed: by then the channel must already be there. The old, quiet
     * channel is removed so the player does not see two "Game notices" rows in
     * Android's settings.
     */
    static void prepare(Context context) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = manager(context);
        if (manager == null) return;
        try { manager.deleteNotificationChannel(CHANNEL_NOTICES_OLD); } catch (Exception ignored) { /* it was never there */ }
        ensureChannel(context, CHANNEL_NOTICES, "Game notices",
            "Requests, invitations and messages from other players.", NotificationManager.IMPORTANCE_HIGH);
    }

    private static PendingIntent openIntent(Context context, String route, String tag, int id) {
        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        open.putExtra(EXTRA_ROUTE, route == null ? "" : route);
        open.putExtra(EXTRA_TAG, tag == null ? "" : tag);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(context, id, open, flags);
    }

    private static Notification build(Context context, String channel, String title, String body, PendingIntent content) {
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(context, channel)
            : new Notification.Builder(context);
        builder.setSmallIcon(R.drawable.ic_notice)
            .setContentTitle(title == null ? "Black Sword" : title)
            .setContentText(body == null ? "" : body)
            .setStyle(new Notification.BigTextStyle().bigText(body == null ? "" : body))
            .setAutoCancel(true);
        if (content != null) builder.setContentIntent(content);
        return builder.build();
    }

    /**
     * Post a notice about something that just arrived.
     *
     * @return true when the phone accepted it; false when the player has not
     *         allowed notifications, which the game then says out loud in words
     *         instead of failing silently.
     */
    static boolean post(Context context, String title, String body, String tag, String route) {
        if (!allowed(context)) return false;
        NotificationManager manager = manager(context);
        if (manager == null) return false;
        ensureChannel(context, CHANNEL_NOTICES, "Game notices",
            "Requests, invitations and messages from other players.", NotificationManager.IMPORTANCE_HIGH);
        int id = tag == null || tag.isEmpty() ? 1 : Math.abs(tag.hashCode());
        manager.notify(id, build(context, CHANNEL_NOTICES, title, body, openIntent(context, route, tag, id)));
        return true;
    }

    private static PendingIntent dailyIntent(Context context) {
        Intent intent = new Intent(context, ReminderReceiver.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(context, REQUEST_DAILY, intent, flags);
    }

    /** The next time the clock reads this hour and minute. */
    static long nextTime(int hour, int minute) {
        Calendar when = Calendar.getInstance();
        when.set(Calendar.HOUR_OF_DAY, Math.max(0, Math.min(23, hour)));
        when.set(Calendar.MINUTE, Math.max(0, Math.min(59, minute)));
        when.set(Calendar.SECOND, 0);
        when.set(Calendar.MILLISECOND, 0);
        if (when.getTimeInMillis() <= System.currentTimeMillis()) {
            when.add(Calendar.DAY_OF_YEAR, 1);
        }
        return when.getTimeInMillis();
    }

    /** Ask Android to wake the app once a day at this time, from now on. */
    static boolean armDaily(Context context, int hour, int minute) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return false;
        PendingIntent pending = dailyIntent(context);
        alarms.cancel(pending);
        // Inexact repeating needs no special permission on any Android version,
        // and a daily reminder does not have to be to the second.
        alarms.setInexactRepeating(AlarmManager.RTC_WAKEUP, nextTime(hour, minute),
            AlarmManager.INTERVAL_DAY, pending);
        store(context).edit()
            .putInt("hour", hour)
            .putInt("minute", minute)
            .putBoolean("armed", true)
            .apply();
        return true;
    }

    static void cancelDaily(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms != null) alarms.cancel(dailyIntent(context));
        store(context).edit().putBoolean("armed", false).apply();
    }

    /** After a restart the alarm is gone from Android's memory; set it again. */
    static void rearm(Context context) {
        SharedPreferences prefs = store(context);
        if (!prefs.getBoolean("armed", false)) return;
        armDaily(context, prefs.getInt("hour", 9), prefs.getInt("minute", 0));
    }

    /** The daily sentence. It is about the day, not about one particular thing. */
    static void showDaily(Context context) {
        if (!allowed(context)) return;
        NotificationManager manager = manager(context);
        if (manager == null) return;
        ensureChannel(context, CHANNEL_DAILY, "Daily reminder",
            "One sentence a day, at the hour you chose.", NotificationManager.IMPORTANCE_DEFAULT);
        manager.notify(ID_DAILY, build(context, CHANNEL_DAILY,
            "A new day in the Black Sword world",
            "Your daily chest and the temple's blessing are ready. Open the game to collect them.",
            openIntent(context, "notifications", "daily-reminder", ID_DAILY)));
    }
}
