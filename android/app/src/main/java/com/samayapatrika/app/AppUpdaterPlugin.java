package com.samayapatrika.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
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
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private static final int MAX_REDIRECTS = 5;
    private static final int CONNECT_TIMEOUT_MS = 15000;
    private static final int READ_TIMEOUT_MS = 30000;
    private static final long MAX_APK_BYTES = 100L * 1024L * 1024L;
    private static final String UPDATE_DIR = "updates";
    private static final String UPDATE_FILE_PREFIX = "samaya-patrika-update-";
    private static final String UPDATE_FILE_SUFFIX = ".apk";
    private static final String TEMP_FILE_SUFFIX = ".part";
    private static final String ALLOWED_RELEASE_HOST = "github.com";
    private static final String ALLOWED_RELEASE_PATH_PREFIX = "/spsi07475-boop/Samay-Patrika-Releases/releases/download/";
    private static final Set<String> ALLOWED_ASSET_HOSTS = new HashSet<>(Arrays.asList(
        "objects.githubusercontent.com",
        "release-assets.githubusercontent.com",
        "github-releases.githubusercontent.com"
    ));

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean isDownloading = new AtomicBoolean(false);

    @Override
    public void load() {
        super.load();
        // Clean up any leftover installer APKs from already-installed or superseded updates.
        executor.execute(this::cleanupStaleUpdateFiles);
    }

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
        String expectedSha256 = call.getString("sha256");

        try {
            validateInitialReleaseUri(downloadUrl);
        } catch (Exception e) {
            call.reject("Untrusted update download URL: " + e.getMessage());
            return;
        }

        byte[] expectedDigest = null;
        if (expectedSha256 != null && !expectedSha256.trim().isEmpty()) {
            try {
                expectedDigest = parseSha256Hex(expectedSha256.trim());
            } catch (Exception e) {
                call.reject("Invalid update checksum format.");
                return;
            }
        }

        if (!isDownloading.compareAndSet(false, true)) {
            call.reject("An update download is already in progress.");
            return;
        }

        final byte[] requiredDigest = expectedDigest;
        executor.execute(() -> {
            File updateDir = new File(getContext().getCacheDir(), UPDATE_DIR);
            String stamp = String.valueOf(System.currentTimeMillis());
            File tempFile = new File(updateDir, UPDATE_FILE_PREFIX + stamp + TEMP_FILE_SUFFIX);
            File apkFile = new File(updateDir, UPDATE_FILE_PREFIX + stamp + UPDATE_FILE_SUFFIX);
            try {
                if (!updateDir.exists() && !updateDir.mkdirs()) {
                    throw new IllegalStateException("Could not create update directory.");
                }
                clearUpdateDirectory(updateDir);

                byte[] actualDigest = downloadWithRedirects(downloadUrl, tempFile);

                if (!tempFile.exists() || tempFile.length() <= 0) {
                    throw new IllegalStateException("Downloaded APK file is empty.");
                }
                if (requiredDigest != null && !MessageDigest.isEqual(requiredDigest, actualDigest)) {
                    throw new SecurityException("Downloaded update checksum mismatch.");
                }

                if (!tempFile.renameTo(apkFile)) {
                    throw new IOException("Could not finalize downloaded update file.");
                }

                verifyApkMatchesInstalledApp(apkFile);

                if (!hasInstallPermission()) {
                    openUnknownAppSourcesSettings();
                    JSObject result = new JSObject();
                    result.put("status", "permission_required");
                    call.resolve(result);
                    return;
                }

                launchInstaller(apkFile, call);
            } catch (Exception e) {
                deleteQuietly(tempFile);
                deleteQuietly(apkFile);
                call.reject("Update download failed: " + e.getMessage(), e);
            } finally {
                isDownloading.set(false);
            }
        });
    }

    @PluginMethod
    public void installDownloadedApk(PluginCall call) {
        executor.execute(() -> {
            File apkFile = findLatestUpdateApk();
            if (apkFile == null || !apkFile.exists() || apkFile.length() <= 0 || apkFile.length() > MAX_APK_BYTES) {
                deleteQuietly(apkFile);
                call.reject("No valid downloaded update APK found.");
                return;
            }

            try {
                verifyApkMatchesInstalledApp(apkFile);
            } catch (Exception e) {
                deleteQuietly(apkFile);
                call.reject("Downloaded update failed verification: " + e.getMessage(), e);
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
                launchInstaller(apkFile, call);
            } catch (Exception e) {
                call.reject("Could not launch installer: " + e.getMessage(), e);
            }
        });
    }

    private String getExpectedApkName() {
        String pkg = getContext().getPackageName();
        return "com.samayapatrika.admin".equals(pkg)
            ? "samaya-patrika-admin.apk"
            : "samaya-patrika-user.apk";
    }

    private URI validateInitialReleaseUri(String rawUrl) throws Exception {
        if (rawUrl == null || rawUrl.trim().isEmpty()) {
            throw new SecurityException("Missing update URL.");
        }
        URI uri = new URI(rawUrl.trim());
        validateHttpsUriBase(uri);
        String host = uri.getHost().toLowerCase(Locale.ROOT);
        String rawPath = uri.getRawPath();
        if (!ALLOWED_RELEASE_HOST.equals(host)) {
            throw new SecurityException("Disallowed update host.");
        }
        if (rawPath == null || !rawPath.startsWith(ALLOWED_RELEASE_PATH_PREFIX)) {
            throw new SecurityException("Disallowed update repository path.");
        }
        if (containsPathTraversal(rawPath)) {
            throw new SecurityException("Invalid update path.");
        }
        if (!rawPath.endsWith("/" + getExpectedApkName())) {
            throw new SecurityException("Update APK filename does not match this app flavor.");
        }
        return uri;
    }

    private void validateRedirectUri(URI uri) {
        validateHttpsUriBase(uri);
        String host = uri.getHost().toLowerCase(Locale.ROOT);
        String rawPath = uri.getRawPath() == null ? "" : uri.getRawPath();
        if (ALLOWED_RELEASE_HOST.equals(host)) {
            if (!rawPath.startsWith(ALLOWED_RELEASE_PATH_PREFIX) || containsPathTraversal(rawPath)) {
                throw new SecurityException("Blocked redirect outside release download path.");
            }
            return;
        }
        if (!ALLOWED_ASSET_HOSTS.contains(host)) {
            throw new SecurityException("Blocked redirect to untrusted host.");
        }
    }

    private void validateHttpsUriBase(URI uri) {
        String scheme = uri.getScheme();
        if (scheme == null || !"https".equalsIgnoreCase(scheme)) {
            throw new SecurityException("Only HTTPS update URLs are allowed.");
        }
        if (uri.getRawUserInfo() != null) {
            throw new SecurityException("Userinfo is not allowed in update URLs.");
        }
        String host = uri.getHost();
        if (host == null || host.isEmpty()) {
            throw new SecurityException("Missing update host.");
        }
        int port = uri.getPort();
        if (port != -1 && port != 443) {
            throw new SecurityException("Unexpected port in update URL.");
        }
    }

    private boolean containsPathTraversal(String rawPath) {
        String lower = rawPath.toLowerCase(Locale.ROOT);
        return lower.contains("..") || lower.contains("\\") || lower.contains("%5c") || lower.contains("%2e%2e");
    }

    private byte[] parseSha256Hex(String hex) {
        if (hex.length() != 64) {
            throw new IllegalArgumentException("Expected 64 hex characters.");
        }
        byte[] result = new byte[32];
        for (int i = 0; i < 64; i += 2) {
            int hi = Character.digit(hex.charAt(i), 16);
            int lo = Character.digit(hex.charAt(i + 1), 16);
            if (hi < 0 || lo < 0) {
                throw new IllegalArgumentException("Invalid hex character.");
            }
            result[i / 2] = (byte) ((hi << 4) | lo);
        }
        return result;
    }

    private void verifyApkMatchesInstalledApp(File apkFile) throws Exception {
        Context context = getContext();
        PackageManager pm = context.getPackageManager();
        String expectedPackage = context.getPackageName();

        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? PackageManager.GET_SIGNING_CERTIFICATES
            : getLegacySignaturesFlag();

        PackageInfo installedInfo = pm.getPackageInfo(expectedPackage, flags);
        PackageInfo archiveInfo = pm.getPackageArchiveInfo(apkFile.getAbsolutePath(), flags);

        if (archiveInfo == null || archiveInfo.packageName == null) {
            throw new SecurityException("Could not parse downloaded APK package info.");
        }
        if (!expectedPackage.equals(archiveInfo.packageName)) {
            throw new SecurityException("Downloaded APK package name does not match this app.");
        }

        long installedVersionCode = getVersionCode(installedInfo);
        long archiveVersionCode = getVersionCode(archiveInfo);
        if (archiveVersionCode <= installedVersionCode) {
            throw new SecurityException(
                "Downloaded APK version (" + archiveVersionCode + ") is not newer than installed version (" + installedVersionCode + ")."
            );
        }

        verifySigningCertificates(installedInfo, archiveInfo);
    }

    private void verifySigningCertificates(PackageInfo installedInfo, PackageInfo archiveInfo) throws Exception {
        Set<String> installedCurrentDigests = getSignerDigests(extractCurrentSignatures(installedInfo));
        Set<String> archiveCurrentDigests = getSignerDigests(extractCurrentSignatures(archiveInfo));

        if (installedCurrentDigests.isEmpty() || archiveCurrentDigests.isEmpty()) {
            throw new SecurityException("Could not verify APK signing certificates.");
        }
        if (installedCurrentDigests.equals(archiveCurrentDigests)) {
            return;
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            && installedInfo.signingInfo != null
            && archiveInfo.signingInfo != null
            && !installedInfo.signingInfo.hasMultipleSigners()
            && !archiveInfo.signingInfo.hasMultipleSigners()) {
            Set<String> installedHistory = getSignerDigests(installedInfo.signingInfo.getSigningCertificateHistory());
            Set<String> archiveHistory = getSignerDigests(archiveInfo.signingInfo.getSigningCertificateHistory());
            boolean rotatedFromInstalled = archiveHistory.containsAll(installedCurrentDigests);
            boolean archiveIsOlderKey = installedHistory.containsAll(archiveCurrentDigests);
            if (rotatedFromInstalled && !archiveIsOlderKey) {
                return;
            }
        }

        throw new SecurityException("Downloaded APK signing certificate does not match this app.");
    }

    @SuppressWarnings("deprecation")
    private int getLegacySignaturesFlag() {
        return PackageManager.GET_SIGNATURES;
    }

    private Set<String> getSignerDigests(Signature[] signatures) throws Exception {
        Set<String> digests = new HashSet<>();
        if (signatures == null) {
            return digests;
        }
        for (Signature signature : signatures) {
            if (signature == null) continue;
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest(signature.toByteArray());
            digests.add(toHex(hash));
        }
        return digests;
    }

    @SuppressWarnings("deprecation")
    private Signature[] extractCurrentSignatures(PackageInfo info) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            SigningInfo signingInfo = info.signingInfo;
            if (signingInfo == null) return null;
            return signingInfo.getApkContentsSigners();
        }
        return info.signatures;
    }

    private String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.ROOT, "%02x", b & 0xff));
        }
        return sb.toString();
    }

    private File findLatestUpdateApk() {
        File dir = new File(getContext().getCacheDir(), UPDATE_DIR);
        if (!dir.exists() || !dir.isDirectory()) {
            return null;
        }
        File[] files = dir.listFiles();
        if (files == null) {
            return null;
        }
        File newest = null;
        for (File file : files) {
            if (!file.isFile() || !isManagedUpdateApk(file.getName())) {
                continue;
            }
            if (newest == null || file.lastModified() > newest.lastModified()) {
                newest = file;
            }
        }
        return newest;
    }

    private boolean isManagedUpdateApk(String name) {
        return name != null
            && name.startsWith(UPDATE_FILE_PREFIX)
            && name.endsWith(UPDATE_FILE_SUFFIX);
    }

    private void deleteQuietly(File file) {
        if (file != null && file.exists()) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
        }
    }

    private void clearUpdateDirectory(File dir) {
        if (dir == null || !dir.exists() || !dir.isDirectory()) {
            return;
        }
        File[] files = dir.listFiles();
        if (files == null) {
            return;
        }
        for (File file : files) {
            deleteQuietly(file);
        }
    }

    private void cleanupStaleUpdateFiles() {
        try {
            Context context = getContext();
            if (context == null) return;
            File dir = new File(context.getCacheDir(), UPDATE_DIR);
            if (!dir.exists() || !dir.isDirectory()) return;

            File[] files = dir.listFiles();
            if (files == null || files.length == 0) return;

            PackageManager pm = context.getPackageManager();
            PackageInfo installedInfo = pm.getPackageInfo(context.getPackageName(), 0);
            long installedVersionCode = getVersionCode(installedInfo);

            for (File file : files) {
                if (!file.isFile() || !isManagedUpdateApk(file.getName())) {
                    deleteQuietly(file);
                    continue;
                }
                PackageInfo archiveInfo = pm.getPackageArchiveInfo(file.getAbsolutePath(), 0);
                if (archiveInfo == null || getVersionCode(archiveInfo) <= installedVersionCode) {
                    deleteQuietly(file);
                }
            }
        } catch (Exception ignored) {
            // Best-effort cache cleanup only.
        }
    }

    @SuppressWarnings("deprecation")
    private long getVersionCode(PackageInfo info) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return info.getLongVersionCode();
        }
        return info.versionCode;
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

    private void launchInstaller(File apkFile, PluginCall call) throws Exception {
        verifyApkMatchesInstalledApp(apkFile);

        Context context = getContext();
        Uri apkUri = FileProvider.getUriForFile(
            context,
            context.getPackageName() + ".fileprovider",
            apkFile
        );

        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        intent.setClipData(ClipData.newRawUri("Samaya Patrika Update", apkUri));
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_CLEAR_TOP);

        Activity activity = getActivity();
        if (activity != null && !activity.isFinishing() && !activity.isDestroyed()) {
            activity.runOnUiThread(() -> {
                try {
                    if (activity.isFinishing() || activity.isDestroyed()) {
                        call.reject("App closed before the update installer could open.");
                        return;
                    }
                    activity.startActivity(intent);
                    JSObject result = new JSObject();
                    result.put("status", "installer_launched");
                    call.resolve(result);
                } catch (Exception e) {
                    call.reject("Could not launch installer: " + e.getMessage(), e);
                }
            });
        } else {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            JSObject result = new JSObject();
            result.put("status", "installer_launched");
            call.resolve(result);
        }
    }

    private byte[] downloadWithRedirects(String initialUrl, File targetFile) throws Exception {
        URI currentUri = validateInitialReleaseUri(initialUrl);
        HttpURLConnection connection = null;

        try {
            for (int redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount++) {
                URL url = currentUri.toURL();
                connection = (HttpURLConnection) url.openConnection();
                connection.setInstanceFollowRedirects(false);
                connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
                connection.setReadTimeout(READ_TIMEOUT_MS);
                connection.setRequestProperty("Accept", "application/octet-stream");
                connection.setRequestProperty("Accept-Encoding", "identity");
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
                    URI nextUri = currentUri.resolve(location);
                    validateRedirectUri(nextUri);
                    currentUri = nextUri;
                    continue;
                }

                if (code != HttpURLConnection.HTTP_OK) {
                    throw new IllegalStateException("Server returned HTTP " + code);
                }

                long totalBytes = connection.getContentLengthLong();
                if (totalBytes > MAX_APK_BYTES) {
                    throw new SecurityException("Update APK exceeds maximum allowed size.");
                }

                long downloadedBytes = 0;
                int lastPercent = -1;
                MessageDigest digest = MessageDigest.getInstance("SHA-256");

                try (
                    InputStream input = new BufferedInputStream(connection.getInputStream());
                    FileOutputStream output = new FileOutputStream(targetFile)
                ) {
                    byte[] buffer = new byte[16 * 1024];
                    int read;
                    while ((read = input.read(buffer)) != -1) {
                        downloadedBytes += read;
                        if (downloadedBytes > MAX_APK_BYTES) {
                            throw new SecurityException("Update APK exceeds maximum allowed size.");
                        }
                        digest.update(buffer, 0, read);
                        output.write(buffer, 0, read);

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
                    output.getFD().sync();
                }

                if (totalBytes > 0 && downloadedBytes != totalBytes) {
                    throw new IOException("Incomplete update download (" + downloadedBytes + " of " + totalBytes + " bytes).");
                }

                emitProgress(100, downloadedBytes, totalBytes > 0 ? totalBytes : downloadedBytes);
                return digest.digest();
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
        isDownloading.set(false);
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
