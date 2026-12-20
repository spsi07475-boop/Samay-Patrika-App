import { useCallback, useEffect, useState } from "react";
import { RefreshCw, RotateCcw, Send, Trash2 } from "lucide-react";
import {
  bulkAdminArticles,
  getAdminArticles,
  permanentDeleteAdminArticle,
  restoreAdminArticle,
} from "../../services/newsApi";

export default function AdminTrashPanel({ onChanged, onNotify }) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState([]);

  const loadTrash = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getAdminArticles(1, 100, { status: "deleted" });
      setItems(data.items || []);
      setTotal(data.total || 0);
      setSelected([]);
    } catch (err) {
      onNotify?.({ error: err.message || "Unable to load Trash." });
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadTrash();
  }, [loadTrash]);

  const toggleSelect = (id) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleAll = () => {
    if (selected.length === items.length) setSelected([]);
    else setSelected(items.map((x) => x.id));
  };

  async function handleRestore(id, targetStatus = null) {
    try {
      await restoreAdminArticle(id, targetStatus);
      onNotify?.({
        success: targetStatus === "published" ? "Article restored and published." : "Article restored from Trash.",
      });
      await loadTrash();
      onChanged?.();
    } catch (err) {
      onNotify?.({ error: err.message || "Failed to restore article." });
    }
  }

  async function handlePermanentDelete(id, title) {
    if (!window.confirm(`Permanently delete "${title}"? This cannot be undone.`)) return;
    try {
      await permanentDeleteAdminArticle(id);
      onNotify?.({ success: "Article permanently deleted." });
      await loadTrash();
      onChanged?.();
    } catch (err) {
      onNotify?.({ error: err.message || "Failed to permanently delete article." });
    }
  }

  async function handleBulk(action) {
    if (!selected.length) return;
    if (action === "delete_permanent") {
      const confirmText = window.prompt(
        `Type DELETE to permanently remove ${selected.length} trashed article(s).`
      );
      if (confirmText !== "DELETE") return;
    }
    try {
      const res = await bulkAdminArticles({ article_ids: selected, action });
      onNotify?.({
        success:
          action === "restore"
            ? `${res.processed} article(s) restored from Trash.`
            : `${res.processed} article(s) permanently deleted.`,
      });
      await loadTrash();
      onChanged?.();
    } catch (err) {
      onNotify?.({ error: err.message || "Bulk Trash action failed." });
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-patrika-ink dark:text-ink-50">Trash ({total})</h2>
          <p className="text-xs text-ink-500">
            Soft-deleted stories are hidden from all readers immediately. Restore anytime or delete permanently.
          </p>
        </div>
        <button
          type="button"
          onClick={loadTrash}
          className="inline-flex items-center gap-1.5 rounded-lg border border-patrika-line bg-white px-3 py-2 text-xs font-bold text-ink-700 hover:border-patrika-blue dark:border-ink-700 dark:bg-ink-900 dark:text-ink-200"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Trash
        </button>
      </div>

      {selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs dark:border-amber-900/40 dark:bg-amber-950/20">
          <span className="font-bold text-amber-900 dark:text-amber-200">
            {selected.length} selected
          </span>
          <button
            type="button"
            onClick={() => handleBulk("restore")}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Restore Selected
          </button>
          <button
            type="button"
            onClick={() => handleBulk("delete_permanent")}
            className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 font-bold text-white"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete Permanently
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <RefreshCw className="h-7 w-7 animate-spin text-patrika-blue" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-patrika-line p-10 text-center dark:border-ink-800">
          <Trash2 className="mx-auto h-10 w-10 text-ink-400 mb-2" />
          <p className="font-bold text-patrika-ink dark:text-ink-100">Trash is empty</p>
          <p className="text-xs text-ink-500 mt-1">Deleted articles will appear here for recovery.</p>
        </div>
      ) : (
        <div className="space-y-3">
          <label className="inline-flex items-center gap-2 text-xs font-bold text-ink-600 dark:text-ink-300">
            <input
              type="checkbox"
              checked={selected.length === items.length && items.length > 0}
              onChange={toggleAll}
            />
            Select all ({items.length})
          </label>
          {items.map((art) => (
            <div
              key={art.id}
              className="flex flex-col gap-3 rounded-xl border border-patrika-line bg-white p-4 shadow-sm dark:border-ink-800 dark:bg-ink-900 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3 min-w-0">
                <input
                  type="checkbox"
                  checked={selected.includes(art.id)}
                  onChange={() => toggleSelect(art.id)}
                  className="mt-1"
                />
                <div className="min-w-0">
                  <h3 className="font-bold text-sm text-patrika-ink dark:text-ink-50 line-clamp-1">
                    {art.title}
                  </h3>
                  <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-ink-500">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold dark:bg-ink-800">
                      Was: {art.previousStatus || "draft"}
                    </span>
                    <span>Deleted by: {art.deletedBy || "admin"}</span>
                    {art.deletedAt && <span>{new Date(art.deletedAt).toLocaleString()}</span>}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleRestore(art.id, null)}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900/40 dark:bg-emerald-950/20 dark:text-emerald-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Restore
                </button>
                <button
                  type="button"
                  onClick={() => handleRestore(art.id, "published")}
                  className="inline-flex items-center gap-1 rounded-lg bg-patrika-blue px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
                >
                  <Send className="h-3.5 w-3.5" /> Restore & Publish
                </button>
                <button
                  type="button"
                  onClick={() => handlePermanentDelete(art.id, art.title)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 dark:border-red-900/40 dark:bg-red-950/20 dark:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Purge
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
