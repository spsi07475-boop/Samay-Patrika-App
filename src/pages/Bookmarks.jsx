import { Trash2 } from "lucide-react";
import { useEffect } from "react";
import EmptyState from "../components/EmptyState";
import NewsCard from "../components/NewsCard";
import { APP_NAME } from "../constants";
import { useBookmarks } from "../hooks/useBookmarks";

export default function Bookmarks() {
  const { bookmarks, clearBookmarks } = useBookmarks();

  useEffect(() => {
    document.title = `${APP_NAME} | Saved Stories`;
  }, []);

  return (
    <div className="page-shell">
      <section className="mb-6 flex flex-col gap-4 border-b border-patrika-line pb-6 dark:border-white/10 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Saved locally</p>
          <h1 className="section-title mt-2">Your reading list.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-patrika-muted dark:text-white/70">
            {bookmarks.length > 0
              ? `${bookmarks.length} saved ${bookmarks.length === 1 ? "story" : "stories"} on this device so you can return quickly.`
              : "Bookmarks stay on this device so you can return to favorite stories quickly."}
          </p>
        </div>
        {bookmarks.length > 0 ? (
          <button
            type="button"
            onClick={clearBookmarks}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-patrika-line bg-white px-4 py-2.5 text-sm font-bold text-patrika-navy shadow-sm transition hover:border-red-400 hover:text-red-600 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:border-red-400 dark:hover:text-red-300"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Clear all
          </button>
        ) : null}
      </section>

      {bookmarks.length === 0 ? (
        <EmptyState title="No saved stories yet" message="Tap the bookmark icon on any story to save it here for later reading." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {bookmarks.map((article) => (
            <NewsCard key={article.id} article={article} />
          ))}
        </div>
      )}
    </div>
  );
}
