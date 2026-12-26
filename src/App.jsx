import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import AppHeader from "./components/AppHeader";
import AppUpdateDialog from "./components/AppUpdateDialog";
import BottomNav from "./components/BottomNav";
import OfflineBanner from "./components/OfflineBanner";
import { useOnlineStatus } from "./hooks/useOnlineStatus";
import { useTheme } from "./hooks/useTheme";
import { usePushNotifications } from "./hooks/usePushNotifications";
import { checkForAppUpdate, isNativeAndroidUpdaterAvailable } from "./services/appUpdate";
import { warmBackend } from "./services/newsApi";
import Feed from "./pages/Feed";
import Home from "./pages/Home";
import NotificationToast from "./components/NotificationToast";

const isAdminMode = import.meta.env.VITE_APP_MODE === "admin";
const AdminPortal = isAdminMode ? lazy(() => import("./pages/AdminPortal")) : null;
const About = lazy(() => import("./pages/About"));
const ArticleDetail = lazy(() => import("./pages/ArticleDetail"));
const Bookmarks = lazy(() => import("./pages/Bookmarks"));
const Categories = lazy(() => import("./pages/Categories"));
const Search = lazy(() => import("./pages/Search"));
const Settings = lazy(() => import("./pages/Settings"));

export default function App() {
  const isOnline = useOnlineStatus();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const { notification, dismissNotification, openNotification } = usePushNotifications();
  const [availableUpdate, setAvailableUpdate] = useState(null);

  useEffect(() => {
    if (!isOnline) return;
    warmBackend();
    const onVisible = () => {
      if (document.visibilityState === "visible") warmBackend();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [isOnline]);

  useEffect(() => {
    if (!isOnline || !isNativeAndroidUpdaterAvailable()) return;
    let cancelled = false;
    // Defer update check slightly so initial news fetch gets full bandwidth/priority.
    const timer = window.setTimeout(() => {
      checkForAppUpdate()
        .then((info) => {
          if (!cancelled && info?.available) {
            setAvailableUpdate(info);
          }
        })
        .catch(() => {
          // Silently ignore background update check failures.
        });
    }, 2500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOnline]);

  const isAdminPath = location.pathname.startsWith("/admin");
  const showAppShell = !isAdminMode && !isAdminPath;

  return (
    <div className="min-h-dvh bg-patrika-paper text-patrika-ink dark:bg-patrika-dark dark:text-ink-50">
      {showAppShell && <AppHeader theme={theme} onToggleTheme={toggleTheme} />}
      {!isOnline ? <OfflineBanner /> : null}
      <NotificationToast
        notification={notification}
        onDismiss={dismissNotification}
        onOpen={openNotification}
      />
      <AppUpdateDialog
        update={availableUpdate}
        onDismiss={() => setAvailableUpdate(null)}
      />
      <main className={showAppShell ? "pb-20 lg:pb-4" : ""}>
        {isAdminMode ? (
          <Routes>
            <Route
              path="/admin"
              element={
                <Suspense fallback={<div className="p-8 text-center">Loading admin tools...</div>}>
                  <AdminPortal />
                </Suspense>
              }
            />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        ) : (
          <Suspense fallback={<div className="min-h-[50dvh]" />}>
            <Routes>
              <Route path="/" element={<Navigate to="/feed" replace />} />
              <Route path="/home" element={<Home />} />
              <Route path="/feed" element={<Feed />} />
              <Route path="/admin" element={<Navigate to="/feed" replace />} />
              <Route path="/categories" element={<Categories />} />
              <Route path="/search" element={<Search />} />
              <Route path="/bookmarks" element={<Bookmarks />} />
              <Route path="/settings" element={<Settings theme={theme} onToggleTheme={toggleTheme} />} />
              <Route path="/article/:id" element={<ArticleDetail />} />
              <Route path="/about" element={<About />} />
              <Route path="*" element={<Navigate to="/feed" replace />} />
            </Routes>
          </Suspense>
        )}
      </main>
      {showAppShell && <BottomNav />}
    </div>
  );
}
