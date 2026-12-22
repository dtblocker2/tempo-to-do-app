package com.tempo.planner;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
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

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        render(context, appWidgetManager, appWidgetId);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && TodayWidgetProvider.isDateChange(intent.getAction())) {
            TodayWidgetProvider.renderOwn(context, HeatmapWidgetProvider.class);
        }
    }

    static int configRequestCode(int appWidgetId) {
        return TodayWidgetProvider.requestCode("hmcfg:", String.valueOf(appWidgetId), 770000);
    }

    private static String dayLabel(String date) {
        try {
            Date dd = new SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(date);
            if (dd != null) return new SimpleDateFormat("EEE", Locale.getDefault()).format(dd);
        } catch (Exception ignored) {}
        return "";
    }

    private static void bindCell(RemoteViews cell, WidgetStyle style, int count, int total, boolean compact) {
        int safeTotal = Math.max(1, total);
        float ratio = safeTotal > 0 ? (float) count / (float) safeTotal : 0f;
        int bg = style.heatColor(ratio);
        cell.setTextViewText(R.id.widget_heat_day_square, count > 0 ? String.valueOf(count) : "");
        cell.setTextColor(R.id.widget_heat_day_square, ratio >= 0.6f ? style.onAccent : style.text);
        cell.setInt(R.id.widget_heat_day_square, "setBackgroundColor", bg);
        style.textSize(cell, R.id.widget_heat_day_square, compact ? 8f : 10f);
    }

    static void render(Context context, AppWidgetManager manager, int appWidgetId) {
        Context ctx = context.getApplicationContext();
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_heatmap);
        views.setOnClickPendingIntent(R.id.widget_heatmap_header, TodayWidgetProvider.openApp(ctx, "habits", null, 1071));
        views.setOnClickPendingIntent(
            R.id.widget_heatmap_config,
            TodayWidgetProvider.openApp(ctx, "widget-config", "heatmapfilter", configRequestCode(appWidgetId), appWidgetId)
        );
        views.removeAllViews(R.id.widget_heatmap_days);
        views.setViewVisibility(R.id.widget_heatmap_empty, View.GONE);

        JSONObject snapshot = TodayWidgetProvider.readSnapshot(ctx);
        WidgetStyle style = WidgetStyle.fromSnapshot(ctx, snapshot);
        style.apply(views, ctx, manager, appWidgetId, R.id.widget_heatmap_accent, R.id.widget_heatmap_title);
        views.setTextColor(R.id.widget_heatmap_date, style.muted);
        views.setTextColor(R.id.widget_heatmap_empty, style.muted);
        views.setTextColor(R.id.widget_heatmap_config, style.accent);
        style.textSize(views, R.id.widget_heatmap_date, 12f);
        style.textSize(views, R.id.widget_heatmap_empty, 13f);
        style.textSize(views, R.id.widget_heatmap_config, 11f);
        views.setViewVisibility(R.id.widget_heatmap_config, View.VISIBLE);
        if (!style.details) views.setViewVisibility(R.id.widget_heatmap_date, View.GONE);

        JSONObject day = TodayWidgetProvider.dayData(snapshot);
        if (day == null) {
            views.setViewVisibility(R.id.widget_heatmap_date, View.VISIBLE);
            views.setTextViewText(R.id.widget_heatmap_date,
                snapshot == null ? "Open Tempo to set up your widget." : "Open Tempo to refresh heatmap.");
            views.setViewVisibility(R.id.widget_heatmap_empty, View.VISIBLE);
            manager.updateAppWidget(appWidgetId, views);
            return;
        }

        int dayCount = WidgetStore.getWidgetHeatmapDays(ctx, appWidgetId);
        JSONArray days = dayCount == 30 ? day.optJSONArray("heatMonth") : day.optJSONArray("heatDays");
        if (days == null || days.length() == 0) days = day.optJSONArray("heatDays");
        views.setTextViewText(R.id.widget_heatmap_date, dayCount == 30 ? "Last 30 days" : "Last 7 days");

        if (days != null && days.length() > 7) {
            // 30-day view: five rows of up to seven compact squares, so the cells stay readable.
            RemoteViews row = null;
            int inRow = 0;
            for (int i = 0; i < days.length(); i++) {
                JSONObject d = days.optJSONObject(i);
                if (d == null) continue;
                if (row == null || inRow >= 7) {
                    if (row != null) views.addView(R.id.widget_heatmap_days, row);
                    row = new RemoteViews(ctx.getPackageName(), R.layout.widget_heat_row);
                    inRow = 0;
                }
                RemoteViews cell = new RemoteViews(ctx.getPackageName(), R.layout.widget_heat_day_small);
                bindCell(cell, style, d.optInt("count", 0), d.optInt("total", 0), true);
                row.addView(R.id.widget_heat_row_cells, cell);
                inRow++;
            }
            if (row != null) views.addView(R.id.widget_heatmap_days, row);
        } else if (days != null) {
            for (int i = 0; i < days.length(); i++) {
                JSONObject d = days.optJSONObject(i);
                if (d == null) continue;
                RemoteViews cell = new RemoteViews(ctx.getPackageName(), R.layout.widget_heat_day);
                cell.setViewVisibility(R.id.widget_heat_day_label, style.details ? View.VISIBLE : View.GONE);
                cell.setTextViewText(R.id.widget_heat_day_label, dayLabel(d.optString("date", "")));
                cell.setTextColor(R.id.widget_heat_day_label, style.muted);
                style.textSize(cell, R.id.widget_heat_day_label, 10f);
                bindCell(cell, style, d.optInt("count", 0), d.optInt("total", 0), false);
                views.addView(R.id.widget_heatmap_days, cell);
            }
        }

        manager.updateAppWidget(appWidgetId, views);
    }
}
