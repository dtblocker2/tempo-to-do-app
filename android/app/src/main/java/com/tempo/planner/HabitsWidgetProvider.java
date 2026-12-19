package com.tempo.planner;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

/** Home-screen widget with today's habits and progress. */
public class HabitsWidgetProvider extends AppWidgetProvider {

    private static final int MAX_ROWS = 5;
    public static final String ACTION_TOGGLE_HABIT = "com.tempo.planner.action.TOGGLE_HABIT";
    public static final String EXTRA_HABIT_ID = "habitId";
    public static final String EXTRA_HABIT_DATE = "habitDate";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) render(context, appWidgetManager, id);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ACTION_TOGGLE_HABIT.equals(intent.getAction())) {
            WidgetStore.toggleHabit(context, intent.getStringExtra(EXTRA_HABIT_ID), intent.getStringExtra(EXTRA_HABIT_DATE));
        }
    }

    static void render(Context context, AppWidgetManager manager, int appWidgetId) {
        Context ctx = context.getApplicationContext();
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_habits);
        views.setOnClickPendingIntent(R.id.widget_habits_header, TodayWidgetProvider.openApp(ctx, "habits", null, 1011));
        views.removeAllViews(R.id.widget_habits_rows);
        views.setViewVisibility(R.id.widget_habits_empty, View.GONE);
        views.setViewVisibility(R.id.widget_habits_more, View.GONE);

        JSONObject snapshot = TodayWidgetProvider.readSnapshot(ctx);
        WidgetStyle style = WidgetStyle.fromSnapshot(snapshot);
        style.apply(views, R.id.widget_habits_root, R.id.widget_habits_accent, R.id.widget_habits_title);
        views.setTextColor(R.id.widget_habits_date, style.muted);
        views.setTextColor(R.id.widget_habits_empty, style.muted);
        views.setTextColor(R.id.widget_habits_more, style.accent);
        if (!TodayWidgetProvider.isFresh(snapshot)) {
            views.setTextViewText(
                R.id.widget_habits_date,
                snapshot == null ? "Open Tempo to set up your widget." : "Open Tempo to refresh today’s habits."
            );
            manager.updateAppWidget(appWidgetId, views);
            return;
        }

        int total = snapshot.optInt("habitTotal", 0);
        int doneCount = snapshot.optInt("habitDone", 0);
        views.setTextViewText(
            R.id.widget_habits_date,
            total == 0 ? "No habits scheduled today" : doneCount + " of " + total + " done today"
        );
        JSONArray habits = snapshot.optJSONArray("habits");
        int shown = 0;

        if (habits != null) {
            for (int i = 0; i < habits.length() && shown < MAX_ROWS; i++) {
                JSONObject habit = habits.optJSONObject(i);
                if (habit == null) continue;
                String id = habit.optString("id", "");
                String name = habit.optString("name", "Habit");
                String detail = habit.optString("detail", "");
                boolean done = habit.optBoolean("done", false);

                RemoteViews row = new RemoteViews(ctx.getPackageName(), R.layout.widget_habit_row);
                row.setTextViewText(R.id.widget_habit_check, done ? "✓" : "○");
                row.setTextColor(R.id.widget_habit_check, done ? style.done : style.accent);
                row.setTextViewText(R.id.widget_habit_name, name);
                row.setTextColor(R.id.widget_habit_name, done ? style.done : style.text);
                row.setTextViewText(R.id.widget_habit_detail, detail);
                row.setTextColor(R.id.widget_habit_detail, style.muted);
                row.setViewVisibility(R.id.widget_habit_detail, detail.isEmpty() ? View.GONE : View.VISIBLE);
                row.setOnClickPendingIntent(
                    R.id.widget_habit_row,
                    TodayWidgetProvider.openApp(ctx, "habits", null, TodayWidgetProvider.requestCode("habit:", id, 500000))
                );
                Intent toggle = new Intent(ctx, HabitsWidgetProvider.class);
                toggle.setAction(ACTION_TOGGLE_HABIT);
                toggle.putExtra(EXTRA_HABIT_ID, id);
                toggle.putExtra(EXTRA_HABIT_DATE, snapshot.optString("date", ""));
                PendingIntent togglePi = PendingIntent.getBroadcast(
                    ctx,
                    TodayWidgetProvider.requestCode("habit-toggle:", id, 550000),
                    toggle,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                row.setOnClickPendingIntent(R.id.widget_habit_check, togglePi);
                views.addView(R.id.widget_habits_rows, row);
                shown++;
            }
        }

        if (total == 0) {
            views.setTextViewText(R.id.widget_habits_empty, "No habits scheduled today.");
            views.setViewVisibility(R.id.widget_habits_empty, View.VISIBLE);
        } else if (total > shown) {
            int more = total - shown;
            views.setTextViewText(
                R.id.widget_habits_more,
                "+" + more + " more " + (more == 1 ? "habit" : "habits") + " · tap to open"
            );
            views.setViewVisibility(R.id.widget_habits_more, View.VISIBLE);
        }

        manager.updateAppWidget(appWidgetId, views);
    }
}
