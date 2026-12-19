package com.tempo.planner;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(TempoWidgetPlugin.class);
        registerPlugin(TempoFilePlugin.class);
        registerPlugin(TempoVoicePlugin.class);
        registerPlugin(TempoTimerPlugin.class);
        super.onCreate(savedInstanceState);
        handleLaunchIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleLaunchIntent(intent);
    }

    private void handleLaunchIntent(Intent intent) {
        if (intent == null) return;
        if (Intent.ACTION_SEND.equals(intent.getAction())) {
            CharSequence shared = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (shared == null) shared = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (shared != null) WidgetStore.setSharedText(this, shared.toString());
        }
        String view = intent.getStringExtra("tempo_view");
        String action = intent.getStringExtra("tempo_action");
        int widgetId = intent.getIntExtra("tempo_widget_id", 0);
        if (view != null || action != null || widgetId > 0) {
            WidgetStore.setLaunch(this, view, action, widgetId);
        }
    }
}
