import { useCallback } from "react";
import { Moon, Send, Sun } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";
import { useAuth } from "../../context/AuthContext";
import { isSystemAdmin } from "../../lib/adminPermissions";
import { addActivityLog } from "../../lib/adminActivityLog";

export default function AdminSettingsPage() {
  const {
    theme,
    toggleTheme,
    autoSendReport,
    isAutoSendReportLoading,
    toggleAutoSendReport,
  } = useTheme();
  const { user } = useAuth();
  const canChangeGlobalSettings = isSystemAdmin(user);
  const isDark = theme === "dark";

  const adminLabel = user?.fullName ?? user?.email ?? "Admin";

  const handleToggleTheme = useCallback(async () => {
    await toggleTheme();
  }, [toggleTheme]);

  const addActivityAndToggleAutoSend = useCallback(async () => {
    const next = !autoSendReport;
    const action = next ? "Auto send report enabled" : "Auto send report disabled";
    try {
      await toggleAutoSendReport();
      addActivityLog(action, adminLabel);
    } catch {
      // ignore save errors here; toggleAutoSendReport already reverts UI
    }
  }, [autoSendReport, toggleAutoSendReport, adminLabel]);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white">Settings</h1>

      <div className="w-full rounded-2xl border border-navy-200 bg-white p-6 shadow-soft dark:border-navy-700 dark:bg-navy-900 sm:p-8">
        <h2 className="mb-4 text-lg font-semibold text-navy-950 dark:text-white">Appearance</h2>

        <div className="space-y-4">
          <div className="flex w-full items-center justify-between gap-4 rounded-xl border border-navy-100 p-5 dark:border-navy-700">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {isDark ? (
                <Moon size={20} className="text-navy-400" />
              ) : (
                <Sun size={20} className="text-navy-600" />
              )}
              <div>
                <p className="text-sm font-medium text-navy-900 dark:text-white">Dark Mode</p>
                <p className="text-xs text-navy-600 dark:text-navy-400">
                  {isDark ? "Dark theme is enabled" : "Light theme is enabled"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleTheme}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ${
                isDark ? "bg-navy-500" : "bg-navy-200"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                  isDark ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {canChangeGlobalSettings && (
            <div className="flex w-full items-center justify-between gap-4 rounded-xl border border-navy-100 p-5 dark:border-navy-700">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Send size={20} className={autoSendReport ? "text-navy-600 dark:text-navy-400" : "text-navy-400 dark:text-navy-500"} />
                <div>
                  <p className="text-sm font-medium text-navy-900 dark:text-white">Auto Send Report</p>
                  <p className="text-xs text-navy-600 dark:text-navy-400">
                    {autoSendReport ? "Auto send report is enabled" : "Auto send report is disabled"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void addActivityAndToggleAutoSend()}
                disabled={isAutoSendReportLoading}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ${
                  autoSendReport ? "bg-navy-500" : "bg-navy-200"
                } ${isAutoSendReportLoading ? "opacity-60 cursor-not-allowed" : ""}`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                    autoSendReport ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
