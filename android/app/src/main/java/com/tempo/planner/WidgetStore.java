package com.tempo.planner;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import java.util.Date;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Shared storage between the web app, the widget providers and the notification
 * actions. The web app owns the data; widgets only flip a task and queue an
 * action that the web app applies the next time it is active.
 */
final class WidgetStore {

    private static final String PREFS = "tempo_widget";
    private static final String KEY_SNAPSHOT = "snapshot";
    private static final String KEY_ACTIONS = "pending_actions";
    private static final String KEY_LAUNCH_VIEW = "launch_view";
    private static final String KEY_LAUNCH_ACTION = "launch_action";
    private static final String KEY_LAUNCH_WIDGET_ID = "launch_widget_id";
    private static final String KEY_CONFIG_PREFIX = "widget_cfg_";
    private static final String KEY_SHARED_TEXT = "shared_text";

    private WidgetStore() {}

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static synchronized String getSnapshot(Context context) {
        return prefs(context).getString(KEY_SNAPSHOT, "");
    }

    static synchronized void saveSnapshot(Context context, String snapshot) {
        if (snapshot == null || snapshot.isEmpty()) return;
        try {
            new JSONObject(snapshot);
        } catch (JSONException e) {
            return;
        }
        prefs(context).edit().putString(KEY_SNAPSHOT, snapshot).apply();
        updateAll(context);
    }

    static synchronized void toggleTask(Context context, String taskId) {
        if (taskId == null) return;
        String raw = getSnapshot(context);
        if (raw.isEmpty()) return;
        try {
            JSONObject snapshot = new JSONObject(raw);
            // WidgetLogic moves the task between the pending and completed groups and
            // keeps today's rows, next-day rows, timeline items and smart filters in step.
            Boolean nextDone = WidgetLogic.applyTaskToggle(snapshot, taskId, new Date());
            if (nextDone == null) return;
            prefs(context).edit().putString(KEY_SNAPSHOT, snapshot.toString()).apply();
            JSONObject action = new JSONObject();
            action.put("type", "toggle");
            action.put("taskId", taskId);
            action.put("done", nextDone.booleanValue());
            appendAction(context, action);
            updateAll(context);
        } catch (JSONException e) {
            // Ignore a broken cache; the app rebuilds it on the next sync.
        }
    }

    /** Queue an action (from the timer notification or a widget) for the web app to apply. */
    static synchronized void queueAction(Context context, JSONObject action) {
        if (action == null) return;
        appendAction(context, action);
    }

    /** Flip one habit for today in the snapshot, then queue the change for the app. */
    static synchronized void toggleHabit(Context context, String habitId, String date) {
        if (habitId == null || habitId.isEmpty()) return;
        String raw = getSnapshot(context);
        if (raw.isEmpty()) return;
        try {
            JSONObject snapshot = new JSONObject(raw);
            // WidgetLogic updates the detail text, done count, heatmap days and goal progress.
            Boolean nextDone = WidgetLogic.applyHabitToggle(snapshot, habitId, date);
            if (nextDone == null) return;
            prefs(context).edit().putString(KEY_SNAPSHOT, snapshot.toString()).apply();
            JSONObject action = new JSONObject();
            action.put("type", "habit");
            action.put("habitId", habitId);
            action.put("date", date == null ? "" : date);
            appendAction(context, action);
            updateAll(context);
        } catch (JSONException e) {
            // Ignore a broken cache; the app rebuilds it on the next sync.
        }
    }

    static synchronized void setSharedText(Context context, String text) {
        if (text == null || text.trim().isEmpty()) return;
        prefs(context).edit().putString(KEY_SHARED_TEXT, text.trim()).apply();
    }

    static synchronized String takeSharedText(Context context) {
        String text = prefs(context).getString(KEY_SHARED_TEXT, "");
        if (text != null && !text.isEmpty()) {
            prefs(context).edit().remove(KEY_SHARED_TEXT).apply();
        }
        return text == null ? "" : text;
    }

    private static void appendAction(Context context, JSONObject action) {
        String raw = prefs(context).getString(KEY_ACTIONS, "");
        JSONArray actions;
        try {
            actions = raw.isEmpty() ? new JSONArray() : new JSONArray(raw);
        } catch (JSONException e) {
            actions = new JSONArray();
        }
        actions.put(action);
        if (actions.length() > 200) {
            JSONArray trimmed = new JSONArray();
            for (int i = actions.length() - 200; i < actions.length(); i++) {
                trimmed.put(actions.opt(i));
            }
            actions = trimmed;
        }
        prefs(context).edit().putString(KEY_ACTIONS, actions.toString()).apply();
    }

    static synchronized String takeActions(Context context) {
        String raw = prefs(context).getString(KEY_ACTIONS, "[]");
        prefs(context).edit().putString(KEY_ACTIONS, "[]").apply();
        return raw == null || raw.isEmpty() ? "[]" : raw;
    }

    static synchronized void setLaunch(Context context, String view, String action, int widgetId) {
        SharedPreferences.Editor editor = prefs(context).edit();
        if (view != null && !view.isEmpty()) editor.putString(KEY_LAUNCH_VIEW, view);
        if (action != null && !action.isEmpty()) editor.putString(KEY_LAUNCH_ACTION, action);
        if (widgetId > 0) editor.putInt(KEY_LAUNCH_WIDGET_ID, widgetId);
        else editor.remove(KEY_LAUNCH_WIDGET_ID);
        editor.apply();
    }

    static synchronized String[] takeLaunch(Context context) {
        SharedPreferences p = prefs(context);
        String view = p.getString(KEY_LAUNCH_VIEW, "");
        String action = p.getString(KEY_LAUNCH_ACTION, "");
        int widgetId = p.getInt(KEY_LAUNCH_WIDGET_ID, 0);
        if (!view.isEmpty() || !action.isEmpty() || widgetId > 0) {
            p.edit().remove(KEY_LAUNCH_VIEW).remove(KEY_LAUNCH_ACTION).remove(KEY_LAUNCH_WIDGET_ID).apply();
        }
        return new String[] { view == null ? "" : view, action == null ? "" : action, String.valueOf(widgetId) };
    }

    /** Per-instance settings for one home-screen widget (countdown and task list widgets). */
    static synchronized JSONObject getWidgetConfig(Context context, int appWidgetId) {
        String raw = prefs(context).getString(KEY_CONFIG_PREFIX + appWidgetId, "");
        if (raw == null || raw.isEmpty()) return null;
        try {
            return new JSONObject(raw);
        } catch (JSONException e) {
            return null;
        }
    }

    static synchronized String getWidgetConfigValue(Context context, int appWidgetId, String key, String fallback) {
        JSONObject config = getWidgetConfig(context, appWidgetId);
        String value = config == null ? "" : config.optString(key, "");
        return value == null || value.isEmpty() ? fallback : value;
    }

    static synchronized void saveWidgetOption(Context context, int appWidgetId, String key, String value) {
        saveWidgetConfigValue(context, appWidgetId, key, value == null ? "" : value);
    }

    static synchronized String getWidgetCountdownId(Context context, int appWidgetId) {
        return getWidgetConfigValue(context, appWidgetId, "countdownId", "");
    }

    static synchronized void saveWidgetCountdown(Context context, int appWidgetId, String countdownId) {
        saveWidgetConfigValue(context, appWidgetId, "countdownId", countdownId == null ? "" : countdownId);
    }

    private static void saveWidgetConfigValue(Context context, int appWidgetId, String key, String value) {
        if (appWidgetId <= 0) return;
        JSONObject config = getWidgetConfig(context, appWidgetId);
        if (config == null) config = new JSONObject();
        try {
            config.put(key, value);
            config.put("updatedAt", System.currentTimeMillis());
        } catch (JSONException e) {
            return;
        }
        prefs(context).edit().putString(KEY_CONFIG_PREFIX + appWidgetId, config.toString()).apply();
    }

    static synchronized String getWidgetTaskFilter(Context context, int appWidgetId) {
        return getWidgetConfigValue(context, appWidgetId, "taskFilter", "all");
    }

    static synchronized void saveWidgetTaskFilter(Context context, int appWidgetId, String taskFilter) {
        saveWidgetConfigValue(context, appWidgetId, "taskFilter", taskFilter == null || taskFilter.isEmpty() ? "all" : taskFilter);
    }

    /** Per-widget option getters for the other widgets. */
    static String getWidgetHabitFilter(Context context, int appWidgetId) {
        return getWidgetConfigValue(context, appWidgetId, "habitFilter", "all");
    }

    static String getWidgetTimelineFilter(Context context, int appWidgetId) {
        return getWidgetConfigValue(context, appWidgetId, "timelineFilter", "all");
    }

    static String getWidgetGoalId(Context context, int appWidgetId) {
        return getWidgetConfigValue(context, appWidgetId, "goalId", "all");
    }

    static boolean getWidgetMoneyShowFree(Context context, int appWidgetId) {
        return !"0".equals(getWidgetConfigValue(context, appWidgetId, "moneyShowFree", "1"));
    }

    static int getWidgetHeatmapDays(Context context, int appWidgetId) {
        return "30".equals(getWidgetConfigValue(context, appWidgetId, "heatmapDays", "7")) ? 30 : 7;
    }

    static synchronized void deleteWidgetConfig(Context context, int appWidgetId) {
        prefs(context).edit().remove(KEY_CONFIG_PREFIX + appWidgetId).apply();
    }

    static void updateAll(Context context) {
        Context app = context.getApplicationContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(app);
        int[] todayIds = manager.getAppWidgetIds(new ComponentName(app, TodayWidgetProvider.class));
        for (int id : todayIds) TodayWidgetProvider.render(app, manager, id);
        int[] habitIds = manager.getAppWidgetIds(new ComponentName(app, HabitsWidgetProvider.class));
        for (int id : habitIds) HabitsWidgetProvider.render(app, manager, id);
        int[] countdownIds = manager.getAppWidgetIds(new ComponentName(app, CountdownWidgetProvider.class));
        for (int id : countdownIds) CountdownWidgetProvider.render(app, manager, id);
        int[] timelineIds = manager.getAppWidgetIds(new ComponentName(app, TimelineWidgetProvider.class));
        for (int id : timelineIds) TimelineWidgetProvider.render(app, manager, id);
        int[] moneyIds = manager.getAppWidgetIds(new ComponentName(app, MoneyWidgetProvider.class));
        for (int id : moneyIds) MoneyWidgetProvider.render(app, manager, id);
        int[] goalsIds = manager.getAppWidgetIds(new ComponentName(app, GoalsWidgetProvider.class));
        for (int id : goalsIds) GoalsWidgetProvider.render(app, manager, id);
        int[] taskListIds = manager.getAppWidgetIds(new ComponentName(app, TaskListWidgetProvider.class));
        for (int id : taskListIds) TaskListWidgetProvider.render(app, manager, id);
        int[] heatmapIds = manager.getAppWidgetIds(new ComponentName(app, HeatmapWidgetProvider.class));
        for (int id : heatmapIds) HeatmapWidgetProvider.render(app, manager, id);
    }
}
