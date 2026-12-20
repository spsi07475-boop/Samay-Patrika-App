import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Bell, CheckCircle2, RefreshCw, Send, Smartphone } from "lucide-react";
import { getNotificationStats, sendNotificationBroadcast } from "../../services/newsApi";

export default function AdminNotificationsPanel() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [title, setTitle] = useState("Samaya Patrika • News Alert");
  const [body, setBody] = useState("");
  const [articleSlug, setArticleSlug] = useState("");
  const [message, setMessage] = useState({ error: "", success: "" });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getNotificationStats();
      setStats(data);
    } catch (err) {
      setMessage({ error: err.message || "Unable to load notification stats.", success: "" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleSend(event) {
    event.preventDefault();
    setMessage({ error: "", success: "" });
    const count = stats?.registered_devices ?? 0;
    const confirmed = window.confirm(
      `Send this push notification to ${count} registered device(s)?\n\nTitle: ${title.trim()}\nMessage: ${body.trim()}`
    );
    if (!confirmed) return;

    setSending(true);
    try {
      const res = await sendNotificationBroadcast({
        title: title.trim(),
        body: body.trim(),
        article_slug: articleSlug.trim() || undefined,
      });
      if (res.warning) {
        setMessage({ error: `Broadcast logged with warning: ${res.warning}`, success: "" });
      } else {
        setMessage({
          error: "",
          success: `Sent to ${res.success_count ?? 0} of ${res.token_count ?? 0} device(s) (${res.failure_count ?? 0} failed).`,
        });
      }
      setBody("");
      setArticleSlug("");
      await load();
    } catch (err) {
      setMessage({ error: err.message || "Failed to send push broadcast.", success: "" });
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="section-title flex items-center gap-2">
            <Bell className="h-6 w-6 text-patrika-marigold" />
            Push Notifications
          </h1>
          <p className="mt-1 text-sm text-patrika-muted">
            Send safe, rate-limited push alerts to reader devices with live preview.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl border border-patrika-line bg-white px-4 py-2 text-sm font-bold dark:border-ink-800 dark:bg-ink-900">
          <Smartphone className="h-4 w-4 text-patrika-blue" />
          {stats ? `${stats.registered_devices} registered device(s)` : "Loading..."}
        </div>
      </div>

      {message.error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-900">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {message.error}
        </div>
      )}
      {message.success && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {message.success}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <form
          onSubmit={handleSend}
          className="space-y-4 rounded-xl border border-patrika-line bg-white p-5 shadow-sm dark:border-ink-800 dark:bg-ink-900"
        >
          <div>
            <label className="text-xs font-bold uppercase text-ink-500">Notification Title</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-patrika-line bg-transparent p-2.5 text-sm font-semibold dark:border-ink-800"
            />
          </div>
          <div>
            <label className="text-xs font-bold uppercase text-ink-500">Message Body</label>
            <textarea
              required
              minLength={2}
              maxLength={300}
              rows={3}
              placeholder="Write a clear, concise news alert..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="mt-1 w-full rounded-lg border border-patrika-line bg-transparent p-2.5 text-sm dark:border-ink-800"
            />
            <p className="mt-1 text-[11px] text-ink-500">{body.length}/300 characters</p>
          </div>
          <div>
            <label className="text-xs font-bold uppercase text-ink-500">
              Linked Article Slug (optional)
            </label>
            <input
              type="text"
              maxLength={300}
              placeholder="e.g. udupi-rain-alert-today"
              value={articleSlug}
              onChange={(e) => setArticleSlug(e.target.value)}
              className="mt-1 w-full rounded-lg border border-patrika-line bg-transparent p-2.5 text-sm dark:border-ink-800"
            />
          </div>
          <div className="flex items-center justify-between pt-2">
            <span className="text-[11px] text-ink-500">
              Cooldown: {stats?.cooldown_seconds ?? 30}s between broadcasts
            </span>
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-2 rounded-lg bg-patrika-navy px-5 py-2.5 text-sm font-bold text-white shadow hover:bg-patrika-blue disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {sending ? "Sending..." : "Send Broadcast"}
            </button>
          </div>
        </form>

        {/* Live Android Notification Preview */}
        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-500">
            Android Alert Preview
          </p>
          <div className="rounded-2xl border border-slate-200 bg-slate-900 p-4 text-white shadow-lg">
            <div className="flex items-center gap-2 text-[11px] text-white/70">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-patrika-marigold text-[9px] font-black text-white">
                S
              </span>
              <span>Samaya Patrika • now</span>
            </div>
            <p className="mt-2 text-sm font-bold leading-snug">
              {title.trim() || "Samaya Patrika • News Alert"}
            </p>
            <p className="mt-1 text-xs text-white/80 leading-relaxed">
              {body.trim() || "Your push notification message preview will appear here."}
            </p>
          </div>
        </div>
      </div>

      {/* History */}
      <div className="rounded-xl border border-patrika-line bg-white shadow-sm dark:border-ink-800 dark:bg-ink-900">
        <div className="flex items-center justify-between border-b border-patrika-line px-5 py-4 dark:border-ink-800">
          <h2 className="font-bold text-patrika-ink dark:text-ink-50">Recent Broadcasts</h2>
          <button
            type="button"
            onClick={load}
            className="text-xs font-bold text-patrika-blue inline-flex items-center gap-1"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
        {(stats?.history || []).length === 0 ? (
          <p className="p-6 text-center text-sm text-ink-500">No broadcasts sent yet.</p>
        ) : (
          <ul className="divide-y divide-patrika-line dark:divide-ink-800">
            {stats.history.map((item) => (
              <li key={item.id} className="p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-patrika-ink dark:text-ink-50">{item.title}</span>
                  <span className="text-[11px] text-ink-500">
                    {item.created_at ? new Date(item.created_at).toLocaleString() : ""}
                  </span>
                </div>
                <p className="mt-1 text-xs text-ink-600 dark:text-ink-300">{item.body}</p>
                <p className="mt-1.5 text-[11px] text-ink-500">
                  By <strong>{item.sent_by}</strong> • {item.success_count ?? 0}/{item.token_count ?? 0} delivered
                  {item.warning ? ` • Warning: ${item.warning}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
