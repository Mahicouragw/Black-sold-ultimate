package com.blacksword.ultimate;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Android has restarted, and every alarm it was holding is gone.
 *
 * <p>A player who turns the daily reminder on expects it to keep arriving. This
 * sets it again from the time the player chose, and does nothing at all when the
 * reminder was never turned on.
 */
public class ReminderBootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
            || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            Reminders.rearm(context);
        }
    }
}
