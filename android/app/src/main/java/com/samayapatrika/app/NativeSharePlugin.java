package com.samayapatrika.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "NativeShare")
public class NativeSharePlugin extends Plugin {
    @PluginMethod
    public void share(PluginCall call) {
        String title = call.getString("title", "");
        String text = call.getString("text", "");
        String url = call.getString("url", "");
        String dialogTitle = call.getString("dialogTitle", "Share story");

        StringBuilder body = new StringBuilder();
        if (text != null && !text.trim().isEmpty()) {
            body.append(text.trim());
        }
        if (url != null && !url.trim().isEmpty()) {
            String trimmedUrl = url.trim();
            if (body.length() > 0 && !body.toString().contains(trimmedUrl)) {
                body.append("\n\n").append(trimmedUrl);
            } else if (body.length() == 0) {
                body.append(trimmedUrl);
            }
        }

        String shareText = body.toString();
        if (shareText.isEmpty()) {
            call.reject("Nothing to share.");
            return;
        }

        Intent sendIntent = new Intent(Intent.ACTION_SEND);
        sendIntent.setType("text/plain");
        if (title != null && !title.trim().isEmpty()) {
            sendIntent.putExtra(Intent.EXTRA_SUBJECT, title.trim());
            sendIntent.putExtra(Intent.EXTRA_TITLE, title.trim());
        }
        sendIntent.putExtra(Intent.EXTRA_TEXT, shareText);

        String chooserTitle = (dialogTitle != null && !dialogTitle.trim().isEmpty())
            ? dialogTitle.trim()
            : "Share story";
        Intent chooser = Intent.createChooser(sendIntent, chooserTitle);

        Activity activity = getActivity();
        Context context = getContext();
        if (activity != null && !activity.isFinishing() && !activity.isDestroyed()) {
            activity.runOnUiThread(() -> {
                try {
                    if (activity.isFinishing() || activity.isDestroyed()) {
                        call.reject("App closed before share sheet could open.");
                        return;
                    }
                    activity.startActivity(chooser);
                    JSObject result = new JSObject();
                    result.put("shared", true);
                    call.resolve(result);
                } catch (Exception e) {
                    call.reject("Could not open share sheet: " + e.getMessage(), e);
                }
            });
            return;
        }

        if (context == null) {
            call.reject("Share sheet is unavailable right now.");
            return;
        }

        try {
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(chooser);
            JSObject result = new JSObject();
            result.put("shared", true);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Could not open share sheet: " + e.getMessage(), e);
        }
    }
}
