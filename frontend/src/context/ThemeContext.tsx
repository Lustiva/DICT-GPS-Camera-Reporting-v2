import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

type Theme = "light" | "dark";

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  autoCapture: boolean;
  toggleAutoCapture: () => void;
}

const THEME_KEY = "dict_theme";
const AUTO_CAPTURE_KEY = "dict_auto_capture";

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    const stored = localStorage.getItem(THEME_KEY);
    return stored === "dark" ? "dark" : "light";
  });

  const [autoCapture, setAutoCapture] = useState<boolean>(() => {
    const stored = localStorage.getItem(AUTO_CAPTURE_KEY);
    return stored === "true";
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const toggleAutoCapture = useCallback(() => {
    setAutoCapture((prev) => {
      const next = !prev;
      localStorage.setItem(AUTO_CAPTURE_KEY, String(next));
      return next;
    });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, toggleTheme, autoCapture, toggleAutoCapture }),
    [theme, toggleTheme, autoCapture, toggleAutoCapture]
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
