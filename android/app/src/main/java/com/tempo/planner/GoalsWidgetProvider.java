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

public class GoalsWidgetProvider extends AppWidgetProvider {

    private static final int DEFAULT_ROWS = 5;
    private static final int MAX_ROWS = 12;
    private static final int HEADER_DP = 70;
    private static final int ROW_DP = 22;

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
            TodayWidgetProvider.renderOwn(context, GoalsWidgetProvider.class);
        }
    }

    static int configRequestCode(int appWidgetId) {
        return TodayWidgetProvider.requestCode("gcfg:", String.valueOf(appWidgetId), 750000);
    }

    static void render(Context context, AppWidgetManager manager, int appWidgetId) {
        Context ctx = context.getApplicationContext();
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_goals);
        views.setOnClickPendingIntent(R.id.widget_goals_header, TodayWidgetProvider.openApp(ctx, "habits", null, 1051));
        views.setOnClickPendingIntent(
            R.id.widget_goals_config,
            TodayWidgetProvider.openApp(ctx, "widget-config", "goalfilter", configRequestCode(appWidgetId), appWidgetId)
        );
        views.removeAllViews(R.id.widget_goals_rows);
        views.setViewVisibility(R.id.widget_goals_empty, View.GONE);

        JSONObject snapshot = TodayWidgetProvider.readSnapshot(ctx);
        WidgetStyle style = WidgetStyle.fromSnapshot(ctx, snapshot);
        style.apply(views, ctx, manager, appWidgetId, R.id.widget_goals_accent, R.id.widget_goals_title);
        views.setTextColor(R.id.widget_goals_date, style.muted);
        views.setTextColor(R.id.widget_goals_empty, style.muted);
        views.setTextColor(R.id.widget_goals_config, style.accent);
        style.textSize(views, R.id.widget_goals_date, 12f);
        style.textSize(views, R.id.widget_goals_empty, 13f);
        style.textSize(views, R.id.widget_goals_config, 11f);
        views.setViewVisibility(R.id.widget_goals_config, View.VISIBLE);
        if (!style.details) views.setViewVisibility(R.id.widget_goals_date, View.GONE);

        JSONObject day = TodayWidgetProvider.dayData(snapshot);
        if (day == null) {
            views.setViewVisibility(R.id.widget_goals_date, View.VISIBLE);
            views.setTextViewText(R.id.widget_goals_date,
                snapshot == null ? "Open Tempo to set up your widget." : "Open Tempo to refresh goals.");
            views.setViewVisibility(R.id.widget_goals_empty, View.VISIBLE);
            manager.updateAppWidget(appWidgetId, views);
            return;
        }

        views.setTextViewText(R.id.widget_goals_date, new SimpleDateFormat("EEE, d MMM", Locale.getDefault()).format(new Date()));

        String goalId = WidgetStore.getWidgetGoalId(ctx, appWidgetId);
        JSONArray goals = day.optJSONArray("goals");
        int shown = 0;
        boolean targetMissing = !"all".equals(goalId);
        int rowLimit = TodayWidgetProvider.maxRows(manager, appWidgetId, DEFAULT_ROWS, MAX_ROWS, HEADER_DP, ROW_DP);
        if (goals != null) {
            for (int i = 0; i < goals.length() && shown < rowLimit; i++) {
                JSONObject g = goals.optJSONObject(i);
                if (g == null) continue;
                String id = g.optString("id", "");
                if (!"all".equals(goalId) && !goalId.equals(id)) continue;
                targetMissing = false;
                String name = g.optString("name", "Goal");
                int progress = g.optInt("progress", 0);
                int target = Math.max(1, g.optInt("target", 1));
                String colorStr = g.optString("color", "#4F6EF7");

                RemoteViews row = new RemoteViews(ctx.getPackageName(), R.layout.widget_goal_row);
                style.row(row, 0, R.id.widget_goal_name);
                style.textSize(row, R.id.widget_goal_name, 14f);
                style.textSize(row, R.id.widget_goal_progress, 11f);
                row.setTextViewText(R.id.widget_goal_name, name);
                row.setTextColor(R.id.widget_goal_name, style.text);
                row.setTextViewText(R.id.widget_goal_progress, progress + "/" + target);
                row.setTextColor(R.id.widget_goal_progress, style.muted);
                row.setViewVisibility(R.id.widget_goal_progress, style.details ? View.VISIBLE : View.GONE);
                views.addView(R.id.widget_goals_rows, row);
                shown++;
            }
        }

        if (shown == 0) {
            views.setTextViewText(R.id.widget_goals_empty, targetMissing ? "Goal not found. Tap Change." : "No goals yet.");
            views.setViewVisibility(R.id.widget_goals_empty, View.VISIBLE);
        }
        manager.updateAppWidget(appWidgetId, views);
    }
}
