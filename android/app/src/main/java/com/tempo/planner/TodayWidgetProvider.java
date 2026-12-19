package com.tempo.planner;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.view.View;
import android.widget.RemoteViews;
import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Home-screen widget with today's and overdue tasks. Checkboxes toggle tasks. */
public class TodayWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_TOGGLE = "com.tempo.planner.action.TOGGLE_TASK";
    public static final String EXTRA_TASK_ID = "taskId";
    private static final int MAX_ROWS = 5;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) render(context, appWidgetManager, id);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ACTION_TOGGLE.equals(intent.getAction())) {
            WidgetStore.toggleTask(context, intent.getStringExtra(EXTRA_TASK_ID));
        }
    }

    static PendingIntent openApp(Context context, String view, String action, int requestCode) {
        return openApp(context, view, action, requestCode, 0);
    }

    static PendingIntent openApp(Context context, String view, String action, int requestCode, int widgetId) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (view != null) intent.putExtra("tempo_view", view);
        if (action != null) intent.putExtra("tempo_action", action);
        if (widgetId > 0) intent.putExtra("tempo_widget_id", widgetId);
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    static String prettyDate(String dateKey) {
        try {
            Date date = new SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(dateKey);
            if (date != null) return new SimpleDateFormat("EEE, d MMM", Locale.getDefault()).format(date);
        } catch (ParseException ignored) {
            // fall through
        }
        return dateKey;
    }

    static boolean isFresh(JSONObject snapshot) {
        if (snapshot == null) return false;
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        return today.equals(snapshot.optString("date", ""));
    }

    static JSONObject readSnapshot(Context context) {
        String raw = WidgetStore.getSnapshot(context);
        if (raw == null || raw.isEmpty()) return null;
        try {
            return new JSONObject(raw);
        } catch (JSONException e) {
            return null;
        }
    }

    /** Non-overlapping request-code ranges keep task and habit taps from replacing each other. */
    static int requestCode(String prefix, String id, int base) {
        return base + ((prefix + id).hashCode() & 0x7FFFFFFF) % 100000;
    }

    static void render(Context context, AppWidgetManager manager, int appWidgetId) {
        Context ctx = context.getApplicationContext();
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_today);
        views.setOnClickPendingIntent(R.id.widget_today_header, openApp(ctx, "today", null, 1001));
        views.setOnClickPendingIntent(R.id.widget_today_add, openApp(ctx, "today", "quickAdd", 1002));
        views.setOnClickPendingIntent(R.id.widget_today_focus, openApp(ctx, "focus", "startFocus", 1003));
        views.removeAllViews(R.id.widget_today_rows);
        views.setViewVisibility(R.id.widget_today_empty, View.GONE);
        views.setViewVisibility(R.id.widget_today_more, View.GONE);

        JSONObject snapshot = readSnapshot(ctx);
        WidgetStyle style = WidgetStyle.fromSnapshot(snapshot);
        style.apply(views, R.id.widget_today_root, R.id.widget_today_accent, R.id.widget_today_title);
        views.setTextColor(R.id.widget_today_date, style.muted);
        views.setTextColor(R.id.widget_today_empty, style.muted);
        views.setTextColor(R.id.widget_today_more, style.accent);
        views.setInt(R.id.widget_today_add, "setBackgroundColor", style.accent);
        views.setTextColor(R.id.widget_today_add, style.onAccent);
        views.setInt(R.id.widget_today_focus, "setBackgroundColor", style.accent);
        views.setTextColor(R.id.widget_today_focus, style.onAccent);
        if (!isFresh(snapshot)) {
            views.setTextViewText(
                R.id.widget_today_date,
                new SimpleDateFormat("EEE, d MMM", Locale.getDefault()).format(new Date())
            );
            views.setTextViewText(
                R.id.widget_today_empty,
                snapshot == null ? "Open Tempo to set up your widget." : "Open Tempo to refresh today’s tasks."
            );
            views.setViewVisibility(R.id.widget_today_empty, View.VISIBLE);
            manager.updateAppWidget(appWidgetId, views);
            return;
        }

        views.setTextViewText(R.id.widget_today_date, prettyDate(snapshot.optString("date", "")));
        JSONArray tasks = snapshot.optJSONArray("tasks");
        int total = snapshot.optInt("taskCount", tasks != null ? tasks.length() : 0);
        int shown = 0;

        if (tasks != null) {
            for (int i = 0; i < tasks.length() && shown < MAX_ROWS; i++) {
                JSONObject task = tasks.optJSONObject(i);
                if (task == null) continue;
                String id = task.optString("id", "");
                String title = task.optString("title", "Untitled task");
                String time = task.optString("time", "");
                boolean done = task.optBoolean("done", false);

                RemoteViews row = new RemoteViews(ctx.getPackageName(), R.layout.widget_task_row);
                row.setTextViewText(R.id.widget_task_check, done ? "✓" : "○");
                row.setTextColor(R.id.widget_task_check, done ? style.done : style.accent);
                row.setTextViewText(R.id.widget_task_title, title);
                row.setTextColor(R.id.widget_task_title, done ? style.done : style.text);
                row.setTextViewText(R.id.widget_task_time, time);
                row.setTextColor(R.id.widget_task_time, style.muted);
                row.setViewVisibility(R.id.widget_task_time, time.isEmpty() ? View.GONE : View.VISIBLE);

                row.setOnClickPendingIntent(R.id.widget_task_row, openApp(ctx, "today", null, requestCode("open:", id, 100000)));

                Intent toggle = new Intent(ctx, TodayWidgetProvider.class);
                toggle.setAction(ACTION_TOGGLE);
                toggle.putExtra(EXTRA_TASK_ID, id);
                PendingIntent togglePi = PendingIntent.getBroadcast(
                    ctx,
                    requestCode("toggle:", id, 300000),
                    toggle,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                row.setOnClickPendingIntent(R.id.widget_task_check, togglePi);

                views.addView(R.id.widget_today_rows, row);
                shown++;
            }
        }

        if (total == 0) {
            views.setTextViewText(R.id.widget_today_empty, "All clear for today.");
            views.setViewVisibility(R.id.widget_today_empty, View.VISIBLE);
        } else if (total > shown) {
            int more = total - shown;
            views.setTextViewText(
                R.id.widget_today_more,
                "+" + more + " more " + (more == 1 ? "task" : "tasks") + " · tap to open"
            );
            views.setViewVisibility(R.id.widget_today_more, View.VISIBLE);
        }

        manager.updateAppWidget(appWidgetId, views);
    }
}
