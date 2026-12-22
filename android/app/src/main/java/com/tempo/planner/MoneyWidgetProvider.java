package com.tempo.planner;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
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

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && TodayWidgetProvider.isDateChange(intent.getAction())) {
            TodayWidgetProvider.renderOwn(context, MoneyWidgetProvider.class);
        }
    }

    static int configRequestCode(int appWidgetId) {
        return TodayWidgetProvider.requestCode("mcfg:", String.valueOf(appWidgetId), 760000);
    }

    static void render(Context context, AppWidgetManager manager, int appWidgetId) {
        Context ctx = context.getApplicationContext();
        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_money);
        views.setOnClickPendingIntent(R.id.widget_money_header, TodayWidgetProvider.openApp(ctx, "money", null, 1041));
        views.setOnClickPendingIntent(
            R.id.widget_money_config,
            TodayWidgetProvider.openApp(ctx, "widget-config", "moneyfilter", configRequestCode(appWidgetId), appWidgetId)
        );
        views.setViewVisibility(R.id.widget_money_empty, View.GONE);

        JSONObject snapshot = TodayWidgetProvider.readSnapshot(ctx);
        WidgetStyle style = WidgetStyle.fromSnapshot(ctx, snapshot);
        style.apply(views, ctx, manager, appWidgetId, R.id.widget_money_accent, R.id.widget_money_title);
        views.setTextColor(R.id.widget_money_balance, style.text);
        views.setTextColor(R.id.widget_money_free, style.muted);
        views.setTextColor(R.id.widget_money_empty, style.muted);
        views.setTextColor(R.id.widget_money_config, style.accent);
        style.textSize(views, R.id.widget_money_balance, 26f);
        style.textSize(views, R.id.widget_money_free, 12f);
        style.textSize(views, R.id.widget_money_empty, 13f);
        style.textSize(views, R.id.widget_money_config, 11f);
        views.setViewVisibility(R.id.widget_money_config, View.VISIBLE);
        boolean showFree = WidgetStore.getWidgetMoneyShowFree(ctx, appWidgetId);
        views.setViewVisibility(R.id.widget_money_free, style.details && showFree ? View.VISIBLE : View.GONE);
        if (snapshot == null || TodayWidgetProvider.dayData(snapshot) == null) {
            // dayData is null only when the snapshot is older than its saved next day.
            if (snapshot != null) {
                views.setViewVisibility(R.id.widget_money_free, View.VISIBLE);
                views.setTextViewText(R.id.widget_money_balance, "Refresh");
                views.setTextViewText(R.id.widget_money_free, "Open Tempo to refresh.");
            } else {
                views.setViewVisibility(R.id.widget_money_free, View.VISIBLE);
                views.setTextViewText(R.id.widget_money_balance, "Open Tempo");
                views.setTextViewText(R.id.widget_money_free, "to set up your widget.");
            }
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
