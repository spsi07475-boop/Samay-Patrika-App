import { Capacitor } from "@capacitor/core";
import { Check, Copy, Share2 } from "lucide-react";
import { useState } from "react";
import { normalizeExternalUrl } from "../utils/sanitizeArticleText";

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

export default function ShareButton({ article, variant = "icon" }) {
  const [copied, setCopied] = useState(false);
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  async function handleShare() {
    const title = String(article?.title || "").trim();
    const text = String(article?.summary || "").trim();
    const url = getShareUrl(article);

    const shareData = {};
    if (title) shareData.title = title;
    if (text) shareData.text = text;
    if (url) shareData.url = url;

    if (!shareData.title && !shareData.text && !shareData.url) {
      return;
    }

    try {
      if (canNativeShare) {
        await navigator.share(shareData);
        return;
      }

      const fallbackText = url
        ? [title, url].filter(Boolean).join("\n\n")
        : [title, text].filter(Boolean).join("\n\n");
      await navigator.clipboard.writeText(fallbackText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  const Icon = copied ? Check : canNativeShare ? Share2 : Copy;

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
