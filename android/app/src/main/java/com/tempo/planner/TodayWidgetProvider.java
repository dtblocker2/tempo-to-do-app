package com.tempo.planner;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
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
    private static final int DEFAULT_ROWS = 5;
    private static final int MAX_ROWS = 12;
    private static final int HEADER_DP = 74;
    private static final int ROW_DP = 24;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) render(context, appWidgetManager, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        render(context, appWidgetManager, appWidgetId);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent == null) return;
        if (ACTION_TOGGLE.equals(intent.getAction())) {
            WidgetStore.toggleTask(context, intent.getStringExtra(EXTRA_TASK_ID));
        } else if (isDateChange(intent.getAction())) {
            renderOwn(context, TodayWidgetProvider.class);
        }
    }

    static boolean isDateChange(String action) {
        return Intent.ACTION_DATE_CHANGED.equals(action)
            || Intent.ACTION_TIME_CHANGED.equals(action)
            || Intent.ACTION_TIMEZONE_CHANGED.equals(action);
    }

    /** Redraw every instance of one widget provider after a date, clock or time zone change. */
    static void renderOwn(Context context, Class<?> provider) {
        Context app = context.getApplicationContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(app);
        int[] ids = manager.getAppWidgetIds(new ComponentName(app, provider));
        if (provider == TodayWidgetProvider.class) {
            for (int id : ids) TodayWidgetProvider.render(app, manager, id);
        } else if (provider == HabitsWidgetProvider.class) {
            for (int id : ids) HabitsWidgetProvider.render(app, manager, id);
        } else if (provider == CountdownWidgetProvider.class) {
            for (int id : ids) CountdownWidgetProvider.render(app, manager, id);
        } else if (provider == TimelineWidgetProvider.class) {
            for (int id : ids) TimelineWidgetProvider.render(app, manager, id);
        } else if (provider == MoneyWidgetProvider.class) {
            for (int id : ids) MoneyWidgetProvider.render(app, manager, id);
        } else if (provider == GoalsWidgetProvider.class) {
            for (int id : ids) GoalsWidgetProvider.render(app, manager, id);
        } else if (provider == TaskListWidgetProvider.class) {
            for (int id : ids) TaskListWidgetProvider.render(app, manager, id);
        } else if (provider == HeatmapWidgetProvider.class) {
            for (int id : ids) HeatmapWidgetProvider.render(app, manager, id);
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

    static String todayKey() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    /**
     * Date-based data for the real current day: the snapshot itself on the
     * snapshot date, or its saved next-day data after midnight. Null when the
     * snapshot is older than that and needs a refresh from the app.
     */
    static JSONObject dayData(JSONObject snapshot) {
        if (snapshot == null) return null;
        String today = todayKey();
        if (today.equals(snapshot.optString("date", ""))) return snapshot;
        JSONObject nextDay = snapshot.optJSONObject("nextDay");
        if (nextDay != null && today.equals(nextDay.optString("date", ""))) return nextDay;
        return null;
    }

    /** Older snapshots have no nextDay object; the timeline keeps its own next-day list. */
    static boolean isFresh(JSONObject snapshot) {
        if (dayData(snapshot) != null) return true;
        if (snapshot == null) return false;
        return todayKey().equals(snapshot.optString("timelineNextDate", ""));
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

    /**
     * How many rows fit in this widget instance's current height. Falls back to
     * the default count when the launcher gives no size.
     */
    static int maxRows(AppWidgetManager manager, int appWidgetId, int defaultRows, int maxRows, int headerDp, int rowDp) {
        Bundle options = manager != null ? manager.getAppWidgetOptions(appWidgetId) : null;
        int minHeight = options != null ? options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0) : 0;
        if (minHeight <= 0) return defaultRows;
        int rows = (minHeight - headerDp) / Math.max(1, rowDp);
        if (rows < 1) rows = 1;
        return Math.min(maxRows, rows);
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
        WidgetStyle style = WidgetStyle.fromSnapshot(ctx, snapshot);
        style.apply(views, ctx, manager, appWidgetId, R.id.widget_today_accent, R.id.widget_today_title);
        views.setTextColor(R.id.widget_today_date, style.muted);
        views.setTextColor(R.id.widget_today_empty, style.muted);
        views.setTextColor(R.id.widget_today_more, style.accent);
        style.textSize(views, R.id.widget_today_date, 12f);
        style.textSize(views, R.id.widget_today_empty, 13f);
        style.textSize(views, R.id.widget_today_more, 11f);
        views.setViewVisibility(R.id.widget_today_add, style.quickActions ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.widget_today_focus, style.quickActions ? View.VISIBLE : View.GONE);
        style.textSize(views, R.id.widget_today_add, 12f);
        style.textSize(views, R.id.widget_today_focus, 12f);
        views.setInt(R.id.widget_today_add, "setBackgroundColor", style.accent);
        views.setTextColor(R.id.widget_today_add, style.onAccent);
        views.setInt(R.id.widget_today_focus, "setBackgroundColor", style.accent);
        views.setTextColor(R.id.widget_today_focus, style.onAccent);
        JSONObject day = dayData(snapshot);
        if (day == null) {
            views.setViewVisibility(R.id.widget_today_date, View.VISIBLE);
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

        views.setTextViewText(R.id.widget_today_date, prettyDate(todayKey()));
        if (!style.details) views.setViewVisibility(R.id.widget_today_date, View.GONE);
        JSONArray tasks = day.optJSONArray("tasks");
        int total = day.optInt("taskCount", tasks != null ? tasks.length() : 0);
        int rowLimit = maxRows(manager, appWidgetId, DEFAULT_ROWS, MAX_ROWS, HEADER_DP, ROW_DP);
        int shown = 0;

        if (tasks != null) {
            for (int i = 0; i < tasks.length() && shown < rowLimit; i++) {
                JSONObject task = tasks.optJSONObject(i);
                if (task == null) continue;
                String id = task.optString("id", "");
                String title = task.optString("title", "Untitled task");
                String time = task.optString("time", "");
                boolean done = task.optBoolean("done", false);

                RemoteViews row = new RemoteViews(ctx.getPackageName(), R.layout.widget_task_row);
                style.row(row, R.id.widget_task_row, R.id.widget_task_title);
                style.textSize(row, R.id.widget_task_check, 18f);
                style.textSize(row, R.id.widget_task_title, 14f);
                style.textSize(row, R.id.widget_task_time, 11f);
                row.setTextViewText(R.id.widget_task_check, done ? "✓" : "○");
                row.setTextColor(R.id.widget_task_check, done ? style.done : style.accent);
                row.setTextViewText(R.id.widget_task_title, title);
                row.setTextColor(R.id.widget_task_title, done ? style.done : style.text);
                row.setTextViewText(R.id.widget_task_time, time);
                row.setTextColor(R.id.widget_task_time, style.muted);
                row.setViewVisibility(R.id.widget_task_time, time.isEmpty() || !style.details ? View.GONE : View.VISIBLE);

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
