import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import EmptyState from "../components/EmptyState";
import ErrorState from "../components/ErrorState";
import SkeletonLoader from "../components/SkeletonLoader";
import NewsCard from "../components/NewsCard";
import { APP_NAME, LANGUAGE_CHANGE_EVENT } from "../constants";
import { getCachedHomepage, getHomepage, getLiveStatus, getNewsPage } from "../services/newsApi";

const PAGE_SIZE = 40;

function mergeUnique(...lists) {
  const seen = new Set();
  return lists.flat().filter((item) => {
    if (!item) return false;
    const key = item.id || item.slug || item.title;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function isSameArticle(a, b) {
  if (!a || !b) return false;
  return a.id === b.id || (a.slug && a.slug === b.slug);
}

export default function Home() {
  const cachedHomepage = getCachedHomepage();
  const navigate = useNavigate();
  const [rawBreaking, setRawBreaking] = useState(cachedHomepage?.breaking || []);
  const [rawLatest, setRawLatest] = useState(cachedHomepage?.latest || []);
  const [loading, setLoading] = useState(!cachedHomepage);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [nextPage, setNextPage] = useState(2);
  const [hasMore, setHasMore] = useState(false);
  const [lastStatus, setLastStatus] = useState({ latestUpdatedAt: null, breakingCount: 0, totalArticles: null });

  const loadNews = useCallback(async ({ refresh = false } = {}) => {
    const hasCache = Boolean(getCachedHomepage());
    if (refresh) {
      setRefreshing(true);
    } else if (!hasCache) {
      setLoading(true);
    }
    setError("");

    let paintedFast = false;
    const fastPromise = !refresh && !hasCache
      ? getNewsPage(1, 10)
          .then((fastData) => {
            if (fastData?.items?.length && !paintedFast) {
              paintedFast = true;
              setRawBreaking(fastData.items.filter((item) => item.isBreaking));
              setRawLatest(fastData.items);
              setLoading(false);
            }
          })
          .catch(() => {})
      : null;

    try {
      const homepageData = await getHomepage();
      paintedFast = true;
      const homepageLatest = homepageData?.latest || [];
      const homepageBreaking = homepageData?.breaking || homepageLatest.filter((item) => item.isBreaking);
      setRawBreaking(homepageBreaking);
      setRawLatest(homepageLatest);
      setNextPage(2);
      setHasMore(mergeUnique(homepageBreaking, homepageLatest).length >= 20);
      setLoading(false);

      if (!homepageLatest.length && !homepageBreaking.length) {
        try {
          const pageData = await getNewsPage(1, PAGE_SIZE);
          setRawLatest(pageData.items || []);
          setNextPage((pageData.page || 1) + 1);
          setHasMore((pageData.page || 1) * (pageData.pageSize || PAGE_SIZE) < (pageData.total || 0));
        } catch {
          setHasMore(false);
        }
      }
    } catch (err) {
      try {
        const pageData = await getNewsPage(1, PAGE_SIZE);
        setRawBreaking(pageData.items.filter((item) => item.isBreaking));
        setRawLatest(pageData.items || []);
        setNextPage((pageData.page || 1) + 1);
        setHasMore((pageData.page || 1) * (pageData.pageSize || PAGE_SIZE) < (pageData.total || 0));
      } catch (fallbackErr) {
        setError(fallbackErr.message || err.message || "Unable to load latest news.");
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    setError("");
    try {
      const pageData = await getNewsPage(nextPage, PAGE_SIZE);
      setRawLatest((prev) => mergeUnique(prev, pageData.items || []));
      setNextPage((pageData.page || nextPage) + 1);
      setHasMore((pageData.page || nextPage) * (pageData.pageSize || PAGE_SIZE) < (pageData.total || 0));
    } catch (err) {
      setError(err.message || "Unable to load more news.");
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, loadingMore, nextPage]);

  useEffect(() => {
    document.title = `${APP_NAME} | Latest News`;
    loadNews();
    const handleLanguageChange = () => {
      const nextCached = getCachedHomepage();
      setRawBreaking(nextCached?.breaking || []);
      setRawLatest(nextCached?.latest || []);
      setLoading(!nextCached);
      loadNews();
    };
    window.addEventListener(LANGUAGE_CHANGE_EVENT, handleLanguageChange);
    return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, handleLanguageChange);
  }, [loadNews]);

  useEffect(() => {
    const poll = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const status = await getLiveStatus();
        if (!status) return;
        const nextStatus = {
          latestUpdatedAt: status.latest_updated_at || null,
          breakingCount: status.breaking_count ?? 0,
          totalArticles: typeof status.total_articles === "number" ? status.total_articles : null,
        };
        if (lastStatus.latestUpdatedAt === null && lastStatus.totalArticles === null) {
          setLastStatus(nextStatus);
          return;
        }
        if (
          nextStatus.latestUpdatedAt !== lastStatus.latestUpdatedAt ||
          nextStatus.breakingCount !== lastStatus.breakingCount ||
          nextStatus.totalArticles !== lastStatus.totalArticles
        ) {
          setLastStatus(nextStatus);
          loadNews();
        }
      } catch (err) {
        if (import.meta.env.DEV) console.warn("Silent polling error:", err);
      }
    };
    const onVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") poll();
    };
    const interval = setInterval(poll, 60000);
    document.addEventListener("visibilitychange", onVisibilityOrFocus);
    window.addEventListener("focus", onVisibilityOrFocus);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
      window.removeEventListener("focus", onVisibilityOrFocus);
    };
  }, [lastStatus, loadNews]);

  const latestBreaking = rawBreaking[0] || rawLatest.find((article) => article.isBreaking);
  const breaking = latestBreaking ? [latestBreaking] : [];
  const displayArticles = mergeUnique(
    rawBreaking.filter((article) => !isSameArticle(article, latestBreaking)),
    rawLatest.filter((article) => !isSameArticle(article, latestBreaking))
  );
  const allArticles = mergeUnique(breaking, displayArticles);
  
  const featured = displayArticles[0];
  const rest = displayArticles.slice(1);
  const hasArticles = allArticles.length > 0;

  return (
    <div className="page-shell">
      {latestBreaking && (
        <div
          onClick={() => navigate(`/article/${encodeURIComponent(latestBreaking.slug || latestBreaking.id)}`, { state: { article: latestBreaking } })}
          className="mb-6 flex cursor-pointer items-center gap-3 rounded-xl bg-patrika-marigold px-4 py-3 text-white shadow-md transition-all hover:bg-patrika-navy active:scale-[0.99]"
        >
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-patrika-marigold">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-patrika-marigold" />
            Breaking
          </span>
          <span className="min-w-0 flex-1 truncate text-sm font-bold">
            {latestBreaking.title}
          </span>
          <span className="shrink-0 text-xs font-black">READ &rarr;</span>
        </div>
      )}

      <section className="mb-6 flex flex-col gap-4 border-b border-patrika-line pb-6 dark:border-white/10 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Today's paper</p>
          <h1 className="section-title mt-2 font-editorial text-4xl font-black sm:text-5xl">Latest stories.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-patrika-muted dark:text-white/70">
            A focused reading experience for important updates, local coverage, and daily headlines.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadNews({ refresh: true })}
          disabled={refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-patrika-line bg-white px-4 py-2.5 text-sm font-bold text-patrika-navy shadow-sm transition hover:border-patrika-marigold hover:text-patrika-marigold active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/15 dark:bg-white/10 dark:text-white"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </section>

      {loading ? <SkeletonLoader /> : null}

      {!loading && error && !hasArticles ? (
        <ErrorState message={error} onRetry={() => loadNews()} />
      ) : null}

      {!loading && !error && !hasArticles ? (
        <EmptyState message="The latest feed is empty. Fresh stories will appear here as soon as they are available." />
      ) : null}

      {!loading && hasArticles ? (
        <div className="space-y-4">
          {error ? (
          <p className="border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-100">
              Showing previously loaded stories while the latest refresh is unavailable.
            </p>
          ) : null}

          {/* Breaking news badge row */}
          {breaking.length > 0 ? (
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-patrika-marigold px-3 py-1 text-xs font-bold uppercase text-white">
                Live Coverage
              </span>
              <span className="text-xs font-semibold text-patrika-muted dark:text-white/60">
                {breaking.length} active breaking {breaking.length === 1 ? "story" : "stories"}
              </span>
            </div>
          ) : null}

          {featured ? <NewsCard article={featured} featured eager /> : null}
          <div className="grid gap-4 lg:grid-cols-2">
            {rest.map((article) => (
              <NewsCard key={article.id} article={article} />
            ))}
          </div>
          {loadingMore ? (
            <div className="pt-2">
              <SkeletonLoader compact />
            </div>
          ) : null}
          {hasMore ? (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className="inline-flex items-center justify-center rounded-xl border border-patrika-line bg-white px-6 py-3 text-sm font-bold text-patrika-navy shadow-sm transition hover:border-patrika-marigold hover:text-patrika-marigold active:scale-95 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/15 dark:bg-white/10 dark:text-white"
              >
                {loadingMore ? "Loading..." : "Load more"}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
