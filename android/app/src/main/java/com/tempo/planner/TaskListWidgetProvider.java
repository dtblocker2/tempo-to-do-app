package com.tempo.planner;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public class TaskListWidgetProvider extends AppWidgetProvider {

    private static final int MAX_ROWS = 6;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) render(context, appWidgetManager, id);
    }

    static void render(Context context, AppWidgetManager manager, int appWidgetId) {
        Context ctx = context.getApplicationContext();
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_tasklist);
        views.setOnClickPendingIntent(R.id.widget_tasklist_header, TodayWidgetProvider.openApp(ctx, "today", null, 1061));
        views.removeAllViews(R.id.widget_tasklist_rows);
        views.setViewVisibility(R.id.widget_tasklist_empty, View.GONE);

        JSONObject snapshot = TodayWidgetProvider.readSnapshot(ctx);
        WidgetStyle style = WidgetStyle.fromSnapshot(snapshot);
        style.apply(views, R.id.widget_tasklist_root, R.id.widget_tasklist_accent, R.id.widget_tasklist_title);
        views.setTextColor(R.id.widget_tasklist_date, style.muted);
        views.setTextColor(R.id.widget_tasklist_empty, style.muted);
        if (!TodayWidgetProvider.isFresh(snapshot)) {
            views.setTextViewText(R.id.widget_tasklist_date,
                snapshot == null ? "Open Tempo to set up your widget." : "Open Tempo to refresh tasks.");
            views.setViewVisibility(R.id.widget_tasklist_empty, View.VISIBLE);
            manager.updateAppWidget(appWidgetId, views);
            return;
        }

        views.setTextViewText(R.id.widget_tasklist_date, new SimpleDateFormat("EEE, d MMM", Locale.getDefault()).format(new Date()));

        JSONArray tasks = snapshot.optJSONArray("allTasks");
        int shown = 0;
        if (tasks != null) {
            for (int i = 0; i < tasks.length() && shown < MAX_ROWS; i++) {
                JSONObject t = tasks.optJSONObject(i);
                if (t == null) continue;
                String id = t.optString("id", "");
                String title = t.optString("title", "Task");
                String time = t.optString("time", "");
                String colorStr = t.optString("color", "#4F6EF7");
                int color;
                try { color = Color.parseColor(colorStr); } catch (Exception e) { color = Color.parseColor("#4F6EF7"); }

                RemoteViews row = new RemoteViews(ctx.getPackageName(), R.layout.widget_task_row);
                row.setTextViewText(R.id.widget_task_check, "○");
                row.setTextColor(R.id.widget_task_check, style.accent);
                row.setTextViewText(R.id.widget_task_title, title);
                row.setTextColor(R.id.widget_task_title, style.text);
                row.setTextViewText(R.id.widget_task_time, time);
                row.setTextColor(R.id.widget_task_time, style.muted);
                row.setViewVisibility(R.id.widget_task_time, time.isEmpty() ? View.GONE : View.VISIBLE);
                row.setOnClickPendingIntent(R.id.widget_task_row, TodayWidgetProvider.openApp(ctx, "today", null, TodayWidgetProvider.requestCode("open:", id, 100000)));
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
        }

        if (shown == 0) {
            views.setTextViewText(R.id.widget_tasklist_empty, "No pending tasks.");
            views.setViewVisibility(R.id.widget_tasklist_empty, View.VISIBLE);
        }
        manager.updateAppWidget(appWidgetId, views);
    }
}