import { BellOff, Bookmark, Download, Moon, Newspaper, RefreshCw, ShieldCheck, Sun, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { APP_NAME, getReaderLanguage, setReaderLanguage } from "../constants";
import { useEffect, useState } from "react";
import { APP_VERSION, checkForAppUpdate } from "../services/appUpdate";
import AppUpdateDialog from "../components/AppUpdateDialog";

export default function Settings({ theme, onToggleTheme }) {
  const [language, setLanguage] = useState(getReaderLanguage());
  const [update, setUpdate] = useState(null);
  const [updateState, setUpdateState] = useState("idle");
  const [showUpdateDialog, setShowUpdateDialog] = useState(false);
  const checkUpdate = async () => {
    setUpdateState("checking");
    try {
      const result = await checkForAppUpdate();
      setUpdate(result);
      setUpdateState("done");
      if (result?.available) {
        setShowUpdateDialog(true);
      }
    } catch {
      setUpdateState("error");
    }
  };
  useEffect(() => {
    document.title = `${APP_NAME} | Settings`;
  }, []);

  return (
    <div className="page-shell">
      <section className="mb-6 border-b border-patrika-line pb-6 dark:border-white/10">
        <p className="eyebrow">Reader profile</p>
        <h1 className="section-title mt-2">Settings</h1>
        <div className="mt-5 flex items-center gap-4">
          <span className="grid h-14 w-14 place-items-center rounded-md bg-patrika-navy text-lg font-black text-white dark:bg-white dark:text-patrika-navy">
            <UserRound className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-editorial text-2xl font-bold text-patrika-ink dark:text-white">{APP_NAME} Reader</h2>
            <p className="text-sm font-semibold text-patrika-muted dark:text-white/65">Personalized local preferences</p>
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="editorial-panel p-5">
          <div className="flex gap-4">
            <Download className="mt-1 h-5 w-5 text-patrika-marigold" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold text-patrika-ink dark:text-white">App updates</h2>
              <p className="mt-1 text-sm leading-6 text-patrika-muted dark:text-white/70">
                Installed version {APP_VERSION}. Updates are published free through GitHub Releases.
              </p>
              {updateState === "done" && !update?.available ? <p className="mt-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">You have the latest version.</p> : null}
              {updateState === "error" ? <p className="mt-2 text-sm font-semibold text-red-700 dark:text-red-300">The update check failed. Please try again when online.</p> : null}
              {update?.available ? (
                <button type="button" onClick={() => setShowUpdateDialog(true)} className="mt-3 inline-flex items-center gap-2 rounded-md bg-patrika-navy px-4 py-2.5 text-sm font-bold text-white dark:bg-white dark:text-patrika-navy">
                  <Download className="h-4 w-4" /> Update to version {update.latestVersion}
                </button>
              ) : (
                <button type="button" onClick={checkUpdate} disabled={updateState === "checking"} className="mt-3 inline-flex items-center gap-2 rounded-md border border-patrika-line bg-white px-4 py-2.5 text-sm font-bold text-patrika-navy disabled:opacity-60 dark:border-white/15 dark:bg-white/10 dark:text-white">
                  <RefreshCw className={`h-4 w-4 ${updateState === "checking" ? "animate-spin" : ""}`} /> {updateState === "checking" ? "Checking…" : "Check for updates"}
                </button>
              )}
            </div>
          </div>
        </section>

        <section className="editorial-panel p-5">
          <label className="block text-lg font-bold text-patrika-ink dark:text-white" htmlFor="news-language">News language</label>
          <p className="mt-1 text-sm leading-6 text-patrika-muted dark:text-white/70">Kannada mode shows Kannada stories in Kannada. English mode shows English stories.</p>
          <select id="news-language" value={language} onChange={(event) => { const value = setReaderLanguage(event.target.value); setLanguage(value); }} className="mt-3 w-full rounded-lg border border-patrika-line bg-white p-3 font-semibold text-patrika-ink dark:border-white/15 dark:bg-patrika-dark dark:text-white">
            <option value="en">English news</option>
            <option value="kn">ಕನ್ನಡ ಸುದ್ದಿ (Kannada)</option>
          </select>
          <p className="mt-2 text-xs text-patrika-muted">Your feed updates right away when you switch languages.</p>
        </section>

        <section className="editorial-panel p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex gap-4">
              <Bookmark className="mt-1 h-5 w-5 text-patrika-marigold" aria-hidden="true" />
              <div>
                <h2 className="text-lg font-bold text-patrika-ink dark:text-white">Saved stories</h2>
                <p className="mt-1 text-sm leading-6 text-patrika-muted dark:text-white/70">
                  View and manage articles you saved on this device for offline reading.
                </p>
              </div>
            </div>
            <Link
              to="/bookmarks"
              className="shrink-0 rounded-md border border-patrika-line bg-white px-3 py-2 text-sm font-bold text-patrika-navy transition hover:border-patrika-marigold hover:text-patrika-marigold dark:border-white/15 dark:bg-white/10 dark:text-white"
            >
              Open
            </Link>
          </div>
        </section>
        <section className="editorial-panel p-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-patrika-ink dark:text-white">Dark blue mode</h2>
              <p className="mt-1 text-sm leading-6 text-patrika-muted dark:text-white/70">
                Switch the app to a deep navy reading theme.
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-pressed={theme === "dark"}
              className={`relative inline-flex h-8 w-16 items-center rounded-full border px-1 transition ${
                theme === "dark"
                  ? "border-patrika-navy bg-patrika-navy dark:border-white dark:bg-white"
                  : "border-patrika-line bg-patrika-muted-surface dark:border-white/20 dark:bg-white/10"
              }`}
            >
              <span
                className={`grid h-6 w-6 place-items-center rounded-full bg-white text-patrika-navy shadow-sm transition dark:bg-patrika-navy dark:text-white ${
                  theme === "dark" ? "translate-x-8" : "translate-x-0"
                }`}
              >
                {theme === "dark" ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
              </span>
              <span className="sr-only">{theme === "dark" ? "Turn off dark mode" : "Turn on dark mode"}</span>
            </button>
          </div>
        </section>

        <section className="editorial-panel p-5">
          <div className="flex gap-4">
            <Newspaper className="mt-1 h-5 w-5 text-patrika-marigold" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-patrika-ink dark:text-white">Reading experience</h2>
              <p className="mt-1 text-sm leading-6 text-patrika-muted dark:text-white/70">
                Browse concise stories, save favorites, and switch between light and dark reading modes.
              </p>
            </div>
          </div>
        </section>

        <section className="editorial-panel p-5">
          <div className="flex gap-4">
            <ShieldCheck className="mt-1 h-5 w-5 text-patrika-marigold" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-patrika-ink dark:text-white">Privacy</h2>
              <p className="mt-1 text-sm leading-6 text-patrika-muted dark:text-white/70">
                Samaya Patrika stores bookmarks and theme preference in your browser only.
              </p>
            </div>
          </div>
        </section>

        <section className="editorial-panel p-5">
          <div className="flex gap-4">
            <BellOff className="mt-1 h-5 w-5 text-patrika-marigold" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-bold text-patrika-ink dark:text-white">No accounts required</h2>
              <p className="mt-1 text-sm leading-6 text-patrika-muted dark:text-white/70">
                There is no login or signup required for reading and saving stories on this device.
              </p>
            </div>
          </div>
        </section>
      </div>

      <Link
        to="/about"
        className="mt-5 inline-flex rounded-md border border-patrika-line bg-white px-4 py-3 text-sm font-bold text-patrika-navy transition hover:border-patrika-marigold hover:text-patrika-marigold dark:border-white/15 dark:bg-white/10 dark:text-white"
      >
        About Samaya Patrika
      </Link>
      {showUpdateDialog && (
        <AppUpdateDialog
          update={update}
          onDismiss={() => setShowUpdateDialog(false)}
        />
      )}
    </div>
  );
}
