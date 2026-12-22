package com.tempo.planner;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationManagerCompat;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Handles the buttons on the live timer notification: Stop, Pause/Resume and
 * Done. Each button queues an action for the app; the app applies it when it is
 * open or when it next comes to the screen.
 */
public class TempoTimerActionReceiver extends BroadcastReceiver {

    public static final String ACTION_STOP_TIMER = "com.tempo.planner.action.STOP_TIMER";
    public static final String ACTION_TOGGLE_TIMER = "com.tempo.planner.action.TOGGLE_TIMER";
    public static final String ACTION_DONE_TASK = "com.tempo.planner.action.DONE_TASK";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        Context app = context.getApplicationContext();
        String actionName = intent.getAction();

        if (ACTION_STOP_TIMER.equals(actionName)) {
            cancelNotification(app);
            queue(app, "timerStop", null);
        } else if (ACTION_TOGGLE_TIMER.equals(actionName)) {
            queue(app, "timerToggle", null);
        } else if (ACTION_DONE_TASK.equals(actionName)) {
            cancelNotification(app);
            String taskId = intent.getStringExtra("taskId");
            if (taskId != null && !taskId.isEmpty()) queue(app, "timerTaskDone", taskId);
        }
    }

    private static void cancelNotification(Context app) {
        try {
            NotificationManagerCompat.from(app).cancel(TempoTimerPlugin.NOTIFICATION_ID);
        } catch (Exception ignored) {
            // The notification is already gone.
        }
    }

    private static void queue(Context app, String type, String taskId) {
        try {
            JSONObject action = new JSONObject();
            action.put("type", type);
            if (taskId != null) action.put("taskId", taskId);
            WidgetStore.queueAction(app, action);
        } catch (JSONException ignored) {
            // Nothing else to do.
        }
    }
}
