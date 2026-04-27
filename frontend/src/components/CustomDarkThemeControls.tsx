import { Palette } from "lucide-react";
import { useTheme } from "../context/ThemeContext";

const SWATCH_OPTIONS = {
  background: ["#020617", "#0f172a", "#111827", "#1e1b4b", "#3f0f2f", "#0b132b"],
  text: ["#ffffff", "#f8fafc", "#e2e8f0", "#cbd5e1", "#f5f3ff", "#fde7ff"],
  accent: ["#6366f1", "#3b82f6", "#06b6d4", "#10b981", "#a855f7", "#f43f5e"],
} as const;

/**
 * Dark-mode-only palette: background, text, and accent (buttons / primary actions).
 */
export default function CustomDarkThemeControls() {
  const {
    theme,
    customDarkThemeEnabled,
    customDarkColors,
    setCustomDarkThemeEnabled,
    setCustomDarkColors,
    resetCustomDarkTheme,
  } = useTheme();
  const isDark = theme === "dark";

  return (
    <div className="mt-6 rounded-xl border border-navy-100 bg-white p-5 shadow-sm dark:border-navy-700 dark:bg-navy-800">
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <Palette size={20} className="mt-0.5 shrink-0 text-navy-500 dark:text-navy-400" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-navy-900 dark:text-white">Custom dark theme</p>
          <p className="mt-1 text-xs text-navy-600 dark:text-navy-400">
            Choose a global background, text, and accent color. They apply across the app whenever dark mode is on.
            {!isDark ? " Turn on dark mode above to enable." : null}
          </p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-navy-800 dark:text-navy-200">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-navy-300 text-navy-600 focus:ring-navy-500 dark:border-navy-600 dark:bg-navy-900"
            checked={customDarkThemeEnabled}
            disabled={!isDark}
            onChange={(e) => setCustomDarkThemeEnabled(e.target.checked)}
          />
          Use custom colors
        </label>
      </div>

      <div
        className={`grid gap-4 sm:grid-cols-3 ${!isDark || !customDarkThemeEnabled ? "pointer-events-none opacity-50" : ""}`}
      >
        {(
          [
            { key: "background" as const, label: "Page background" },
            { key: "text" as const, label: "Text" },
            { key: "accent" as const, label: "Buttons & accents" },
          ] as const
        ).map(({ key, label }) => (
          <div key={key}>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-navy-700 dark:text-navy-300">
              {label}
            </label>
              <div className="flex flex-wrap items-center gap-2">
                {SWATCH_OPTIONS[key].map((color) => {
                  const selected = customDarkColors[key].toLowerCase() === color.toLowerCase();
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() =>
                        setCustomDarkColors({
                          ...customDarkColors,
                          [key]: color,
                        })
                      }
                      className={`h-8 w-8 rounded-full border-2 transition-all ${
                        selected
                          ? "border-white ring-2 ring-navy-500 dark:ring-navy-300"
                          : "border-white/40 hover:scale-105 hover:border-white/70"
                      }`}
                      style={{ backgroundColor: color }}
                      aria-label={`${label} ${color}`}
                      aria-pressed={selected}
                      title={color}
                    />
                  );
                })}
              </div>
              <p className="mt-2 font-mono text-[11px] text-navy-600 dark:text-navy-400">
                Selected: {customDarkColors[key]}
              </p>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!isDark || !customDarkThemeEnabled}
          onClick={() => resetCustomDarkTheme()}
          className="rounded-lg border border-navy-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-800 hover:bg-navy-50 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-200 dark:hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Reset to defaults
        </button>
      </div>
    </div>
  );
}
