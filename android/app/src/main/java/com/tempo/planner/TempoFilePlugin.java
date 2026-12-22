package com.tempo.planner;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * WebView downloads (blob URLs) do not work on Android. Exports are written to
 * the cache and handed to the system chooser so the user can save or share them.
 */
@CapacitorPlugin(name = "TempoFile")
public class TempoFilePlugin extends Plugin {

    @PluginMethod
    public void shareFile(PluginCall call) {
        String filename = call.getString("filename", "tempo-export");
        String mime = call.getString("mime", "application/octet-stream");
        String base64 = call.getString("base64", "");
        if (filename == null || filename.isEmpty()) filename = "tempo-export";
        if (mime == null || mime.isEmpty()) mime = "application/octet-stream";
        filename = filename.replaceAll("[\\\\/:*?\"<>|]", "_");
        try {
            byte[] bytes = Base64.decode(base64 == null ? "" : base64, Base64.DEFAULT);
            File dir = new File(getContext().getCacheDir(), "exports");
            if (!dir.exists() && !dir.mkdirs()) {
                call.reject("Could not prepare the export folder");
                return;
            }
            File out = new File(dir, filename);
            try (FileOutputStream stream = new FileOutputStream(out)) {
                stream.write(bytes);
            }
            Uri uri = FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                out
            );
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType(mime);
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.putExtra(Intent.EXTRA_SUBJECT, filename);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, "Save or share " + filename);
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(chooser);
            JSObject ret = new JSObject();
            ret.put("uri", uri.toString());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Could not prepare the file", e);
        }
    }

    /**
     * Write the daily automatic backup straight to the phone's Downloads/Tempo
     * folder, without opening a share sheet. One file is kept and replaced.
     */
    @PluginMethod
    public void saveBackupFile(PluginCall call) {
        String filename = call.getString("filename", "tempo-autobackup.json");
        String content = call.getString("content", "");
        if (filename == null || filename.isEmpty()) filename = "tempo-autobackup.json";
        filename = filename.replaceAll("[\\\\/:*?\"<>|]", "_");
        Context ctx = getContext().getApplicationContext();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = ctx.getContentResolver();
                String folder = Environment.DIRECTORY_DOWNLOADS + "/Tempo";
                Uri target = null;
                try (Cursor cursor = resolver.query(
                        MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                        new String[] { MediaStore.MediaColumns._ID },
                        MediaStore.MediaColumns.DISPLAY_NAME + "=? AND " + MediaStore.MediaColumns.RELATIVE_PATH + " LIKE ?",
                        new String[] { filename, folder + "%" },
                        null)) {
                    if (cursor != null && cursor.moveToFirst()) {
                        target = ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cursor.getLong(0));
                    }
                } catch (Exception ignored) {
                    target = null;
                }
                if (target == null) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.MediaColumns.DISPLAY_NAME, filename);
                    values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                    values.put(MediaStore.MediaColumns.RELATIVE_PATH, folder);
                    target = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                }
                if (target == null) {
                    call.reject("Could not create the backup file");
                    return;
                }
                try (OutputStream stream = resolver.openOutputStream(target, "wt")) {
                    if (stream == null) {
                        call.reject("Could not open the backup file");
                        return;
                    }
                    stream.write(content == null ? new byte[0] : content.getBytes(StandardCharsets.UTF_8));
                }
                JSObject ret = new JSObject();
                ret.put("uri", target.toString());
                call.resolve(ret);
            } else {
                File base = ctx.getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS);
                if (base == null) base = ctx.getFilesDir();
                File dir = new File(base, "Tempo");
                if (!dir.exists() && !dir.mkdirs()) {
                    call.reject("Could not create the backup folder");
                    return;
                }
                File out = new File(dir, filename);
                try (FileOutputStream stream = new FileOutputStream(out)) {
                    stream.write(content == null ? new byte[0] : content.getBytes(StandardCharsets.UTF_8));
                }
                JSObject ret = new JSObject();
                ret.put("uri", out.getAbsolutePath());
                call.resolve(ret);
            }
        } catch (Exception e) {
            call.reject("Could not save the backup file", e);
        }
    }
}
