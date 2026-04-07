import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ScrollText } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { isSystemAdmin } from "../../lib/adminPermissions";
import TablePageSizeControl from "../../components/TablePageSizeControl";
import { api } from "../../lib/api";
import { formatActivityTime, type ActivityLogEntry } from "../../lib/adminActivityLog";
import {
  readStoredTablePageSize,
  writeStoredTablePageSize,
} from "../../lib/tablePageSize";

const ACTIVITY_PAGE_SIZE_STORAGE_KEY = "dict_admin_activity_page_size";

export default function AdminActivityLogPage() {
  const navigate = useNavigate();
  const { user, isLoading: authLoading } = useAuth();

  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);
  const [activityPage, setActivityPage] = useState(1);
  const [activityPageSize, setActivityPageSize] = useState(() =>
    readStoredTablePageSize(ACTIVITY_PAGE_SIZE_STORAGE_KEY),
  );
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  /** Bumps when the log is updated elsewhere so we refetch (even if already on page 1). */
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    if (authLoading || !user) return;
    if (!isSystemAdmin(user)) {
      navigate("/admin/dashboard", { replace: true });
    }
  }, [authLoading, user, navigate]);

  const loadActivityLog = useCallback(async (page: number, pageSize: number) => {
    setIsLoading(true);
    try {
      const res = await api.get<{
        entries: ActivityLogEntry[];
        total: number;
        totalPages: number;
      }>("/admin/activity-log", {
        params: { page: String(page), pageSize: String(pageSize) },
      });
      setActivityLog(Array.isArray(res.data.entries) ? res.data.entries : []);
      setTotal(res.data.total ?? 0);
      setTotalPages(Math.max(1, res.data.totalPages ?? 1));
    } catch {
      setActivityLog([]);
      setTotal(0);
      setTotalPages(1);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadActivityLog(activityPage, activityPageSize);
  }, [activityPage, activityPageSize, refreshToken, loadActivityLog]);

  useEffect(() => {
    const handler = () => {
      setActivityPage(1);
      setRefreshToken((t) => t + 1);
    };
    window.addEventListener("dict-activity-log-updated", handler);
    return () => window.removeEventListener("dict-activity-log-updated", handler);
  }, []);

  const handleActivityPageSizeChange = (next: number) => {
    writeStoredTablePageSize(ACTIVITY_PAGE_SIZE_STORAGE_KEY, next);
    setActivityPageSize(next);
    setActivityPage(1);
  };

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

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-navy-200 bg-white shadow-soft dark:border-navy-700 dark:bg-navy-900">
        <div className="min-h-0 flex-1 overflow-auto">
          {isLoading ? (
            <div className="flex min-h-[12rem] items-center justify-center px-4 py-10">
              <p className="text-center text-sm text-navy-600 dark:text-navy-400">
                Loading activity…
              </p>
            </div>
          ) : !Array.isArray(activityLog) || activityLog.length === 0 ? (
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

        {!isLoading && total > 0 && (
          <div className="flex flex-col items-stretch gap-3 border-t border-navy-200 bg-navy-50 px-3 py-3 dark:border-navy-700 dark:bg-navy-900/40 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <p className="text-center text-xs text-navy-600 dark:text-navy-400 sm:text-left">
              Showing{" "}
              <span className="font-semibold text-navy-800 dark:text-navy-200">
                {(activityPage - 1) * activityPageSize + 1}
              </span>
              –
              <span className="font-semibold text-navy-800 dark:text-navy-200">
                {Math.min(activityPage * activityPageSize, total)}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-navy-800 dark:text-navy-200">{total}</span>
            </p>

            <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:gap-4">
              <TablePageSizeControl
                inputId="admin-activity-log-rows-per-page"
                value={activityPageSize}
                onChange={handleActivityPageSizeChange}
              />

              {totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
                    disabled={activityPage <= 1}
                    className="rounded-lg border border-navy-200 bg-white px-2.5 py-1.5 text-xs font-medium text-navy-800 hover:bg-navy-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-200 dark:hover:bg-navy-700"
                  >
                    Previous
                  </button>

                  {totalPages <= 12 ? (
                    Array.from({ length: totalPages }, (_, i) => i + 1).map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setActivityPage(num)}
                        className={`min-w-[2rem] rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                          activityPage === num
                            ? "bg-navy-900 text-white dark:bg-navy-600"
                            : "border border-navy-200 bg-white text-navy-800 hover:bg-navy-50 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-200 dark:hover:bg-navy-700"
                        }`}
                      >
                        {num}
                      </button>
                    ))
                  ) : (
                    <span className="px-2 text-xs font-medium text-navy-700 dark:text-navy-300">
                      Page {activityPage} / {totalPages}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setActivityPage((p) => Math.min(totalPages, p + 1))
                    }
                    disabled={activityPage >= totalPages}
                    className="rounded-lg border border-navy-200 bg-white px-2.5 py-1.5 text-xs font-medium text-navy-800 hover:bg-navy-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-200 dark:hover:bg-navy-700"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
