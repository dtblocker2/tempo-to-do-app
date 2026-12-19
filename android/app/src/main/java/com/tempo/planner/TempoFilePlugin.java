package com.tempo.planner;

import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;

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
}
