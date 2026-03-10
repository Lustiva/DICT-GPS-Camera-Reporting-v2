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
import type { Theme } from "../types";

interface ThemeContextValue {
  theme: Theme;
  isThemeLoading: boolean;
  toggleTheme: () => Promise<void>;
  autoCapture: boolean;
  toggleAutoCapture: () => void;
}

const THEME_KEY = "dict_theme";
const AUTO_CAPTURE_KEY = "dict_auto_capture";

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { user, refreshProfile } = useAuth();
  
  // Initialize theme from localStorage first (for immediate persistence check)
  const [theme, setTheme] = useState<Theme>(() => {
    const stored = localStorage.getItem(THEME_KEY);
    return stored === "dark" ? "dark" : "light";
  });
  
  const [isThemeLoading, setIsThemeLoading] = useState(false);

  const [autoCapture, setAutoCapture] = useState<boolean>(() => {
    const stored = localStorage.getItem(AUTO_CAPTURE_KEY);
    return stored === "true";
  });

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

  const toggleAutoCapture = useCallback(() => {
    setAutoCapture((prev) => {
      const next = !prev;
      localStorage.setItem(AUTO_CAPTURE_KEY, String(next));
      return next;
    });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, isThemeLoading, toggleTheme, autoCapture, toggleAutoCapture }),
    [theme, isThemeLoading, toggleTheme, autoCapture, toggleAutoCapture]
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
