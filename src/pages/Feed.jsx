import { ArrowUp, Calendar, ChevronDown, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import BookmarkButton from "../components/BookmarkButton";
import EmptyState from "../components/EmptyState";
import ErrorState from "../components/ErrorState";
import ShareButton from "../components/ShareButton";
import { APP_NAME, getReaderLanguage, LANGUAGE_CHANGE_EVENT } from "../constants";
import { getCachedLatestNews, getLatestNews, getLiveStatus, getNewsPage } from "../services/newsApi";

const INITIAL_FAST_PAGE_SIZE = 10;
const PAGE_SIZE = 40;
const LOAD_MORE_THRESHOLD = 4;

function getArticleTimestamp(article) {
  const raw = article?.publishedAt || article?.uploadedAt || article?.originalPublishedAt;
  if (!raw) return 0;
  const parsed = new Date(raw).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

function getLocalDayKey(timestamp) {
  if (!timestamp) return "unknown";
  const d = new Date(timestamp);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDayLabel(dayKey, isKannada) {
  if (!dayKey || dayKey === "unknown") {
    return isKannada ? "ಹಳೆಯ ಸುದ್ದಿ" : "Earlier news";
  }

  const now = new Date();
  const todayKey = getLocalDayKey(now.getTime());
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = getLocalDayKey(yesterday.getTime());

  if (dayKey === todayKey) return isKannada ? "ಇಂದು" : "Today";
  if (dayKey === yesterdayKey) return isKannada ? "ನಿನ್ನೆ" : "Yesterday";

  const [year, month, day] = dayKey.split("-").map(Number);
  const dateObj = new Date(year, month - 1, day);
  return dateObj.toLocaleDateString(isKannada ? "kn-IN" : "en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function sortAndDedupeByDay(list) {
  const seen = new Set();
  const unique = [];
  for (const item of list || []) {
    if (!item || !item.id || seen.has(item.id)) continue;
    seen.add(item.id);
    unique.push(item);
  }
  return unique.sort((a, b) => getArticleTimestamp(b) - getArticleTimestamp(a));
}

export default function Feed() {
  const navigate = useNavigate();
  const cachedArticles = getCachedLatestNews();
  const [articles, setArticles] = useState(() => sortAndDedupeByDay(cachedArticles || []));
  const [loading, setLoading] = useState(!cachedArticles?.length);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [readerLanguage, setReaderLanguage] = useState(getReaderLanguage());
  const [activeIndex, setActiveIndex] = useState(0);
  const [maxVisitedIndex, setMaxVisitedIndex] = useState(0);
  const [lastStatus, setLastStatus] = useState({ latestUpdatedAt: null, breakingCount: 0, totalArticles: null });

  const containerRef = useRef(null);
  const sectionRefs = useRef([]);
  const activeIndexRef = useRef(0);
  const scrollRafRef = useRef(null);
  const loadingMoreRef = useRef(false);
  const totalRef = useRef(null);

  const isKannadaMode = readerLanguage === "kn";

  const loadFeed = useCallback(async ({ refresh = false } = {}) => {
    const hasCache = Boolean(getCachedLatestNews()?.length);
    if (refresh) setRefreshing(true);
    else if (!hasCache) setLoading(true);
    setError("");

    try {
      if (!refresh && !hasCache) {
        const fastPage = await getNewsPage(1, INITIAL_FAST_PAGE_SIZE);
        if (fastPage.items?.length) {
          setArticles(sortAndDedupeByDay(fastPage.items));
          setLoading(false);
        }
        getNewsPage(1, PAGE_SIZE)
          .then((fullPage) => {
            if (fullPage.items?.length) {
              setArticles(sortAndDedupeByDay(fullPage.items));
              setPage(1);
              totalRef.current = fullPage.total ?? null;
              setHasMore(
                fullPage.total != null
                  ? fullPage.items.length < fullPage.total
                  : fullPage.items.length >= PAGE_SIZE
              );
            }
          })
          .catch(() => {
            /* keep fast initial batch */
          });
        return;
      }

      const firstPage = await getNewsPage(1, PAGE_SIZE);
      const sorted = sortAndDedupeByDay(firstPage.items || []);
      setArticles(sorted);
      setPage(1);
      totalRef.current = firstPage.total ?? null;
      setHasMore(
        firstPage.total != null
          ? (firstPage.items?.length || 0) < firstPage.total
          : (firstPage.items?.length || 0) >= PAGE_SIZE
      );
      if (refresh) {
        activeIndexRef.current = 0;
        setActiveIndex(0);
        setMaxVisitedIndex(0);
        containerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
        // Update offline cache
        getLatestNews().catch(() => {});
      }
    } catch (err) {
      setError(err.message || "Unable to load the feed.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const loadNextPage = useCallback(async () => {
    if (loadingMoreRef.current || !hasMore || loading) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);

    try {
      const nextPage = page + 1;
      const result = await getNewsPage(nextPage, PAGE_SIZE);
      const nextItems = result.items || [];
      totalRef.current = result.total ?? totalRef.current;

      if (!nextItems.length) {
        setHasMore(false);
        return;
      }

      let nextHasMore = hasMore;
      setArticles((prev) => {
        const merged = sortAndDedupeByDay([...prev, ...nextItems]);
        if (merged.length === prev.length) {
          nextHasMore = false;
        } else if (totalRef.current != null && merged.length >= totalRef.current) {
          nextHasMore = false;
        } else if (nextItems.length < PAGE_SIZE) {
          nextHasMore = false;
        }
        return merged;
      });
      if (!nextHasMore) setHasMore(false);
      setPage(nextPage);
    } catch {
      // Allow retrying naturally when user scrolls again
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [hasMore, loading, page]);

  useEffect(() => {
    document.title = `${APP_NAME} | Feed`;
    loadFeed();
    const handleLanguageChange = () => {
      const nextLang = getReaderLanguage();
      setReaderLanguage(nextLang);
      const nextCached = getCachedLatestNews();
      setArticles(sortAndDedupeByDay(nextCached || []));
      setActiveIndex(0);
      activeIndexRef.current = 0;
      setMaxVisitedIndex(0);
      setHasMore(true);
      setPage(1);
      setLoading(!nextCached?.length);
      containerRef.current?.scrollTo({ top: 0 });
      loadFeed();
    };
    window.addEventListener(LANGUAGE_CHANGE_EVENT, handleLanguageChange);
    return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, handleLanguageChange);
  }, [loadFeed]);

  useEffect(() => {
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
    const interval = setInterval(poll, 120000);
    document.addEventListener("visibilitychange", onVisibilityOrFocus);
    window.addEventListener("focus", onVisibilityOrFocus);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityOrFocus);
      window.removeEventListener("focus", onVisibilityOrFocus);
    };
  }, [lastStatus, loadFeed]);

  // Precompute local day key & label once whenever articles or language change
  const feedItems = useMemo(() => {
    let previousDayKey = null;
    return articles.map((article) => {
      const ts = getArticleTimestamp(article);
      const dayKey = getLocalDayKey(ts);
      const dayLabel = formatDayLabel(dayKey, isKannadaMode);
      const isNewDay = previousDayKey !== null && dayKey !== previousDayKey;
      previousDayKey = dayKey;
      return { article, dayKey, dayLabel, isNewDay };
    });
  }, [articles, isKannadaMode]);

  const totalSlides = feedItems.length + (loadingMore || !hasMore ? 1 : 0);
  const trackRef = useRef(null);
  const dragStateRef = useRef({
    active: false,
    startY: 0,
    startX: 0,
    startTime: 0,
    deltaY: 0,
    axisLocked: null,
  });
  const wheelLockUntilRef = useRef(0);
  const snapLockUntilRef = useRef(0);

  const applyTrackOffset = useCallback((offsetPx, animate) => {
    const track = trackRef.current;
    if (!track) return;
    track.style.transition = animate
      ? "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)"
      : "none";
    track.style.transform = `translate3d(0, ${offsetPx}px, 0)`;
  }, []);

  const scrollToArticle = useCallback(
    (targetIndex) => {
      const maxIdx = Math.max(0, totalSlides - 1);
      const nextIndex = Math.max(0, Math.min(maxIdx, targetIndex));
      if (nextIndex !== activeIndexRef.current) {
        activeIndexRef.current = nextIndex;
        setActiveIndex(nextIndex);
        setMaxVisitedIndex((prev) => (nextIndex > prev ? nextIndex : prev));
        if (hasMore && feedItems.length - nextIndex <= LOAD_MORE_THRESHOLD) {
          loadNextPage();
        }
      }
      applyTrackOffset(0, true);
    },
    [applyTrackOffset, feedItems.length, hasMore, loadNextPage, totalSlides]
  );

  const stepSlide = useCallback(
    (direction) => {
      const now = Date.now();
      if (now < snapLockUntilRef.current) return;
      const current = activeIndexRef.current;
      const maxIdx = Math.max(0, totalSlides - 1);
      const target = Math.max(0, Math.min(maxIdx, current + (direction > 0 ? 1 : -1)));
      if (target === current) {
        applyTrackOffset(0, true);
        return;
      }
      snapLockUntilRef.current = now + 290;
      const containerHeight = containerRef.current?.clientHeight || window.innerHeight;
      applyTrackOffset(direction > 0 ? -containerHeight : containerHeight, true);
      window.setTimeout(() => {
        activeIndexRef.current = target;
        setActiveIndex(target);
        setMaxVisitedIndex((prev) => (target > prev ? target : prev));
        applyTrackOffset(0, false);
        if (hasMore && feedItems.length - target <= LOAD_MORE_THRESHOLD) {
          loadNextPage();
        }
      }, 280);
    },
    [applyTrackOffset, feedItems.length, hasMore, loadNextPage, totalSlides]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    const onTouchStart = (event) => {
      if (event.touches.length !== 1) return;
      if (event.target?.closest?.("button, a, input, textarea, select")) return;
      if (Date.now() < snapLockUntilRef.current) return;
      const touch = event.touches[0];
      dragStateRef.current = {
        active: true,
        startY: touch.clientY,
        startX: touch.clientX,
        startTime: Date.now(),
        deltaY: 0,
        moved: false,
        axisLocked: null,
      };
    };

    const onTouchMove = (event) => {
      const st = dragStateRef.current;
      if (!st.active || event.touches.length !== 1) return;
      const touch = event.touches[0];
      const dy = touch.clientY - st.startY;
      const dx = touch.clientX - st.startX;

      if (Math.abs(dy) > 10 || Math.abs(dx) > 10) {
        st.moved = true;
      }

      if (!st.axisLocked) {
        if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
        st.axisLocked = Math.abs(dy) >= Math.abs(dx) ? "y" : "x";
      }
      if (st.axisLocked !== "y") return;

      event.preventDefault();
      const current = activeIndexRef.current;
      const atStart = current === 0 && dy > 0;
      const atEnd = current >= Math.max(0, totalSlides - 1) && dy < 0;
      const damped = atStart || atEnd ? dy * 0.22 : dy;
      const maxPull = el.clientHeight || window.innerHeight;
      st.deltaY = Math.max(-maxPull, Math.min(maxPull, damped));
      applyTrackOffset(st.deltaY, false);
    };

    const onTouchEnd = () => {
      const st = dragStateRef.current;
      if (!st.active) return;
      st.active = false;
      if (st.axisLocked !== "y") return;

      const elapsed = Math.max(Date.now() - st.startTime, 1);
      const velocity = Math.abs(st.deltaY) / elapsed;
      const shouldAdvance = st.deltaY < -55 || (st.deltaY < -20 && velocity > 0.35);
      const shouldGoBack = st.deltaY > 55 || (st.deltaY > 20 && velocity > 0.35);

      if (shouldAdvance) {
        stepSlide(1);
      } else if (shouldGoBack) {
        stepSlide(-1);
      } else {
        applyTrackOffset(0, true);
      }
    };

    const onWheel = (event) => {
      if (Math.abs(event.deltaY) < 12) return;
      event.preventDefault();
      const now = Date.now();
      if (now < wheelLockUntilRef.current) return;
      wheelLockUntilRef.current = now + 360;
      stepSlide(event.deltaY > 0 ? 1 : -1);
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    el.addEventListener("touchcancel", onTouchEnd, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
      el.removeEventListener("wheel", onWheel);
    };
  }, [applyTrackOffset, stepSlide, totalSlides]);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current != null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const handleKeyDown = useCallback(
    (event) => {
      if (event.key === "ArrowDown" || event.key === "PageDown") {
        event.preventDefault();
        stepSlide(1);
      }
      if (event.key === "ArrowUp" || event.key === "PageUp") {
        event.preventDefault();
        stepSlide(-1);
      }
    },
    [stepSlide]
  );

  if (loading) {
    return (
      <div
        className="h-[calc(100dvh-4rem)] overflow-hidden bg-patrika-paper text-patrika-ink dark:bg-patrika-dark dark:text-white"
        aria-busy="true"
        aria-label="Loading feed"
      >
        <div className="relative mx-auto flex h-full max-w-md flex-col justify-end overflow-hidden border-x border-patrika-line bg-white px-5 pb-28 pt-16 dark:border-white/10 dark:bg-patrika-dark-surface md:pb-8">
          <div className="skeleton-shimmer absolute inset-0" />
          <div className="relative z-10 space-y-3.5">
            <div className="flex items-center gap-2">
              <div className="h-6 w-24 rounded-full bg-white/70 dark:bg-white/20" />
              <div className="h-4 w-16 rounded-full bg-white/50 dark:bg-white/15" />
            </div>
            <div className="h-8 w-11/12 rounded-md bg-white/80 dark:bg-white/25" />
            <div className="h-8 w-3/4 rounded-md bg-white/70 dark:bg-white/20" />
            <div className="space-y-2 pt-1">
              <div className="h-4 w-full rounded bg-white/60 dark:bg-white/15" />
              <div className="h-4 w-10/12 rounded bg-white/50 dark:bg-white/15" />
              <div className="h-4 w-2/3 rounded bg-white/40 dark:bg-white/10" />
            </div>
            <div className="flex items-center justify-between border-t border-black/10 pt-3.5 dark:border-white/15">
              <div className="h-3.5 w-28 rounded bg-white/60 dark:bg-white/15" />
              <div className="flex gap-2">
                <div className="h-10 w-10 rounded-full bg-white/60 dark:bg-white/15" />
                <div className="h-10 w-10 rounded-full bg-white/60 dark:bg-white/15" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error && feedItems.length === 0) {
    return (
      <div className="page-shell">
        <ErrorState message={error} onRetry={() => loadFeed()} />
      </div>
    );
  }

  if (!feedItems.length) {
    return (
      <div className="page-shell">
        <EmptyState
          title={isKannadaMode ? "ಕನ್ನಡ ಸುದ್ದಿಗಳು ಲಭ್ಯವಿಲ್ಲ" : "Feed is empty"}
          message={
            isKannadaMode
              ? "ಪ್ರಕಟಿತ ಕನ್ನಡ ಸುದ್ದಿಗಳು ಇಲ್ಲಿ ಸ್ವೈಪ್ ಮಾಡಬಹುದಾದ ಕಾರ್ಡ್‌ಗಳಾಗಿ ಕಾಣಿಸುತ್ತವೆ."
              : "Published stories will appear here as swipeable cards."
          }
        />
      </div>
    );
  }

  const renderSlide = (slideIndex, slotOffset) => {
    const positionStyle = {
      transform: `translate3d(0, ${slotOffset * 100}%, 0)`,
    };

    if (slideIndex < 0 || slideIndex >= totalSlides) return null;

    if (slideIndex >= feedItems.length) {
      if (loadingMore) {
        return (
          <section
            key={`loading-${slideIndex}`}
            style={positionStyle}
            className="reel-card absolute inset-0 mx-auto flex h-full w-full max-w-md flex-col justify-end overflow-hidden border-x border-patrika-line bg-patrika-dark px-5 pb-28 pt-16 dark:border-white/10 md:pb-8"
            aria-busy="true"
            aria-label="Loading more stories"
          >
            <div className="skeleton-shimmer absolute inset-0" />
            <div className="relative z-10 space-y-3">
              <div className="h-5 w-24 rounded-full bg-white/30" />
              <div className="h-7 w-10/12 rounded bg-white/35" />
              <div className="h-4 w-full rounded bg-white/20" />
              <div className="h-4 w-2/3 rounded bg-white/15" />
            </div>
          </section>
        );
      }

      return (
        <section
          key="end-card"
          style={positionStyle}
          className="reel-card absolute inset-0 mx-auto flex h-full w-full max-w-md flex-col items-center justify-center gap-4 border-x border-patrika-line bg-patrika-navy px-6 pb-28 text-center text-white dark:border-white/10"
        >
          <Calendar className="h-10 w-10 text-patrika-marigold" aria-hidden="true" />
          <h2 className="font-editorial text-2xl font-bold">
            {isKannadaMode ? "ನೀವು ಎಲ್ಲಾ ಸುದ್ದಿಗಳನ್ನು ಓದಿದ್ದೀರಿ" : "You're all caught up"}
          </h2>
          <p className="max-w-xs text-sm text-white/75">
            {isKannadaMode
              ? "ಇಂದು ಮತ್ತು ಹಿಂದಿನ ದಿನಗಳ ಎಲ್ಲಾ ಸುದ್ದಿಗಳನ್ನು ನೋಡಿದ್ದೀರಿ."
              : "You've reached the end of today's and previous days' available stories."}
          </p>
          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={() => scrollToArticle(0)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-patrika-navy transition active:scale-95"
            >
              <ArrowUp className="h-4 w-4" />
              {isKannadaMode ? "ಮೇಲೆ ಹೋಗಿ" : "Back to top"}
            </button>
            <button
              type="button"
              onClick={() => loadFeed({ refresh: true })}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/30 px-5 py-2.5 text-sm font-bold text-white transition active:scale-95 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
              {isKannadaMode ? "ರಿಫ್ರೆಶ್" : "Refresh"}
            </button>
          </div>
        </section>
      );
    }

    const { article, dayLabel, isNewDay } = feedItems[slideIndex];
    return (
      <section
        key={article.id}
        style={positionStyle}
        className="reel-card absolute inset-0 mx-auto flex h-full w-full max-w-md flex-col justify-end overflow-hidden border-x border-patrika-line bg-patrika-dark px-5 pb-28 pt-16 shadow-sm dark:border-white/10 md:pb-8"
      >
        <div className="absolute inset-0 bg-gradient-to-br from-patrika-navy via-patrika-dark-surface to-patrika-marigold" />
        {article.imageUrl ? (
          <img
            src={article.imageUrl}
            alt={`${article.title} image`}
            loading="eager"
            fetchPriority={slotOffset === 0 ? "high" : "low"}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={(event) => {
              event.currentTarget.onerror = null;
              event.currentTarget.style.display = "none";
            }}
            className="reel-image absolute inset-0 h-full w-full object-cover object-center"
          />
        ) : null}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/30 via-black/25 to-black/92" />

        <div className="relative z-10 space-y-3.5">
          {isNewDay ? (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-patrika-marigold/90 px-3 py-1 text-[11px] font-black uppercase tracking-wide text-white shadow">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {isKannadaMode ? `${dayLabel} · ಹಿಂದಿನ ದಿನದ ಸುದ್ದಿ` : `${dayLabel} · Previous day's news`}
              </span>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-white px-3 py-1 text-xs font-black uppercase text-patrika-navy">
              {article.category}
            </span>
            {article.isBreaking ? (
              <span className="rounded-full bg-patrika-marigold px-3 py-1 text-xs font-black uppercase text-white">
                {isKannadaMode ? "ಬ್ರೇಕಿಂಗ್" : "Breaking"}
              </span>
            ) : null}
            <span className="text-xs font-bold text-white/75">
              {article.language === "kn" ? "ಕನ್ನಡ" : "English"}
            </span>
          </div>

          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              if (dragStateRef.current.moved) return;
              navigate(`/article/${encodeURIComponent(article.slug || article.id)}`, {
                state: { article },
              });
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                navigate(`/article/${encodeURIComponent(article.slug || article.id)}`, {
                  state: { article },
                });
              }
            }}
            className="cursor-pointer space-y-2 rounded-xl transition active:opacity-85"
            aria-label={`Open full article: ${article.title}`}
          >
            <h1 className="font-editorial text-2xl font-black leading-tight text-white [overflow-wrap:anywhere] sm:text-3xl">
              {article.title}
            </h1>
            <p className="text-[15px] font-medium leading-6 text-white/85 [overflow-wrap:anywhere]">
              {article.summary}
            </p>
            <p className="pt-0.5 text-xs font-bold uppercase tracking-wide text-patrika-marigold">
              {isKannadaMode ? "ಪೂರ್ಣ ಸುದ್ದಿ ಓದಿ →" : "Read full story →"}
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-white/15 pt-3.5">
            <BookmarkButton article={article} />
            <ShareButton article={article} />
          </div>

          {slideIndex < feedItems.length - 1 ? (
            <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-white/55">
              <span>{isKannadaMode ? "ಮುಂದಿನ ಸುದ್ದಿಗೆ ಸ್ವೈಪ್ ಮಾಡಿ" : "Swipe for next"}</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </div>
          ) : loadingMore ? (
            <div className="flex items-center justify-center gap-2 text-xs font-bold text-white/75">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              <span>{isKannadaMode ? "ಹಳೆಯ ಸುದ್ದಿ ಲೋಡ್ ಆಗುತ್ತಿದೆ…" : "Loading previous day's news…"}</span>
            </div>
          ) : null}
        </div>
      </section>
    );
  };

  const preloadNextImage = feedItems[activeIndex + 2]?.article?.imageUrl;

  return (
    <div className="relative bg-patrika-paper dark:bg-patrika-dark">
      {/* Floating refresh action */}
      <div className="pointer-events-none fixed left-1/2 top-[4.6rem] z-20 flex w-full max-w-md -translate-x-1/2 items-center justify-end px-4">
        <button
          type="button"
          onClick={() => loadFeed({ refresh: true })}
          disabled={refreshing}
          aria-label="Refresh feed"
          className="pointer-events-auto tap-target rounded-full border border-white/20 bg-black/60 text-white backdrop-blur-sm transition active:scale-95 hover:bg-black/75 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Strict 1-card-per-swipe viewport */}
      <div
        ref={containerRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        className="relative h-[calc(100dvh-4rem)] w-full touch-none overflow-hidden overscroll-none bg-patrika-paper text-patrika-ink outline-none dark:bg-patrika-dark dark:text-white"
      >
        <div
          ref={trackRef}
          className="relative h-full w-full will-change-transform"
          style={{ transform: "translate3d(0, 0, 0)" }}
        >
          {renderSlide(activeIndex - 1, -1)}
          {renderSlide(activeIndex, 0)}
          {renderSlide(activeIndex + 1, 1)}
        </div>
        {preloadNextImage ? (
          <img
            src={preloadNextImage}
            alt=""
            aria-hidden="true"
            decoding="async"
            referrerPolicy="no-referrer"
            className="pointer-events-none hidden"
          />
        ) : null}
      </div>
    </div>
  );
}
