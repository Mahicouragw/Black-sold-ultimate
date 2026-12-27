package com.blacksword.ultimate;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * The once-a-day reminder arriving.
 *
 * <p>Android wakes the app here whether the game is open, in the background or
 * closed; all this does is draw the one sentence the player asked for. It keeps
 * no state of its own, so a missed alarm costs nothing.
 */
public class ReminderReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null) return;
        if (intent != null && Reminders.KIND_TEST.equals(intent.getStringExtra(Reminders.EXTRA_KIND))) {
            // The 30-minute test notice. It keeps no state and touches no daily reminder.
            Reminders.postTest(context);
            return;
        }
        // Draw today's sentence, then set tomorrow's alarm. A chain of one alarm
        // at a time is what survives Doze: Android refuses to defer an alarm the
        // player can see in the clock, and each one sets the next.
        // Whether the sentence was drawn or the phone has not allowed notices, the
        // alarm for tomorrow is set again: the first day after the player allows
        // them must not also be lost. When notices are refused the reminder waits
        // and the game says it in words the next time it is opened.
        Reminders.showDaily(context);
        Reminders.rearm(context);
    }
}
