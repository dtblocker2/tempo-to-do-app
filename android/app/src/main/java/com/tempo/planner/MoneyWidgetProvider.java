package com.tempo.planner;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.view.View;
import android.widget.RemoteViews;
import java.text.NumberFormat;
import java.util.Locale;
import org.json.JSONObject;

public class MoneyWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) render(context, appWidgetManager, id);
    }

    static void render(Context context, AppWidgetManager manager, int appWidgetId) {
        Context ctx = context.getApplicationContext();
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_money);
        views.setOnClickPendingIntent(R.id.widget_money_header, TodayWidgetProvider.openApp(ctx, "money", null, 1041));
        views.setViewVisibility(R.id.widget_money_empty, View.GONE);

        JSONObject snapshot = TodayWidgetProvider.readSnapshot(ctx);
        WidgetStyle style = WidgetStyle.fromSnapshot(snapshot);
        style.apply(views, R.id.widget_money_root, R.id.widget_money_accent, R.id.widget_money_title);
        views.setTextColor(R.id.widget_money_balance, style.text);
        views.setTextColor(R.id.widget_money_free, style.muted);
        views.setTextColor(R.id.widget_money_empty, style.muted);
        if (!TodayWidgetProvider.isFresh(snapshot)) {
            views.setTextViewText(R.id.widget_money_balance, snapshot == null ? "Open Tempo" : "Refresh");
            views.setTextViewText(R.id.widget_money_free, snapshot == null ? "to set up your widget." : "Open Tempo to refresh.");
            views.setViewVisibility(R.id.widget_money_empty, View.VISIBLE);
            manager.updateAppWidget(appWidgetId, views);
            return;
        }

        JSONObject money = snapshot.optJSONObject("money");
        double balance = money != null ? money.optDouble("balance", 0) : 0;
        double free = money != null ? money.optDouble("freeBalance", 0) : 0;

        NumberFormat fmt = NumberFormat.getCurrencyInstance(Locale.US);
        views.setTextViewText(R.id.widget_money_balance, fmt.format(balance));
        views.setTextViewText(R.id.widget_money_free, fmt.format(free) + " free after wishlist");
        manager.updateAppWidget(appWidgetId, views);
    }
}