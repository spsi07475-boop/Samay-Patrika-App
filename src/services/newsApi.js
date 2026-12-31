/**
 * mobile/src/services/newsApi.js
 * ─────────────────────────────────────────────────────────────────────
 * News service client.
 * Adapts snake_case response fields to camelCase frontend shape.
 */

import { getReaderLanguage } from "../constants";
import { normalizeExternalUrl, normalizeImageUrl, sanitizeArticleText } from "../utils/sanitizeArticleText";

const DEFAULT_API_BASE = "https://ai-news-pipeline.onrender.com";
const BASE = (import.meta.env.VITE_NEWS_API_BASE_URL || DEFAULT_API_BASE).replace(/\/$/, "");
const ADMIN_SESSION_KEY = "samaya_admin_session";
const HOMEPAGE_CACHE_KEY = "samaya_homepage_cache_v3";
const LATEST_CACHE_KEY = "samaya_latest_cache_v3";
const NEWS_CACHE_TTL_MS = 10 * 60 * 1000;
const NEWS_STALE_CACHE_MAX_MS = 30 * 24 * 60 * 60 * 1000;
const CATEGORY_CACHE_KEY = "samaya_category_cache_v1";

class ApiClientError extends Error {
  constructor(message, { status = 0 } = {}) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
  }
}

function delay(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function languageCacheKey(key) {
  return `${key}:${getReaderLanguage()}`;
}

function readNewsCache(key, maxAgeMs = NEWS_STALE_CACHE_MAX_MS) {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) || "null");
    return value?.savedAt && Date.now() - value.savedAt < maxAgeMs ? value.data : null;
  } catch {
    return null;
  }
}

function writeNewsCache(key, data) {
  try {
    window.localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data }));
  } catch { /* storage is optional */ }
}

export const getCachedHomepage = () => readNewsCache(languageCacheKey(HOMEPAGE_CACHE_KEY));
export const getCachedLatestNews = () => readNewsCache(languageCacheKey(LATEST_CACHE_KEY));
export const getCachedCategoryNews = (category) =>
  !category || category === "top"
    ? getCachedLatestNews()
    : readNewsCache(languageCacheKey(`${CATEGORY_CACHE_KEY}:${category}`));

export const isHomepageCacheFresh = () => Boolean(readNewsCache(languageCacheKey(HOMEPAGE_CACHE_KEY), NEWS_CACHE_TTL_MS));
export const isLatestCacheFresh = () => Boolean(readNewsCache(languageCacheKey(LATEST_CACHE_KEY), NEWS_CACHE_TTL_MS));

function getAdminSession() {
  try {
    const raw = window.localStorage.getItem(ADMIN_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setAdminSession(session) {
  window.localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));
}

export function clearAdminSession() {
  window.localStorage.removeItem(ADMIN_SESSION_KEY);
}

export function hasAdminSession() {
  const session = getAdminSession();
  return Boolean(session?.access_token && session?.expires_at && session.expires_at * 1000 > Date.now());
}

export function getStoredAdminInfo() {
  const session = getAdminSession();
  if (!session) return null;
  return {
    username: session.username || "admin",
    userId: session.user_id || (session.is_primary === false ? "" : "primary"),
    isPrimary: session.is_primary !== false,
    role: session.role || "admin",
  };
}

function hasKannadaScript(text) {
  return /[\u0c80-\u0cff]/.test(String(text || ""));
}

// ── Field adapter ──────────────────────────────────────────────────────────
function adapt(a) {
  const originalPublishedAt = a.original_published_at || null;
  const uploadedAt = a.uploaded_at || a.published_at || a.created_at || a.updated_at || null;
  const displayPublishedAt = originalPublishedAt || uploadedAt;
  const readerLanguage = getReaderLanguage();
  const isKannada =
    a.language === "kn" ||
    String(a.original_language || "").toLowerCase().startsWith("kn") ||
    Boolean(a.title_kn) ||
    hasKannadaScript(a.title || a.raw_title);
  const preferKn = readerLanguage === "kn" && isKannada;

  const knContentCandidate = [a.content_kn, a.raw_content, a.content].find(hasKannadaScript) || "";
  const knSummaryCandidate =
    [a.summary_kn, a.summary].find(hasKannadaScript) ||
    (knContentCandidate
      ? `${knContentCandidate.trim().slice(0, 260).replace(/\s+\S*$/, "")}…`
      : "");

  return {
    id:          String(a.id || a.slug || Math.random()),
    slug:        a.slug        || null,
    title:       sanitizeArticleText(
      (preferKn
        ? ([a.title_kn, a.title, a.raw_title].find(hasKannadaScript) || a.title_kn || a.title || a.raw_title || a.title_en)
        : (a.title || a.title_en || a.title_kn || a.raw_title)) || "Untitled"
    ),
    summary:     sanitizeArticleText(
      (preferKn
        ? (knSummaryCandidate || a.summary_kn || a.summary || a.summary_en)
        : (a.summary || a.summary_en || a.summary_kn)) || "",
      { maxLength: 900 }
    ),
    content:     sanitizeArticleText(
      (preferKn
        ? (knContentCandidate || a.content_kn || a.content || a.raw_content || a.content_en)
        : (a.content || a.content_en || a.content_kn || a.raw_content)) || "",
      { preserveParagraphs: true }
    ),
    titleEn:     a.title_en || "",
    summaryEn:   a.summary_en || "",
    contentEn:   a.content_en || "",
    titleKn:     a.title_kn || "",
    summaryKn:   a.summary_kn || "",
    contentKn:   a.content_kn || "",
    rawTitle:    a.raw_title || "",
    rawContent:  a.raw_content || "",
    imageUrl:    normalizeImageUrl(a.image_url),
    sourceName:  a.source_name || "Unknown source",
    sourceDomain: a.source_domain || "",
    sourceUrl:   normalizeExternalUrl(a.source_url),
    originalUrl: normalizeExternalUrl(a.original_url || a.source_url),
    language:    isKannada ? "kn" : "en",
    category:    a.category    || "General",
    originalPublishedAt,
    publishedAt: displayPublishedAt,
    uploadedAt,
    author:      a.author      || "",
    isBreaking:  Boolean(a.is_breaking),
    isPinned:    Boolean(a.is_pinned),
    pinnedUntil: a.pinned_until || null,
    priority:    typeof a.priority === "number" ? a.priority : 4,
    tags:        Array.isArray(a.tags) ? a.tags : [],
    metaDescription: a.meta_description || "",
    canonicalUrl:    a.canonical_url    || "",
    status:      a.status      || "draft",
    previousStatus: a.previous_status || null,
    deletedAt:   a.deleted_at || null,
    deletedBy:   a.deleted_by || null,
    errorMessage: a.error_message || null,
  };
}

// ── Core fetch helper ───────────────────────────────────────────────────────
async function apiFetch(path, options = {}) {
  if (!BASE) {
    throw new ApiClientError("The news server address is not configured.");
  }

  const {
    timeoutMs = 15000,
    timeoutMessage = "The news server took too long to respond. Please try again.",
    networkMessage = "Unable to connect to the news server. Check your connection and try again.",
    errorFallback = "Unable to load stories.",
    retries = 0,
    retryDelayMs = 600,
    signal,
    ...fetchOptions
  } = options;
  
  const headers = {
    Accept: "application/json",
    ...fetchOptions.headers,
  };
  
  if (fetchOptions.body && !(fetchOptions.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  
  const session = getAdminSession();
  if (path.startsWith("/api/v1/admin") && session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }
  
  let res;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
    const abortFromCaller = () => controller.abort();
    signal?.addEventListener?.("abort", abortFromCaller, { once: true });

    try {
      const isAdminRequest = path.startsWith("/api/v1/admin");
      const method = (fetchOptions.method || "GET").toUpperCase();
      res = await fetch(`${BASE}${path}`, {
        ...fetchOptions,
        headers,
        cache: isAdminRequest || method !== "GET" ? "no-store" : "default",
        signal: controller.signal,
      });
      break;
    } catch (error) {
      const canRetry = attempt < retries;
      if (canRetry) {
        await delay(retryDelayMs * (attempt + 1));
        continue;
      }
      if (error?.name === "AbortError") {
        throw new ApiClientError(timeoutMessage);
      }
      throw new ApiClientError(networkMessage);
    } finally {
      window.clearTimeout(timeoutId);
      signal?.removeEventListener?.("abort", abortFromCaller);
    }
  }
  
  if (!res.ok) {
    if (res.status === 401) {
      clearAdminSession();
    }
    const errText = await res.text().catch(() => "");
    let message = errText;
    try { message = JSON.parse(errText)?.detail || errText; } catch { /* plain-text response */ }
    throw new ApiClientError(message || `${errorFallback} (${res.status}).`, { status: res.status });
  }
  
  if (res.status === 204) return null;
  return res.json();
}

export async function loginAdmin(username, password) {
  try {
    const data = await apiFetch("/api/v1/admin/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
      timeoutMs: 10000,
      timeoutMessage: "Admin sign in took too long. Please try again.",
      networkMessage: "Unable to reach the admin server. Check your connection and try again.",
      errorFallback: "Unable to sign in.",
      retries: 1,
      retryDelayMs: 500,
    });
    setAdminSession(data);
    return data;
  } catch (error) {
    if (error?.status === 401) {
      throw new Error("Invalid email or password");
    }
    throw new Error(error?.message || "Unable to sign in.");
  }
}

// ── Public News Endpoints ──────────────────────────────────────────────────

let lastWarmupAt = 0;

/**
 * Lightweight ping to wake up the Render server immediately on app open
 * or when returning from background, without touching Firestore.
 */
export function warmBackend() {
  if (!BASE) return;
  const now = Date.now();
  if (now - lastWarmupAt < 60 * 1000) return;
  lastWarmupAt = now;
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 10000);
  fetch(`${BASE}/live`, {
    method: "GET",
    cache: "no-store",
    signal: controller.signal,
  })
    .catch(() => {
      // Best-effort wake-up ping; ignore errors.
    })
    .finally(() => {
      window.clearTimeout(timeoutId);
    });
}

const _inFlightGets = new Map();

function dedupedGet(key, fn) {
  if (_inFlightGets.has(key)) return _inFlightGets.get(key);
  const promise = fn().finally(() => {
    _inFlightGets.delete(key);
  });
  _inFlightGets.set(key, promise);
  return promise;
}

export async function getLiveStatus() {
  return dedupedGet("live-status", () => apiFetch("/api/v1/news/live-status"));
}

export async function getHomepage() {
  const language = getReaderLanguage();
  return dedupedGet(`homepage:${language}`, async () => {
    const data = await apiFetch(`/api/v1/news/homepage?language=${language}`, {
      timeoutMs: 12000,
      retries: 1,
      retryDelayMs: 800,
      timeoutMessage: "The news server is still preparing the latest stories. Please try again.",
    });
    const adapted = {
      breaking: (data.breaking || []).map(adapt),
      latest:   (data.latest   || []).map(adapt),
    };
    writeNewsCache(languageCacheKey(HOMEPAGE_CACHE_KEY), adapted);
    return adapted;
  });
}

export async function getNewsPage(page = 1, pageSize = 40) {
  const language = getReaderLanguage();
  return dedupedGet(`news:${language}:${page}:${pageSize}`, async () => {
    const data = await apiFetch(`/api/v1/news/?page=${page}&page_size=${pageSize}&language=${language}`, {
      timeoutMs: 12000,
      retries: 1,
      retryDelayMs: 800,
      timeoutMessage: "The news server is still preparing the latest stories. Please try again.",
    });
    const adaptedItems = (data.items || []).map(adapt);
    if (page === 1 && adaptedItems.length && pageSize >= 20) {
      writeNewsCache(languageCacheKey(LATEST_CACHE_KEY), adaptedItems);
    }
    return {
      page: data.page || page,
      pageSize: data.page_size || pageSize,
      total: data.total || 0,
      items: adaptedItems,
    };
  });
}

export async function getLatestNews() {
  const data = await getNewsPage(1, 40);
  writeNewsCache(languageCacheKey(LATEST_CACHE_KEY), data.items);
  return data.items;
}

export async function getNewsByCategory(category) {
  if (!category || category === "top") {
    return getLatestNews();
  }
  const language = getReaderLanguage();
  let items;
  if (category === "breaking") {
    const data = await apiFetch(`/api/v1/news/breaking?page=1&page_size=40&language=${language}`);
    items = (data.items || []).map(adapt);
  } else {
    const data = await apiFetch(`/api/v1/news/category/${encodeURIComponent(category)}?page=1&page_size=40&language=${language}`);
    items = (data.items || []).map(adapt);
  }
  writeNewsCache(languageCacheKey(`${CATEGORY_CACHE_KEY}:${category}`), items);
  return items;
}

export async function searchNews(query) {
  const q = query.trim();
  if (q.length < 2) return [];
  const language = getReaderLanguage();
  const searchPath = `/api/v1/news/search?q=${encodeURIComponent(q)}&page=1&page_size=40&language=${language}`;
  const data = await apiFetch(searchPath);
  return (data.items || []).map(adapt);
}

export async function getArticleBySlug(slug) {
  const language = getReaderLanguage();
  const data = await apiFetch(`/api/v1/news/article/${encodeURIComponent(slug)}?language=${language}`);
  return adapt(data);
}

// ── Admin CRUD & Management Endpoints ─────────────────────────────────────

export async function getAdminDashboard() {
  return apiFetch("/api/v1/admin/dashboard");
}

export async function getAdminMe() {
  return apiFetch("/api/v1/admin/auth/me");
}

export async function getAdminArticles(page = 1, pageSize = 40, filters = {}) {
  const params = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });
  if (filters.q && filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.status && filters.status !== "all") params.set("status", filters.status);
  if (filters.category && filters.category !== "all") params.set("category", filters.category);
  if (typeof filters.isBreaking === "boolean") params.set("is_breaking", String(filters.isBreaking));
  if (typeof filters.isPinned === "boolean") params.set("is_pinned", String(filters.isPinned));

  try {
    const data = await apiFetch(`/api/v1/admin/articles?${params.toString()}`, {
      timeoutMs: 30000,
      timeoutMessage: "Admin articles are taking too long to load. Please try again.",
      networkMessage: "Unable to reach the admin server. Check your connection and try again.",
      errorFallback: "Unable to load admin articles.",
    });
    return {
      total: data.total || 0,
      page: data.page || page,
      pageSize: data.page_size || pageSize,
      capped: Boolean(data.capped),
      items: (data.items || []).map(adapt),
      warning: data.warning || "",
    };
  } catch (error) {
    if (error?.status === 401 || error?.status === 403 || filters.status === "deleted") throw error;
    const homepage = await getHomepage();
    const fallbackItems = [...(homepage.breaking || []), ...(homepage.latest || [])];
    if (fallbackItems.length) {
      return {
        total: fallbackItems.length,
        page: 1,
        pageSize: fallbackItems.length,
        items: fallbackItems,
        warning: "Showing cached published articles because the admin article database is temporarily unavailable.",
      };
    }
    throw error;
  }
}

export async function getNewsArchives() {
  return apiFetch("/api/v1/admin/archives");
}

export async function runNewsArchive() {
  return apiFetch("/api/v1/admin/archives/run", { method: "POST" });
}

export async function updateArticleCategory(id, category) {
  return apiFetch(`/api/v1/admin/articles/${encodeURIComponent(id)}/category`, {
    method: "PATCH",
    body: JSON.stringify({ category }),
  });
}

export async function getNewsArticles(status = "all", page = 1, page_size = 50) {
  const data = await apiFetch(`/api/v1/news/?page=${page}&page_size=${page_size}`);
  return (data.items || []).map(adapt);
}

export async function createAdminArticle(article) {
  const data = await apiFetch("/api/v1/admin/articles", {
    method: "POST",
    body: JSON.stringify(article),
  });
  return adapt(data);
}

export async function updateAdminArticle(id, article) {
  const data = await apiFetch(`/api/v1/admin/articles/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(article),
  });
  return adapt(data);
}

export async function deleteAdminArticle(id) {
  return apiFetch(`/api/v1/admin/articles/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function restoreAdminArticle(id, targetStatus = null) {
  return apiFetch(`/api/v1/admin/articles/${encodeURIComponent(id)}/restore`, {
    method: "POST",
    body: JSON.stringify(targetStatus ? { target_status: targetStatus } : {}),
  });
}

export async function permanentDeleteAdminArticle(id) {
  return apiFetch(`/api/v1/admin/articles/${encodeURIComponent(id)}/permanent`, {
    method: "DELETE",
  });
}

export async function setAdminArticleStatus(id, status) {
  return apiFetch(`/api/v1/admin/articles/${encodeURIComponent(id)}/status`, {
    method: "POST",
    body: JSON.stringify({ status }),
  });
}

export async function pinAdminArticle(id, payload = {}) {
  return apiFetch(`/api/v1/admin/articles/${encodeURIComponent(id)}/pin`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function bulkAdminArticles(payload) {
  return apiFetch("/api/v1/admin/articles/bulk", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function enableSource(sourceId) {
  return apiFetch(`/api/v1/admin/sources/${encodeURIComponent(sourceId)}/enable`, {
    method: "POST",
  });
}

export async function disableSource(sourceId) {
  return apiFetch(`/api/v1/admin/sources/${encodeURIComponent(sourceId)}/disable`, {
    method: "POST",
  });
}

export async function getSchedulerStatus() {
  return apiFetch("/api/v1/admin/scheduler/status");
}

export async function getSchedulerLogs(limit = 30) {
  return apiFetch(`/api/v1/admin/scheduler/logs?limit=${limit}`);
}

export async function getPipelineRuns(limit = 20) {
  return apiFetch(`/api/v1/admin/runs?limit=${limit}`);
}

export async function getDatabaseHealth() {
  return apiFetch("/api/v1/admin/database/health");
}

export async function getBackups() {
  return apiFetch("/api/v1/admin/backups");
}

export async function getBackupDetail(filename) {
  return apiFetch(`/api/v1/admin/backups/${encodeURIComponent(filename)}`);
}

export async function getAuditLogs(page = 1, pageSize = 30, filters = {}) {
  const params = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  });
  if (filters.action) params.set("action", filters.action);
  if (filters.actor) params.set("actor", filters.actor);
  return apiFetch(`/api/v1/admin/audit-logs?${params.toString()}`);
}

export async function getNotificationStats() {
  return apiFetch("/api/v1/admin/notifications/stats");
}

export async function sendNotificationBroadcast(payload) {
  return apiFetch("/api/v1/admin/notifications/broadcast", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// ── Editorial Review Queue ─────────────────────────────────────────────────

export async function triggerEditorialRefresh() {
  return apiFetch("/api/v1/admin/trigger", { method: "POST" });
}

export async function getReviewQueue() {
  const data = await apiFetch("/api/v1/admin/queue");
  return {
    total: data.total || 0,
    items: (data.items || []).map((item) => ({
      queueId: item.id,
      article: item.article
        ? { ...adapt(item.article), qualityScore: item.quality_score ?? item.article.quality_score ?? null }
        : {
            id: String(item.article_id || item.id),
            title: item.article_title || "Title unavailable",
            summary: item.article_summary || "",
            content: item.article_content || "",
            category: item.article_category || "General",
            sourceName: item.source_name || "Unknown source",
            originalUrl: normalizeExternalUrl(item.original_url),
            publishedAt: item.published_at || item.created_at || null,
            qualityScore: item.quality_score ?? null,
            isBreaking: Boolean(item.is_breaking),
          },
      status: item.status,
    })),
  };
}

export async function approveQueueArticle(queueId, payload = {}) {
  return apiFetch(`/api/v1/admin/queue/${encodeURIComponent(queueId)}/approve`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function rejectQueueArticle(queueId, payload = {}) {
  return apiFetch(`/api/v1/admin/queue/${encodeURIComponent(queueId)}/reject`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function bulkApproveQueueArticles(articleIds, notes = "") {
  return apiFetch("/api/v1/admin/queue/bulk-approve", {
    method: "POST",
    body: JSON.stringify({ article_ids: articleIds, notes: notes || undefined }),
  });
}

export async function bulkRejectQueueArticles(articleIds, notes = "") {
  return apiFetch("/api/v1/admin/queue/bulk-reject", {
    method: "POST",
    body: JSON.stringify({ article_ids: articleIds, notes: notes || undefined }),
  });
}

export async function toggleBreakingNews(articleId, sendNotification = false) {
  return apiFetch(`/api/v1/admin/articles/${encodeURIComponent(articleId)}/breaking`, {
    method: "POST",
    body: JSON.stringify({ send_notification: Boolean(sendNotification) }),
  });
}

export async function changeAdminPassword(currentPassword, newPassword) {
  return apiFetch("/api/v1/admin/auth/change-password", {
    method: "POST",
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  });
}

export const getUsers = () => apiFetch("/api/v1/admin/users");
export const createUser = (user) => apiFetch("/api/v1/admin/users", { method: "POST", body: JSON.stringify(user) });
export const updateUser = (id, user) => apiFetch(`/api/v1/admin/users/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(user) });
export const deleteUser = (id) => apiFetch(`/api/v1/admin/users/${encodeURIComponent(id)}`, { method: "DELETE" });

// ── Notification Token Registration ──────────────────────────────────────

export async function registerDeviceToken(token) {
  if (!token || typeof token !== "string") return null;
  return apiFetch("/api/v1/notifications/register", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}
