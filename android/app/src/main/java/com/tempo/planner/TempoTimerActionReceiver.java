package com.tempo.planner;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationManagerCompat;
import org.json.JSONException;
import org.json.JSONObject;

/** Handles the Stop button on the live timer notification. */
public class TempoTimerActionReceiver extends BroadcastReceiver {

    public static final String ACTION_STOP_TIMER = "com.tempo.planner.action.STOP_TIMER";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !ACTION_STOP_TIMER.equals(intent.getAction())) return;
        Context app = context.getApplicationContext();
        try {
            NotificationManagerCompat.from(app).cancel(TempoTimerPlugin.NOTIFICATION_ID);
        } catch (Exception ignored) {
            // The notification is already gone.
        }
        try {
            JSONObject action = new JSONObject();
            action.put("type", "timerStop");
            WidgetStore.queueAction(app, action);
        } catch (JSONException ignored) {
            // Nothing else to do.
        }
    }
}
