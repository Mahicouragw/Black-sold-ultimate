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
import android.media.AudioAttributes;
import android.net.Uri;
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
    static final String CHANNEL_NOTICES = "blacksword_notices_v3";
    /** The channels earlier builds made, kept only so they can be removed. */
    private static final String CHANNEL_NOTICES_OLD = "blacksword_notices";
    private static final String CHANNEL_NOTICES_V2 = "blacksword_notices_v2";
    /** The once-a-day reminder, with the game's own chime. */
    static final String CHANNEL_DAILY = "blacksword_daily_v2";
    private static final String CHANNEL_DAILY_OLD = "blacksword_daily";
    /** The game's own sound (res/raw/blacksword_chime.wav), for every game notice. */
    static final int SOUND_RES = R.raw.blacksword_chime;
    /** Extra on the alarm intent: which kind of alarm woke the receiver. */
    static final String EXTRA_KIND = "blacksword_alarm_kind";
    static final String KIND_TEST = "test";
    static final int REQUEST_TEST = 4713;
    static final int ID_TEST = 4714;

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
        // The game's own chime, not the phone's default. Android reads the sound
        // only when the channel is created, which is why every channel that
        // needs it has its own new id.
        channel.setSound(gameSound(context), new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build());
        manager.createNotificationChannel(channel);
    }

    /** The Uri of the game's own chime, as Android needs it to play it. */
    static Uri gameSound(Context context) {
        return Uri.parse("android.resource://" + context.getPackageName() + "/" + SOUND_RES);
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
        for (String old : new String[]{CHANNEL_NOTICES_OLD, CHANNEL_NOTICES_V2, CHANNEL_DAILY_OLD}) {
            try { manager.deleteNotificationChannel(old); } catch (Exception ignored) { /* it was never there */ }
        }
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

    /**
     * Ask Android to wake the app at this time tomorrow, and every day after.
     *
     * <p>An inexact repeating alarm is the polite way to ask and the wrong way to
     * keep a promise: Android is free to defer it for hours, and on a phone in
     * deep sleep it can be deferred for days, which is a reminder that never
     * arrives. This arms one alarm at a time with {@link AlarmManager#setAlarmClock}
     * — the class Android exempts from Doze because the player can see it in the
     * alarm icon — and the receiver arms tomorrow's alarm as soon as it draws
     * today's. If a phone refuses that, the exact-with-idle form is used, and only
     * then the inexact repeat as a last resort.
     */
    static boolean armDaily(Context context, int hour, int minute) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return false;
        PendingIntent pending = dailyIntent(context);
        alarms.cancel(pending);
        long when = nextTime(hour, minute);
        boolean armed = false;
        try {
            android.app.AlarmManager.AlarmClockInfo info =
                new android.app.AlarmManager.AlarmClockInfo(when, openIntent(context, "notifications", "daily-reminder", ID_DAILY));
            alarms.setAlarmClock(info, pending);
            armed = true;
        } catch (Exception ignored) { armed = false; }
        if (!armed) {
            try {
                if (Build.VERSION.SDK_INT >= 23) {
                    alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pending);
                    armed = true;
                }
            } catch (Exception ignored) { armed = false; }
        }
        if (!armed) {
            try {
                alarms.setInexactRepeating(AlarmManager.RTC_WAKEUP, when, AlarmManager.INTERVAL_DAY, pending);
                armed = true;
            } catch (Exception ignored) { armed = false; }
        }
        store(context).edit()
            .putInt("hour", hour)
            .putInt("minute", minute)
            .putBoolean("armed", armed)
            .putLong("nextAt", when)
            .apply();
        return armed;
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

    /**
     * A test notice at a fixed delay, drawn by Android with the game closed.
     *
     * <p>Used by the Settings "test" button: the player closes the game and the
     * notice still arrives on time, which is the thing the daily reminder relies on.
     */
    static long scheduleTest(Context context, int minutes) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        long when = System.currentTimeMillis() + Math.max(1, minutes) * 60_000L;
        if (alarms == null) return 0L;
        Intent intent = new Intent(context, ReminderReceiver.class);
        intent.putExtra(EXTRA_KIND, KIND_TEST);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pending = PendingIntent.getBroadcast(context, REQUEST_TEST, intent, flags);
        alarms.cancel(pending);
        // setAlarmClock fires on time even in deep sleep, like the daily reminder.
        alarms.setAlarmClock(new AlarmManager.AlarmClockInfo(when, openIntent(context, "notifications", "test-notification", ID_TEST)), pending);
        return when;
    }

    /** The test notice itself, with the game's chime. */
    static boolean postTest(Context context) {
        return post(context, "Black Sword test notification",
            "Notifications are working. This is the game's own sound.", "test-notification", "notifications");
    }

    /** Remember the language the daily sentence is written in. */
    static void setLanguage(Context context, String language) {
        String chosen = language == null ? "en" : language.trim().toLowerCase();
        if (chosen.length() > 2) chosen = chosen.substring(0, 2);
        if (!chosen.equals("te") && !chosen.equals("hi")) chosen = "en";
        store(context).edit().putString("language", chosen).apply();
    }

    /** The day the reminder last reached the player, as year*10000+month*100+day. */
    static int today() {
        Calendar now = Calendar.getInstance();
        return now.get(Calendar.YEAR) * 10000 + (now.get(Calendar.MONTH) + 1) * 100 + now.get(Calendar.DAY_OF_MONTH);
    }

    /**
     * The daily sentence, in the language the player chose.
     *
     * <p>The reminder used to arrive in English only, which is half a reminder for
     * a player who reads Telugu. The words are the same three sentences the page
     * uses, kept here so they can be drawn by Android with no page running.
     */
    static String[] dailyWords(Context context) {
        String language = store(context).getString("language", "en");
        if ("te".equals(language)) {
            return new String[]{
                "బ్లాక్ స్వోర్డ్ ప్రపంచంలో కొత్త రోజు",
                "మీ రోజువారీ పెట్టె, దేవాలయ ఆశీర్వాదం సిద్ధంగా ఉన్నాయి. తీసుకోవడానికి ఆటను తెరవండి."
            };
        }
        if ("hi".equals(language)) {
            return new String[]{
                "ब्लैक स्वॉर्ड की दुनिया में नया दिन",
                "आपका रोज़ का संदूक और मंदिर का आशीर्वाद तैयार है। लेने के लिए खेल खोलें।"
            };
        }
        return new String[]{
            "A new day in the Black Sword world",
            "Your daily chest and the temple's blessing are ready. Open the game to collect them."
        };
    }

    /**
     * The daily reminder, drawn now.
     *
     * @return true when it was posted, false when the phone has not allowed
     *         notices — the page then says so in words instead of failing quietly.
     */
    static boolean showDaily(Context context) {
        if (!allowed(context)) return false;
        // One sentence a day. An alarm and the app being opened can both want to
        // draw it; whichever comes first keeps it, and the day is never doubled.
        if (store(context).getInt("lastShown", 0) == today()) return false;
        NotificationManager manager = manager(context);
        if (manager == null) return false;
        ensureChannel(context, CHANNEL_DAILY, "Daily reminder",
            "One sentence a day, at the hour you chose.", NotificationManager.IMPORTANCE_HIGH);
        String[] words = dailyWords(context);
        manager.notify(ID_DAILY, build(context, CHANNEL_DAILY, words[0], words[1],
            openIntent(context, "notifications", "daily-reminder", ID_DAILY)));
        store(context).edit().putInt("lastShown", today()).apply();
        return true;
    }

    /**
     * The reminder the phone forgot.
     *
     * <p>An alarm can be lost: a manufacturer's battery saver, a phone left in a
     * drawer, an update that cleared the alarms. A player should not lose a day
     * to that. When the app is opened and the chosen hour has already passed
     * today and nothing has been shown today, the reminder is drawn at once — the
     * same sentence, in the same language, that the alarm would have drawn.
     */
    static boolean catchUp(Context context) {
        SharedPreferences prefs = store(context);
        if (!prefs.getBoolean("armed", false)) return false;
        if (prefs.getInt("lastShown", 0) == today()) return false;
        int hour = prefs.getInt("hour", 9), minute = prefs.getInt("minute", 0);
        Calendar now = Calendar.getInstance();
        Calendar due = Calendar.getInstance();
        due.set(Calendar.HOUR_OF_DAY, hour);
        due.set(Calendar.MINUTE, minute);
        due.set(Calendar.SECOND, 0);
        due.set(Calendar.MILLISECOND, 0);
        if (now.before(due)) return false;      // the alarm has not been due yet today
        return showDaily(context);
    }
}
