import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Archive,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  Edit,
  EyeOff,
  Layers,
  Pin,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import AdminTrashPanel from "../components/admin/AdminTrashPanel";
import ArticleEditorModal from "../components/admin/ArticleEditorModal";
import { CATEGORIES } from "../constants";
import { normalizeExternalUrl } from "../utils/sanitizeArticleText";
import {
  approveQueueArticle,
  bulkAdminArticles,
  bulkApproveQueueArticles,
  bulkRejectQueueArticles,
  createAdminArticle,
  deleteAdminArticle,
  getAdminArticles,
  getAdminDashboard,
  getNewsArchives,
  getReviewQueue,
  pinAdminArticle,
  rejectQueueArticle,
  runNewsArchive,
  setAdminArticleStatus,
  toggleBreakingNews,
  triggerEditorialRefresh,
  updateAdminArticle,
  updateArticleCategory,
} from "../services/newsApi";

const PAGE_SIZE = 40;
const CATEGORY_OPTIONS = CATEGORIES.filter((c) => c.value !== "top" && c.value !== "breaking");

const STATUS_BADGE = {
  published: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300",
  draft: "bg-amber-100 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300",
  pending_review: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/30 dark:text-indigo-300",
  rejected: "bg-red-100 text-red-800 dark:bg-red-950/30 dark:text-red-300",
  failed: "bg-slate-200 text-slate-700 dark:bg-ink-800 dark:text-ink-300",
};

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState("news"); // news, queue, trash, archive, analytics
  const [articles, setArticles] = useState([]);
  const [queueItems, setQueueItems] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [archiveInfo, setArchiveInfo] = useState(null);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [archiveRunning, setArchiveRunning] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshRunning, setRefreshRunning] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Pagination & server-side filters
  const [totalArticles, setTotalArticles] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [specialFilter, setSpecialFilter] = useState("all"); // all, breaking, pinned

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkCategory, setBulkCategory] = useState("General");
  const [selectedQueueIds, setSelectedQueueIds] = useState([]);

  // Editor modal
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [currentArticle, setCurrentArticle] = useState(null);

  const showNotice = useCallback(({ error: nextErr = "", success: nextOk = "" }) => {
    setError(nextErr);
    setSuccessMsg(nextOk);
    if (nextOk) {
      window.setTimeout(() => {
        setSuccessMsg((prev) => (prev === nextOk ? "" : prev));
      }, 5000);
    }
  }, []);

  // Debounce server-side search input
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setCurrentPage(1);
      setSearchQuery(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadArticles = useCallback(async () => {
    try {
      const filters = {
        q: searchQuery || undefined,
        status: statusFilter,
        category: categoryFilter,
        isBreaking: specialFilter === "breaking" ? true : undefined,
        isPinned: specialFilter === "pinned" ? true : undefined,
      };
      const data = await getAdminArticles(currentPage, PAGE_SIZE, filters);
      setArticles(data.items || []);
      setTotalArticles(data.total || 0);
      setSelectedIds([]);
      if (data.warning) setError(data.warning);
    } catch (err) {
      setError(err.message || "Failed to load articles list.");
    }
  }, [currentPage, searchQuery, statusFilter, categoryFilter, specialFilter]);

  const loadQueue = useCallback(async () => {
    try {
      const data = await getReviewQueue();
      setQueueItems(data.items || []);
      setSelectedQueueIds([]);
    } catch {
      /* queue errors surface on manual refresh */
    }
  }, []);

  const loadMetrics = useCallback(async () => {
    try {
      const data = await getAdminDashboard();
      if (data) setMetrics(data.metrics);
    } catch {
      /* non-fatal */
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      await Promise.all([loadArticles(), loadQueue(), loadMetrics()]);
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [loadArticles, loadQueue, loadMetrics]);

  const loadArchives = useCallback(async () => {
    setArchiveLoading(true);
    try {
      setArchiveInfo(await getNewsArchives());
    } catch (err) {
      setError(err.message || "Could not load the GitHub news archive.");
    } finally {
      setArchiveLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "archive" && !archiveInfo) loadArchives();
  }, [activeTab, archiveInfo, loadArchives]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setError("");
    setSuccessMsg("");
    await Promise.all([loadArticles(), loadQueue(), loadMetrics()]);
    setRefreshing(false);
  };

  const handleArchiveNow = async () => {
    setArchiveRunning(true);
    setError("");
    setSuccessMsg("");
    try {
      const result = await runNewsArchive();
      showNotice({
        success: result.deleted
          ? `${result.deleted} older stories were safely archived to GitHub and removed from the live feed.`
          : "The live feed is already within the three-day window.",
      });
      setArchiveInfo(null);
      await Promise.all([loadArticles(), loadMetrics()]);
    } catch (err) {
      showNotice({ error: err.message || "Archive could not be completed. No stories were removed." });
    } finally {
      setArchiveRunning(false);
    }
  };

  const openCreateModal = () => {
    setCurrentArticle(null);
    setIsEditModalOpen(true);
  };

  const openEditModal = (article) => {
    setCurrentArticle(article);
    setIsEditModalOpen(true);
  };

  const handleSaveArticle = async (payload) => {
    if (currentArticle) {
      await updateAdminArticle(currentArticle.id, payload);
      showNotice({
        success:
          payload.status === "draft"
            ? "Article saved as Draft (hidden from readers)."
            : "Article updated and live for readers!",
      });
    } else {
      await createAdminArticle(payload);
      showNotice({
        success:
          payload.status === "draft"
            ? "Draft created (hidden from readers)."
            : "Article published! Readers will see it automatically.",
      });
    }
    setIsEditModalOpen(false);
    await Promise.all([loadArticles(), loadMetrics()]);
  };

  const handleMoveToTrash = async (article) => {
    if (!window.confirm(`Move "${article.title}" to Trash? Readers will stop seeing it immediately.`)) return;
    try {
      await deleteAdminArticle(article.id);
      showNotice({ success: "Article moved to Trash and hidden from readers." });
      await Promise.all([loadArticles(), loadMetrics()]);
    } catch (err) {
      showNotice({ error: err.message || "Failed to move article to Trash." });
    }
  };

  const handleStatusToggle = async (article) => {
    const nextStatus = article.status === "published" ? "draft" : "published";
    try {
      await setAdminArticleStatus(article.id, nextStatus);
      showNotice({
        success:
          nextStatus === "published"
            ? "Article published! Readers can see it now."
            : "Article unpublished (moved to Draft).",
      });
      await loadArticles();
    } catch (err) {
      showNotice({ error: err.message || "Failed to update status." });
    }
  };

  const handlePinToggle = async (article) => {
    try {
      const res = await pinAdminArticle(article.id, { is_pinned: !article.isPinned });
      showNotice({
        success: res.is_pinned ? "Article pinned to top of the reader feed!" : "Article unpinned.",
      });
      await loadArticles();
    } catch (err) {
      showNotice({ error: err.message || "Failed to toggle pin." });
    }
  };

  const handleToggleBreaking = async (article) => {
    let sendAlert = false;
    if (!article.isBreaking && article.status === "published") {
      sendAlert = window.confirm(
        "Also send a push notification alert to all registered reader devices?\n\nClick OK to mark Breaking + send alert, or Cancel to mark Breaking silently."
      );
    }
    try {
      const res = await toggleBreakingNews(article.id, sendAlert);
      showNotice({
        success: res.is_breaking
          ? sendAlert
            ? "Marked BREAKING NEWS and push alert triggered!"
            : "Marked as BREAKING NEWS (no push alert sent)."
          : "Removed breaking news status.",
      });
      await loadArticles();
    } catch (err) {
      showNotice({ error: err.message || "Failed to toggle breaking status." });
    }
  };

  const handleCategoryChange = async (id, newCategory) => {
    try {
      await updateArticleCategory(id, newCategory);
      showNotice({ success: "Category updated!" });
      await loadArticles();
    } catch (err) {
      showNotice({ error: err.message || "Failed to update category." });
    }
  };

  const handleBulkAction = async (action) => {
    if (!selectedIds.length) return;
    if (
      action === "trash" &&
      !window.confirm(`Move ${selectedIds.length} selected article(s) to Trash?`)
    ) {
      return;
    }
    try {
      const res = await bulkAdminArticles({
        article_ids: selectedIds,
        action,
        category: action === "set_category" ? bulkCategory : undefined,
      });
      showNotice({ success: `Bulk "${action}" complete: ${res.processed} updated.` });
      await Promise.all([loadArticles(), loadMetrics()]);
    } catch (err) {
      showNotice({ error: err.message || "Bulk action failed." });
    }
  };

  const toggleSelected = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === articles.length) setSelectedIds([]);
    else setSelectedIds(articles.map((a) => a.id));
  };

  // Queue handlers
  const handleApproveQueue = async (queueId, isBreaking = false) => {
    try {
      await approveQueueArticle(queueId, { is_breaking: isBreaking });
      showNotice({ success: "Article approved and published!" });
      await Promise.all([loadQueue(), loadArticles(), loadMetrics()]);
    } catch (err) {
      showNotice({ error: err.message || "Failed to approve queue item." });
    }
  };

  const handleRejectQueue = async (queueId) => {
    try {
      await rejectQueueArticle(queueId);
      showNotice({ success: "Article rejected." });
      await loadQueue();
    } catch (err) {
      showNotice({ error: err.message || "Failed to reject queue item." });
    }
  };

  const handleBulkQueue = async (mode) => {
    if (!selectedQueueIds.length) return;
    try {
      const res =
        mode === "approve"
          ? await bulkApproveQueueArticles(selectedQueueIds)
          : await bulkRejectQueueArticles(selectedQueueIds);
      showNotice({ success: res.message || "Bulk queue update complete." });
      await Promise.all([loadQueue(), loadArticles(), loadMetrics()]);
    } catch (err) {
      showNotice({ error: err.message || "Bulk queue action failed." });
    }
  };

  const handleEditorialRefresh = async () => {
    setRefreshRunning(true);
    setError("");
    setSuccessMsg("");
    try {
      const result = await triggerEditorialRefresh();
      if (result?.mock_mode) {
        showNotice({ error: result.warning || "Refresh ran in local mock mode only." });
        setRefreshRunning(false);
        await handleRefresh();
        return;
      }
      showNotice({ success: result?.message || "Editorial refresh started. Syncing stories..." });
      window.setTimeout(() => {
        handleRefresh();
        setRefreshRunning(false);
      }, 4000);
    } catch (err) {
      showNotice({ error: err.message || "Editorial refresh could not be started." });
      setRefreshRunning(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalArticles / PAGE_SIZE));

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 border-b border-patrika-line pb-5 dark:border-ink-800 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800 dark:bg-blue-900/30 dark:text-blue-200">
            Admin Mode
          </span>
          <h1 className="font-editorial text-2xl sm:text-3xl font-black mt-2 text-patrika-ink dark:text-ink-50">
            Central News Control
          </h1>
          <p className="text-xs sm:text-sm text-ink-600 dark:text-ink-300">
            Publish bilingual stories, pin top news, review AI drafts, and manage Trash safely.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={openCreateModal}
            className="flex items-center gap-1.5 rounded-lg bg-patrika-blue hover:bg-indigo-700 text-white px-4 py-2 text-xs sm:text-sm font-bold shadow"
          >
            <Plus className="h-4 w-4" />
            New Article
          </button>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center gap-1.5 rounded-lg border border-patrika-line bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-ink-700 hover:border-patrika-blue disabled:opacity-60 dark:border-ink-700 dark:bg-ink-900 dark:text-ink-100"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            onClick={handleEditorialRefresh}
            disabled={refreshRunning}
            className="flex items-center gap-1.5 rounded-lg bg-patrika-navy hover:bg-patrika-blue text-white px-3.5 py-2 text-xs sm:text-sm font-bold shadow transition disabled:opacity-60"
          >
            <Sparkles className={`h-4 w-4 ${refreshRunning ? "animate-spin" : ""}`} />
            Sync Feeds
          </button>
        </div>
      </div>

      {/* Banners */}
      {error && (
        <div className="mb-5 flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 p-3.5 text-xs sm:text-sm font-semibold text-red-900 dark:border-red-900/30 dark:bg-red-950/20 dark:text-red-300">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="mb-5 flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3.5 text-xs sm:text-sm font-semibold text-emerald-950 dark:border-emerald-900/30 dark:bg-emerald-950/20 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="mb-6 border-b border-patrika-line dark:border-ink-800">
        <nav className="flex gap-5 overflow-x-auto no-scrollbar" aria-label="Tabs">
          {[
            { id: "news", label: "News Hub", icon: Layers },
            { id: "queue", label: `Review (${queueItems.length})`, icon: Sparkles },
            { id: "trash", label: "Trash", icon: Trash2 },
            { id: "archive", label: "Archive", icon: Archive },
            { id: "analytics", label: "Analytics", icon: BarChart3 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex shrink-0 items-center gap-1.5 border-b-2 py-3.5 px-1 text-xs sm:text-sm font-bold transition ${
                  active
                    ? "border-patrika-blue text-patrika-blue"
                    : "border-transparent text-ink-500 hover:border-patrika-line hover:text-ink-700 dark:hover:text-ink-200"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* News Hub */}
      {activeTab === "news" && (
        <div className="space-y-4">
          {/* Server-side filter toolbar */}
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <input
              type="text"
              placeholder="Search all articles (server-side)..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="rounded-lg border border-patrika-line bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-patrika-ink focus:border-patrika-blue dark:border-ink-800 dark:bg-ink-900 dark:text-ink-50"
            />
            <select
              value={statusFilter}
              onChange={(e) => {
                setCurrentPage(1);
                setStatusFilter(e.target.value);
              }}
              className="rounded-lg border border-patrika-line bg-white px-3 py-2 text-xs sm:text-sm font-semibold dark:border-ink-800 dark:bg-ink-900"
            >
              <option value="all">Status: All Active</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="pending_review">Pending Review</option>
              <option value="rejected">Rejected</option>
            </select>
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCurrentPage(1);
                setCategoryFilter(e.target.value);
              }}
              className="rounded-lg border border-patrika-line bg-white px-3 py-2 text-xs sm:text-sm font-semibold dark:border-ink-800 dark:bg-ink-900"
            >
              <option value="all">Category: All</option>
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <select
              value={specialFilter}
              onChange={(e) => {
                setCurrentPage(1);
                setSpecialFilter(e.target.value);
              }}
              className="rounded-lg border border-patrika-line bg-white px-3 py-2 text-xs sm:text-sm font-semibold dark:border-ink-800 dark:bg-ink-900"
            >
              <option value="all">Highlight: All</option>
              <option value="breaking">Breaking Only</option>
              <option value="pinned">Pinned Only</option>
            </select>
          </div>

          {/* Bulk actions bar */}
          {selectedIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-patrika-blue/40 bg-blue-50/70 p-3 text-xs dark:border-blue-900/40 dark:bg-blue-950/20">
              <span className="font-bold text-patrika-navy dark:text-blue-200 mr-1">
                {selectedIds.length} selected:
              </span>
              <button
                onClick={() => handleBulkAction("publish")}
                className="rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white"
              >
                Publish
              </button>
              <button
                onClick={() => handleBulkAction("unpublish")}
                className="rounded-lg bg-amber-600 px-2.5 py-1.5 font-bold text-white"
              >
                Draft
              </button>
              <button
                onClick={() => handleBulkAction("set_breaking")}
                className="rounded-lg bg-red-600 px-2.5 py-1.5 font-bold text-white"
              >
                Breaking
              </button>
              <button
                onClick={() => handleBulkAction("clear_breaking")}
                className="rounded-lg border bg-white px-2.5 py-1.5 font-bold text-ink-700 dark:bg-ink-900 dark:text-ink-200"
              >
                Clear Breaking
              </button>
              <div className="flex items-center gap-1">
                <select
                  value={bulkCategory}
                  onChange={(e) => setBulkCategory(e.target.value)}
                  className="rounded border bg-white px-2 py-1 text-xs font-semibold dark:bg-ink-900"
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => handleBulkAction("set_category")}
                  className="rounded-lg bg-patrika-navy px-2.5 py-1.5 font-bold text-white"
                >
                  Move
                </button>
              </div>
              <button
                onClick={() => handleBulkAction("trash")}
                className="ml-auto inline-flex items-center gap-1 rounded-lg bg-red-700 px-3 py-1.5 font-bold text-white"
              >
                <Trash2 className="h-3.5 w-3.5" /> Trash
              </button>
            </div>
          )}

          {loading ? (
            <div className="flex h-48 items-center justify-center">
              <RefreshCw className="h-8 w-8 animate-spin text-patrika-blue" />
            </div>
          ) : articles.length === 0 ? (
            <div className="rounded-xl border border-dashed border-patrika-line p-10 text-center dark:border-ink-800">
              <p className="text-sm text-ink-500">No articles match your filters.</p>
            </div>
          ) : (
            <>
              {/* Mobile card view */}
              <div className="space-y-3 md:hidden">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-ink-600 dark:text-ink-300">
                  <input
                    type="checkbox"
                    checked={selectedIds.length === articles.length && articles.length > 0}
                    onChange={toggleSelectAll}
                  />
                  Select all on page ({articles.length})
                </label>
                {articles.map((art) => (
                  <div
                    key={art.id}
                    className="rounded-xl border border-patrika-line bg-white p-4 shadow-sm space-y-2.5 dark:border-ink-800 dark:bg-ink-900"
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(art.id)}
                        onChange={() => toggleSelected(art.id)}
                        className="mt-1"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap gap-1.5 mb-1">
                          <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${STATUS_BADGE[art.status] || STATUS_BADGE.draft}`}>
                            {art.status}
                          </span>
                          {art.isPinned && (
                            <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black uppercase text-slate-950">
                              Pinned
                            </span>
                          )}
                          {art.isBreaking && (
                            <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-white">
                              Breaking
                            </span>
                          )}
                        </div>
                        <p className="font-bold text-sm text-patrika-ink dark:text-ink-50 line-clamp-2">
                          {art.title}
                        </p>
                        <p className="text-[11px] text-ink-500 mt-0.5">
                          {art.category} • {art.publishedAt ? new Date(art.publishedAt).toLocaleDateString() : "Draft"}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-patrika-line dark:border-ink-800">
                      <button onClick={() => handlePinToggle(art)} className="rounded border px-2 py-1 text-[11px] font-bold">
                        {art.isPinned ? "Unpin" : "Pin"}
                      </button>
                      <button onClick={() => handleStatusToggle(art)} className="rounded border px-2 py-1 text-[11px] font-bold">
                        {art.status === "published" ? "Unpublish" : "Publish"}
                      </button>
                      <button onClick={() => handleToggleBreaking(art)} className="rounded border px-2 py-1 text-[11px] font-bold">
                        {art.isBreaking ? "Unbreak" : "Breaking"}
                      </button>
                      <button onClick={() => openEditModal(art)} className="rounded border px-2 py-1 text-[11px] font-bold text-blue-700">
                        Edit
                      </button>
                      <button onClick={() => handleMoveToTrash(art)} className="ml-auto rounded border border-red-200 px-2 py-1 text-[11px] font-bold text-red-700">
                        Trash
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table view */}
              <div className="hidden md:block overflow-x-auto rounded-xl border border-patrika-line bg-white shadow-sm dark:border-ink-800 dark:bg-ink-900">
                <table className="min-w-full divide-y divide-patrika-line dark:divide-ink-800 text-left">
                  <thead className="bg-patrika-paper dark:bg-ink-950">
                    <tr>
                      <th className="px-4 py-3 w-10">
                        <input
                          type="checkbox"
                          checked={selectedIds.length === articles.length && articles.length > 0}
                          onChange={toggleSelectAll}
                        />
                      </th>
                      <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-ink-500">Article</th>
                      <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-ink-500">Status</th>
                      <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-ink-500">Category</th>
                      <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-ink-500">Date</th>
                      <th className="px-4 py-3 text-xs font-bold uppercase tracking-wider text-ink-500 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-patrika-line dark:divide-ink-800">
                    {articles.map((art) => (
                      <tr key={art.id} className="hover:bg-slate-50 dark:hover:bg-ink-900/50">
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(art.id)}
                            onChange={() => toggleSelected(art.id)}
                          />
                        </td>
                        <td className="px-4 py-3 max-w-md">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {art.isPinned && (
                              <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[10px] font-black uppercase text-slate-950">
                                Pinned
                              </span>
                            )}
                            {art.isBreaking && (
                              <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-white">
                                Breaking
                              </span>
                            )}
                            <span className="font-bold text-sm text-ink-800 dark:text-ink-100 line-clamp-1">
                              {art.title}
                            </span>
                          </div>
                          <span className="text-xs text-ink-500 line-clamp-1 mt-0.5">
                            {art.summary || art.sourceName}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${STATUS_BADGE[art.status] || STATUS_BADGE.draft}`}>
                            {art.status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <select
                            value={art.category || "General"}
                            onChange={(e) => handleCategoryChange(art.id, e.target.value)}
                            className="rounded border border-patrika-line bg-white p-1 text-xs font-semibold text-ink-600 dark:border-ink-800 dark:bg-ink-900 dark:text-ink-300"
                          >
                            {CATEGORY_OPTIONS.map((cat) => (
                              <option key={cat.value} value={cat.value}>
                                {cat.label}
                              </option>
                            ))}
                            {!CATEGORY_OPTIONS.some((c) => c.value === art.category) && art.category && (
                              <option value={art.category}>{art.category}</option>
                            )}
                          </select>
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-500 whitespace-nowrap">
                          {art.publishedAt ? new Date(art.publishedAt).toLocaleDateString() : "—"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end items-center gap-1.5">
                            <button
                              onClick={() => handlePinToggle(art)}
                              title={art.isPinned ? "Unpin from top" : "Pin to top"}
                              className={`rounded p-1.5 transition ${
                                art.isPinned
                                  ? "bg-amber-100 text-amber-700"
                                  : "bg-ink-50 text-ink-500 hover:bg-amber-50 hover:text-amber-700 dark:bg-ink-800 dark:text-ink-300"
                              }`}
                            >
                              <Pin className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleStatusToggle(art)}
                              title={art.status === "published" ? "Unpublish (move to Draft)" : "Publish now"}
                              className="rounded p-1.5 bg-ink-50 text-ink-600 hover:bg-emerald-50 hover:text-emerald-700 dark:bg-ink-800 dark:text-ink-300"
                            >
                              {art.status === "published" ? (
                                <EyeOff className="h-4 w-4" />
                              ) : (
                                <Send className="h-4 w-4" />
                              )}
                            </button>
                            <button
                              onClick={() => handleToggleBreaking(art)}
                              title={art.isBreaking ? "Remove Breaking" : "Mark Breaking"}
                              className={`rounded p-1.5 transition ${
                                art.isBreaking
                                  ? "bg-red-50 text-red-600 dark:bg-red-950/30 dark:text-red-400"
                                  : "bg-ink-50 text-ink-500 hover:bg-red-50 hover:text-red-600 dark:bg-ink-800 dark:text-ink-300"
                              }`}
                            >
                              <Bell className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => openEditModal(art)}
                              title="Edit article"
                              className="rounded p-1.5 bg-ink-50 text-ink-600 hover:bg-blue-50 hover:text-blue-600 dark:bg-ink-800 dark:text-ink-300"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleMoveToTrash(art)}
                              title="Move to Trash"
                              className="rounded p-1.5 bg-ink-50 text-ink-600 hover:bg-red-50 hover:text-red-600 dark:bg-ink-800 dark:text-ink-300"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="flex items-center justify-between border-t border-patrika-line pt-4 dark:border-ink-800">
                <button
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="rounded border border-patrika-line bg-white px-3 py-1.5 text-xs font-bold text-ink-700 disabled:opacity-50 dark:border-ink-800 dark:bg-ink-900 dark:text-ink-300"
                >
                  Previous
                </button>
                <span className="text-xs font-semibold text-ink-500 dark:text-ink-400">
                  Page {currentPage} of {totalPages} ({totalArticles} matching)
                </span>
                <button
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => p + 1)}
                  className="rounded border border-patrika-line bg-white px-3 py-1.5 text-xs font-bold text-ink-700 disabled:opacity-50 dark:border-ink-800 dark:bg-ink-900 dark:text-ink-300"
                >
                  Next
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Review Queue */}
      {activeTab === "queue" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-patrika-ink dark:text-ink-50">
              Pending Story Reviews ({queueItems.length})
            </h2>
            {selectedQueueIds.length > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold">{selectedQueueIds.length} selected</span>
                <button
                  onClick={() => handleBulkQueue("approve")}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white"
                >
                  Approve Selected
                </button>
                <button
                  onClick={() => handleBulkQueue("reject")}
                  className="rounded-lg bg-red-600 px-3 py-1.5 font-bold text-white"
                >
                  Reject Selected
                </button>
              </div>
            )}
          </div>

          {queueItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-patrika-line p-12 text-center dark:border-ink-800">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500 mb-3" />
              <h3 className="font-bold text-patrika-ink dark:text-ink-50">Review Queue Empty</h3>
              <p className="text-sm text-ink-500 mt-1">All incoming stories have been reviewed.</p>
            </div>
          ) : (
            <div className="grid gap-4">
              {queueItems.map((item) => {
                const aid = item.article.id;
                return (
                  <div
                    key={item.queueId}
                    className="rounded-xl border border-patrika-line bg-white p-5 shadow-sm dark:border-ink-800 dark:bg-ink-900 space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={selectedQueueIds.includes(aid)}
                        onChange={() =>
                          setSelectedQueueIds((prev) =>
                            prev.includes(aid) ? prev.filter((x) => x !== aid) : [...prev, aid]
                          )
                        }
                        className="mt-1.5"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap gap-2 items-center">
                          <span className="rounded bg-indigo-50 px-2 py-0.5 text-xs font-bold text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300">
                            Score: {item.article.qualityScore != null ? item.article.qualityScore.toFixed(1) : "—"}
                          </span>
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700 dark:bg-ink-800 dark:text-ink-300">
                            {item.article.sourceName}
                          </span>
                          <span className="rounded bg-sky-50 px-2 py-0.5 text-xs font-bold text-sky-700 dark:bg-sky-900/30 dark:text-sky-300">
                            {item.article.category}
                          </span>
                        </div>
                        <h3 className="font-editorial text-lg font-bold mt-2 text-patrika-ink dark:text-ink-50">
                          {item.article.title}
                        </h3>
                      </div>
                    </div>

                    {item.article.summary && (
                      <p className="text-sm text-ink-600 dark:text-ink-300 border-l-2 border-slate-300 pl-3 dark:border-ink-700">
                        {item.article.summary}
                      </p>
                    )}

                    <div className="flex flex-wrap justify-between items-center gap-3 pt-2 border-t border-patrika-line dark:border-ink-800">
                      {normalizeExternalUrl(item.article.originalUrl) ? (
                        <a
                          href={normalizeExternalUrl(item.article.originalUrl)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-patrika-blue hover:underline"
                        >
                          View Original &rarr;
                        </a>
                      ) : (
                        <span className="text-xs text-ink-400">No source link</span>
                      )}
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => handleRejectQueue(item.queueId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700"
                        >
                          <X className="h-3.5 w-3.5" /> Reject
                        </button>
                        <button
                          onClick={() => handleApproveQueue(item.queueId, true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800"
                        >
                          <Bell className="h-3.5 w-3.5" /> Breaking
                        </button>
                        <button
                          onClick={() => handleApproveQueue(item.queueId, false)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                        >
                          <Check className="h-3.5 w-3.5" /> Publish
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Trash */}
      {activeTab === "trash" && (
        <AdminTrashPanel
          onChanged={() => {
            loadArticles();
            loadMetrics();
          }}
          onNotify={showNotice}
        />
      )}

      {/* Archive */}
      {activeTab === "archive" && (
        <div className="space-y-5">
          <div className="rounded-xl border border-patrika-line bg-white p-5 shadow-sm dark:border-ink-800 dark:bg-ink-900">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-patrika-ink dark:text-ink-50">
                  <Archive className="h-5 w-5 text-patrika-blue" /> Older News Backup
                </h2>
                <p className="mt-1 text-sm text-ink-500">
                  Readers see today, yesterday, and the day before yesterday. Older stories are saved to GitHub before removal.
                </p>
                {archiveInfo?.cutoff && (
                  <p className="mt-2 text-xs font-bold text-ink-600 dark:text-ink-300">
                    Live-window start: {new Date(archiveInfo.cutoff).toLocaleString()}
                  </p>
                )}
              </div>
              <button
                onClick={handleArchiveNow}
                disabled={archiveRunning || archiveInfo?.configured === false}
                className="flex shrink-0 items-center justify-center gap-2 rounded-lg bg-patrika-navy px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
              >
                <Archive className={`h-4 w-4 ${archiveRunning ? "animate-pulse" : ""}`} />
                {archiveRunning ? "Archiving safely..." : "Archive older news now"}
              </button>
            </div>
          </div>

          {archiveLoading ? (
            <div className="flex justify-center py-12">
              <RefreshCw className="h-7 w-7 animate-spin text-patrika-blue" />
            </div>
          ) : archiveInfo?.configured === false ? (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-sm font-semibold text-amber-900">
              GitHub backup is not configured. Older news will remain in Firestore and will not be deleted.
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-patrika-line bg-white dark:border-ink-800 dark:bg-ink-900">
              <div className="border-b border-patrika-line px-5 py-4 dark:border-ink-800">
                <h3 className="font-bold text-patrika-ink dark:text-ink-50">Recent GitHub archives</h3>
              </div>
              {(archiveInfo?.archives || []).length ? (
                <ul className="divide-y divide-patrika-line dark:divide-ink-800">
                  {archiveInfo.archives.slice(0, 20).map((item) => (
                    <li key={item.name} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                      <span className="min-w-0 truncate font-semibold text-ink-700 dark:text-ink-200">{item.name}</span>
                      {normalizeExternalUrl(item.html_url) ? (
                        <a href={normalizeExternalUrl(item.html_url)} target="_blank" rel="noreferrer" className="shrink-0 font-bold text-patrika-blue hover:underline">
                          Open in GitHub
                        </a>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="p-6 text-center text-sm text-ink-500">No older-news archive has been created yet.</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Analytics */}
      {activeTab === "analytics" && (
        <div className="space-y-6">
          <h2 className="text-lg font-bold text-patrika-ink dark:text-ink-50">
            Editorial Operations Analytics
          </h2>
          {metrics ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl border border-patrika-line bg-white p-6 shadow-sm dark:border-ink-800 dark:bg-ink-900">
                <span className="text-xs font-bold text-ink-500 uppercase tracking-widest">Total Refreshes</span>
                <p className="text-4xl font-extrabold mt-2 text-patrika-ink dark:text-ink-50">{metrics.total_runs}</p>
                <span className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold block mt-1">
                  Scheduled refreshes
                </span>
              </div>
              <div className="rounded-xl border border-patrika-line bg-white p-6 shadow-sm dark:border-ink-800 dark:bg-ink-900">
                <span className="text-xs font-bold text-ink-500 uppercase tracking-widest">Success Rate</span>
                <p className="text-4xl font-extrabold mt-2 text-emerald-600 dark:text-emerald-400">
                  {metrics.success_rate_percentage}%
                </p>
                <span className="text-xs text-ink-500 block mt-1">
                  {metrics.successful_runs} success, {metrics.failed_runs} failure
                </span>
              </div>
              <div className="rounded-xl border border-patrika-line bg-white p-6 shadow-sm dark:border-ink-800 dark:bg-ink-900">
                <span className="text-xs font-bold text-ink-500 uppercase tracking-widest">Avg Execution Time</span>
                <p className="text-4xl font-extrabold mt-2 text-patrika-ink dark:text-ink-50">
                  {(metrics.avg_execution_time_ms / 1000).toFixed(2)}s
                </p>
                <span className="text-xs text-ink-500 block mt-1">Average refresh duration</span>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-patrika-line p-8 text-center dark:border-ink-800">
              <p className="text-ink-500">Analytics data is currently unavailable.</p>
            </div>
          )}
        </div>
      )}

      <ArticleEditorModal
        isOpen={isEditModalOpen}
        article={currentArticle}
        onClose={() => setIsEditModalOpen(false)}
        onSave={handleSaveArticle}
      />
    </div>
  );
}
