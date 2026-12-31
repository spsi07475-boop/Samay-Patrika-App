import { Browser } from "@capacitor/browser";
import { Capacitor, registerPlugin } from "@capacitor/core";

const RELEASE_API = "https://api.github.com/repos/spsi07475-boop/Samay-Patrika-Releases/releases/latest";
const RELEASE_PAGE = "https://github.com/spsi07475-boop/Samay-Patrika-Releases/releases/latest";
const ALLOWED_RELEASE_HOST = "github.com";
const ALLOWED_RELEASE_PATH_PREFIX = "/spsi07475-boop/Samay-Patrika-Releases/releases/download/";
const ALLOWED_RELEASE_PAGE_PREFIX = "/spsi07475-boop/Samay-Patrika-Releases/releases/";
const SHA256_DIGEST_RE = /^sha256:([a-f0-9]{64})$/i;
const USER_APK_NAME = "samaya-patrika-user.apk";
const ADMIN_APK_NAME = "samaya-patrika-admin.apk";

const AppUpdater = registerPlugin("AppUpdater");

export const APP_VERSION = __APP_VERSION__;
export const APP_FLAVOR = import.meta.env.VITE_APP_MODE === "admin" ? "admin" : "user";
export const TARGET_APK_NAME = APP_FLAVOR === "admin" ? ADMIN_APK_NAME : USER_APK_NAME;

function isTrustedReleaseUrl(rawUrl, expectedApkName = TARGET_APK_NAME) {
  try {
    const parsed = new URL(String(rawUrl || ""));
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== "443") return false;
    if (parsed.hostname.toLowerCase() !== ALLOWED_RELEASE_HOST) return false;
    if (!parsed.pathname.startsWith(ALLOWED_RELEASE_PATH_PREFIX)) return false;
    if (parsed.pathname.includes("..") || parsed.pathname.includes("\\")) return false;
    return parsed.pathname.endsWith(`/${expectedApkName}`);
  } catch {
    return false;
  }
}

function isTrustedReleasePageUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ""));
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return false;
    if (parsed.port && parsed.port !== "443") return false;
    if (parsed.hostname.toLowerCase() !== ALLOWED_RELEASE_HOST) return false;
    return parsed.pathname.startsWith(ALLOWED_RELEASE_PAGE_PREFIX);
  } catch {
    return false;
  }
}

function extractSha256(digest) {
  const match = String(digest || "").trim().match(SHA256_DIGEST_RE);
  return match ? match[1].toLowerCase() : "";
}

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
  const rawDownloadUrl = asset?.browser_download_url || "";
  const trustedDownload = isTrustedReleaseUrl(rawDownloadUrl, TARGET_APK_NAME);
  const safeReleaseUrl = isTrustedReleasePageUrl(release.html_url) ? release.html_url : RELEASE_PAGE;

  return {
    available: Boolean(asset) && trustedDownload && isNewerVersion(latestVersion),
    currentVersion: APP_VERSION,
    latestVersion,
    apkName: TARGET_APK_NAME,
    downloadUrl: trustedDownload ? rawDownloadUrl : safeReleaseUrl,
    sha256: extractSha256(asset?.digest),
    releaseUrl: safeReleaseUrl,
    releaseNotes: typeof release.body === "string" ? release.body.trim() : "",
  };
}

export async function downloadAndInstallUpdate(url, onProgress, sha256 = "") {
  if (!isTrustedReleaseUrl(url, TARGET_APK_NAME)) {
    throw new Error("Blocked untrusted update download URL.");
  }

  if (!isNativeAndroidUpdaterAvailable()) {
    await Browser.open({ url });
    return { status: "browser_opened" };
  }

  let listenerHandle = null;
  try {
    if (typeof onProgress === "function") {
      listenerHandle = await AppUpdater.addListener("downloadProgress", (event) => {
        onProgress(event);
      });
    }
    const payload = { url };
    if (sha256) payload.sha256 = sha256;
    return await AppUpdater.downloadAndInstall(payload);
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
  const safeUrl = isTrustedReleaseUrl(url, TARGET_APK_NAME) || isTrustedReleasePageUrl(url)
    ? url
    : RELEASE_PAGE;
  await Browser.open({ url: safeUrl });
}
