package com.samayapatrika.app;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private static final int MAX_REDIRECTS = 5;
    private static final int CONNECT_TIMEOUT_MS = 15000;
    private static final int READ_TIMEOUT_MS = 30000;
    private static final String UPDATE_DIR = "updates";
    private static final String UPDATE_FILE = "samaya-patrika-update.apk";

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean isDownloading = new AtomicBoolean(false);

    @PluginMethod
    public void canInstallPackages(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", hasInstallPermission());
        call.resolve(result);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        openUnknownAppSourcesSettings();
        call.resolve();
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String downloadUrl = call.getString("url");
        if (downloadUrl == null || !downloadUrl.startsWith("https://")) {
            call.reject("A valid HTTPS APK URL is required.");
            return;
        }

        if (!isDownloading.compareAndSet(false, true)) {
            call.reject("An update download is already in progress.");
            return;
        }

        executor.execute(() -> {
            File apkFile = getUpdateFile();
            try {
                File parent = apkFile.getParentFile();
                if (parent != null && !parent.exists() && !parent.mkdirs()) {
                    throw new IllegalStateException("Could not create update directory.");
                }
                if (apkFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    apkFile.delete();
                }

                downloadWithRedirects(downloadUrl, apkFile);

                if (!apkFile.exists() || apkFile.length() <= 0) {
                    throw new IllegalStateException("Downloaded APK file is empty.");
                }

                JSObject result = new JSObject();
                if (!hasInstallPermission()) {
                    openUnknownAppSourcesSettings();
                    result.put("status", "permission_required");
                    call.resolve(result);
                    return;
                }

                launchInstaller(apkFile);
                result.put("status", "installer_launched");
                call.resolve(result);
            } catch (Exception e) {
                if (apkFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    apkFile.delete();
                }
                call.reject("Update download failed: " + e.getMessage(), e);
            } finally {
                isDownloading.set(false);
            }
        });
    }

    @PluginMethod
    public void installDownloadedApk(PluginCall call) {
        File apkFile = getUpdateFile();
        if (!apkFile.exists() || apkFile.length() <= 0) {
            call.reject("No downloaded update APK found.");
            return;
        }

        if (!hasInstallPermission()) {
            openUnknownAppSourcesSettings();
            JSObject result = new JSObject();
            result.put("status", "permission_required");
            call.resolve(result);
            return;
        }

        try {
            launchInstaller(apkFile);
            JSObject result = new JSObject();
            result.put("status", "installer_launched");
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Could not launch installer: " + e.getMessage(), e);
        }
    }

    private File getUpdateFile() {
        return new File(new File(getContext().getCacheDir(), UPDATE_DIR), UPDATE_FILE);
    }

    private boolean hasInstallPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return getContext().getPackageManager().canRequestPackageInstalls();
        }
        return true;
    }

    private void openUnknownAppSourcesSettings() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Context context = getContext();
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + context.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        }
    }

    private void launchInstaller(File apkFile) {
        Context context = getContext();
        Uri apkUri = FileProvider.getUriForFile(
            context,
            context.getPackageName() + ".fileprovider",
            apkFile
        );

        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(intent);
    }

    private void downloadWithRedirects(String initialUrl, File targetFile) throws Exception {
        String currentUrl = initialUrl;
        HttpURLConnection connection = null;

        try {
            for (int redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount++) {
                if (!currentUrl.startsWith("https://")) {
                    throw new SecurityException("Blocked non-HTTPS redirect.");
                }
                URL url = new URL(currentUrl);
                connection = (HttpURLConnection) url.openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
                connection.setReadTimeout(READ_TIMEOUT_MS);
                connection.setRequestProperty("Accept", "application/octet-stream");
                connection.connect();

                int code = connection.getResponseCode();
                if (code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307
                    || code == 308) {
                    String location = connection.getHeaderField("Location");
                    connection.disconnect();
                    connection = null;
                    if (location == null || location.isEmpty()) {
                        throw new IllegalStateException("Redirect missing Location header.");
                    }
                    currentUrl = new URL(url, location).toString();
                    continue;
                }

                if (code != HttpURLConnection.HTTP_OK) {
                    throw new IllegalStateException("Server returned HTTP " + code);
                }

                long totalBytes = connection.getContentLengthLong();
                long downloadedBytes = 0;
                int lastPercent = -1;

                try (
                    InputStream input = new BufferedInputStream(connection.getInputStream());
                    FileOutputStream output = new FileOutputStream(targetFile)
                ) {
                    byte[] buffer = new byte[16 * 1024];
                    int read;
                    while ((read = input.read(buffer)) != -1) {
                        output.write(buffer, 0, read);
                        downloadedBytes += read;

                        if (totalBytes > 0) {
                            int percent = (int) Math.min(100, (downloadedBytes * 100L) / totalBytes);
                            if (percent != lastPercent) {
                                lastPercent = percent;
                                emitProgress(percent, downloadedBytes, totalBytes);
                            }
                        } else if (lastPercent < 0) {
                            lastPercent = 0;
                            emitProgress(-1, downloadedBytes, -1);
                        }
                    }
                    output.flush();
                }

                emitProgress(100, downloadedBytes, totalBytes > 0 ? totalBytes : downloadedBytes);
                return;
            }

            throw new IllegalStateException("Too many redirects while downloading update.");
        } finally {
            if (connection != null) {
                connection.disconnect();
            }
        }
    }

    private void emitProgress(int percent, long downloadedBytes, long totalBytes) {
        JSObject payload = new JSObject();
        payload.put("percent", percent);
        payload.put("downloadedBytes", downloadedBytes);
        payload.put("totalBytes", totalBytes);
        notifyListeners("downloadProgress", payload);
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
