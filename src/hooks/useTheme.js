import { useEffect } from "react";

const STORAGE_KEY = "samaya-patrika-theme";

export function useTheme() {
  useEffect(() => {
    document.documentElement.classList.add("dark");
    try {
      localStorage.setItem(STORAGE_KEY, "dark");
    } catch {
      // Dark mode still applies for the current session.
    }
  }, []);

  return { theme: "dark", setTheme: () => {}, toggleTheme: () => {} };
}
