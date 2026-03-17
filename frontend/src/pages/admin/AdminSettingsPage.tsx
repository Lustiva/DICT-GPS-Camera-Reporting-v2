import { useCallback, useEffect, useState } from "react";
import { Moon, Send, Sun, ScrollText, X } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";
import { useAuth } from "../../context/AuthContext";
import {
  addActivityLog,
  loadActivityLog,
  formatActivityTime,
  type ActivityLogEntry,
} from "../../lib/adminActivityLog";

export default function AdminSettingsPage() {
  const { theme, toggleTheme, autoSendReport, toggleAutoSendReport } = useTheme();
  const { user } = useAuth();
  const isDark = theme === "dark";
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);
  const [activityLogModalOpen, setActivityLogModalOpen] = useState(false);

  const adminLabel = user?.fullName ?? user?.email ?? "Admin";

  const refreshActivityLog = useCallback(() => {
    setActivityLog(loadActivityLog());
  }, []);

  useEffect(() => {
    refreshActivityLog();
    const handler = () => refreshActivityLog();
    window.addEventListener("dict-activity-log-updated", handler);
    return () => window.removeEventListener("dict-activity-log-updated", handler);
  }, [refreshActivityLog]);

  useEffect(() => {
    if (activityLogModalOpen) refreshActivityLog();
  }, [activityLogModalOpen, refreshActivityLog]);

  const handleToggleTheme = useCallback(async () => {
    const next = theme === "dark" ? "light" : "dark";
    addActivityLog(`Dark mode ${next === "dark" ? "enabled" : "disabled"}`, adminLabel);
    await toggleTheme();
  }, [theme, toggleTheme, adminLabel]);

  const addActivityAndToggleAutoSend = useCallback(() => {
    const next = !autoSendReport;
    const action = next ? "Auto send report enabled" : "Auto send report disabled";
    addActivityLog(action, adminLabel);
    toggleAutoSendReport();
    refreshActivityLog();
  }, [autoSendReport, toggleAutoSendReport, adminLabel, refreshActivityLog]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white">Settings</h1>

      <div className="rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-900">
        <h2 className="mb-4 text-lg font-semibold text-navy-950 dark:text-white">Appearance</h2>

        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-xl border border-navy-100 p-4 dark:border-navy-700">
            <div className="flex items-center gap-3">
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

          <div className="flex items-center justify-between rounded-xl border border-navy-100 p-4 dark:border-navy-700">
            <div className="flex items-center gap-3">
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
              onClick={addActivityAndToggleAutoSend}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ${
                autoSendReport ? "bg-navy-500" : "bg-navy-200"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                  autoSendReport ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* Activity Log – open in modal */}
          <div className="rounded-xl border border-navy-100 p-4 dark:border-navy-700">
            <div className="mb-3 flex items-center gap-2">
              <ScrollText size={18} className="text-navy-500 dark:text-navy-400" />
              <h3 className="text-sm font-semibold text-navy-900 dark:text-white">Activity Log</h3>
            </div>
            <p className="mb-3 text-xs text-navy-600 dark:text-navy-400">
              View recent admin actions.
            </p>
            <button
              type="button"
              onClick={() => setActivityLogModalOpen(true)}
              className="rounded-lg border border-navy-200 bg-white px-4 py-2 text-sm font-medium text-navy-800 shadow-soft transition hover:bg-navy-50 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-200 dark:hover:bg-navy-700"
            >
              View Activity Log
            </button>
          </div>
        </div>
      </div>

      {/* Activity Log Modal */}
      {activityLogModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-navy-200 bg-white shadow-soft dark:border-navy-700 dark:bg-navy-900">
            <div className="flex items-center justify-between border-b border-navy-100 px-5 py-4 dark:border-navy-700">
              <div className="flex items-center gap-2">
                <ScrollText size={20} className="text-navy-500 dark:text-navy-400" />
                <h2 className="text-lg font-semibold text-navy-950 dark:text-white">Activity Log</h2>
              </div>
              <button
                type="button"
                onClick={() => setActivityLogModalOpen(false)}
                className="rounded-lg p-1.5 text-navy-500 transition hover:bg-navy-100 hover:text-navy-700 dark:hover:bg-navy-700 dark:hover:text-navy-200"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-4">
              {!Array.isArray(activityLog) || activityLog.length === 0 ? (
                <p className="py-8 text-center text-sm text-navy-500 dark:text-navy-400">No activity yet.</p>
              ) : (
                <ul className="space-y-1">
                  {[...activityLog].reverse().map((entry) => (
                    <li
                      key={entry?.id ?? entry?.timestamp ?? Math.random()}
                      className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-navy-100 bg-navy-50/50 px-3 py-2.5 text-sm dark:border-navy-700 dark:bg-navy-800/50"
                    >
                      <span className="text-navy-800 dark:text-navy-200">{entry?.action ?? "—"}</span>
                      <span className="text-xs text-navy-500 dark:text-navy-400">
                        {formatActivityTime(entry?.timestamp ?? "")}
                        {entry?.user ? ` · ${entry.user}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="border-t border-navy-100 px-5 py-3 dark:border-navy-700">
              <button
                type="button"
                onClick={() => setActivityLogModalOpen(false)}
                className="w-full rounded-lg bg-navy-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-navy-700 dark:bg-navy-500 dark:hover:bg-navy-600"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
