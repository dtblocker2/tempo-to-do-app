package com.tempo.planner;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Shows the running Pomodoro timer (counts down) or Flowtime stopwatch (counts
 * up) in the notification bar. The system keeps the time live, so it stays
 * correct even when Tempo is in the background.
 */
@CapacitorPlugin(name = "TempoTimer")
public class TempoTimerPlugin extends Plugin {

    private static final String CHANNEL_ID = "tempo-timer";
    static final int NOTIFICATION_ID = 900010;

    @PluginMethod
    public void show(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        NotificationManager manager = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) {
            call.resolve();
            return;
        }
        ensureChannel(manager);

        String title = call.getString("title", "Focus timer");
        String text = call.getString("text", "");
        boolean running = Boolean.TRUE.equals(call.getBoolean("running", false));
        boolean countdown = Boolean.TRUE.equals(call.getBoolean("countdown", false));
        long endAt = longValue(call.getDouble("endAt", 0.0));
        long elapsedMs = longValue(call.getDouble("elapsedMs", 0.0));
        String taskId = call.getString("taskId", "");
        long now = System.currentTimeMillis();

        Intent open = new Intent(ctx, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        open.putExtra("tempo_view", "focus");
        PendingIntent tap = PendingIntent.getActivity(
            ctx, 1033, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent stop = new Intent(ctx, TempoTimerActionReceiver.class);
        stop.setAction(TempoTimerActionReceiver.ACTION_STOP_TIMER);
        PendingIntent stopPi = PendingIntent.getBroadcast(
            ctx, 1034, stop, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent toggle = new Intent(ctx, TempoTimerActionReceiver.class);
        toggle.setAction(TempoTimerActionReceiver.ACTION_TOGGLE_TIMER);
        PendingIntent togglePi = PendingIntent.getBroadcast(
            ctx, 1035, toggle, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent done = new Intent(ctx, TempoTimerActionReceiver.class);
        done.setAction(TempoTimerActionReceiver.ACTION_DONE_TASK);
        if (taskId != null) done.putExtra("taskId", taskId);
        PendingIntent donePi = PendingIntent.getBroadcast(
            ctx, 1036, done, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_tempo)
            .setContentTitle(title == null ? "Focus timer" : title)
            .setContentText(text == null ? "" : text)
            .setContentIntent(tap)
            .addAction(R.drawable.ic_stat_tempo, running ? "Pause" : "Resume", togglePi);
        if (taskId != null && !taskId.isEmpty()) {
            builder.addAction(R.drawable.ic_stat_tempo, "Done", donePi);
        }
        builder.addAction(R.drawable.ic_stat_tempo, "Stop", stopPi)
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setAutoCancel(false);

        if (running && countdown && endAt > now) {
            builder
                .setWhen(endAt)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
                .setShowWhen(true)
                .setOngoing(true)
                .setTimeoutAfter(Math.max(1000L, endAt - now));
        } else if (running && !countdown && elapsedMs > 0) {
            builder
                .setWhen(now - elapsedMs)
                .setUsesChronometer(true)
                .setChronometerCountDown(false)
                .setShowWhen(true)
                .setOngoing(false);
        } else {
            builder.setShowWhen(false).setUsesChronometer(false).setOngoing(false);
        }

        try {
            NotificationManagerCompat compat = NotificationManagerCompat.from(ctx);
            if (compat.areNotificationsEnabled()) compat.notify(NOTIFICATION_ID, builder.build());
        } catch (SecurityException ignored) {
            // Notification permission was not granted.
        }
        call.resolve();
    }

    @PluginMethod
    public void hide(PluginCall call) {
        try {
            NotificationManagerCompat.from(getContext().getApplicationContext()).cancel(NOTIFICATION_ID);
        } catch (Exception ignored) {
            // Nothing to remove.
        }
        call.resolve();
    }

    /** True when Tempo is allowed to turn Do Not Disturb on and off. */
    @PluginMethod
    public void getDnd(PluginCall call) {
        JSObject ret = new JSObject();
        NotificationManager manager = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        boolean access = manager != null && manager.isNotificationPolicyAccessGranted();
        boolean active = false;
        if (manager != null) {
            active = manager.getCurrentInterruptionFilter() != NotificationManager.INTERRUPTION_FILTER_ALL;
        }
        ret.put("granted", access);
        ret.put("active", active);
        call.resolve(ret);
    }

    /** Turn Do Not Disturb on or off. Returns granted=false when Tempo lacks access. */
    @PluginMethod
    public void setDnd(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        NotificationManager manager = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        JSObject ret = new JSObject();
        if (manager == null || !manager.isNotificationPolicyAccessGranted()) {
            ret.put("granted", false);
            ret.put("active", false);
            call.resolve(ret);
            return;
        }
        try {
            manager.setInterruptionFilter(on ? NotificationManager.INTERRUPTION_FILTER_PRIORITY : NotificationManager.INTERRUPTION_FILTER_ALL);
            ret.put("granted", true);
            ret.put("active", on);
        } catch (SecurityException e) {
            ret.put("granted", false);
            ret.put("active", false);
        }
        call.resolve(ret);
    }

    /** Open the phone's Do Not Disturb access screen. */
    @PluginMethod
    public void openDndSettings(PluginCall call) {
        try {
            Intent intent = new Intent(android.provider.Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        } catch (Exception ignored) {
            // Some phones use a different settings screen.
        }
        call.resolve();
    }

    /** True when Android is allowed to delay Tempo to save battery. */
    @PluginMethod
    public void getBatteryStatus(PluginCall call) {
        boolean exempt = false;
        try {
            PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
            exempt = pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
        } catch (Exception ignored) {
            // Treat an unknown state as not exempt.
        }
        JSObject ret = new JSObject();
        ret.put("exempt", exempt);
        call.resolve(ret);
    }

    /** Open the phone screen that lets Tempo run without battery limits. */
    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        Context ctx = getContext();
        try {
            Intent direct = new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
            direct.setData(android.net.Uri.parse("package:" + ctx.getPackageName()));
            direct.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(direct);
        } catch (Exception e) {
            try {
                Intent list = new Intent(android.provider.Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                list.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(list);
            } catch (Exception ignored) {
                // Some phones do not offer this screen.
            }
        }
        call.resolve();
    }

    private static long longValue(Double number) {
        return number != null ? number.longValue() : 0L;
    }

    private void ensureChannel(NotificationManager manager) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID, "Timer in notification bar", NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("Shows the running Pomodoro timer or Flowtime stopwatch.");
        channel.setShowBadge(false);
        channel.enableVibration(false);
        channel.setSound(null, null);
        manager.createNotificationChannel(channel);
    }
}
