import { Clock3 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import BookmarkButton from "./BookmarkButton";
import ShareButton from "./ShareButton";

export default function NewsCard({ article, featured = false, eager = false }) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [article.imageUrl]);

  const hasImage = Boolean(article.imageUrl) && !imageFailed;
  const imageAlt = hasImage ? `${article.title} image` : "";

  return (
    <article
      className={`group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-patrika-line/80 bg-white shadow-sm transition-all duration-200 hover:border-patrika-marigold/70 hover:shadow-lift active:scale-[0.995] dark:border-white/10 dark:bg-patrika-dark-surface dark:hover:border-white/25 ${
        featured && hasImage ? "lg:grid lg:grid-cols-[1.12fr_0.88fr]" : ""
      }`}
    >
      {hasImage ? (
        <Link
          to={`/article/${encodeURIComponent(article.slug || article.id)}`}
          state={{ article }}
          className="block overflow-hidden"
          aria-label={`Read summary: ${article.title}`}
        >
          <div className={`relative overflow-hidden bg-patrika-muted-surface dark:bg-white/10 ${featured ? "h-64 sm:h-72 lg:h-full lg:min-h-[300px]" : "h-52"}`}>
            <img
              src={article.imageUrl}
              alt={imageAlt}
              loading={eager ? "eager" : "lazy"}
              fetchPriority={eager ? "high" : "auto"}
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/35 to-transparent" />
            <span className="absolute left-4 top-4 max-w-[calc(100%-2rem)] truncate rounded-full bg-patrika-marigold px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white shadow-sm">
              {article.category}
            </span>
          </div>
        </Link>
      ) : null}

      <div className="flex flex-1 min-w-0 flex-col p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-patrika-muted dark:text-white/60">
          {!hasImage ? (
            <span className="rounded-full bg-patrika-marigold/12 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-patrika-marigold dark:bg-patrika-marigold/20">
              {article.category}
            </span>
          ) : null}
          <span>{article.language === "kn" ? "ಕನ್ನಡ" : "English"}</span>
          {article.readTime ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                {article.readTime}
              </span>
            </>
          ) : null}
        </div>

        <Link to={`/article/${encodeURIComponent(article.slug || article.id)}`} state={{ article }} className="mt-3 block min-w-0">
          <h2
            className={`font-editorial font-bold leading-snug text-patrika-ink transition-colors duration-150 [overflow-wrap:anywhere] group-hover:text-patrika-marigold dark:text-white ${
              featured ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl"
            }`}
          >
            {article.title}
          </h2>
        </Link>

        {article.summary ? (
          <p className="mt-2.5 line-clamp-3 text-[15px] leading-relaxed text-patrika-muted [overflow-wrap:anywhere] dark:text-white/75">
            {article.summary}
          </p>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-patrika-line/70 pt-4 mt-5 dark:border-white/10">
          <BookmarkButton article={article} />
          <ShareButton article={article} />
        </div>
      </div>
    </article>
  );
}
