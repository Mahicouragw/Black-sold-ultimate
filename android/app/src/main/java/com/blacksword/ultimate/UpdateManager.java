package com.blacksword.ultimate;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Locale;

/**
 * The update path for the installed app.
 *
 * <p>It asks one small JSON file on the web whether a newer build exists, offers
 * it in a panel, downloads the package into the app's own cache and hands it to
 * the Android installer. The downloaded file is called {@code update.apk} and
 * is overwritten every time, so the player never ends up with a pile of
 * {@code update(1).apk}, {@code update(2).apk} in Downloads: nothing is ever
 * written outside the app, and whatever is left over is deleted the next time
 * the app starts.
 */
public final class UpdateManager {

    /** Where the release manifest lives. Keep in step with the published site. */
    static final String MANIFEST_URL =
            "https://mahicouragw.github.io/Black-sold-ultimate/version.json";

    private static final String DIR_NAME = "updates";
    private static final String FILE_NAME = "update.apk";
    private static final int CONNECT_TIMEOUT_MS = 10000;
    private static final int READ_TIMEOUT_MS = 20000;
    private static final long STARTUP_DELAY_MS = 2500;

    private static UpdateManager instance;

    private final Context context;
    private final Handler main = new Handler(Looper.getMainLooper());

    private boolean downloading;
    private boolean started;
    private volatile Thread worker;
    private FileOutputStream sink;

    /** A build the player said yes to, waiting for the "install unknown apps" switch. */
    private String pendingUrl;
    private String pendingVersion;

    private UpdateManager(Context context) {
        this.context = context.getApplicationContext();
    }

    static synchronized UpdateManager get(Context context) {
        if (instance == null) instance = new UpdateManager(context.getApplicationContext());
        return instance;
    }

    /** Private cache folder that holds exactly one package at a time. */
    private File updateDir() {
        return new File(context.getCacheDir(), DIR_NAME);
    }

    private File apkFile() {
        return new File(updateDir(), FILE_NAME);
    }

    // ───────────────────────────── start of the app ─────────────────────────────

    /**
     * Called once from {@code onCreate}: delete anything a previous run left
     * behind, then look for a newer build a moment later so the launch itself is
     * never held up by the network.
     */
    void onAppStarted() {
        if (started) return;
        started = true;
        cleanup();
        main.postDelayed(() -> check(false), STARTUP_DELAY_MS);
    }

    /**
     * Called from {@code onResume}: a player who went to the system settings to
     * allow installs comes back here and the download picks itself up.
     */
    void onAppResumed() {
        if (pendingUrl == null) return;
        if (downloading) return;
        if (canInstallPackages()) {
            String url = pendingUrl, version = pendingVersion;
            pendingUrl = null;
            pendingVersion = null;
            startDownload(url, version);
        }
    }

    /**
     * Delete every leftover package. Called at start-up and again whenever a
     * download fails, so {@code cacheDir/updates} is empty between updates.
     */
    void cleanup() {
        File dir = updateDir();
        File[] files = dir.listFiles();
        if (files == null) return;
        Arrays.sort(files, Comparator.comparingLong(File::lastModified));
        for (File file : files) {
            if (!file.isFile()) continue;
            if (downloading && file.equals(apkFile())) continue;
            // noinspection ResultOfMethodCallIgnored
            file.delete();
        }
    }

    // ─────────────────────────────── the check ────────────────────────────────

    /** @param manual true when the player asked, so "you are up to date" is said out loud. */
    void check(final boolean manual) {
        final Activity activity = currentActivity();
        if (activity == null && !manual) return;
        final long installed = installedVersionCode();
        Thread thread = new Thread(() -> {
            JSONObject manifest = fetchManifest();
            final JSONObject ready = manifest;
            main.post(() -> {
                Activity host = currentActivity();
                if (host == null) return;
                if (ready == null) {
                    if (manual) Toast.makeText(host, "Could not reach the update server. Try again when you are online.", Toast.LENGTH_LONG).show();
                    return;
                }
                String name = ready.optString("version_name", "");
                int code = ready.optInt("version_code", 0);
                if (code <= 0 || code <= installed) {
                    if (manual) Toast.makeText(host, "You are on the latest version" + (name.isEmpty() ? "." : " (" + name + ")."), Toast.LENGTH_SHORT).show();
                    return;
                }
                showPanel(host, ready);
            });
        }, "update-check");
        thread.setDaemon(true);
        thread.start();
    }

    private JSONObject fetchManifest() {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(MANIFEST_URL).openConnection();
            connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
            connection.setReadTimeout(READ_TIMEOUT_MS);
            connection.setInstanceFollowRedirects(true);
            connection.setRequestProperty("User-Agent", "BlackSwordUltimate/" + installedVersionName());
            connection.setRequestProperty("Accept", "application/json");
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) return null;
            try (InputStream in = connection.getInputStream()) {
                return new JSONObject(readAll(in));
            }
        } catch (Exception error) {
            return null;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    // ─────────────────────────────── the panel ────────────────────────────────

    private void showPanel(Activity activity, JSONObject manifest) {
        final String apkUrl = manifest.optString("apk_url", "");
        if (apkUrl.isEmpty()) return;
        final String title = manifest.optString("title", "Update to the latest version");
        final String version = manifest.optString("version_name", "");
        final String changelog = manifest.optString("changelog", "");
        final boolean forced = manifest.optBoolean("force_update", false);

        StringBuilder body = new StringBuilder();
        if (!version.isEmpty()) body.append("Version ").append(version).append('\n');
        if (!changelog.isEmpty()) body.append('\n').append(changelog);

        AlertDialog.Builder builder = new AlertDialog.Builder(activity)
                .setTitle(title)
                .setMessage(body.toString().trim())
                .setCancelable(!forced)
                .setNegativeButton(forced ? "Close" : "Later",
                        forced ? (dialog, which) -> activity.finishAndRemoveTask() : null)
                .setPositiveButton("Update", (dialog, which) -> beginUpdate(activity, apkUrl, version));
        AlertDialog dialog = builder.create();
        dialog.setCanceledOnTouchOutside(!forced);
        dialog.show();
    }

    // ─────────────────────────────── the install ──────────────────────────────

    /**
     * Android 8 and later need the player to allow this app to install packages.
     * The switch is opened for this app only; the download resumes on return.
     */
    private void beginUpdate(Activity activity, String apkUrl, String version) {
        if (!canInstallPackages()) {
            pendingUrl = apkUrl;
            pendingVersion = version;
            Toast.makeText(activity, "Allow installs for Black Sword Ultimate, then come back.", Toast.LENGTH_LONG).show();
            try {
                Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + context.getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(intent);
            } catch (Exception error) {
                try {
                    activity.startActivity(new Intent(Settings.ACTION_SECURITY_SETTINGS)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (Exception ignored) {
                    Toast.makeText(activity, "Open Settings, allow installs for this app, then press Update again.", Toast.LENGTH_LONG).show();
                }
            }
            return;
        }
        startDownload(apkUrl, version);
    }

    private boolean canInstallPackages() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
        try {
            return context.getPackageManager().canRequestPackageInstalls();
        } catch (Exception error) {
            return false;
        }
    }

    private void startDownload(final String apkUrl, final String version) {
        final Activity activity = currentActivity();
        if (activity == null || downloading) return;

        // One file, always the same name, always freshly written.
        File dir = updateDir();
        // noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        cleanup();
        final File target = apkFile();

        final ProgressBar bar = new ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(100);
        final TextView line = new TextView(activity);
        line.setText(version.isEmpty() ? "Downloading the update…" : "Downloading version " + version + "…");
        LinearLayout layout = new LinearLayout(activity);
        layout.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) (20 * activity.getResources().getDisplayMetrics().density);
        layout.setPadding(pad, pad, pad, pad / 2);
        layout.addView(line, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        layout.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        final AlertDialog progress = new AlertDialog.Builder(activity)
                .setTitle("Update")
                .setView(layout)
                .setCancelable(false)
                .setNegativeButton("Cancel", (dialog, which) -> cancelDownload())
                .create();
        progress.show();

        downloading = true;
        worker = new Thread(() -> {
            HttpURLConnection connection = null;
            boolean ok = false;
            try {
                connection = (HttpURLConnection) new URL(apkUrl).openConnection();
                connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
                connection.setReadTimeout(READ_TIMEOUT_MS);
                connection.setInstanceFollowRedirects(true);
                connection.setRequestProperty("User-Agent", "BlackSwordUltimate/" + installedVersionName());
                int status = connection.getResponseCode();
                if (status != HttpURLConnection.HTTP_OK) throw new IOException("HTTP " + status);
                long total = connection.getContentLength();
                sink = new FileOutputStream(target, false);
                byte[] buffer = new byte[64 * 1024];
                long done = 0;
                int read;
                int lastPercent = -1;
                try (InputStream in = connection.getInputStream()) {
                    while ((read = in.read(buffer)) != -1) {
                        sink.write(buffer, 0, read);
                        done += read;
                        if (total > 0) {
                            int percent = (int) Math.min(100, (done * 100) / total);
                            if (percent != lastPercent) {
                                lastPercent = percent;
                                final int shown = percent;
                                main.post(() -> {
                                    bar.setProgress(shown);
                                    line.setText(String.format(Locale.US, "Downloading… %d%%", shown));
                                });
                            }
                        }
                    }
                    sink.flush();
                }
                ok = target.length() > 0 && (total <= 0 || target.length() == total);
            } catch (Exception error) {
                ok = false;
            } finally {
                closeQuietly();
                if (connection != null) connection.disconnect();
                downloading = false;
                if (!ok) {
                    // A failed or cancelled download leaves nothing behind.
                    // noinspection ResultOfMethodCallIgnored
                    target.delete();
                    cleanup();
                }
                final boolean delivered = ok;
                main.post(() -> {
                    progress.dismiss();
                    Activity host = currentActivity();
                    if (host == null) return;
                    if (!delivered) {
                        Toast.makeText(host, "The update did not download. Check your connection and try again.", Toast.LENGTH_LONG).show();
                        return;
                    }
                    install(host, target);
                });
            }
        }, "update-download");
        worker.setDaemon(true);
        worker.start();
    }

    private void cancelDownload() {
        Thread running = worker;
        worker = null;
        if (running != null) running.interrupt();
        closeQuietly();
        downloading = false;
        File target = apkFile();
        // noinspection ResultOfMethodCallIgnored
        target.delete();
        cleanup();
    }

    /** Hand the private file to the system installer through our FileProvider. */
    private void install(Activity activity, File apk) {
        try {
            Uri uri = FileProvider.getUriForFile(activity,
                    context.getPackageName() + ".fileprovider", apk);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            activity.startActivity(intent);
        } catch (Exception error) {
            Toast.makeText(activity, "The installer could not open. Allow installs for this app in Settings and try again.", Toast.LENGTH_LONG).show();
            // noinspection ResultOfMethodCallIgnored
            apk.delete();
        }
    }

    // ─────────────────────────────── small helpers ────────────────────────────

    private void closeQuietly() {
        try {
            if (sink != null) sink.close();
        } catch (IOException ignored) {
            // closing a cancelled stream is allowed to fail
        }
        sink = null;
    }

    private long installedVersionCode() {
        try {
            return PackageInfoCompat.getLongVersionCode(
                    context.getPackageManager().getPackageInfo(context.getPackageName(), 0));
        } catch (Exception error) {
            return 0L;
        }
    }

    private String installedVersionName() {
        try {
            String name = context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName;
            return name == null ? "0" : name;
        } catch (Exception error) {
            return "0";
        }
    }

    private Activity currentActivity() {
        return AppActivityHolder.current();
    }

    private static String readAll(InputStream in) throws IOException {
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int read;
        while ((read = in.read(buffer)) != -1) out.write(buffer, 0, read);
        return out.toString("UTF-8");
    }

    /** Keeps one reference to the running activity without leaking a stale one. */
    static final class AppActivityHolder {
        private static Activity current;

        static void set(Activity activity) {
            current = activity;
        }

        static Activity current() {
            return current;
        }
    }
}
