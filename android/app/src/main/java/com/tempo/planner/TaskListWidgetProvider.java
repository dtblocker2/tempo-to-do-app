package com.tempo.planner;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import org.json.JSONObject;

/**
 * Task list widget. Each instance picks its own list, built-in filter or smart
 * filter (stored in WidgetStore), while the shared style comes from the app
 * snapshot settings. Tapping the header or a row opens that list or filter in
 * the app.
 */
public class TaskListWidgetProvider extends AppWidgetProvider {

    private static final int DEFAULT_ROWS = 6;
    private static final int MAX_ROWS = 12;
    private static final int HEADER_DP = 76;
    private static final int ROW_DP = 24;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) render(context, appWidgetManager, id);
    }

    @Override
    public void onDeleted(Context context, int[] appWidgetIds) {
        for (int id : appWidgetIds) WidgetStore.deleteWidgetConfig(context, id);
        super.onDeleted(context, appWidgetIds);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        render(context, appWidgetManager, appWidgetId);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && TodayWidgetProvider.isDateChange(intent.getAction())) {
            TodayWidgetProvider.renderOwn(context, TaskListWidgetProvider.class);
        }
    }

    static int configRequestCode(int appWidgetId) {
        return TodayWidgetProvider.requestCode("tcfg:", String.valueOf(appWidgetId), 710000);
    }

    /** Pending intent that opens the app on the same list or filter this widget shows. */
    static PendingIntent openTarget(Context ctx, int appWidgetId, String filter) {
        return TodayWidgetProvider.openApp(
            ctx,
            "tasks",
            filter,
            TodayWidgetProvider.requestCode("topen:" + filter + ":", String.valueOf(appWidgetId), 720000)
        );
    }

    static void render(Context context, AppWidgetManager manager, int appWidgetId) {
        Context ctx = context.getApplicationContext();
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_tasklist);
        views.removeAllViews(R.id.widget_tasklist_rows);
        views.setViewVisibility(R.id.widget_tasklist_empty, View.GONE);

        JSONObject snapshot = TodayWidgetProvider.readSnapshot(ctx);
        String filter = WidgetStore.getWidgetTaskFilter(ctx, appWidgetId);
        views.setOnClickPendingIntent(R.id.widget_tasklist_header, openTarget(ctx, appWidgetId, filter));
        views.setOnClickPendingIntent(
            R.id.widget_tasklist_config,
            TodayWidgetProvider.openApp(ctx, "widget-config", "taskfilter", configRequestCode(appWidgetId), appWidgetId)
        );

        WidgetStyle style = WidgetStyle.fromSnapshot(ctx, snapshot);
        style.apply(views, ctx, manager, appWidgetId, R.id.widget_tasklist_accent, R.id.widget_tasklist_title);
        views.setTextColor(R.id.widget_tasklist_date, style.muted);
        views.setTextColor(R.id.widget_tasklist_empty, style.muted);
        views.setTextColor(R.id.widget_tasklist_config, style.accent);
        style.textSize(views, R.id.widget_tasklist_date, 12f);
        style.textSize(views, R.id.widget_tasklist_empty, 13f);
        style.textSize(views, R.id.widget_tasklist_config, 11f);
        views.setViewVisibility(R.id.widget_tasklist_config, View.VISIBLE);
        if (!style.details) views.setViewVisibility(R.id.widget_tasklist_date, View.GONE);

        JSONObject day = TodayWidgetProvider.dayData(snapshot);
        if (day == null) {
            views.setTextViewText(R.id.widget_tasklist_title, WidgetLogic.filterLabel(snapshot, filter));
            views.setViewVisibility(R.id.widget_tasklist_date, View.VISIBLE);
            views.setTextViewText(R.id.widget_tasklist_date,
                snapshot == null ? "Open Tempo to set up your widget." : "Open Tempo to refresh tasks.");
            views.setViewVisibility(R.id.widget_tasklist_empty, View.VISIBLE);
            views.setTextViewText(R.id.widget_tasklist_empty, "Tap Change to pick a list or filter.");
            manager.updateAppWidget(appWidgetId, views);
            return;
        }

        String today = TodayWidgetProvider.todayKey();
        boolean useNextIds = day != snapshot;
        views.setTextViewText(R.id.widget_tasklist_title, WidgetLogic.filterLabel(snapshot, filter));
        views.setTextViewText(R.id.widget_tasklist_date, new SimpleDateFormat("EEE, d MMM", Locale.getDefault()).format(new Date()));

        List<JSONObject> matched = WidgetLogic.filterTasks(snapshot, filter, today, useNextIds);
        int rowLimit = TodayWidgetProvider.maxRows(manager, appWidgetId, DEFAULT_ROWS, MAX_ROWS, HEADER_DP, ROW_DP);
        int shown = 0;
        for (JSONObject t : matched) {
            if (shown >= rowLimit) break;
            String id = t.optString("id", "");
            String title = t.optString("title", "Task");
            boolean done = t.optBoolean("done", false);
            // Relabel pending rows for the real day so "No time" becomes "Overdue" after midnight.
            String time = done ? "Done" : WidgetLogic.pendingTime(t, today, false);
            String colorStr = t.optString("color", "#4F6EF7");
            int color;
            try { color = Color.parseColor(colorStr); } catch (Exception e) { color = Color.parseColor("#4F6EF7"); }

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
            row.setOnClickPendingIntent(R.id.widget_task_row, openTarget(ctx, appWidgetId, filter));
            Intent toggle = new Intent(ctx, TodayWidgetProvider.class);
            toggle.setAction(TodayWidgetProvider.ACTION_TOGGLE);
            toggle.putExtra(TodayWidgetProvider.EXTRA_TASK_ID, id);
            PendingIntent togglePi = PendingIntent.getBroadcast(
                ctx,
                TodayWidgetProvider.requestCode("toggle:", id, 300000),
                toggle,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            row.setOnClickPendingIntent(R.id.widget_task_check, togglePi);
            views.addView(R.id.widget_tasklist_rows, row);
            shown++;
        }

        if (shown == 0) {
            String empty;
            if ("completed".equals(filter)) {
                empty = "No completed tasks.";
            } else if (!WidgetLogic.hasFilterTarget(snapshot, filter)) {
                empty = "List or filter not found. Tap Change.";
            } else {
                empty = "No tasks in this view.";
            }
            views.setTextViewText(R.id.widget_tasklist_empty, empty);
            views.setViewVisibility(R.id.widget_tasklist_empty, View.VISIBLE);
        }
        manager.updateAppWidget(appWidgetId, views);
    }
}
