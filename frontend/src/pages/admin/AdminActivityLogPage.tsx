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
    <div className="flex min-h-0 flex-1 flex-col gap-6">
      <div className="flex shrink-0 items-center gap-2">
        <ScrollText size={22} className="text-navy-700 dark:text-navy-300" />
        <div>
          <h1 className="text-xl font-semibold text-navy-950 dark:text-white">
            Activity Log
          </h1>
          <p className="text-xs text-navy-600 dark:text-navy-400">
            Recent admin actions.
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-navy-200 bg-white shadow-soft dark:border-navy-700 dark:bg-navy-900">
        <div className="p-4">
          {!Array.isArray(activityLog) || activityLog.length === 0 ? (
            <div className="flex min-h-full items-center justify-center px-4 py-10">
              <p className="text-center text-sm text-navy-500 dark:text-navy-400">
                No activity yet.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-navy-200 bg-white text-sm dark:divide-navy-700 dark:bg-navy-900">
                <thead className="sticky top-0 z-10 bg-navy-800 text-left text-xs uppercase tracking-wide text-white shadow-[0_1px_0_0_rgb(51_65_85)] dark:bg-navy-800 dark:text-white dark:shadow-[0_1px_0_0_rgb(51_65_85)]">
                  <tr>
                    <th className="whitespace-nowrap px-3 py-3">ID</th>
                    <th className="whitespace-nowrap px-3 py-3">Name</th>
                    <th className="min-w-[12rem] px-3 py-3">Actions</th>
                    <th className="whitespace-nowrap px-3 py-3">IP address</th>
                    <th className="whitespace-nowrap px-3 py-3">Date and time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100 dark:divide-navy-700">
                  {[...activityLog]
                    .sort((a, b) => {
                      const ta = new Date(a.timestamp || "").getTime();
                      const tb = new Date(b.timestamp || "").getTime();
                      return Number.isNaN(tb) || Number.isNaN(ta) ? 0 : tb - ta;
                    })
                    .map((entry) => (
                      <tr
                        key={entry?.id ?? entry?.timestamp ?? Math.random()}
                        className="bg-navy-50/40 dark:bg-navy-800/40"
                      >
                        <td className="whitespace-nowrap px-3 py-3 font-medium text-navy-900 dark:text-white">
                          {entry?.employeeNo?.trim() ? entry.employeeNo : "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-navy-800 dark:text-navy-200">
                          {entry?.user?.trim() ? entry.user : "Admin"}
                        </td>
                        <td className="px-3 py-3 text-navy-800 dark:text-navy-200">
                          {entry?.action ?? "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-navy-700 dark:text-navy-300">
                          {entry?.ipAddress?.trim() ? entry.ipAddress : "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-navy-600 dark:text-navy-400">
                          {formatActivityTime(entry?.timestamp ?? "")}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

