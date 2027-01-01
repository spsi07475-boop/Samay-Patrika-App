import { Capacitor, registerPlugin } from "@capacitor/core";
import { Check, Copy, Share2 } from "lucide-react";
import { useState } from "react";
import { normalizeExternalUrl } from "../utils/sanitizeArticleText";

const NativeShare = registerPlugin("NativeShare");

function isLocalhostUrl(rawUrl) {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return true;
  }
}

function getShareUrl(article) {
  const sourceUrl = normalizeExternalUrl(article?.originalUrl || article?.sourceUrl);
  if (sourceUrl) return sourceUrl;
  if (!Capacitor.isNativePlatform() && typeof window !== "undefined") {
    const href = window.location.href;
    if (!isLocalhostUrl(href)) return href;
  }
  return "";
}

function isNativeAndroid() {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";
}

function buildShareText(title, summary, url) {
  return [title, summary, url].filter(Boolean).join("\n\n");
}

export default function ShareButton({ article, variant = "icon" }) {
  const [copied, setCopied] = useState(false);
  const nativeAndroid = isNativeAndroid();
  const canWebShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const canShareSheet = nativeAndroid || canWebShare;

  async function handleShare(event) {
    event?.preventDefault?.();
    event?.stopPropagation?.();

    const title = String(article?.title || "").trim();
    const summary = String(article?.summary || "").trim();
    const url = getShareUrl(article);
    const fullText = buildShareText(title, summary, url);

    if (!fullText) {
      return;
    }

    try {
      if (nativeAndroid) {
        await NativeShare.share({
          title,
          text: [title, summary].filter(Boolean).join("\n\n"),
          url,
          dialogTitle: "Share article",
        });
        return;
      }

      if (canWebShare) {
        const shareData = {};
        if (title) shareData.title = title;
        if (summary) shareData.text = summary;
        if (url) shareData.url = url;
        await navigator.share(shareData);
        return;
      }

      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  const Icon = copied ? Check : canShareSheet ? Share2 : Copy;

  return (
    <button
      type="button"
      aria-label={copied ? "Article link copied" : "Share article"}
      onClick={handleShare}
      className={
        variant === "label"
          ? "inline-flex items-center gap-2 rounded-md border border-patrika-line px-3 py-2 text-sm font-semibold text-patrika-navy transition hover:border-patrika-marigold hover:text-patrika-marigold dark:border-white/15 dark:text-white"
          : "tap-target border border-patrika-line bg-white text-patrika-navy hover:border-patrika-marigold hover:text-patrika-marigold dark:border-white/15 dark:bg-white/10 dark:text-white"
      }
    >
      <Icon className="h-5 w-5" />
      {variant === "label" ? <span>{copied ? "Copied" : "Share"}</span> : null}
    </button>
  );
}
