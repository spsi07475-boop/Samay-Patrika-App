import React from "react";

export default function SkeletonLoader({ compact = false }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading stories">
      {!compact && (
        <div className="overflow-hidden rounded-2xl border border-patrika-line bg-white p-4 dark:border-white/10 dark:bg-patrika-dark-surface">
          <div className="skeleton-shimmer h-56 w-full rounded-xl sm:h-64" />
          <div className="mt-5 space-y-3">
            <div className="flex items-center gap-2">
              <div className="skeleton-shimmer h-5 w-20 rounded-full" />
              <div className="skeleton-shimmer h-4 w-16 rounded-full" />
            </div>
            <div className="skeleton-shimmer h-7 w-11/12 rounded-md" />
            <div className="skeleton-shimmer h-7 w-3/4 rounded-md" />
            <div className="skeleton-shimmer h-4 w-full rounded" />
            <div className="skeleton-shimmer h-4 w-2/3 rounded" />
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {(compact ? [1, 2] : [1, 2, 3, 4]).map((i) => (
          <div
            key={i}
            className="space-y-4 overflow-hidden rounded-2xl border border-patrika-line bg-white p-4 dark:border-white/10 dark:bg-patrika-dark-surface"
          >
            <div className="skeleton-shimmer h-40 w-full rounded-xl" />
            <div className="space-y-2.5">
              <div className="skeleton-shimmer h-4 w-24 rounded-full" />
              <div className="skeleton-shimmer h-5 w-11/12 rounded" />
              <div className="skeleton-shimmer h-5 w-3/4 rounded" />
              <div className="skeleton-shimmer h-3.5 w-2/3 rounded" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
