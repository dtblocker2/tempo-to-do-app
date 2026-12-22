package com.tempo.planner;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONObject;

/**
 * Widget appearance: three style themes, twelve Minecraft dye colours, light,
 * dark or automatic tone, background opacity, corner roundness, text scale,
 * row density and a few show/hide options. Values come from the app snapshot
 * so every home-screen widget shares the same look.
 */
final class WidgetStyle {

    static final String SIMPLE = "simple";
    static final String MINIMALIST = "minimalist";
    static final String BRUTALIST = "brutalist";

    static final String TONE_LIGHT = "light";
    static final String TONE_DARK = "dark";
    static final String TONE_AUTO = "auto";

    static final String DENSITY_COMPACT = "compact";
    static final String DENSITY_COMFORTABLE = "comfortable";
    static final String DENSITY_ROOMY = "roomy";

    private static final Map<String, String> DYES = new HashMap<>();

    static {
        DYES.put("white", "#C9D1DC");
        DYES.put("orange", "#F9801D");
        DYES.put("magenta", "#C74EBD");
        DYES.put("light_blue", "#3AB3DA");
        DYES.put("yellow", "#FED83D");
        DYES.put("lime", "#80C71F");
        DYES.put("pink", "#F38BAA");
        DYES.put("gray", "#474F52");
        DYES.put("cyan", "#169C9C");
        DYES.put("purple", "#8932B8");
        DYES.put("blue", "#3C44AA");
        DYES.put("red", "#B02E26");
    }

    final String theme;
    final String dye;
    final String tone;
    final String density;
    final boolean dark;
    final boolean accentBar;
    final boolean details;
    final boolean quickActions;
    final int opacity;
    final float radius;
    final float fontScale;
    final float dpScale;
    final int accent;
    final int onAccent;
    final int text;
    final int muted;
    final int done;
    final int title;
    final int surface;
    final int border;
    final int background;

    private WidgetStyle(
        Context context,
        String theme,
        String dye,
        String tone,
        int opacity,
        float radius,
        float fontScale,
        String density,
        boolean accentBar,
        boolean details,
        boolean quickActions
    ) {
        this.theme = theme;
        this.dye = dye;
        this.tone = tone;
        this.density = density;
        this.opacity = opacity;
        this.radius = radius;
        this.fontScale = fontScale;
        this.accentBar = accentBar;
        this.details = details;
        this.quickActions = quickActions;
        this.dpScale = context.getResources().getDisplayMetrics().density;
        this.dark = TONE_DARK.equals(tone)
            || (TONE_AUTO.equals(tone)
                && (context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES);

        this.accent = parse(DYES.get(dye), 0xFF3C44AA);
        this.onAccent = luminance(accent) > 0.62f ? 0xFF111111 : 0xFFFFFFFF;
        boolean brutal = BRUTALIST.equals(theme);
        boolean minimal = MINIMALIST.equals(theme);

        if (brutal) {
            if (dark) {
                text = 0xFFFFFFFF;
                muted = 0xFFC8C8C8;
                done = 0xFF888888;
                surface = 0xFF2A2A2A;
                border = 0xFFFFFFFF;
                background = 0xFF111111;
                title = accent;
            } else {
                text = 0xFF111111;
                muted = 0xFF444444;
                done = 0xFF888888;
                surface = 0xFFE8E8E8;
                border = 0xFF111111;
                background = 0xFFFFFFFF;
                title = luminance(accent) > 0.72f ? 0xFF111111 : accent;
            }
        } else if (minimal) {
            if (dark) {
                text = 0xFFE8EBF2;
                muted = 0xFF7E8799;
                done = 0xFF4A5263;
                surface = 0xFF1C2029;
                border = 0xFF2A2F3C;
                background = 0xFF0F1218;
            } else {
                text = 0xFF111827;
                muted = 0xFF9AA1AE;
                done = 0xFFC3C8D2;
                surface = 0xFFEDEFF4;
                border = 0xFFEDEFF4;
                background = 0xFFFCFCFD;
            }
            title = text;
        } else {
            if (dark) {
                text = 0xFFF3F5FA;
                muted = 0xFF9AA4B8;
                done = 0xFF606A80;
                surface = 0xFF232A38;
                border = 0xFF2E3648;
                background = 0xFF151A24;
            } else {
                text = 0xFF1F2937;
                muted = 0xFF6B7280;
                done = 0xFF9CA3AF;
                surface = 0xFFE5E7EB;
                border = 0xFFE5E9F5;
                background = 0xFFFFFFFF;
            }
            title = text;
        }
    }

    static WidgetStyle fromSnapshot(Context context, JSONObject snapshot) {
        String theme = snapshot != null ? snapshot.optString("widgetTheme", SIMPLE) : SIMPLE;
        String dye = snapshot != null ? snapshot.optString("widgetDye", "blue") : "blue";
        if (!theme.equals(MINIMALIST) && !theme.equals(BRUTALIST) && !theme.equals(SIMPLE)) theme = SIMPLE;
        if (!DYES.containsKey(dye)) dye = "blue";

        String tone = snapshot != null ? snapshot.optString("widgetTone", TONE_LIGHT) : TONE_LIGHT;
        if (!tone.equals(TONE_LIGHT) && !tone.equals(TONE_DARK) && !tone.equals(TONE_AUTO)) tone = TONE_LIGHT;

        int opacity = snapshot != null ? (int) Math.round(snapshot.optDouble("widgetOpacity", 100)) : 100;
        if (opacity < 0) opacity = 0;
        if (opacity > 100) opacity = 100;

        float defaultRadius = BRUTALIST.equals(theme) ? 0f : (MINIMALIST.equals(theme) ? 8f : 24f);
        float radius = snapshot != null ? (float) snapshot.optDouble("widgetRadius", defaultRadius) : defaultRadius;
        if (Float.isNaN(radius) || radius < 0f) radius = defaultRadius;
        if (radius > 32f) radius = 32f;

        float defaultFont = BRUTALIST.equals(theme) ? 1.08f : 1f;
        float fontScale = snapshot != null ? (float) snapshot.optDouble("widgetFontScale", defaultFont) : defaultFont;
        if (Float.isNaN(fontScale) || fontScale < 0.75f) fontScale = 0.75f;
        if (fontScale > 1.4f) fontScale = 1.4f;

        String density = snapshot != null ? snapshot.optString("widgetDensity", DENSITY_COMFORTABLE) : DENSITY_COMFORTABLE;
        if (!density.equals(DENSITY_COMPACT) && !density.equals(DENSITY_ROOMY) && !density.equals(DENSITY_COMFORTABLE)) {
            density = DENSITY_COMFORTABLE;
        }

        boolean accentBar = snapshot == null || snapshot.optBoolean("widgetAccentBar", true);
        boolean details = snapshot == null || snapshot.optBoolean("widgetDetails", true);
        boolean quickActions = snapshot == null || snapshot.optBoolean("widgetQuickActions", true);

        return new WidgetStyle(context, theme, dye, tone, opacity, radius, fontScale, density, accentBar, details, quickActions);
    }

    static int parse(String hex, int fallback) {
        try {
            return Color.parseColor(hex);
        } catch (Exception e) {
            return fallback;
        }
    }

    static float luminance(int color) {
        return (0.299f * Color.red(color) + 0.587f * Color.green(color) + 0.114f * Color.blue(color)) / 255f;
    }

    static int blend(int from, int to, float ratio) {
        float t = Math.max(0f, Math.min(1f, ratio));
        int r = Math.round(Color.red(from) + (Color.red(to) - Color.red(from)) * t);
        int g = Math.round(Color.green(from) + (Color.green(to) - Color.green(from)) * t);
        int b = Math.round(Color.blue(from) + (Color.blue(to) - Color.blue(from)) * t);
        return Color.rgb(r, g, b);
    }

    static int withAlpha(int color, int alpha) {
        int a = Math.max(0, Math.min(255, alpha));
        return (color & 0x00FFFFFF) | (a << 24);
    }

    int backgroundRes() {
        if (MINIMALIST.equals(theme)) return R.drawable.widget_bg_minimalist;
        if (BRUTALIST.equals(theme)) return R.drawable.widget_bg_brutalist;
        return R.drawable.widget_bg;
    }

    int heatColor(float ratio) {
        if (ratio <= 0f) return surface;
        return blend(dark ? surface : 0xFFFFFFFF, accent, 0.25f + Math.min(0.75f, ratio) * 0.75f);
    }

    /** Scale a TextView size from the base sp value. */
    void textSize(RemoteViews views, int id, float baseSp) {
        if (views == null || id == 0) return;
        views.setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_SP, baseSp * fontScale);
    }

    /** Apply row spacing and title line count from the density setting. */
    void row(RemoteViews row, int rowId, int titleId) {
        if (row == null) return;
        float padDp = DENSITY_COMPACT.equals(density) ? 1f : (DENSITY_ROOMY.equals(density) ? 4f : 2f);
        int pad = Math.round(padDp * dpScale);
        if (rowId != 0) row.setViewPadding(rowId, 0, pad, 0, pad);
        if (titleId != 0) row.setInt(titleId, "setMaxLines", DENSITY_ROOMY.equals(density) ? 2 : 1);
    }

    /** Paint the rounded, translucent widget background for this widget's size. */
    private Bitmap buildBackground(Context context, AppWidgetManager manager, int appWidgetId) {
        float scale = dpScale;
        int widthDp = 280;
        int heightDp = 160;
        if (manager != null) {
            Bundle options = manager.getAppWidgetOptions(appWidgetId);
            if (options != null) {
                int minWidth = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
                int maxHeight = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
                if (minWidth > 0) widthDp = minWidth;
                if (maxHeight > 0) heightDp = maxHeight;
            }
        }
        int width = Math.max(120, Math.min(1600, Math.round(widthDp * scale)));
        int height = Math.max(80, Math.min(1400, Math.round(heightDp * scale)));
        Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);

        float stroke = BRUTALIST.equals(theme) ? 3f * scale : 1f * scale;
        float inset = stroke / 2f;
        RectF rect = new RectF(inset, inset, width - inset, height - inset);
        float corner = Math.min(radius * scale, Math.min(width, height) / 2f);

        int fillAlpha = Math.round(opacity / 100f * 255f);
        int borderAlpha;
        if (BRUTALIST.equals(theme)) borderAlpha = Math.max(fillAlpha, opacity == 0 ? 90 : 180);
        else borderAlpha = Math.max(Math.min(255, fillAlpha), opacity == 0 ? 70 : 120);

        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        fill.setStyle(Paint.Style.FILL);
        fill.setColor(withAlpha(background, fillAlpha));
        canvas.drawRoundRect(rect, corner, corner, fill);

        Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
        line.setStyle(Paint.Style.STROKE);
        line.setStrokeWidth(stroke);
        line.setColor(withAlpha(border, borderAlpha));
        canvas.drawRoundRect(rect, corner, corner, line);
        return bitmap;
    }

    void apply(RemoteViews views, Context context, AppWidgetManager manager, int appWidgetId, int accentId, int titleId) {
        views.setImageViewBitmap(R.id.widget_bg_image, buildBackground(context, manager, appWidgetId));
        if (accentId != 0) {
            views.setViewVisibility(accentId, accentBar ? View.VISIBLE : View.GONE);
            if (accentBar) views.setInt(accentId, "setBackgroundColor", accent);
        }
        if (titleId != 0) {
            views.setTextColor(titleId, title);
            textSize(views, titleId, 17f);
        }
    }
}
