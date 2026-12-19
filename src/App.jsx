import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import AppHeader from "./components/AppHeader";
import BottomNav from "./components/BottomNav";
import OfflineBanner from "./components/OfflineBanner";
import { useOnlineStatus } from "./hooks/useOnlineStatus";
import { useTheme } from "./hooks/useTheme";
import { usePushNotifications } from "./hooks/usePushNotifications";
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
