package com.tempo.planner;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public class GoalsWidgetProvider extends AppWidgetProvider {

    private static final int MAX_ROWS = 5;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) render(context, appWidgetManager, id);
    }

    static void render(Context context, AppWidgetManager manager, int appWidgetId) {
        Context ctx = context.getApplicationContext();
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_goals);
        views.setOnClickPendingIntent(R.id.widget_goals_header, TodayWidgetProvider.openApp(ctx, "habits", null, 1051));
        views.removeAllViews(R.id.widget_goals_rows);
        views.setViewVisibility(R.id.widget_goals_empty, View.GONE);

        JSONObject snapshot = TodayWidgetProvider.readSnapshot(ctx);
        WidgetStyle style = WidgetStyle.fromSnapshot(snapshot);
        style.apply(views, R.id.widget_goals_root, R.id.widget_goals_accent, R.id.widget_goals_title);
        views.setTextColor(R.id.widget_goals_date, style.muted);
        views.setTextColor(R.id.widget_goals_empty, style.muted);
        if (!TodayWidgetProvider.isFresh(snapshot)) {
            views.setTextViewText(R.id.widget_goals_date,
                snapshot == null ? "Open Tempo to set up your widget." : "Open Tempo to refresh goals.");
            views.setViewVisibility(R.id.widget_goals_empty, View.VISIBLE);
            manager.updateAppWidget(appWidgetId, views);
            return;
        }

        views.setTextViewText(R.id.widget_goals_date, new SimpleDateFormat("EEE, d MMM", Locale.getDefault()).format(new Date()));

        JSONArray goals = snapshot.optJSONArray("goals");
        int shown = 0;
        if (goals != null) {
            for (int i = 0; i < goals.length() && shown < MAX_ROWS; i++) {
                JSONObject g = goals.optJSONObject(i);
                if (g == null) continue;
                String name = g.optString("name", "Goal");
                int progress = g.optInt("progress", 0);
                int target = Math.max(1, g.optInt("target", 1));
                String colorStr = g.optString("color", "#4F6EF7");

                RemoteViews row = new RemoteViews(ctx.getPackageName(), R.layout.widget_goal_row);
                row.setTextViewText(R.id.widget_goal_name, name);
                row.setTextColor(R.id.widget_goal_name, style.text);
                row.setTextViewText(R.id.widget_goal_progress, progress + "/" + target);
                row.setTextColor(R.id.widget_goal_progress, style.muted);
                views.addView(R.id.widget_goals_rows, row);
                shown++;
            }
        }

        if (shown == 0) {
            views.setTextViewText(R.id.widget_goals_empty, "No goals yet.");
            views.setViewVisibility(R.id.widget_goals_empty, View.VISIBLE);
        }
        manager.updateAppWidget(appWidgetId, views);
    }
}