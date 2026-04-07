import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { api } from "../lib/api";
import { useAuth } from "./AuthContext";
import { isSystemAdmin } from "../lib/adminPermissions";
import type { Theme } from "../types";

interface ThemeContextValue {
  theme: Theme;
  isThemeLoading: boolean;
  toggleTheme: () => Promise<void>;
  autoSendReport: boolean;
  isAutoSendReportLoading: boolean;
  toggleAutoSendReport: () => Promise<void>;
}

const THEME_KEY = "dict_theme";

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { user, refreshProfile } = useAuth();
  
  // Initialize theme from localStorage first (for immediate persistence check)
  const [theme, setTheme] = useState<Theme>(() => {
    const stored = localStorage.getItem(THEME_KEY);
    return stored === "dark" ? "dark" : "light";
  });
  
  const [isThemeLoading, setIsThemeLoading] = useState(false);

  const [autoSendReport, setAutoSendReport] = useState<boolean>(false);
  const [isAutoSendReportLoading, setIsAutoSendReportLoading] = useState(false);

  // Check if user is admin (only admins can use dark mode)
  const isAdmin = user?.role === "ADMIN";

  // Initialize theme from user profile when user data becomes available
  // This syncs localStorage with database preference after login
  useEffect(() => {
    if (user?.theme && isAdmin) {
      // Database preference takes priority for admins
      setTheme(user.theme);
      localStorage.setItem(THEME_KEY, user.theme);
    }
  }, [user?.theme, isAdmin]);

  useEffect(() => {
    if (!user) {
      setAutoSendReport(false);
      return;
    }

    let cancelled = false;

    const syncAutoSendReport = async () => {
      try {
        const res = await api.get<{ autoSendReport: boolean }>("/auth/app-settings");
        if (!cancelled) {
          setAutoSendReport(Boolean(res.data.autoSendReport));
        }
      } catch {
        // keep current state if sync fails
      }
    };

    void syncAutoSendReport();
    const interval = window.setInterval(syncAutoSendReport, 10000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [user]);

  // Apply theme to document and persist to localStorage
  // Only apply when user is logged in (not on login page)
  useEffect(() => {
    const root = document.documentElement;
    
    // Only apply theme when user is logged in
    if (user) {
      if (theme === "dark") {
        root.classList.add("dark");
      } else {
        root.classList.remove("dark");
      }
    } else {
      // Always remove dark class when not logged in (login page)
      root.classList.remove("dark");
    }
    
    // Always persist to localStorage
    localStorage.setItem(THEME_KEY, theme);
  }, [theme, user]);

  const toggleTheme = useCallback(async () => {
    const newTheme = theme === "dark" ? "light" : "dark";

    // Optimistically update UI immediately
    setTheme(newTheme);

    // If admin, also save to database
    if (isAdmin) {
      setIsThemeLoading(true);
      try {
        await api.patch("/auth/me/theme", { theme: newTheme });
        await refreshProfile();
      } catch (error) {
        // Revert on failure
        setTheme(theme);
        console.error("Failed to save theme preference:", error);
      } finally {
        setIsThemeLoading(false);
      }
    }
  }, [theme, refreshProfile, isAdmin]);

  const toggleAutoSendReport = useCallback(async () => {
    if (user?.role !== "ADMIN" || !isSystemAdmin(user)) return;

    const next = !autoSendReport;
    setIsAutoSendReportLoading(true);
    setAutoSendReport(next);

    try {
      const res = await api.patch<{ autoSendReport: boolean }>(
        "/admin/app-settings/auto-send-report",
        { enabled: next },
      );
      setAutoSendReport(Boolean(res.data.autoSendReport));
    } catch (error) {
      setAutoSendReport(!next);
      console.error("Failed to save auto send report preference:", error);
      throw error;
    } finally {
      setIsAutoSendReportLoading(false);
    }
  }, [autoSendReport, user]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isThemeLoading,
      toggleTheme,
      autoSendReport,
      isAutoSendReportLoading,
      toggleAutoSendReport,
    }),
    [theme, isThemeLoading, toggleTheme, autoSendReport, isAutoSendReportLoading, toggleAutoSendReport]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return context;
}
