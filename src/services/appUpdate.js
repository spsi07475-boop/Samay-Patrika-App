import { Browser } from "@capacitor/browser";
import { Capacitor, registerPlugin } from "@capacitor/core";

const RELEASE_API = "https://api.github.com/repos/spsi07475-boop/Samay-Patrika-Releases/releases/latest";
const RELEASE_PAGE = "https://github.com/spsi07475-boop/Samay-Patrika-Releases/releases/latest";
const USER_APK_NAME = "samaya-patrika-user.apk";
const ADMIN_APK_NAME = "samaya-patrika-admin.apk";

const AppUpdater = registerPlugin("AppUpdater");

export const APP_VERSION = __APP_VERSION__;
export const APP_FLAVOR = import.meta.env.VITE_APP_MODE === "admin" ? "admin" : "user";
export const TARGET_APK_NAME = APP_FLAVOR === "admin" ? ADMIN_APK_NAME : USER_APK_NAME;

export function isNativeAndroidUpdaterAvailable() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

function versionParts(value) {
  return String(value || "0")
    .replace(/^v/i, "")
    .split(".")
    .map((part) => Number.parseInt(part, 10) || 0);
}

export function isNewerVersion(candidate, current = APP_VERSION) {
  const next = versionParts(candidate);
  const installed = versionParts(current);
  const length = Math.max(next.length, installed.length);
  for (let index = 0; index < length; index += 1) {
    const difference = (next[index] || 0) - (installed[index] || 0);
    if (difference !== 0) return difference > 0;
  }
  return false;
}

export async function checkForAppUpdate() {
  const response = await fetch(RELEASE_API, {
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!response.ok) throw new Error("Unable to check GitHub for updates.");

  const release = await response.json();
  const asset = (release.assets || []).find((item) => item.name === TARGET_APK_NAME);
  const latestVersion = String(release.tag_name || "").replace(/^v/i, "");

  return {
    available: Boolean(asset) && isNewerVersion(latestVersion),
    currentVersion: APP_VERSION,
    latestVersion,
    apkName: TARGET_APK_NAME,
    downloadUrl: asset?.browser_download_url || RELEASE_PAGE,
    releaseUrl: release.html_url || RELEASE_PAGE,
    releaseNotes: typeof release.body === "string" ? release.body.trim() : "",
  };
}

export async function downloadAndInstallUpdate(url, onProgress) {
  if (!isNativeAndroidUpdaterAvailable()) {
    await Browser.open({ url: url || RELEASE_PAGE });
    return { status: "browser_opened" };
  }

  let listenerHandle = null;
  try {
    if (typeof onProgress === "function") {
      listenerHandle = await AppUpdater.addListener("downloadProgress", (event) => {
        onProgress(event);
      });
    }
    return await AppUpdater.downloadAndInstall({ url });
  } finally {
    if (listenerHandle) {
      await listenerHandle.remove();
    }
  }
}

export async function installDownloadedUpdate() {
  if (!isNativeAndroidUpdaterAvailable()) {
    return { status: "unsupported" };
  }
  return AppUpdater.installDownloadedApk();
}

export async function openAppUpdate(url = RELEASE_PAGE) {
  await Browser.open({ url });
}
