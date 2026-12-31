import { Pencil, ShieldCheck, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { createUser, deleteUser, getUsers, updateUser } from "../services/newsApi";

const EMPTY = { username: "", name: "", email: "", password: "", role: "admin", is_active: true };

export default function AdminUsers({ currentAdmin }) {
  const [users, setUsers] = useState([]);
  const [primaryAdmin, setPrimaryAdmin] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState({ error: "", success: "" });

  const load = useCallback(async () => {
    try {
      const data = await getUsers();
      setUsers(Array.isArray(data?.items) ? data.items : []);
      setPrimaryAdmin(data?.primary || null);
    } catch (err) {
      setMessage({ error: err.message || "Unable to load admin accounts.", success: "" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function reset() {
    setEditingId(null);
    setForm(EMPTY);
  }

  function edit(user) {
    setEditingId(user.id);
    setForm({
      username: user.username || "",
      name: user.name || "",
      email: user.email || "",
      password: "",
      role: user.role || "admin",
      is_active: user.is_active !== false,
    });
    setMessage({ error: "", success: "" });
  }

  async function save(event) {
    event.preventDefault();
    setMessage({ error: "", success: "" });
    if (!editingId && form.password.length < 8) {
      return setMessage({ error: "Password must contain at least 8 characters.", success: "" });
    }
    const payload = { ...form };
    if (editingId && !payload.password) delete payload.password;
    try {
      if (editingId) await updateUser(editingId, payload);
      else await createUser(payload);
      setMessage({
        error: "",
        success: editingId
          ? "Admin account updated successfully."
          : "Admin account added. They can now sign in to the Admin app.",
      });
      reset();
      await load();
    } catch (err) {
      setMessage({ error: err.message || "Unable to save admin account.", success: "" });
    }
  }

  async function remove(user) {
    if (!window.confirm(`Delete admin account "${user.username}"?`)) return;
    try {
      await deleteUser(user.id);
      await load();
      setMessage({ error: "", success: "Admin account deleted successfully." });
    } catch (err) {
      setMessage({ error: err.message || "Unable to delete admin account.", success: "" });
    }
  }

  const fields = [
    ["username", "Username", "text"],
    ["name", "Full name", "text"],
    ["email", "Email", "email"],
    ["password", editingId ? "New password (optional)" : "Password", "password"],
  ];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:py-8">
      <div>
        <h1 className="section-title flex items-center gap-2">
          <ShieldCheck className="h-6 w-6 text-emerald-600" />
          Admin Accounts
        </h1>
        <p className="mt-1 text-sm text-patrika-muted">
          Add additional admins who can sign in with their own credentials and appear in the Audit Log.
          Once another active admin exists, they can delete the initial demo/primary admin login.
        </p>
      </div>

      {message.error ? (
        <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-800">{message.error}</p>
      ) : null}
      {message.success ? (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{message.success}</p>
      ) : null}

      <form
        onSubmit={save}
        className="grid gap-4 rounded-xl border border-patrika-line bg-white p-5 shadow-sm dark:border-ink-800 dark:bg-patrika-dark-surface md:grid-cols-2"
      >
        {fields.map(([key, label, type]) => (
          <label key={key} className="text-sm font-bold">
            {label}
            <input
              required={key !== "password" || !editingId}
              type={type}
              minLength={key === "password" && !editingId ? 8 : undefined}
              maxLength={key === "email" ? 254 : 128}
              value={form[key]}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              className="mt-2 w-full rounded-lg border p-3 font-normal dark:bg-patrika-dark"
            />
          </label>
        ))}

        <div className="flex flex-wrap items-center gap-6">
          <label className="flex items-center gap-2 text-sm font-bold">
            <input
              type="checkbox"
              checked={form.is_active}
              disabled={editingId && currentAdmin?.userId === editingId}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            Active (can sign in)
          </label>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-800 dark:bg-blue-950/30 dark:text-blue-200">
            Full Admin Access
          </span>
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={reset} className="rounded-lg border px-4 py-2 text-sm font-bold">
            Clear
          </button>
          <button className="rounded-lg bg-patrika-navy px-4 py-2 text-sm font-bold text-white">
            {editingId ? "Save changes" : "Add admin"}
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-patrika-line bg-white shadow-sm dark:border-ink-800 dark:bg-patrika-dark-surface">
        <table className="min-w-full text-left text-sm">
          <thead>
            <tr className="border-b border-patrika-line dark:border-ink-800">
              <th className="p-4">Username</th>
              <th className="p-4">Name</th>
              <th className="p-4">Email</th>
              <th className="p-4">Status</th>
              <th className="p-4">Actions</th>
            </tr>
          </thead>
          <tbody>
            {[...(primaryAdmin ? [primaryAdmin] : []), ...users].map((user) => {
              const isSelf = Boolean(currentAdmin?.userId && currentAdmin.userId === user.id);
              const isPrimaryRow = Boolean(user.is_primary);
              const activeOtherAdminCount = users.filter(
                (item) => item.is_active !== false && (item.role || "admin") === "admin"
              ).length;
              const disableDelete = isSelf || (isPrimaryRow && activeOtherAdminCount === 0);
              return (
                <tr key={user.id} className="border-b border-patrika-line last:border-0 dark:border-ink-800">
                  <td className="p-4 font-bold">
                    {user.username}
                    {isPrimaryRow && (
                      <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                        Primary
                      </span>
                    )}
                    {isSelf && (
                      <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                        You
                      </span>
                    )}
                  </td>
                  <td className="p-4">{user.name}</td>
                  <td className="p-4">{user.email || "—"}</td>
                  <td className="p-4">
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-bold ${
                        user.is_active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {user.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="p-4">
                    {!isPrimaryRow && (
                      <button
                        onClick={() => edit(user)}
                        aria-label={`Edit ${user.username}`}
                        className="mr-3 text-blue-700"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      onClick={() => remove(user)}
                      disabled={disableDelete}
                      title={
                        isSelf
                          ? "You cannot delete your own account"
                          : isPrimaryRow && activeOtherAdminCount === 0
                            ? "Add another active admin before deleting the primary/demo admin"
                            : "Delete admin"
                      }
                      aria-label={`Delete ${user.username}`}
                      className="text-red-700 disabled:opacity-30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!loading && !primaryAdmin && !users.length ? (
          <p className="p-6 text-center text-sm text-patrika-muted">
            No additional admin accounts have been added yet.
          </p>
        ) : null}
        {loading ? <p className="p-6 text-center text-sm">Loading admin accounts…</p> : null}
      </div>
    </div>
  );
}
