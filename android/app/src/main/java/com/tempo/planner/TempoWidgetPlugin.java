package com.tempo.planner;

import android.appwidget.AppWidgetManager;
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

    /** Current per-widget choices, so the pickers can mark the active option. */
    @PluginMethod
    public void getWidgetConfig(PluginCall call) {
        Integer idValue = call.getInt("appWidgetId", 0);
        int appWidgetId = idValue != null ? idValue : 0;
        if (appWidgetId <= 0) {
            call.reject("Missing widget");
            return;
        }
        JSObject ret = new JSObject();
        ret.put("countdownId", WidgetStore.getWidgetCountdownId(getContext(), appWidgetId));
        ret.put("taskFilter", WidgetStore.getWidgetTaskFilter(getContext(), appWidgetId));
        ret.put("habitFilter", WidgetStore.getWidgetHabitFilter(getContext(), appWidgetId));
        ret.put("timelineFilter", WidgetStore.getWidgetTimelineFilter(getContext(), appWidgetId));
        ret.put("goalId", WidgetStore.getWidgetGoalId(getContext(), appWidgetId));
        ret.put("moneyShowFree", WidgetStore.getWidgetMoneyShowFree(getContext(), appWidgetId) ? "1" : "0");
        ret.put("heatmapDays", String.valueOf(WidgetStore.getWidgetHeatmapDays(getContext(), appWidgetId)));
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
        AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
        CountdownWidgetProvider.render(getContext(), manager, appWidgetId);
        call.resolve();
    }

    @PluginMethod
    public void configureTaskWidget(PluginCall call) {
        Integer idValue = call.getInt("appWidgetId", 0);
        int appWidgetId = idValue != null ? idValue : 0;
        String filter = call.getString("taskFilter", "all");
        if (appWidgetId <= 0) {
            call.reject("Missing widget");
            return;
        }
        if (filter == null || filter.isEmpty()) filter = "all";
        WidgetStore.saveWidgetTaskFilter(getContext(), appWidgetId, filter);
        AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
        TaskListWidgetProvider.render(getContext(), manager, appWidgetId);
        call.resolve();
    }

    /** Save one per-widget option for the other widgets and redraw them. */
    @PluginMethod
    public void configureWidgetOption(PluginCall call) {
        Integer idValue = call.getInt("appWidgetId", 0);
        int appWidgetId = idValue != null ? idValue : 0;
        String key = call.getString("key", "");
        String value = call.getString("value", "");
        if (appWidgetId <= 0 || key == null) {
            call.reject("Missing widget or option");
            return;
        }
        if (value == null) value = "";
        if ("habitFilter".equals(key)) {
            if (!"todo".equals(value)) value = "all";
        } else if ("timelineFilter".equals(key)) {
            if (!"task".equals(value) && !"event".equals(value) && !"focus".equals(value)
                && !"countdown".equals(value) && !"habit".equals(value)) {
                value = "all";
            }
        } else if ("goalId".equals(key)) {
            if (value.isEmpty()) value = "all";
        } else if ("moneyShowFree".equals(key)) {
            value = "0".equals(value) ? "0" : "1";
        } else if ("heatmapDays".equals(key)) {
            value = "30".equals(value) ? "30" : "7";
        } else {
            call.reject("Unknown option");
            return;
        }
        WidgetStore.saveWidgetOption(getContext(), appWidgetId, key, value);
        WidgetStore.updateAll(getContext());
        call.resolve();
    }

    /** Render every widget instance again using the saved snapshot. */
    @PluginMethod
    public void refresh(PluginCall call) {
        WidgetStore.updateAll(getContext());
        call.resolve();
    }
}
