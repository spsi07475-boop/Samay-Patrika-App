import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import AppHeader from "./components/AppHeader";
import BottomNav from "./components/BottomNav";
import OfflineBanner from "./components/OfflineBanner";
import { useOnlineStatus } from "./hooks/useOnlineStatus";
import { useTheme } from "./hooks/useTheme";
import { usePushNotifications } from "./hooks/usePushNotifications";
import About from "./pages/About";
import ArticleDetail from "./pages/ArticleDetail";
import Bookmarks from "./pages/Bookmarks";
import Categories from "./pages/Categories";
import Feed from "./pages/Feed";
import Home from "./pages/Home";
import Search from "./pages/Search";
import Settings from "./pages/Settings";
import NotificationToast from "./components/NotificationToast";

const isAdminMode = import.meta.env.VITE_APP_MODE === "admin";
const AdminPortal = isAdminMode ? lazy(() => import("./pages/AdminPortal")) : null;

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
        )}
      </main>
      {showAppShell && <BottomNav />}
    </div>
  );
}
