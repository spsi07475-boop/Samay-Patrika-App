import { Download, ExternalLink, RefreshCw, ShieldAlert, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  downloadAndInstallUpdate,
  installDownloadedUpdate,
  isNativeAndroidUpdaterAvailable,
  openAppUpdate,
} from "../services/appUpdate";

function formatMegabytes(bytes) {
  if (!bytes || bytes <= 0) return "";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function AppUpdateDialog({ update, onDismiss }) {
  const [status, setStatus] = useState("idle"); // idle | downloading | permission | launched | error
  const [progress, setProgress] = useState({ percent: 0, downloadedBytes: 0, totalBytes: -1 });
  const [errorMessage, setErrorMessage] = useState("");
  const canInstallInApp = isNativeAndroidUpdaterAvailable();

  const isBusy = status === "downloading";

  useEffect(() => {
    if (!update?.available) return undefined;
    const handleBack = (event) => {
      event.preventDefault();
      if (!isBusy) {
        onDismiss?.();
      }
    };
    window.addEventListener("samaya:back", handleBack);
    return () => window.removeEventListener("samaya:back", handleBack);
  }, [update?.available, isBusy, onDismiss]);

  if (!update?.available) return null;

  const handleUpdate = async () => {
    setErrorMessage("");
    if (!canInstallInApp) {
      await openAppUpdate(update.downloadUrl);
      onDismiss?.();
      return;
    }

    setStatus("downloading");
    setProgress({ percent: 0, downloadedBytes: 0, totalBytes: -1 });

    try {
      const result = await downloadAndInstallUpdate(
        update.downloadUrl,
        (event) => {
          setProgress({
            percent: typeof event?.percent === "number" ? event.percent : -1,
            downloadedBytes: event?.downloadedBytes || 0,
            totalBytes: event?.totalBytes || -1,
          });
        },
        update.sha256
      );

      if (result?.status === "permission_required") {
        setStatus("permission");
      } else {
        setStatus("launched");
      }
    } catch (error) {
      setErrorMessage(error?.message || "Failed to download the update. Please try again.");
      setStatus("error");
    }
  };

  const handleRetryInstall = async () => {
    setErrorMessage("");
    try {
      const result = await installDownloadedUpdate();
      if (result?.status === "permission_required") {
        setStatus("permission");
      } else {
        setStatus("launched");
      }
    } catch (error) {
      setErrorMessage(error?.message || "Could not start the installer. Please download again.");
      setStatus("error");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-update-title"
    >
      <div className="w-full max-w-md rounded-xl border border-patrika-line bg-white p-5 shadow-2xl dark:border-white/15 dark:bg-patrika-dark">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-patrika-navy text-white dark:bg-white dark:text-patrika-navy">
              <Download className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="app-update-title" className="text-lg font-bold text-patrika-ink dark:text-white">
                New update available
              </h2>
              <p className="text-xs font-semibold text-patrika-muted dark:text-white/65">
                v{update.currentVersion} → v{update.latestVersion}
              </p>
            </div>
          </div>
          {!isBusy && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss update dialog"
              className="rounded-md p-1 text-patrika-muted hover:bg-black/5 dark:text-white/60 dark:hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <p className="mt-4 text-sm leading-6 text-patrika-muted dark:text-white/75">
          {status === "idle" &&
            "A newer version of Samaya Patrika is ready. Updating keeps all your saved stories and settings."}
          {status === "downloading" &&
            "Downloading update inside the app. Android will ask you to confirm installation once complete."}
          {status === "permission" &&
            "Please allow \"Install unknown apps\" for Samaya Patrika in Android Settings, then return here and tap Install update."}
          {status === "launched" &&
            "The Android update prompt has been opened. Tap Update to finish installing the new version."}
          {status === "error" && errorMessage}
        </p>

        {status === "permission" && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300/60 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>You only need to grant this permission once for future in-app updates.</span>
          </div>
        )}

        {status === "downloading" && (
          <div className="mt-4">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-patrika-line dark:bg-white/10">
              <div
                className="h-full rounded-full bg-patrika-marigold transition-all duration-200"
                style={{ width: `${progress.percent >= 0 ? progress.percent : 35}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs font-semibold text-patrika-muted dark:text-white/70">
              <span>{progress.percent >= 0 ? `${progress.percent}%` : "Downloading…"}</span>
              <span>
                {formatMegabytes(progress.downloadedBytes)}
                {progress.totalBytes > 0 ? ` / ${formatMegabytes(progress.totalBytes)}` : ""}
              </span>
            </div>
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          {!isBusy && (
            <button
              type="button"
              onClick={onDismiss}
              className="rounded-md border border-patrika-line px-4 py-2.5 text-sm font-bold text-patrika-ink transition hover:bg-black/5 dark:border-white/15 dark:text-white dark:hover:bg-white/10"
            >
              {status === "launched" ? "Close" : "Later"}
            </button>
          )}

          {status === "error" && (
            <button
              type="button"
              onClick={() => openAppUpdate(update.downloadUrl)}
              className="inline-flex items-center gap-1.5 rounded-md border border-patrika-line px-3.5 py-2.5 text-sm font-bold text-patrika-navy dark:border-white/15 dark:text-white"
            >
              <ExternalLink className="h-4 w-4" /> Browser
            </button>
          )}

          {status === "permission" ? (
            <button
              type="button"
              onClick={handleRetryInstall}
              className="inline-flex items-center gap-2 rounded-md bg-patrika-navy px-4 py-2.5 text-sm font-bold text-white dark:bg-white dark:text-patrika-navy"
            >
              <Download className="h-4 w-4" /> Install update
            </button>
          ) : status === "launched" ? (
            <button
              type="button"
              onClick={handleRetryInstall}
              className="inline-flex items-center gap-2 rounded-md bg-patrika-navy px-4 py-2.5 text-sm font-bold text-white dark:bg-white dark:text-patrika-navy"
            >
              <RefreshCw className="h-4 w-4" /> Open installer again
            </button>
          ) : (
            <button
              type="button"
              onClick={handleUpdate}
              disabled={isBusy}
              className="inline-flex items-center gap-2 rounded-md bg-patrika-navy px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60 dark:bg-white dark:text-patrika-navy"
            >
              {isBusy ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" /> Downloading…
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" /> {status === "error" ? "Try again" : "Update"}
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
