package com.tempo.planner;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.speech.RecognizerIntent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.Locale;

/**
 * Voice capture for task entry. The Android WebView has no Web Speech API, so
 * this plugin asks for the microphone permission and opens the phone's speech
 * recognizer, then returns the recognized words to the web app.
 */
@CapacitorPlugin(
    name = "TempoVoice",
    permissions = { @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO }) }
)
public class TempoVoicePlugin extends Plugin {

    @PluginMethod
    public void listen(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "microphonePermissionCallback");
            return;
        }
        startRecognizer(call);
    }

    @PermissionCallback
    private void microphonePermissionCallback(PluginCall call) {
        if (call == null) return;
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            startRecognizer(call);
        } else {
            call.reject("Microphone permission is needed for voice input. Allow it in phone settings.", "PERMISSION_DENIED");
        }
    }

    private void startRecognizer(PluginCall call) {
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag());
        intent.putExtra(RecognizerIntent.EXTRA_PROMPT, "Say a task, for example: add buy milk to Personal list tomorrow 6pm");
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
        try {
            startActivityForResult(call, intent, "speechResultCallback");
        } catch (ActivityNotFoundException e) {
            call.reject("No speech recognition service is available on this phone. You can type the task instead.", "NO_RECOGNIZER");
        } catch (Exception e) {
            call.reject("Could not start voice input.", "VOICE_FAILED");
        }
    }

    @ActivityCallback
    private void speechResultCallback(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result == null || result.getResultCode() != Activity.RESULT_OK) {
            call.reject("Voice input cancelled.", "CANCELLED");
            return;
        }
        Intent data = result.getData();
        ArrayList<String> matches = data != null ? data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null;
        String text = matches != null && !matches.isEmpty() ? matches.get(0) : "";
        if (text == null || text.trim().isEmpty()) {
            call.reject("I did not catch that. Please try again.", "NO_MATCH");
            return;
        }
        JSObject ret = new JSObject();
        ret.put("text", text.trim());
        call.resolve(ret);
    }
}
