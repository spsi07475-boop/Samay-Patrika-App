import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "samaya-patrika-bookmarks";
const BookmarkContext = createContext(null);

function normalizeId(value) {
  return value === null || value === undefined ? "" : String(value);
}

function matchesBookmark(bookmark, articleOrId) {
  if (!bookmark) return false;
  if (typeof articleOrId === "object" && articleOrId !== null) {
    const targetId = normalizeId(articleOrId.id);
    const targetSlug = normalizeId(articleOrId.slug);
    return (
      (targetId && normalizeId(bookmark.id) === targetId) ||
      (targetSlug && normalizeId(bookmark.slug) === targetSlug)
    );
  }
  const target = normalizeId(articleOrId);
  if (!target) return false;
  return normalizeId(bookmark.id) === target || normalizeId(bookmark.slug) === target;
}

function readBookmarks() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(stored)) return [];
    const seen = new Set();
    return stored.filter((item) => {
      if (!item || typeof item !== "object") return false;
      const id = normalizeId(item.id || item.slug);
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    }).map((item) => ({
      ...item,
      id: normalizeId(item.id || item.slug),
    }));
  } catch {
    return [];
  }
}

export function BookmarkProvider({ children }) {
  const [bookmarks, setBookmarks] = useState(readBookmarks);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bookmarks));
    } catch {
      // Storage can be unavailable in strict privacy modes; bookmarks still work for the session.
    }
  }, [bookmarks]);

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key === STORAGE_KEY) {
        setBookmarks(readBookmarks());
      }
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const isBookmarked = useCallback(
    (idOrArticle) => bookmarks.some((article) => matchesBookmark(article, idOrArticle)),
    [bookmarks]
  );

  const toggleBookmark = useCallback((article) => {
    if (!article || (!article.id && !article.slug)) return;
    const normalized = {
      ...article,
      id: normalizeId(article.id || article.slug),
    };
    setBookmarks((current) => {
      if (current.some((item) => matchesBookmark(item, normalized))) {
        return current.filter((item) => !matchesBookmark(item, normalized));
      }
      return [{ ...normalized, bookmarkedAt: new Date().toISOString() }, ...current];
    });
  }, []);

  const removeBookmark = useCallback((idOrArticle) => {
    setBookmarks((current) => current.filter((item) => !matchesBookmark(item, idOrArticle)));
  }, []);

  const clearBookmarks = useCallback(() => {
    setBookmarks([]);
  }, []);

  const value = useMemo(
    () => ({ bookmarks, isBookmarked, toggleBookmark, removeBookmark, clearBookmarks }),
    [bookmarks, isBookmarked, toggleBookmark, removeBookmark, clearBookmarks]
  );

  return createElement(BookmarkContext.Provider, { value }, children);
}

export function useBookmarks() {
  const context = useContext(BookmarkContext);
  if (!context) {
    throw new Error("useBookmarks must be used within BookmarkProvider.");
  }
  return context;
}
