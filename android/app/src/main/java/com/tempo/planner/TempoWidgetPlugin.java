package com.tempo.planner;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "TempoWidget")
public class TempoWidgetPlugin extends Plugin {

    @PluginMethod
    public void saveSnapshot(PluginCall call) {
        WidgetStore.saveSnapshot(getContext(), call.getString("snapshot", ""));
        call.resolve();
    }

    @PluginMethod
    public void consumeActions(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("actions", WidgetStore.takeActions(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void consumeLaunch(PluginCall call) {
        String[] launch = WidgetStore.takeLaunch(getContext());
        JSObject ret = new JSObject();
        ret.put("view", launch[0]);
        ret.put("action", launch[1]);
        int widgetId = 0;
        try {
            widgetId = Integer.parseInt(launch.length > 2 ? launch[2] : "0");
        } catch (NumberFormatException ignored) {}
        ret.put("widgetId", widgetId);
        call.resolve(ret);
    }

    @PluginMethod
    public void consumeSharedText(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("text", WidgetStore.takeSharedText(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void configureWidget(PluginCall call) {
        Integer idValue = call.getInt("appWidgetId", 0);
        int appWidgetId = idValue != null ? idValue : 0;
        String countdownId = call.getString("countdownId", "");
        if (appWidgetId <= 0 || countdownId == null || countdownId.isEmpty()) {
            call.reject("Missing widget or countdown");
            return;
        }
        WidgetStore.saveWidgetCountdown(getContext(), appWidgetId, countdownId);
        android.appwidget.AppWidgetManager manager = android.appwidget.AppWidgetManager.getInstance(getContext());
        CountdownWidgetProvider.render(getContext(), manager, appWidgetId);
        call.resolve();
    }

    /** Render every widget instance again using the saved snapshot. */
    @PluginMethod
    public void refresh(PluginCall call) {
        WidgetStore.updateAll(getContext());
        call.resolve();
    }
}
