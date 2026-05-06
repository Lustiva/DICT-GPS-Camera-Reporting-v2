import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../lib/api";
import type { EmployeeProfile, Report } from "../types";

const BTN_CLASS =
  "relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg p-0 shadow-sm focus:outline-none focus:ring-1 disabled:cursor-not-allowed disabled:opacity-50";

export default function AdminNotificationBell() {
  const [recentReports, setRecentReports] = useState<Report[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Load which reports have already been viewed
  const loadViewedIds = async () => {
    try {
      const res = await api.get<{ viewedIds: string[] }>("/admin/viewed-report-ids");
      setDismissedIds(res.data.viewedIds || []);
    } catch {
      // ignore
    }
  };

  // Load the 15 most recent reports for the notification list
  const loadRecentReports = async () => {
    try {
      const res = await api.get<{ reports: Report[] }>("/admin/reports", {
        params: { limit: "15" },
      });
      setRecentReports(res.data.reports ?? []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    void loadViewedIds();
  }, []);

  useEffect(() => {
    void loadRecentReports();
    const interval = setInterval(loadRecentReports, 30000);
    return () => clearInterval(interval);
  }, []);

  // Persist dismissed IDs
  useEffect(() => {
    try {
      localStorage.setItem("dict_admin_dismissed_reports", JSON.stringify(dismissedIds));
    } catch {
      // ignore
    }
  }, [dismissedIds]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const markViewed = async (reportId: string) => {
    try {
      await api.post(`/admin/reports/${reportId}/viewed`);
    } catch {
      // still update optimistically
    }
    setDismissedIds((prev) => (prev.includes(reportId) ? prev : [...prev, reportId]));
  };

  const visible = recentReports.filter((r) => !dismissedIds.includes(r.id));

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`${BTN_CLASS} bg-gradient-to-br from-rose-500 to-red-600 text-white hover:from-rose-600 hover:to-red-700 focus:ring-rose-300`}
        aria-label="Notifications"
      >
        <Bell className="h-4 w-4" strokeWidth={2.25} aria-hidden />
        {visible.length > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-3 min-w-3 items-center justify-center rounded-full bg-red-800 px-px text-[8px] font-bold leading-none text-white">
            {visible.length > 15 ? "15+" : visible.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-[60] mt-3 w-[22rem] overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-lg dark:border-navy-700 dark:bg-navy-800">
          <div className="bg-white px-4 py-3 dark:bg-navy-800">
            <h3 className="text-sm font-bold text-navy-900 dark:text-white">New reports</h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Employee and office for each report
            </p>
          </div>

          <div className="max-h-[22rem] overflow-y-auto px-2 pb-2">
            {visible.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No recent reports
              </p>
            ) : (
              <ul className="space-y-1">
                {visible.map((report) => {
                  const emp =
                    typeof report.employee === "string"
                      ? null
                      : (report.employee as EmployeeProfile);
                  const branch = emp?.branch || "—";
                  const name = emp?.fullName || "Unknown";
                  return (
                    <li
                      key={report.id}
                      className="group relative rounded-xl p-1 transition-colors hover:bg-slate-50 dark:hover:bg-navy-700/50"
                    >
                      <Link
                        to={`/admin/reports/${report.id}`}
                        onClick={() => {
                          setOpen(false);
                          void markViewed(report.id);
                        }}
                        className="block px-3 py-2 text-left"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-bold text-navy-900 dark:text-white">
                            {name}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                          Office: {branch}
                        </div>
                        <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {report.projectName || "No Project"} •{" "}
                          {new Date(report.capturedAt).toLocaleString(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </div>
                      </Link>
                      <div className="px-3 pb-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => void markViewed(report.id)}
                          className="text-[11px] font-semibold text-slate-400 transition-colors hover:text-navy-800 dark:text-slate-500 dark:hover:text-navy-300"
                        >
                          Mark as viewed
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
