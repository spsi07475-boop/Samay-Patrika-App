import { useEffect, useState } from "react";
import { AlertTriangle, Bell, Eye, Image as ImageIcon, Pin, Save, Send, X } from "lucide-react";
import { CATEGORIES } from "../../constants";

const PRIORITY_OPTIONS = [
  { value: 1, label: "1 — Pinned / Top Lead" },
  { value: 2, label: "2 — High Priority" },
  { value: 3, label: "3 — Featured" },
  { value: 4, label: "4 — Standard" },
  { value: 5, label: "5 — Low" },
];

const CATEGORY_OPTIONS = CATEGORIES.filter((c) => c.value !== "top" && c.value !== "breaking");

function isValidHttpUrl(url) {
  if (!url || !url.trim()) return true;
  return /^https?:\/\/.+/i.test(url.trim());
}

export default function ArticleEditorModal({ isOpen, article, onClose, onSave }) {
  const isEditing = Boolean(article);
  const [langTab, setLangTab] = useState("en");
  const [previewLang, setPreviewLang] = useState("en");
  const [showPreview, setShowPreview] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [imageBroken, setImageBroken] = useState(false);

  const [titleEn, setTitleEn] = useState("");
  const [summaryEn, setSummaryEn] = useState("");
  const [contentEn, setContentEn] = useState("");
  const [titleKn, setTitleKn] = useState("");
  const [summaryKn, setSummaryKn] = useState("");
  const [contentKn, setContentKn] = useState("");
  const [category, setCategory] = useState("General");
  const [imageUrl, setImageUrl] = useState("");
  const [sourceName, setSourceName] = useState("Self");
  const [sourceUrl, setSourceUrl] = useState("");
  const [tags, setTags] = useState("");
  const [isBreaking, setIsBreaking] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [priority, setPriority] = useState(4);
  const [status, setStatus] = useState("published");
  const [sendNotification, setSendNotification] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFormError("");
    setImageBroken(false);
    setSendNotification(false);

    if (article) {
      const isKnOnly = article.language === "kn" && !article.titleEn;
      setTitleEn(article.titleEn || (isKnOnly ? "" : article.title || ""));
      setSummaryEn(article.summaryEn || (isKnOnly ? "" : article.summary || ""));
      setContentEn(article.contentEn || (isKnOnly ? "" : article.content || ""));
      setTitleKn(article.titleKn || (isKnOnly ? article.rawTitle || article.title || "" : ""));
      setSummaryKn(article.summaryKn || (isKnOnly ? article.summary || "" : ""));
      setContentKn(article.contentKn || (isKnOnly ? article.rawContent || article.content || "" : ""));
      setCategory(article.category || "General");
      setImageUrl(article.imageUrl || "");
      setSourceName(article.sourceName || "Self");
      setSourceUrl(article.sourceUrl || article.originalUrl || "");
      setTags(Array.isArray(article.tags) ? article.tags.join(", ") : "");
      setIsBreaking(Boolean(article.isBreaking));
      setIsPinned(Boolean(article.isPinned));
      setPriority(typeof article.priority === "number" ? article.priority : 4);
      setStatus(article.status === "draft" ? "draft" : "published");
      setLangTab(isKnOnly ? "kn" : "en");
      setPreviewLang(isKnOnly ? "kn" : "en");
    } else {
      setTitleEn("");
      setSummaryEn("");
      setContentEn("");
      setTitleKn("");
      setSummaryKn("");
      setContentKn("");
      setCategory("General");
      setImageUrl("");
      setSourceName("Self");
      setSourceUrl("");
      setTags("");
      setIsBreaking(false);
      setIsPinned(false);
      setPriority(4);
      setStatus("published");
      setLangTab("en");
      setPreviewLang("en");
    }
  }, [isOpen, article]);

  if (!isOpen) return null;

  const imageUrlValid = isValidHttpUrl(imageUrl);
  const sourceUrlValid = isValidHttpUrl(sourceUrl);

  const previewTitle =
    previewLang === "kn"
      ? titleKn || titleEn || "Headline preview appears here"
      : titleEn || titleKn || "Headline preview appears here";
  const previewSummary =
    previewLang === "kn"
      ? summaryKn || summaryEn || "Short summary preview as readers see it in the swipe feed."
      : summaryEn || summaryKn || "Short summary preview as readers see it in the swipe feed.";

  async function submitWithStatus(targetStatus) {
    setFormError("");
    const primaryTitle = titleEn.trim() || titleKn.trim();
    if (primaryTitle.length < 3) {
      setFormError("Enter a headline of at least 3 characters in English or Kannada.");
      return;
    }
    if (!imageUrlValid) {
      setFormError("Image URL must start with http:// or https://");
      return;
    }
    if (!sourceUrlValid) {
      setFormError("Source Link must start with http:// or https://");
      return;
    }
    if (targetStatus === "published" && sendNotification) {
      const ok = window.confirm(
        "Send a push notification alert to all registered user devices for this article?"
      );
      if (!ok) return;
    }

    const payload = {
      title: primaryTitle,
      summary: summaryEn.trim() || summaryKn.trim(),
      content: contentEn.trim() || contentKn.trim(),
      title_en: titleEn.trim() || null,
      summary_en: summaryEn.trim() || null,
      content_en: contentEn.trim() || null,
      title_kn: titleKn.trim() || null,
      summary_kn: summaryKn.trim() || null,
      content_kn: contentKn.trim() || null,
      category,
      image_url: imageUrl.trim(),
      source_name: sourceName.trim() || "Self",
      source_url: sourceUrl.trim(),
      is_breaking: isBreaking,
      is_pinned: isPinned,
      priority: isPinned ? 1 : Number(priority),
      status: targetStatus,
      send_notification: targetStatus === "published" ? sendNotification : false,
      tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
    };

    setSaving(true);
    try {
      await onSave(payload);
    } catch (err) {
      setFormError(err.message || "Failed to save article.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-5xl rounded-2xl bg-white dark:bg-ink-900 p-4 sm:p-6 shadow-2xl border border-patrika-line dark:border-ink-800 my-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-patrika-line pb-3 dark:border-ink-800">
          <div>
            <h3 className="font-editorial text-xl sm:text-2xl font-bold text-patrika-ink dark:text-ink-50">
              {isEditing ? "Edit Article" : "Create Article"}
            </h3>
            <p className="text-xs text-ink-500 mt-0.5">
              Optional English & Kannada fields with live reader card preview.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-patrika-line px-3 py-1.5 text-xs font-bold text-ink-700 hover:border-patrika-blue dark:border-ink-700 dark:text-ink-200"
            >
              <Eye className="h-3.5 w-3.5" />
              {showPreview ? "Hide Preview" : "Show Preview"}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close editor"
              className="rounded-full p-1.5 text-ink-400 hover:bg-slate-100 dark:hover:bg-ink-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {formError && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-xs sm:text-sm font-semibold text-red-900 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {formError}
          </div>
        )}

        <div className={`mt-4 grid gap-6 ${showPreview ? "lg:grid-cols-[1fr_290px]" : ""}`}>
          <div className="space-y-4 text-left">
            {/* Language switcher */}
            <div className="flex items-center gap-2 border-b border-patrika-line pb-2 dark:border-ink-800">
              {[
                { id: "en", label: "English", hasText: Boolean(titleEn.trim()) },
                { id: "kn", label: "ಕನ್ನಡ (Kannada)", hasText: Boolean(titleKn.trim()) },
              ].map((lt) => (
                <button
                  key={lt.id}
                  type="button"
                  onClick={() => {
                    setLangTab(lt.id);
                    setPreviewLang(lt.id);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    langTab === lt.id
                      ? "bg-patrika-navy text-white"
                      : "bg-slate-100 text-ink-700 hover:bg-slate-200 dark:bg-ink-800 dark:text-ink-200"
                  }`}
                >
                  {lt.label}
                  {lt.hasText && (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" title="Has content" />
                  )}
                </button>
              ))}
            </div>

            {langTab === "en" ? (
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-bold uppercase text-ink-500">Title (English)</label>
                  <input
                    type="text"
                    maxLength={300}
                    placeholder="Enter English headline..."
                    value={titleEn}
                    onChange={(e) => setTitleEn(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-patrika-line bg-transparent p-2.5 text-sm font-semibold text-patrika-ink focus:border-patrika-blue dark:border-ink-800 dark:text-ink-50"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase text-ink-500">Summary (English)</label>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    placeholder="Concise summary shown on the feed card..."
                    value={summaryEn}
                    onChange={(e) => setSummaryEn(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-patrika-line bg-transparent p-2.5 text-sm text-patrika-ink focus:border-patrika-blue dark:border-ink-800 dark:text-ink-50"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase text-ink-500">Full Content (English)</label>
                  <textarea
                    rows={5}
                    maxLength={50000}
                    placeholder="Full article body..."
                    value={contentEn}
                    onChange={(e) => setContentEn(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-patrika-line bg-transparent p-2.5 text-sm text-patrika-ink focus:border-patrika-blue dark:border-ink-800 dark:text-ink-50"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-bold uppercase text-ink-500">ಶೀರ್ಷಿಕೆ (Kannada Title)</label>
                  <input
                    type="text"
                    maxLength={300}
                    placeholder="ಕನ್ನಡ ಶೀರ್ಷಿಕೆ ನಮೂದಿಸಿ..."
                    value={titleKn}
                    onChange={(e) => setTitleKn(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-patrika-line bg-transparent p-2.5 text-sm font-semibold text-patrika-ink focus:border-patrika-blue dark:border-ink-800 dark:text-ink-50"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase text-ink-500">ಸಾರಾಂಶ (Kannada Summary)</label>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    placeholder="ಕಾರ್ಡ್‌ನಲ್ಲಿ ಕಾಣಿಸುವ ಸಂಕ್ಷಿಪ್ತ ಸಾರಾಂಶ..."
                    value={summaryKn}
                    onChange={(e) => setSummaryKn(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-patrika-line bg-transparent p-2.5 text-sm text-patrika-ink focus:border-patrika-blue dark:border-ink-800 dark:text-ink-50"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase text-ink-500">ಪೂರ್ಣ ಸುದ್ದಿ (Kannada Content)</label>
                  <textarea
                    rows={5}
                    maxLength={50000}
                    placeholder="ಪೂರ್ಣ ಲೇಖನ..."
                    value={contentKn}
                    onChange={(e) => setContentKn(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-patrika-line bg-transparent p-2.5 text-sm text-patrika-ink focus:border-patrika-blue dark:border-ink-800 dark:text-ink-50"
                  />
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold uppercase text-ink-500">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-patrika-line bg-white p-2.5 text-sm font-semibold text-patrika-ink dark:border-ink-800 dark:bg-ink-900 dark:text-ink-50"
                >
                  {CATEGORY_OPTIONS.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                  {!CATEGORY_OPTIONS.some((c) => c.value === category) && (
                    <option value={category}>{category}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold uppercase text-ink-500">Feed Priority</label>
                <select
                  value={isPinned ? 1 : priority}
                  disabled={isPinned}
                  onChange={(e) => setPriority(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-patrika-line bg-white p-2.5 text-sm font-semibold text-patrika-ink disabled:opacity-60 dark:border-ink-800 dark:bg-ink-900 dark:text-ink-50"
                >
                  {PRIORITY_OPTIONS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold uppercase text-ink-500">Cover Image URL</label>
              <div className="mt-1 flex gap-2">
                <input
                  type="url"
                  placeholder="https://example.com/image.jpg"
                  value={imageUrl}
                  onChange={(e) => {
                    setImageUrl(e.target.value);
                    setImageBroken(false);
                  }}
                  className={`flex-1 rounded-lg border bg-transparent p-2.5 text-sm text-patrika-ink dark:text-ink-50 ${
                    imageUrlValid ? "border-patrika-line dark:border-ink-800" : "border-red-500"
                  }`}
                />
                {imageUrl && imageUrlValid && (
                  <div className="h-10 w-14 shrink-0 overflow-hidden rounded-lg border border-patrika-line bg-slate-100 dark:border-ink-800 dark:bg-ink-950 flex items-center justify-center">
                    {imageBroken ? (
                      <ImageIcon className="h-4 w-4 text-red-500" title="Image failed to load" />
                    ) : (
                      <img
                        src={imageUrl}
                        alt="Cover preview"
                        referrerPolicy="no-referrer"
                        onError={() => setImageBroken(true)}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                )}
              </div>
              {!imageUrlValid && (
                <p className="mt-1 text-xs font-semibold text-red-600">Must start with http:// or https://</p>
              )}
              {imageBroken && imageUrlValid && imageUrl && (
                <p className="mt-1 text-xs font-semibold text-amber-600">
                  Warning: this image URL could not be loaded in preview. Double-check the link.
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold uppercase text-ink-500">Source Agency</label>
                <input
                  type="text"
                  maxLength={200}
                  value={sourceName}
                  onChange={(e) => setSourceName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-patrika-line bg-transparent p-2.5 text-sm text-patrika-ink dark:border-ink-800 dark:text-ink-50"
                />
              </div>
              <div>
                <label className="text-xs font-bold uppercase text-ink-500">Source Link</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  className={`mt-1 w-full rounded-lg border bg-transparent p-2.5 text-sm text-patrika-ink dark:text-ink-50 ${
                    sourceUrlValid ? "border-patrika-line dark:border-ink-800" : "border-red-500"
                  }`}
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-bold uppercase text-ink-500">Tags (comma-separated)</label>
              <input
                type="text"
                placeholder="karnataka, udupi, breaking"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                className="mt-1 w-full rounded-lg border border-patrika-line bg-transparent p-2.5 text-sm text-patrika-ink dark:border-ink-800 dark:text-ink-50"
              />
            </div>

            <div className="grid gap-2.5 rounded-xl border border-patrika-line bg-slate-50/70 p-3 dark:border-ink-800 dark:bg-ink-950/60 sm:grid-cols-3">
              <label className="flex items-center gap-2 text-xs font-bold text-patrika-ink dark:text-ink-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isBreaking}
                  onChange={(e) => setIsBreaking(e.target.checked)}
                  className="h-4 w-4 rounded text-red-600"
                />
                <Bell className="h-3.5 w-3.5 text-red-600" />
                Breaking News
              </label>
              <label className="flex items-center gap-2 text-xs font-bold text-patrika-ink dark:text-ink-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="h-4 w-4 rounded text-amber-600"
                />
                <Pin className="h-3.5 w-3.5 text-amber-600" />
                Pin to Top
              </label>
              <label className="flex items-center gap-2 text-xs font-bold text-patrika-ink dark:text-ink-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendNotification}
                  onChange={(e) => setSendNotification(e.target.checked)}
                  className="h-4 w-4 rounded text-patrika-blue"
                />
                <Send className="h-3.5 w-3.5 text-patrika-blue" />
                Send push alert
              </label>
            </div>
          </div>

          {/* Live Mobile Card Preview */}
          {showPreview && (
            <div className="flex flex-col items-center gap-2">
              <div className="flex w-full items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-ink-500">
                  Live Reader Preview
                </span>
                <div className="flex gap-1">
                  {["en", "kn"].map((pl) => (
                    <button
                      key={pl}
                      type="button"
                      onClick={() => setPreviewLang(pl)}
                      className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        previewLang === pl
                          ? "bg-patrika-navy text-white"
                          : "bg-slate-200 text-ink-700 dark:bg-ink-800 dark:text-ink-300"
                      }`}
                    >
                      {pl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative flex h-[430px] w-full max-w-[270px] flex-col justify-end overflow-hidden rounded-2xl border border-patrika-line bg-patrika-navy p-4 text-white shadow-lg">
                <div className="absolute inset-0 bg-gradient-to-br from-patrika-navy via-patrika-dark-surface to-patrika-marigold" />
                {imageUrl && imageUrlValid && !imageBroken && (
                  <img
                    src={imageUrl}
                    alt="Card preview"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/35 to-black/90" />
                <div className="relative z-10 space-y-2.5 text-left">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-black uppercase text-patrika-navy">
                      {category}
                    </span>
                    {isBreaking && (
                      <span className="rounded-full bg-patrika-marigold px-2.5 py-0.5 text-[10px] font-black uppercase text-white">
                        Breaking
                      </span>
                    )}
                    {isPinned && (
                      <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase text-slate-950">
                        Pinned
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] font-bold uppercase text-white/75">
                    {previewLang === "kn" ? "ಕನ್ನಡ" : "English"} • {sourceName || "Self"}
                  </p>
                  <h4 className="font-editorial text-lg font-black leading-snug text-white line-clamp-3">
                    {previewTitle}
                  </h4>
                  <p className="text-xs leading-5 text-white/85 line-clamp-4">{previewSummary}</p>
                </div>
              </div>
              <p className="text-[11px] text-ink-500 text-center">
                Status: <strong className="uppercase">{status}</strong>
              </p>
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-patrika-line pt-4 dark:border-ink-800">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-patrika-line bg-white px-4 py-2 text-xs sm:text-sm font-bold text-ink-700 hover:border-patrika-blue dark:border-ink-800 dark:bg-ink-950 dark:text-ink-200"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => submitWithStatus("draft")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs sm:text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-60 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200"
          >
            <Save className="h-4 w-4" />
            Save as Draft
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => submitWithStatus("published")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-patrika-blue px-5 py-2 text-xs sm:text-sm font-bold text-white shadow hover:bg-indigo-700 disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            {saving ? "Saving..." : isEditing && status === "published" ? "Update & Keep Live" : "Publish Now"}
          </button>
        </div>
      </div>
    </div>
  );
}
