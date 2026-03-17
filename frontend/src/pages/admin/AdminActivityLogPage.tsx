import { useCallback, useEffect, useState } from "react";
import { ScrollText } from "lucide-react";
import { api } from "../../lib/api";
import { formatActivityTime, type ActivityLogEntry } from "../../lib/adminActivityLog";

export default function AdminActivityLogPage() {
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);

  const refreshActivityLog = useCallback(() => {
    api
      .get<{ entries: ActivityLogEntry[] }>("/admin/activity-log")
      .then((res) => {
        setActivityLog(Array.isArray(res.data.entries) ? res.data.entries : []);
      })
      .catch(() => {
        setActivityLog([]);
      });
  }, []);

  useEffect(() => {
    refreshActivityLog();
    const handler = () => refreshActivityLog();
    window.addEventListener("dict-activity-log-updated", handler);
    return () => window.removeEventListener("dict-activity-log-updated", handler);
  }, [refreshActivityLog]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <ScrollText size={22} className="text-navy-700 dark:text-navy-300" />
        <div>
          <h1 className="text-xl font-semibold text-navy-950 dark:text-white">
            Activity Log
          </h1>
          <p className="text-xs text-navy-600 dark:text-navy-400">
            Recent admin actions on this device.
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-navy-200 bg-white shadow-soft dark:border-navy-700 dark:bg-navy-900">
        <div className="max-h-[60vh] overflow-y-auto p-4">
          {!Array.isArray(activityLog) || activityLog.length === 0 ? (
            <p className="py-10 text-center text-sm text-navy-500 dark:text-navy-400">
              No activity yet.
            </p>
          ) : (
            <ul className="space-y-1">
              {[...activityLog]
                .sort((a, b) => {
                  const ta = new Date(a.timestamp || "").getTime();
                  const tb = new Date(b.timestamp || "").getTime();
                  return Number.isNaN(tb) || Number.isNaN(ta) ? 0 : tb - ta;
                })
                .map((entry) => (
                <li
                  key={entry?.id ?? entry?.timestamp ?? Math.random()}
                  className="rounded-lg border border-navy-100 bg-navy-50/50 px-3 py-2.5 text-sm dark:border-navy-700 dark:bg-navy-800/50"
                >
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-navy-800 dark:text-navy-200">
                      {entry?.action ?? "—"}
                    </span>
                    <span className="min-w-[160px] shrink-0 text-right text-xs text-navy-500 dark:text-navy-400">
                      {formatActivityTime(entry?.timestamp ?? "")}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-navy-600 dark:text-navy-400">
                    <span className="font-medium">
                      {entry?.user ?? "Admin"}
                    </span>
                    {entry?.employeeNo && (
                      <span>{` · ID: ${entry.employeeNo}`}</span>
                    )}
                    {entry?.branch && (
                      <span>{` · Location: ${entry.branch}`}</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

