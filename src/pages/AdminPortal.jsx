import {
  Activity,
  Bell,
  ClipboardList,
  KeyRound,
  LogOut,
  Newspaper,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import AdminAuditLogPanel from "../components/admin/AdminAuditLogPanel";
import AdminNotificationsPanel from "../components/admin/AdminNotificationsPanel";
import AdminOpsPanel from "../components/admin/AdminOpsPanel";
import AdminDashboard from "./AdminDashboard";
import AdminSecurity from "./AdminSecurity";
import AdminUsers from "./AdminUsers";
import {
  clearAdminSession,
  getAdminMe,
  getStoredAdminInfo,
  hasAdminSession,
  loginAdmin,
} from "../services/newsApi";

function AdminLogin({ onSuccess }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const session = await loginAdmin(username.trim(), password);
      onSuccess(session);
    } catch (err) {
      setError(err.message || "Unable to sign in.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="page-shell grid min-h-[75dvh] place-items-center">
      <form
        onSubmit={submit}
        className="w-full max-w-md space-y-5 rounded-xl border border-patrika-line bg-white p-7 shadow-lg dark:border-white/10 dark:bg-patrika-dark-surface"
      >
        <div>
          <p className="eyebrow">Samaya Patrika Admin</p>
          <h1 className="section-title mt-2">Secure sign in</h1>
        </div>
        {error ? (
          <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-800">{error}</p>
        ) : null}
        <label className="block min-w-0 text-sm font-bold">
          Admin username or email
          <input
            required
            maxLength={128}
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="mt-2 w-full min-w-0 rounded-lg border p-3 font-normal dark:bg-patrika-dark"
          />
        </label>
        <label className="block min-w-0 text-sm font-bold">
          Password
          <input
            required
            maxLength={128}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-2 w-full min-w-0 rounded-lg border p-3 font-normal dark:bg-patrika-dark"
          />
        </label>
        <button
          disabled={loading}
          className="w-full rounded-lg bg-patrika-navy p-3 font-bold text-white disabled:opacity-60"
        >
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}

export default function AdminPortal() {
  const [authenticated, setAuthenticated] = useState(hasAdminSession());
  const [currentAdmin, setCurrentAdmin] = useState(getStoredAdminInfo());
  const [tab, setTab] = useState("news");
  const [opsToast, setOpsToast] = useState({ error: "", success: "" });

  useEffect(() => {
    if (!authenticated) return;
    getAdminMe()
      .then((me) => {
        if (me) {
          setCurrentAdmin({
            username: me.username || "admin",
            userId: me.user_id || "",
            isPrimary: Boolean(me.is_primary),
            role: me.role || "admin",
          });
        }
      })
      .catch(() => {
        /* keep stored session info */
      });
  }, [authenticated]);

  useEffect(() => {
    if (!authenticated || tab === "news") return undefined;
    const handleBack = (event) => {
      event.preventDefault();
      setTab("news");
    };
    window.addEventListener("samaya:back", handleBack);
    return () => window.removeEventListener("samaya:back", handleBack);
  }, [authenticated, tab]);

  if (!authenticated) {
    return (
      <AdminLogin
        onSuccess={(session) => {
          setCurrentAdmin({
            username: session?.username || "admin",
            userId: session?.user_id || "",
            isPrimary: session?.is_primary !== false,
            role: session?.role || "admin",
          });
          setAuthenticated(true);
        }}
      />
    );
  }

  const tabs = [
    ["news", "News", Newspaper],
    ["notifications", "Notifications", Bell],
    ["ops", "Ops & Sources", Activity],
    ["audit", "Audit Log", ClipboardList],
    ["users", "Admins", Users],
    ["security", "Security", KeyRound],
  ];

  const notify = ({ error = "", success = "" }) => {
    setOpsToast({ error, success });
    if (success) {
      window.setTimeout(() => {
        setOpsToast((prev) => (prev.success === success ? { ...prev, success: "" } : prev));
      }, 4500);
    }
  };

  return (
    <>
      <nav className="sticky top-0 z-30 border-b border-patrika-line bg-white/95 backdrop-blur px-3 py-2.5 dark:border-ink-800 dark:bg-patrika-dark-surface/95">
        <div className="mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto no-scrollbar">
          {tabs.map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition ${
                tab === id
                  ? "bg-patrika-navy text-white"
                  : "border border-patrika-line text-ink-700 hover:border-patrika-blue dark:border-ink-700 dark:text-ink-200"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {label}
            </button>
          ))}
          <div className="ml-auto flex shrink-0 items-center gap-2 pl-2">
            {currentAdmin?.username && (
              <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-ink-700 dark:bg-ink-800 dark:text-ink-200">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                {currentAdmin.username}
                {currentAdmin.isPrimary ? " (Primary)" : ""}
              </span>
            )}
            <button
              onClick={() => {
                clearAdminSession();
                setCurrentAdmin(null);
                setAuthenticated(false);
              }}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-patrika-line px-3 py-2 text-xs sm:text-sm font-bold hover:border-red-400 hover:text-red-600 dark:border-ink-700"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              Log out
            </button>
          </div>
        </div>
      </nav>

      {(opsToast.error || opsToast.success) && tab === "ops" && (
        <div className="mx-auto max-w-6xl px-4 pt-4">
          {opsToast.error && (
            <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-900">
              {opsToast.error}
            </p>
          )}
          {opsToast.success && (
            <p className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
              {opsToast.success}
            </p>
          )}
        </div>
      )}

      {tab === "news" ? (
        <AdminDashboard />
      ) : tab === "notifications" ? (
        <AdminNotificationsPanel />
      ) : tab === "ops" ? (
        <AdminOpsPanel onNotify={notify} />
      ) : tab === "audit" ? (
        <AdminAuditLogPanel />
      ) : tab === "users" ? (
        <AdminUsers currentAdmin={currentAdmin} />
      ) : (
        <AdminSecurity currentAdmin={currentAdmin} />
      )}
    </>
  );
}
