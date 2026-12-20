import { useCallback, useEffect, useState } from "react";
import { ClipboardList, RefreshCw } from "lucide-react";
import { getAuditLogs } from "../../services/newsApi";

const ACTION_FILTERS = [
  "",
  "article.",
  "queue.",
  "source.",
  "admin_user.",
  "admin.",
  "notification.",
  "archive.",
  "pipeline.",
];

export default function AdminAuditLogPanel() {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState("");
  const [actorFilter, setActorFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getAuditLogs(page, 25, {
        action: actionFilter || undefined,
        actor: actorFilter.trim() || undefined,
      });
      setLogs(data.items || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err.message || "Unable to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter, actorFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / 25));

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="section-title flex items-center gap-2">
            <ClipboardList className="h-6 w-6 text-patrika-blue" />
            Admin Audit Log
          </h1>
          <p className="mt-1 text-sm text-patrika-muted">
            Full trail of article publishes, edits, deletions, restores, broadcasts, and account changes.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-2 rounded-lg border border-patrika-line bg-white px-4 py-2 text-sm font-bold dark:border-ink-700 dark:bg-ink-900"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <select
          value={actionFilter}
          onChange={(e) => {
            setPage(1);
            setActionFilter(e.target.value);
          }}
          className="rounded-lg border border-patrika-line bg-white px-3 py-2 text-xs font-bold dark:border-ink-800 dark:bg-ink-900"
        >
          {ACTION_FILTERS.map((a) => (
            <option key={a || "all"} value={a}>
              {a ? `Action: ${a}*` : "All actions"}
            </option>
          ))}
        </select>
        <input
          type="text"
          placeholder="Filter by admin username..."
          value={actorFilter}
          onChange={(e) => {
            setPage(1);
            setActorFilter(e.target.value);
          }}
          className="rounded-lg border border-patrika-line bg-white px-3 py-2 text-xs font-semibold dark:border-ink-800 dark:bg-ink-900"
        />
      </div>

      {error && (
        <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-800">
          {error}
        </p>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <RefreshCw className="h-7 w-7 animate-spin text-patrika-blue" />
        </div>
      ) : logs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-patrika-line p-10 text-center text-sm text-ink-500 dark:border-ink-800">
          No audit entries found for the selected filter.
        </div>
      ) : (
        <div className="space-y-2.5">
          {logs.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border border-patrika-line bg-white p-4 shadow-sm dark:border-ink-800 dark:bg-ink-900"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-patrika-navy px-2 py-0.5 text-[11px] font-bold text-white">
                    {entry.actor}
                  </span>
                  <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
                    {entry.action}
                  </span>
                  {entry.target_type && (
                    <span className="text-xs font-semibold text-ink-500">{entry.target_type}</span>
                  )}
                </div>
                <span className="text-[11px] text-ink-500">
                  {entry.created_at ? new Date(entry.created_at).toLocaleString() : ""}
                </span>
              </div>
              {entry.target_title && (
                <p className="mt-2 text-sm font-bold text-patrika-ink dark:text-ink-100">
                  {entry.target_title}
                </p>
              )}
              {entry.details && Object.keys(entry.details).length > 0 && (
                <details className="mt-2 text-xs text-ink-500">
                  <summary className="cursor-pointer font-semibold text-patrika-blue hover:underline">
                    View details
                  </summary>
                  <pre className="mt-1 overflow-x-auto rounded bg-slate-50 p-2 text-[11px] dark:bg-ink-950">
                    {JSON.stringify(entry.details, null, 2)}
                  </pre>
                </details>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-patrika-line pt-4 dark:border-ink-800">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          className="rounded border px-3 py-1.5 text-xs font-bold disabled:opacity-50"
        >
          Previous
        </button>
        <span className="text-xs font-semibold text-ink-500">
          Page {page} of {totalPages} ({total} entries)
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => setPage((p) => p + 1)}
          className="rounded border px-3 py-1.5 text-xs font-bold disabled:opacity-50"
        >
          Next
        </button>
      </div>
    </div>
  );
}
