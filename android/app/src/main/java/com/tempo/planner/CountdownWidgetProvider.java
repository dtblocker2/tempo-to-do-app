package com.tempo.planner;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Countdown / moment widget. Every widget instance follows its own countdown
 * (chosen the first time the widget is tapped) and keeps its own selection in
 * WidgetStore, so several countdown widgets can show different moments.
 */
public class CountdownWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) render(context, appWidgetManager, id);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && TodayWidgetProvider.isDateChange(intent.getAction())) {
            TodayWidgetProvider.renderOwn(context, CountdownWidgetProvider.class);
        }
    }

    @Override
    public void onDeleted(Context context, int[] appWidgetIds) {
        for (int id : appWidgetIds) WidgetStore.deleteWidgetConfig(context, id);
        super.onDeleted(context, appWidgetIds);
    }

    static class Calc {
        String dateKey;
        String big;
        String small;
        boolean past;
    }

    static int configRequestCode(int appWidgetId) {
        return TodayWidgetProvider.requestCode("wcfg:", String.valueOf(appWidgetId), 700000);
    }

    static void render(Context context, AppWidgetManager manager, int appWidgetId) {
        Context ctx = context.getApplicationContext();
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_countdown);
        JSONObject snapshot = TodayWidgetProvider.readSnapshot(ctx);
        WidgetStyle style = WidgetStyle.fromSnapshot(ctx, snapshot);

        style.apply(views, ctx, manager, appWidgetId, R.id.widget_countdown_accent, R.id.widget_countdown_label);
        views.setTextColor(R.id.widget_countdown_date, style.muted);
        views.setTextColor(R.id.widget_countdown_small, style.muted);
        views.setTextColor(R.id.widget_countdown_empty, style.muted);
        views.setTextColor(R.id.widget_countdown_title, style.text);
        views.setTextColor(R.id.widget_countdown_config, style.accent);
        views.setTextColor(R.id.widget_countdown_big, style.accent);
        style.textSize(views, R.id.widget_countdown_date, 12f);
        style.textSize(views, R.id.widget_countdown_title, 16f);
        style.textSize(views, R.id.widget_countdown_big, 34f);
        style.textSize(views, R.id.widget_countdown_small, 12f);
        style.textSize(views, R.id.widget_countdown_empty, 13f);
        style.textSize(views, R.id.widget_countdown_config, 11f);
        if (!style.details) views.setViewVisibility(R.id.widget_countdown_date, View.GONE);

        String countdownId = WidgetStore.getWidgetCountdownId(ctx, appWidgetId);
        if (countdownId.isEmpty()) {
            // First time this widget instance is on the home screen: ask which countdown to follow.
            showEmpty(views, "Select countdown to follow\nTap to choose one");
            views.setViewVisibility(R.id.widget_countdown_config, View.GONE);
            views.setViewVisibility(R.id.widget_countdown_label, View.VISIBLE);
            views.setTextViewText(R.id.widget_countdown_label, "Countdown");
            views.setOnClickPendingIntent(
                R.id.widget_countdown_root,
                TodayWidgetProvider.openApp(ctx, "widget-config", "select", configRequestCode(appWidgetId), appWidgetId)
            );
            manager.updateAppWidget(appWidgetId, views);
            return;
        }

        if (snapshot == null) {
            showEmpty(views, "Open Tempo to set up your widget.");
            views.setViewVisibility(R.id.widget_countdown_config, View.GONE);
            views.setViewVisibility(R.id.widget_countdown_label, View.VISIBLE);
            views.setTextViewText(R.id.widget_countdown_label, "Countdown");
            views.setOnClickPendingIntent(R.id.widget_countdown_root, TodayWidgetProvider.openApp(ctx, "countdown", null, 1021));
            manager.updateAppWidget(appWidgetId, views);
            return;
        }

        JSONObject cd = findCountdown(snapshot, countdownId);
        if (cd == null) {
            showEmpty(views, "Countdown not found\nTap to choose another");
            views.setViewVisibility(R.id.widget_countdown_config, View.VISIBLE);
            views.setViewVisibility(R.id.widget_countdown_label, View.VISIBLE);
            views.setTextViewText(R.id.widget_countdown_label, "Countdown");
            views.setOnClickPendingIntent(
                R.id.widget_countdown_root,
                TodayWidgetProvider.openApp(ctx, "widget-config", "select", configRequestCode(appWidgetId), appWidgetId)
            );
            views.setOnClickPendingIntent(
                R.id.widget_countdown_config,
                TodayWidgetProvider.openApp(ctx, "widget-config", "select", configRequestCode(appWidgetId) + 1, appWidgetId)
            );
            manager.updateAppWidget(appWidgetId, views);
            return;
        }

        String time = cd.optString("time", "");
        Calc calc = compute(cd, new Date());

        views.setViewVisibility(R.id.widget_countdown_empty, View.GONE);
        views.setViewVisibility(R.id.widget_countdown_config, View.VISIBLE);
        views.setViewVisibility(R.id.widget_countdown_date, style.details ? View.VISIBLE : View.GONE);
        views.setTextViewText(R.id.widget_countdown_label, "Countdown");
        views.setTextViewText(R.id.widget_countdown_date, prettyDate(calc.dateKey, time));
        views.setTextViewText(R.id.widget_countdown_title, cd.optString("title", "Countdown"));
        views.setTextViewText(R.id.widget_countdown_big, calc.big);
        views.setTextViewText(R.id.widget_countdown_small, calc.small);
        views.setTextColor(R.id.widget_countdown_big, calc.past ? style.muted : style.accent);

        views.setOnClickPendingIntent(R.id.widget_countdown_root, TodayWidgetProvider.openApp(ctx, "countdown", null, 1021));
        views.setOnClickPendingIntent(
            R.id.widget_countdown_config,
            TodayWidgetProvider.openApp(ctx, "widget-config", "select", configRequestCode(appWidgetId), appWidgetId)
        );

        manager.updateAppWidget(appWidgetId, views);
    }

    static void showEmpty(RemoteViews views, String text) {
        views.setViewVisibility(R.id.widget_countdown_date, View.GONE);
        views.setViewVisibility(R.id.widget_countdown_title, View.GONE);
        views.setViewVisibility(R.id.widget_countdown_big, View.GONE);
        views.setViewVisibility(R.id.widget_countdown_small, View.GONE);
        views.setTextViewText(R.id.widget_countdown_empty, text);
        views.setViewVisibility(R.id.widget_countdown_empty, View.VISIBLE);
    }

    static JSONObject findCountdown(JSONObject snapshot, String countdownId) {
        JSONArray all = snapshot != null ? snapshot.optJSONArray("countdowns") : null;
        if (all == null || countdownId == null || countdownId.isEmpty()) return null;
        for (int i = 0; i < all.length(); i++) {
            JSONObject cd = all.optJSONObject(i);
            if (cd != null && countdownId.equals(cd.optString("id", ""))) return cd;
        }
        return null;
    }

    static Calc compute(JSONObject cd, Date now) {
        String dateKey = cd.optString("date", "");
        String time = cd.optString("time", "");
        String repeat = cd.optString("repeat", "none");
        boolean repeating = repeat != null && !repeat.isEmpty() && !"none".equals(repeat);

        Calendar base = baseCalendar(dateKey, time);
        if (base == null) {
            Calc bad = new Calc();
            bad.dateKey = dateKey;
            bad.big = "--";
            bad.small = "";
            return bad;
        }
        if (repeating) {
            int guard = 0;
            while (base.getTimeInMillis() <= now.getTime() && guard < 10000) {
                advance(base, repeat);
                guard++;
            }
        }

        long target = base.getTimeInMillis();
        String targetKey = formatKey(base.getTime());
        boolean past = !repeating && target <= now.getTime();
        Calendar todayStart = startOfDay(now);
        Calendar targetStart = startOfDay(new Date(target));
        long dayDiff = (targetStart.getTimeInMillis() - todayStart.getTimeInMillis()) / 86400000L;

        Calc out = new Calc();
        out.dateKey = targetKey;
        out.past = past;

        if (past) {
            long since = -dayDiff;
            if (since <= 0) {
                out.big = "Today";
                out.small = "was the day";
            } else {
                out.big = String.valueOf(since);
                out.small = since == 1 ? "day since" : "days since";
            }
            return out;
        }

        boolean hasTime = time != null && !time.isEmpty();
        if (targetKey.equals(formatKey(todayStart.getTime())) && !hasTime) {
            out.big = "Today";
            out.small = "is the day";
            return out;
        }

        long diff = target - now.getTime();
        long days = hasTime ? diff / 86400000L : dayDiff;
        if (days >= 1) {
            out.big = String.valueOf(days);
            out.small = days == 1 ? "day to go" : "days to go";
            return out;
        }
        if (!hasTime) {
            out.big = "Today";
            out.small = "is the day";
            return out;
        }
        long totalMinutes = Math.max(0L, diff / 60000L);
        long hours = totalMinutes / 60;
        long mins = totalMinutes % 60;
        if (hours >= 1) {
            out.big = hours + "h " + String.format(Locale.US, "%02d", mins) + "m";
        } else {
            out.big = mins + "m";
        }
        out.small = "to go";
        return out;
    }

    static Calendar baseCalendar(String dateKey, String time) {
        try {
            Date d = new SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(dateKey);
            if (d == null) return null;
            Calendar c = Calendar.getInstance();
            c.setTime(d);
            if (time != null && !time.isEmpty()) {
                String[] hm = time.split(":");
                c.set(Calendar.HOUR_OF_DAY, Integer.parseInt(hm[0]));
                c.set(Calendar.MINUTE, hm.length > 1 ? Integer.parseInt(hm[1]) : 0);
                c.set(Calendar.SECOND, 0);
                c.set(Calendar.MILLISECOND, 0);
            } else {
                c.set(Calendar.HOUR_OF_DAY, 23);
                c.set(Calendar.MINUTE, 59);
                c.set(Calendar.SECOND, 59);
                c.set(Calendar.MILLISECOND, 0);
            }
            return c;
        } catch (Exception e) {
            return null;
        }
    }

    static Calendar startOfDay(Date date) {
        Calendar c = Calendar.getInstance();
        c.setTime(date);
        c.set(Calendar.HOUR_OF_DAY, 0);
        c.set(Calendar.MINUTE, 0);
        c.set(Calendar.SECOND, 0);
        c.set(Calendar.MILLISECOND, 0);
        return c;
    }

    static String formatKey(Date date) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(date);
    }

    static void advance(Calendar c, String repeat) {
        if ("daily".equals(repeat)) {
            c.add(Calendar.DAY_OF_MONTH, 1);
        } else if ("weekdays".equals(repeat)) {
            do {
                c.add(Calendar.DAY_OF_MONTH, 1);
            } while (c.get(Calendar.DAY_OF_WEEK) == Calendar.SUNDAY || c.get(Calendar.DAY_OF_WEEK) == Calendar.SATURDAY);
        } else if ("weekly".equals(repeat)) {
            c.add(Calendar.DAY_OF_MONTH, 7);
        } else if ("monthly".equals(repeat)) {
            c.add(Calendar.MONTH, 1);
        } else if ("yearly".equals(repeat)) {
            c.add(Calendar.YEAR, 1);
        } else {
            c.add(Calendar.YEAR, 100);
        }
    }

    static String prettyDate(String dateKey, String time) {
        try {
            Date date = new SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(dateKey);
            if (date != null) {
                String base = new SimpleDateFormat("EEE, d MMM yyyy", Locale.getDefault()).format(date);
                if (time != null && !time.isEmpty()) base = base + " · " + time;
                return base;
            }
        } catch (Exception ignored) {}
        return dateKey;
    }
}
