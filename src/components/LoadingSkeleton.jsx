export default function LoadingSkeleton({ count = 4 }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, index) => (
        <article
          key={index}
          className="overflow-hidden rounded-2xl border border-patrika-line bg-white p-4 dark:border-white/10 dark:bg-patrika-dark-surface"
        >
          <div className="skeleton-shimmer h-48 rounded-xl" />
          <div className="mt-5 space-y-3">
            <div className="skeleton-shimmer h-3.5 w-24 rounded-full" />
            <div className="skeleton-shimmer h-6 w-11/12 rounded" />
            <div className="skeleton-shimmer h-6 w-3/4 rounded" />
            <div className="skeleton-shimmer h-4 w-full rounded" />
            <div className="skeleton-shimmer h-4 w-5/6 rounded" />
          </div>
        </article>
      ))}
    </div>
  );
}
