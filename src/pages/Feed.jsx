import { ChevronDown, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import BookmarkButton from "../components/BookmarkButton";
import EmptyState from "../components/EmptyState";
import ErrorState from "../components/ErrorState";
import { APP_NAME, LANGUAGE_CHANGE_EVENT } from "../constants";
import { getCachedLatestNews, getLatestNews, getLiveStatus, getNewsPage } from "../services/newsApi";

const INITIAL_FAST_PAGE_SIZE = 10;

export default function Feed() {
  const cachedArticles = getCachedLatestNews();
  const [articles, setArticles] = useState(cachedArticles || []);
  const [loading, setLoading] = useState(!cachedArticles);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const containerRef = useRef(null);
  const sectionRefs = useRef([]);
  const activeIndexRef = useRef(0);
  const scrollLockRef = useRef(false);
  const [maxVisitedIndex, setMaxVisitedIndex] = useState(0);
  const [lastStatus, setLastStatus] = useState({ latestUpdatedAt: null, breakingCount: 0, totalArticles: null });

  const loadFeed = useCallback(async ({ refresh = false } = {}) => {
    const hasCache = Boolean(getCachedLatestNews()?.length);
    if (refresh) setRefreshing(true);
    else if (!hasCache) setLoading(true);
    setError("");

    try {
      // On cold launch with no cache, grab a small first batch for instant paint,
      // then seamlessly hydrate the full 40-article feed in the background.
      if (!refresh && !hasCache) {
        const fastPage = await getNewsPage(1, INITIAL_FAST_PAGE_SIZE);
        if (fastPage.items?.length) {
          setArticles(fastPage.items);
          setLoading(false);
        }
        getLatestNews()
          .then((fullData) => {
            if (fullData?.length) setArticles(fullData);
          })
          .catch(() => {
            /* keep the fast initial batch if the background expand fails */
          });
        return;
      }

      const data = await getLatestNews();
      setArticles(data);
    } catch (err) {
      setError(err.message || "Unable to load the feed.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    document.title = `${APP_NAME} | Feed`;
    loadFeed();
    const handleLanguageChange = () => {
      const nextCached = getCachedLatestNews();
      setArticles(nextCached || []);
      setLoading(!nextCached?.length);
      loadFeed();
    };
    window.addEventListener(LANGUAGE_CHANGE_EVENT, handleLanguageChange);
    return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, handleLanguageChange);
  }, [loadFeed]);

  useEffect(() => {
    activeIndexRef.current = 0;
    sectionRefs.current = sectionRefs.current.slice(0, articles.length);
  }, [articles.length]);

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
          loadFeed();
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
  }, [lastStatus, loadFeed]);

  const scrollToArticle = useCallback(
    (targetIndex) => {
      if (!articles.length || scrollLockRef.current) return;

      const nextIndex = Math.max(0, Math.min(articles.length - 1, targetIndex));
      if (nextIndex === activeIndexRef.current) return;

      scrollLockRef.current = true;
      activeIndexRef.current = nextIndex;
      setMaxVisitedIndex((prev) => Math.max(prev, nextIndex));
      sectionRefs.current[nextIndex]?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });

      window.setTimeout(() => {
        scrollLockRef.current = false;
      }, 520);
    },
    [articles.length]
  );

  const handleScroll = useCallback((event) => {
    const container = event.currentTarget;
    const pageHeight = container.clientHeight || 1;
    const nextIndex = Math.max(
      0,
      Math.min(articles.length - 1, Math.round(container.scrollTop / pageHeight))
    );
    activeIndexRef.current = nextIndex;
    setMaxVisitedIndex((prev) => (nextIndex > prev ? nextIndex : prev));
  }, [articles.length]);

  const handleWheel = useCallback(
    (event) => {
      if (Math.abs(event.deltaY) < 12) return;
      event.preventDefault();
      if (scrollLockRef.current) return;
      scrollToArticle(activeIndexRef.current + (event.deltaY > 0 ? 1 : -1));
    },
    [scrollToArticle]
  );

  const handleKeyDown = useCallback(
    (event) => {
      if (event.key === "ArrowDown" || event.key === "PageDown") {
        event.preventDefault();
        scrollToArticle(activeIndexRef.current + 1);
      }
      if (event.key === "ArrowUp" || event.key === "PageUp") {
        event.preventDefault();
        scrollToArticle(activeIndexRef.current - 1);
      }
    },
    [scrollToArticle]
  );
  const displayArticles = articles;
  if (loading) {
    return (
      <div className="min-h-[calc(100dvh-4rem)] bg-patrika-paper px-4 py-6 text-patrika-ink dark:bg-patrika-dark dark:text-white">
        <div className="mx-auto flex h-[calc(100dvh-9rem)] max-w-md animate-pulse flex-col justify-end border border-patrika-line bg-white p-5 dark:border-white/10 dark:bg-patrika-dark-surface">
          <div className="mb-4 h-4 w-24 rounded bg-ink-100 dark:bg-white/20" />
          <div className="mb-3 h-8 w-5/6 rounded bg-ink-100 dark:bg-white/20" />
          <div className="h-20 rounded bg-ink-100 dark:bg-white/10" />
        </div>
      </div>
    );
  }

  if (error && displayArticles.length === 0) {
    return (
      <div className="page-shell">
        <ErrorState message={error} onRetry={() => loadFeed()} />
      </div>
    );
  }

  if (!displayArticles.length) {
    return (
      <div className="page-shell">
        <EmptyState title="Feed is empty" message="Published stories will appear here as swipeable cards." />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onScroll={handleScroll}
      onWheel={handleWheel}
      onKeyDown={handleKeyDown}
      className="no-scrollbar h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain snap-y snap-mandatory bg-patrika-paper text-patrika-ink outline-none dark:bg-patrika-dark dark:text-white"
    >
      {displayArticles.map((article, index) => (
        <section
          key={article.id}
          ref={(node) => {
            sectionRefs.current[index] = node;
          }}
          className="relative mx-auto flex h-[calc(100dvh-4rem)] max-w-md shrink-0 snap-start snap-always flex-col justify-end overflow-hidden border-x border-patrika-line bg-white px-5 pb-28 pt-6 shadow-sm dark:border-white/10 dark:bg-patrika-dark md:pb-8"
        >
          <div className="absolute inset-0 bg-gradient-to-br from-patrika-navy via-patrika-dark-surface to-patrika-marigold" />
          {article.imageUrl && index <= maxVisitedIndex + 2 ? (
            <img
              src={article.imageUrl}
              alt={`${article.title} image`}
              loading={index === 0 ? "eager" : "lazy"}
              fetchPriority={index === 0 ? "high" : "low"}
              decoding="async"
              referrerPolicy="no-referrer"
              onError={(event) => {
                event.currentTarget.onerror = null;
                event.currentTarget.style.display = "none";
              }}
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-black/35 to-black/90" />

          <div className="absolute right-4 top-4 z-10 flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadFeed({ refresh: true })}
              disabled={refreshing}
              aria-label="Refresh feed"
              className="tap-target border border-white/20 bg-patrika-dark/55 text-white backdrop-blur hover:bg-patrika-dark disabled:opacity-60"
            >
              <RefreshCw className={`h-5 w-5 ${refreshing ? "animate-spin" : ""}`} />
            </button>
          </div>

          <div className="relative z-10 space-y-4">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-white px-3 py-1 text-xs font-black uppercase text-patrika-navy">
                {article.category}
              </span>
              {article.isBreaking ? (
                <span className="rounded-full bg-patrika-marigold px-3 py-1 text-xs font-black uppercase text-white">
                  Breaking
                </span>
              ) : null}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase text-white/70">
                {article.language === "kn" ? "ಕನ್ನಡ" : "English"}
              </p>
              <h1 className="font-editorial text-2xl font-black leading-tight text-white [overflow-wrap:anywhere] sm:text-3xl">
                {article.title}
              </h1>
              <p className="text-base font-medium leading-7 text-white/85 [overflow-wrap:anywhere]">
                {article.summary}
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-white/15 pt-4">
              <div className="flex items-center gap-2">
                <BookmarkButton article={article} />
              </div>
            </div>

            {index < articles.length - 1 ? (
              <div className="flex items-center justify-center gap-2 text-xs font-bold uppercase text-white/55">
                <span>Swipe for next</span>
                <ChevronDown className="h-4 w-4" />
              </div>
            ) : null}
          </div>
        </section>
      ))}
    </div>
  );
}
