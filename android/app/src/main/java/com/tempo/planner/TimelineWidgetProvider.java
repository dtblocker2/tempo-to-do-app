package com.tempo.planner;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Home-screen widget with today's timeline: timed items first, then all-day items. */
public class TimelineWidgetProvider extends AppWidgetProvider {

    private static final int MAX_ROWS = 8;
    private static final int DEFAULT_ROWS = 3;
    private static final int HEADER_HEIGHT_DP = 62;
    private static final int ROW_HEIGHT_DP = 20;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) render(context, appWidgetManager, id);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        render(context, appWidgetManager, appWidgetId);
    }

    /** Redraw on date, clock or time zone changes so the widget moves to the new day at midnight. */
    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_DATE_CHANGED.equals(action)
            || Intent.ACTION_TIME_CHANGED.equals(action)
            || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            Context app = context.getApplicationContext();
            AppWidgetManager manager = AppWidgetManager.getInstance(app);
            int[] ids = manager.getAppWidgetIds(new ComponentName(app, TimelineWidgetProvider.class));
            for (int id : ids) render(app, manager, id);
        }
    }

    static int maxRows(AppWidgetManager manager, int appWidgetId) {
        Bundle options = manager.getAppWidgetOptions(appWidgetId);
        int minHeight = options != null ? options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0) : 0;
        if (minHeight <= 0) return DEFAULT_ROWS;
        int rows = (minHeight - HEADER_HEIGHT_DP) / ROW_HEIGHT_DP;
        if (rows < 1) rows = 1;
        return Math.min(MAX_ROWS, rows);
    }

    static void render(Context context, AppWidgetManager manager, int appWidgetId) {
        Context ctx = context.getApplicationContext();
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_timeline);
        views.setOnClickPendingIntent(R.id.widget_timeline_root, TodayWidgetProvider.openApp(ctx, "calendar", null, 1031));
        views.setOnClickPendingIntent(R.id.widget_timeline_header, TodayWidgetProvider.openApp(ctx, "calendar", null, 1031));
        views.removeAllViews(R.id.widget_timeline_rows);
        views.setViewVisibility(R.id.widget_timeline_empty, View.GONE);
        views.setViewVisibility(R.id.widget_timeline_more, View.GONE);

        JSONObject snapshot = TodayWidgetProvider.readSnapshot(ctx);
        WidgetStyle style = WidgetStyle.fromSnapshot(snapshot);
        style.apply(views, R.id.widget_timeline_root, R.id.widget_timeline_accent, R.id.widget_timeline_title_label);
        views.setTextColor(R.id.widget_timeline_date, style.muted);
        views.setTextColor(R.id.widget_timeline_empty, style.muted);
        views.setTextColor(R.id.widget_timeline_more, style.accent);

        String today = new SimpleDateFormat("EEE, d MMM", Locale.getDefault()).format(new Date());
        views.setTextViewText(R.id.widget_timeline_date, today);

        // Pick the item list for the real date: today's list, or the next-day list
        // saved by the app when it was last open yesterday.
        JSONArray items = null;
        if (snapshot != null) {
            String todayKey = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            if (todayKey.equals(snapshot.optString("date", ""))) {
                items = snapshot.optJSONArray("timeline");
            } else if (todayKey.equals(snapshot.optString("timelineNextDate", ""))) {
                items = snapshot.optJSONArray("timelineNext");
            }
        }
        if (items == null) {
            views.setTextViewText(
                R.id.widget_timeline_empty,
                snapshot == null ? "Open Tempo to set up your widget." : "Open Tempo to refresh today's timeline."
            );
            views.setViewVisibility(R.id.widget_timeline_empty, View.VISIBLE);
            manager.updateAppWidget(appWidgetId, views);
            return;
        }
        int total = items.length();
        int maxRows = maxRows(manager, appWidgetId);
        // Leave room for the "+N more" line when some items do not fit.
        int rowLimit = total > maxRows && maxRows > 1 ? maxRows - 1 : maxRows;
        int shown = 0;

        {
            for (int i = 0; i < items.length() && shown < rowLimit; i++) {
                JSONObject item = items.optJSONObject(i);
                if (item == null) continue;
                String title = item.optString("title", "Item");
                String time = item.optString("time", "");
                if (time.isEmpty()) time = "All day";
                String colorStr = item.optString("color", "#4F6EF7");
                boolean done = item.optBoolean("done", false);
                int color;
                try { color = Color.parseColor(colorStr); } catch (Exception e) { color = Color.parseColor("#4F6EF7"); }

                RemoteViews row = new RemoteViews(ctx.getPackageName(), R.layout.widget_timeline_row);
                row.setOnClickPendingIntent(R.id.widget_timeline_row, TodayWidgetProvider.openApp(ctx, "calendar", null, 1031));
                row.setTextViewText(R.id.widget_timeline_time, time);
                row.setTextColor(R.id.widget_timeline_time, style.muted);
                row.setTextViewText(R.id.widget_timeline_title, title);
                row.setTextColor(R.id.widget_timeline_title, done ? style.done : style.text);
                row.setInt(R.id.widget_timeline_dot, "setBackgroundColor", color);
                views.addView(R.id.widget_timeline_rows, row);
                shown++;
            }
        }

        if (total == 0) {
            views.setTextViewText(R.id.widget_timeline_empty, "Nothing on today's timeline.");
            views.setViewVisibility(R.id.widget_timeline_empty, View.VISIBLE);
        } else if (total > shown) {
            int more = total - shown;
            views.setTextViewText(
                R.id.widget_timeline_more,
                "+" + more + " more " + (more == 1 ? "item" : "items") + " · tap to open"
            );
            views.setViewVisibility(R.id.widget_timeline_more, View.VISIBLE);
        }

        manager.updateAppWidget(appWidgetId, views);
    }
}
