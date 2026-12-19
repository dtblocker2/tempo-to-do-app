package com.tempo.planner;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.graphics.Color;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public class HeatmapWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) render(context, appWidgetManager, id);
    }

    static void render(Context context, AppWidgetManager manager, int appWidgetId) {
        Context ctx = context.getApplicationContext();
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_heatmap);
        views.setOnClickPendingIntent(R.id.widget_heatmap_header, TodayWidgetProvider.openApp(ctx, "habits", null, 1071));
        views.removeAllViews(R.id.widget_heatmap_days);
        views.setViewVisibility(R.id.widget_heatmap_empty, View.GONE);

        JSONObject snapshot = TodayWidgetProvider.readSnapshot(ctx);
        WidgetStyle style = WidgetStyle.fromSnapshot(snapshot);
        style.apply(views, R.id.widget_heatmap_root, R.id.widget_heatmap_accent, R.id.widget_heatmap_title);
        views.setTextColor(R.id.widget_heatmap_date, style.muted);
        views.setTextColor(R.id.widget_heatmap_empty, style.muted);
        if (!TodayWidgetProvider.isFresh(snapshot)) {
            views.setTextViewText(R.id.widget_heatmap_date,
                snapshot == null ? "Open Tempo to set up your widget." : "Open Tempo to refresh heatmap.");
            views.setViewVisibility(R.id.widget_heatmap_empty, View.VISIBLE);
            manager.updateAppWidget(appWidgetId, views);
            return;
        }

        views.setTextViewText(R.id.widget_heatmap_date, "Last 7 days");

        JSONArray days = snapshot.optJSONArray("heatDays");
        if (days != null) {
            for (int i = 0; i < days.length(); i++) {
                JSONObject d = days.optJSONObject(i);
                if (d == null) continue;
                String date = d.optString("date", "");
                int count = d.optInt("count", 0);
                int total = Math.max(1, d.optInt("total", 0));
                float ratio = total > 0 ? (float) count / (float) total : 0f;

                int bg = style.heatColor(ratio);

                String label = "";
                try {
                    Date dd = new SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(date);
                    if (dd != null) label = new SimpleDateFormat("EEE", Locale.getDefault()).format(dd);
                } catch (Exception ignored) {}

                RemoteViews cell = new RemoteViews(ctx.getPackageName(), R.layout.widget_heat_day);
                cell.setTextViewText(R.id.widget_heat_day_label, label);
                cell.setTextColor(R.id.widget_heat_day_label, style.muted);
                cell.setTextViewText(R.id.widget_heat_day_square, count > 0 ? String.valueOf(count) : "");
                cell.setTextColor(R.id.widget_heat_day_square, ratio >= 0.6f ? style.onAccent : style.text);
                cell.setInt(R.id.widget_heat_day_square, "setBackgroundColor", bg);
                views.addView(R.id.widget_heatmap_days, cell);
            }
        }

        manager.updateAppWidget(appWidgetId, views);
    }
}