package com.tempo.planner;

import android.graphics.Color;
import android.widget.RemoteViews;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONObject;

/**
 * Widget appearance: three themes (minimalist, brutalist, simple) and twelve
 * Minecraft dye colours. Theme and dye come from the app snapshot so every
 * home-screen widget shares the same look.
 */
final class WidgetStyle {

    static final String SIMPLE = "simple";
    static final String MINIMALIST = "minimalist";
    static final String BRUTALIST = "brutalist";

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
    final int accent;
    final int onAccent;
    final int text;
    final int muted;
    final int done;
    final int title;
    final int surface;
    final int border;

    private WidgetStyle(String theme, String dye) {
        this.theme = theme;
        this.dye = dye;
        this.accent = parse(DYES.get(dye), 0xFF3C44AA);
        this.onAccent = luminance(accent) > 0.62 ? 0xFF111111 : 0xFFFFFFFF;
        boolean brutal = BRUTALIST.equals(theme);
        boolean minimal = MINIMALIST.equals(theme);
        if (brutal) {
            text = 0xFF111111;
            muted = 0xFF444444;
            done = 0xFF888888;
            surface = 0xFFE8E8E8;
            border = 0xFF111111;
            title = luminance(accent) > 0.72 ? 0xFF111111 : accent;
        } else if (minimal) {
            text = 0xFF111827;
            muted = 0xFF9AA1AE;
            done = 0xFFC3C8D2;
            surface = 0xFFEDEFF4;
            border = 0xFFEDEFF4;
            title = text;
        } else {
            text = 0xFF1F2937;
            muted = 0xFF6B7280;
            done = 0xFF9CA3AF;
            surface = 0xFFE5E7EB;
            border = 0xFFE5E9F5;
            title = text;
        }
    }

    static WidgetStyle fromSnapshot(JSONObject snapshot) {
        String theme = snapshot != null ? snapshot.optString("widgetTheme", SIMPLE) : SIMPLE;
        String dye = snapshot != null ? snapshot.optString("widgetDye", "blue") : "blue";
        if (!theme.equals(MINIMALIST) && !theme.equals(BRUTALIST) && !theme.equals(SIMPLE)) theme = SIMPLE;
        if (!DYES.containsKey(dye)) dye = "blue";
        return new WidgetStyle(theme, dye);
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

    int backgroundRes() {
        if (MINIMALIST.equals(theme)) return R.drawable.widget_bg_minimalist;
        if (BRUTALIST.equals(theme)) return R.drawable.widget_bg_brutalist;
        return R.drawable.widget_bg;
    }

    int heatColor(float ratio) {
        if (ratio <= 0f) return surface;
        return blend(0xFFFFFFFF, accent, 0.25f + Math.min(0.75f, ratio) * 0.75f);
    }

    void apply(RemoteViews views, int rootId, int accentId, int titleId) {
        if (rootId != 0) views.setInt(rootId, "setBackgroundResource", backgroundRes());
        if (accentId != 0) views.setInt(accentId, "setBackgroundColor", accent);
        if (titleId != 0) views.setTextColor(titleId, title);
    }
}
