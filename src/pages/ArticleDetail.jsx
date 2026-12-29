import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import BookmarkButton from "../components/BookmarkButton";
import EmptyState from "../components/EmptyState";
import ErrorState from "../components/ErrorState";
import LoadingSkeleton from "../components/LoadingSkeleton";
import ShareButton from "../components/ShareButton";
import { APP_NAME } from "../constants";
import { useBookmarks } from "../hooks/useBookmarks";
import { getArticleBySlug, getLatestNews } from "../services/newsApi";

export default function ArticleDetail() {
  const { id } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const { bookmarks } = useBookmarks();

  const bookmarkedArticle =
    bookmarks.find((item) => String(item.id) === String(id) || String(item.slug) === String(id)) ||
    null;

  // Use article passed via navigation state, or find in bookmarks as initial data
  const initialArticle = state?.article || bookmarkedArticle || null;

  const [article, setArticle] = useState(initialArticle);
  const [loading, setLoading] = useState(!initialArticle);
  const [error, setError] = useState("");
  const [imageFailed, setImageFailed] = useState(false);

  const loadArticle = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      // Prefer slug-based fetch for full content (content field)
      const slug = initialArticle?.slug || id;
      if (slug && !/^[0-9]+$/.test(slug)) {
        // id looks like a slug string, so use the slug endpoint.
        const full = await getArticleBySlug(slug);
        const mergedImage = full.imageUrl || initialArticle?.imageUrl || "";
        if (mergedImage !== article?.imageUrl) setImageFailed(false);
        setArticle({
          ...full,
          imageUrl: mergedImage,
        });
      } else {
        // Fall back: scan the latest news list by id
        const data = await getLatestNews();
        const found = data.find((item) => String(item.id) === String(id));
        if (found) setArticle(found);
        else if (!bookmarkedArticle && !initialArticle) setArticle(null);
      }
    } catch (err) {
      // Keep saved bookmarks readable offline or after they roll out of the live feed.
      if (err?.status === 404 && !bookmarkedArticle) {
        setArticle(null);
        setError("");
      } else if (!initialArticle && !bookmarkedArticle) {
        setError(err.message || "Unable to load this story.");
      }
    } finally {
      setLoading(false);
    }
  }, [id, initialArticle, bookmarkedArticle]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setImageFailed(false);
    setArticle(initialArticle);
    document.title = initialArticle
      ? `${initialArticle.title} | ${APP_NAME}`
      : `${APP_NAME} | Story`;

    const hasKnText = (val) => /[\u0c80-\u0cff]/.test(String(val || ""));
    const missingKnBody =
      initialArticle?.language === "kn" &&
      (!hasKnText(initialArticle.summary) || !hasKnText(initialArticle.content));

    if (initialArticle?.content && !missingKnBody) {
      setLoading(false);
      return;
    }
    loadArticle();
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps


  return (
    <div className="page-shell max-w-4xl">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="mb-5 inline-flex items-center gap-2 rounded-xl border border-patrika-line bg-white px-4 py-2.5 text-sm font-bold text-patrika-navy shadow-sm transition hover:border-patrika-marigold hover:text-patrika-marigold active:scale-95 dark:border-white/15 dark:bg-white/10 dark:text-white"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back
      </button>

      {loading ? <LoadingSkeleton count={1} /> : null}
      {!loading && error && !article ? (
        <ErrorState message={error} onRetry={loadArticle} />
      ) : null}
      {!loading && !error && !article ? (
        <EmptyState
          title="Story not found"
          message="This story may no longer be available. Try searching for it."
        />
      ) : null}

      {article ? (
        <article className="overflow-hidden rounded-2xl border border-patrika-line/80 bg-white shadow-sm dark:border-white/10 dark:bg-patrika-dark-surface">
          {article.imageUrl && !imageFailed ? (
            <img
              src={article.imageUrl}
              alt={`${article.title} image`}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="h-64 w-full bg-patrika-muted-surface object-cover object-center dark:bg-white/10 sm:h-96"
            />
          ) : null}

          <div className="p-5 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <span className="eyebrow">{article.category}</span>
              {article.isBreaking ? (
                <span className="rounded-full bg-patrika-marigold px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-white">
                  Breaking News
                </span>
              ) : null}
            </div>
            <h1 className="mt-3 font-editorial text-3xl font-bold leading-tight text-patrika-ink [overflow-wrap:anywhere] dark:text-white sm:text-5xl">
              {article.title}
            </h1>

            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm font-semibold text-patrika-muted dark:text-white/60">
              <span>{article.language === "kn" ? "ಕನ್ನಡ" : "English"}</span>
            </div>

            {/* Tags */}
            {article.tags && article.tags.length > 0 ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {article.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-patrika-line px-3 py-1 text-xs font-semibold text-patrika-muted dark:border-white/15 dark:text-white/70"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}

            {/* Summary */}
            <p className="mt-6 text-lg leading-8 text-patrika-muted [overflow-wrap:anywhere] dark:text-white/80">
              {article.summary}
            </p>

            {/* Full content if available */}
            {article.content && article.content !== article.summary ? (
              <div className="mt-6 space-y-4 text-base leading-8 text-patrika-muted [overflow-wrap:anywhere] dark:text-white/80">
                {article.content.split("\n\n").map((para, i) =>
                  para.trim() ? <p key={i}>{para.trim()}</p> : null
                )}
              </div>
            ) : null}

            <div className="mt-6 flex flex-wrap gap-3">
              <BookmarkButton article={article} variant="label" />
              <ShareButton article={article} variant="label" />
            </div>
          </div>
        </article>
      ) : null}

      <div className="mt-5">
        <Link
          to="/about"
          className="text-sm font-bold text-patrika-marigold hover:underline"
        >
          About Samaya Patrika
        </Link>
      </div>
    </div>
  );
}
