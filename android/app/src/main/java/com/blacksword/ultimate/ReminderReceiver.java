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
        Reminders.showDaily(context);
    }
}
