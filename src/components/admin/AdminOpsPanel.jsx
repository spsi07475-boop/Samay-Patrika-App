import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Clock,
  Database,
  HardDrive,
  Power,
  RefreshCw,
  X,
} from "lucide-react";
import {
  disableSource,
  enableSource,
  getAdminDashboard,
  getBackupDetail,
  getBackups,
  getDatabaseHealth,
  getPipelineRuns,
  getSchedulerLogs,
  getSchedulerStatus,
} from "../../services/newsApi";
import { normalizeExternalUrl } from "../../utils/sanitizeArticleText";

export default function AdminOpsPanel({ onNotify }) {
  const [section, setSection] = useState("sources"); // sources, scheduler, runs, backups
  const [sourceHealth, setSourceHealth] = useState(null);
  const [schedulerStatus, setSchedulerStatus] = useState(null);
  const [schedulerLogs, setSchedulerLogs] = useState([]);
  const [runs, setRuns] = useState([]);
  const [dbHealth, setDbHealth] = useState(null);
  const [backups, setBackups] = useState([]);
  const [backupPreview, setBackupPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState("");
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [dash, sched, logs, runList, dbh] = await Promise.allSettled([
        getAdminDashboard(),
        getSchedulerStatus(),
        getSchedulerLogs(30),
        getPipelineRuns(20),
        getDatabaseHealth(),
      ]);
      if (dash.status === "fulfilled") setSourceHealth(dash.value?.source_health || null);
      if (sched.status === "fulfilled") setSchedulerStatus(sched.value || null);
      if (logs.status === "fulfilled") setSchedulerLogs(logs.value?.logs || []);
      if (runList.status === "fulfilled") setRuns(Array.isArray(runList.value) ? runList.value : []);
      if (dbh.status === "fulfilled") setDbHealth(dbh.value || null);
    } catch (err) {
      setError(err.message || "Failed to load operations data.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBackups = useCallback(async () => {
    setError("");
    try {
      const data = await getBackups();
      setBackups(data?.backups || []);
    } catch (err) {
      setError(err.message || "GitHub backups are unavailable.");
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (section === "backups" && backups.length === 0) {
      loadBackups();
    }
  }, [section, backups.length, loadBackups]);

  async function handleToggleSource(src) {
    setTogglingId(src.id);
    setError("");
    try {
      if (src.is_active) {
        const res = await disableSource(src.id);
        onNotify?.({ success: res.message || `Disabled ${src.name}` });
      } else {
        const res = await enableSource(src.id);
        onNotify?.({ success: res.message || `Enabled ${src.name}` });
      }
      await loadAll();
    } catch (err) {
      setError(err.message || "Failed to toggle source.");
    } finally {
      setTogglingId("");
    }
  }

  async function inspectBackup(filename) {
    setError("");
    try {
      const data = await getBackupDetail(filename);
      setBackupPreview({ filename, data });
    } catch (err) {
      setError(err.message || "Failed to load backup file.");
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="section-title">Ops & Sources</h1>
          <p className="mt-1 text-sm text-patrika-muted">
            Control RSS feeds, inspect scheduler runs, database health, and GitHub backups.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            loadAll();
            if (section === "backups") loadBackups();
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-patrika-line bg-white px-4 py-2 text-sm font-bold dark:border-ink-700 dark:bg-ink-900"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Database & Scheduler summary strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-patrika-line bg-white p-4 shadow-sm dark:border-ink-800 dark:bg-ink-900">
          <div className="flex items-center gap-2 text-xs font-bold uppercase text-ink-500">
            <Database className="h-4 w-4 text-patrika-blue" /> Database Health
          </div>
          <p className="mt-2 text-lg font-black text-patrika-ink dark:text-ink-50">
            {dbHealth ? `${dbHealth.published_count ?? dbHealth.total_articles ?? "OK"}` : "—"}
          </p>
          <p className="text-[11px] text-ink-500">
            {dbHealth?.live_cutoff ? `Cutoff: ${new Date(dbHealth.live_cutoff).toLocaleDateString()}` : "Live Firestore status"}
          </p>
        </div>
        <div className="rounded-xl border border-patrika-line bg-white p-4 shadow-sm dark:border-ink-800 dark:bg-ink-900">
          <div className="flex items-center gap-2 text-xs font-bold uppercase text-ink-500">
            <Clock className="h-4 w-4 text-emerald-600" /> Scheduler
          </div>
          <p className="mt-2 text-lg font-black text-patrika-ink dark:text-ink-50">
            {schedulerStatus ? (schedulerStatus.running ? "Running" : "Stopped") : "—"}
          </p>
          <p className="text-[11px] text-ink-500">
            {schedulerStatus?.jobs?.length
              ? `${schedulerStatus.jobs.length} scheduled job(s)`
              : "Auto-collection status"}
          </p>
        </div>
        <div className="rounded-xl border border-patrika-line bg-white p-4 shadow-sm dark:border-ink-800 dark:bg-ink-900">
          <div className="flex items-center gap-2 text-xs font-bold uppercase text-ink-500">
            <Activity className="h-4 w-4 text-amber-600" /> Sources Active
          </div>
          <p className="mt-2 text-lg font-black text-patrika-ink dark:text-ink-50">
            {sourceHealth ? `${sourceHealth.active} / ${sourceHealth.total}` : "—"}
          </p>
          <p className="text-[11px] text-ink-500">
            {sourceHealth
              ? `${sourceHealth.degraded} degraded • ${sourceHealth.disabled} disabled`
              : "RSS feed health"}
          </p>
        </div>
      </div>

      {error && (
        <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-800">
          {error}
        </p>
      )}

      {/* Sub-navigation */}
      <div className="flex gap-2 overflow-x-auto border-b border-patrika-line pb-2 dark:border-ink-800">
        {[
          { id: "sources", label: "RSS Sources" },
          { id: "scheduler", label: "Scheduler Logs" },
          { id: "runs", label: "Pipeline Runs" },
          { id: "backups", label: "GitHub Backups" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSection(item.id)}
            className={`shrink-0 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              section === item.id
                ? "bg-patrika-navy text-white"
                : "bg-slate-100 text-ink-700 dark:bg-ink-800 dark:text-ink-200"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <RefreshCw className="h-7 w-7 animate-spin text-patrika-blue" />
        </div>
      ) : section === "sources" ? (
        <div className="space-y-3">
          {(sourceHealth?.sources || []).map((src) => (
            <div
              key={src.id}
              className="flex flex-col gap-3 rounded-xl border border-patrika-line bg-white p-4 shadow-sm dark:border-ink-800 dark:bg-ink-900 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-sm text-patrika-ink dark:text-ink-50">{src.name}</span>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                      src.health_status === "active"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
                        : src.health_status === "degraded"
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
                        : "bg-red-100 text-red-800 dark:bg-red-950/30 dark:text-red-300"
                    }`}
                  >
                    {src.health_status}
                  </span>
                </div>
                <p className="text-xs text-ink-500 mt-0.5">
                  {src.domain} • Consecutive failures: {src.consecutive_failures}
                </p>
                {src.last_failure_reason && (
                  <p className="text-xs text-red-600 mt-1 line-clamp-2">
                    Last failure: {src.last_failure_reason}
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={togglingId === src.id}
                onClick={() => handleToggleSource(src)}
                className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition disabled:opacity-60 ${
                  src.is_active
                    ? "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-900/40 dark:bg-red-950/20 dark:text-red-300"
                    : "bg-emerald-600 text-white hover:bg-emerald-700"
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                {togglingId === src.id ? "Updating..." : src.is_active ? "Disable" : "Enable"}
              </button>
            </div>
          ))}
        </div>
      ) : section === "scheduler" ? (
        <div className="space-y-3">
          {schedulerLogs.length === 0 ? (
            <p className="rounded-xl border border-dashed border-patrika-line p-8 text-center text-sm text-ink-500">
              No scheduler logs available.
            </p>
          ) : (
            schedulerLogs.map((log) => (
              <div
                key={log.id}
                className="rounded-xl border border-patrika-line bg-white p-4 dark:border-ink-800 dark:bg-ink-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-patrika-ink dark:text-ink-100">{log.job_id}</span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase dark:bg-ink-800">
                      {log.status}
                    </span>
                  </div>
                  <span className="text-[11px] text-ink-500">
                    {log.created_at ? new Date(log.created_at).toLocaleString() : ""}
                  </span>
                </div>
                {log.message && <p className="mt-1 text-xs text-ink-600 dark:text-ink-300">{log.message}</p>}
              </div>
            ))
          )}
        </div>
      ) : section === "runs" ? (
        <div className="overflow-x-auto rounded-xl border border-patrika-line bg-white dark:border-ink-800 dark:bg-ink-900">
          <table className="min-w-full text-left text-xs">
            <thead className="border-b border-patrika-line bg-patrika-paper dark:border-ink-800 dark:bg-ink-950">
              <tr>
                <th className="p-3 font-bold uppercase text-ink-500">Started</th>
                <th className="p-3 font-bold uppercase text-ink-500">Status</th>
                <th className="p-3 font-bold uppercase text-ink-500">Duration</th>
                <th className="p-3 font-bold uppercase text-ink-500">Error / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-patrika-line dark:divide-ink-800">
              {runs.map((r) => (
                <tr key={r.id}>
                  <td className="p-3">{r.started_at ? new Date(r.started_at).toLocaleString() : "—"}</td>
                  <td className="p-3 font-bold uppercase">{r.status}</td>
                  <td className="p-3">{r.execution_time_ms ? `${(r.execution_time_ms / 1000).toFixed(1)}s` : "—"}</td>
                  <td className="p-3 text-ink-500">{r.error_message || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-3">
          {backups.length === 0 ? (
            <p className="rounded-xl border border-dashed border-patrika-line p-8 text-center text-sm text-ink-500">
              No GitHub backups found (or GitHub backup credentials not configured).
            </p>
          ) : (
            backups.map((b) => (
              <div
                key={b.name}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-patrika-line bg-white p-4 dark:border-ink-800 dark:bg-ink-900"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <HardDrive className="h-4 w-4 text-patrika-blue shrink-0" />
                  <div className="min-w-0">
                    <p className="truncate font-bold text-sm text-patrika-ink dark:text-ink-50">{b.name}</p>
                    <p className="text-[11px] text-ink-500">{Math.round((b.size || 0) / 1024)} KB</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => inspectBackup(b.name)}
                    className="rounded-lg border px-3 py-1.5 text-xs font-bold"
                  >
                    Inspect
                  </button>
                  {normalizeExternalUrl(b.html_url) && (
                    <a
                      href={normalizeExternalUrl(b.html_url)}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg bg-patrika-navy px-3 py-1.5 text-xs font-bold text-white"
                    >
                      GitHub
                    </a>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {backupPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="max-h-[85vh] w-full max-w-3xl overflow-hidden rounded-2xl bg-white dark:bg-ink-900 shadow-2xl border border-patrika-line dark:border-ink-800 flex flex-col">
            <div className="flex items-center justify-between border-b p-4 dark:border-ink-800">
              <h3 className="font-bold text-sm truncate">{backupPreview.filename}</h3>
              <button
                type="button"
                onClick={() => setBackupPreview(null)}
                className="rounded-full p-1 hover:bg-slate-100 dark:hover:bg-ink-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-auto p-4 text-xs">
              <p className="mb-2 font-semibold text-ink-600 dark:text-ink-300">
                Collections:{" "}
                {backupPreview.data && typeof backupPreview.data === "object"
                  ? Object.entries(backupPreview.data)
                      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.length : typeof v}`)
                      .join(" • ")
                  : "JSON object"}
              </p>
              <pre className="rounded bg-slate-50 p-3 dark:bg-ink-950 overflow-x-auto">
                {JSON.stringify(backupPreview.data, null, 2).slice(0, 12000)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
