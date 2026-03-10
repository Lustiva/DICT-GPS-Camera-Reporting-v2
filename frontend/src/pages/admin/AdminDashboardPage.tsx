import axios from "axios";
import { useRef, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell } from "lucide-react";
import { api, getImageUrl } from "../../lib/api";
import type { EmployeeProfile, Report } from "../../types";

interface ReportFilters {
  projectName: string;
  employee: string;
  date: string;
}

function toUtcDateStart(dateText: string) {
  return new Date(`${dateText}T00:00:00`).toISOString();
}

function toUtcDateEnd(dateText: string) {
  return new Date(`${dateText}T23:59:59.999`).toISOString();
}

export default function AdminDashboardPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState<ReportFilters>({
    projectName: "",
    employee: "",
    date: "",
  });
  const [recentReports, setRecentReports] = useState<Report[]>([]);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const notificationRef = useRef<HTMLDivElement>(null);

  const loadRecentReports = async () => {
    try {
      const response = await api.get<{ reports: Report[] }>("/admin/reports", {
        params: { limit: "15" },
      });
      setRecentReports(response.data.reports);
    } catch {
      // ignore notification load errors
    }
  };

  const loadReports = async (nextFilters: ReportFilters) => {
    setIsLoading(true);
    setError("");
    try {
      const params: Record<string, string> = {};
      if (nextFilters.projectName) params.projectName = nextFilters.projectName;
      if (nextFilters.employee) params.employee = nextFilters.employee;
      if (nextFilters.date) {
        params.from = toUtcDateStart(nextFilters.date);
        params.to = toUtcDateEnd(nextFilters.date);
      }

      const response = await api.get<{ reports: Report[] }>("/admin/reports", {
        params,
      });
      setReports(response.data.reports);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.message || "Failed to load reports.");
      } else {
        setError("Failed to load reports.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadReports(filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.projectName, filters.employee, filters.date]);

  useEffect(() => {
    loadRecentReports();
    const interval = setInterval(loadRecentReports, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        notificationRef.current &&
        !notificationRef.current.contains(e.target as Node)
      ) {
        setNotificationOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-navy-950 dark:text-white">Report Dashboard</h1>
        <div className="relative" ref={notificationRef}>
          <button
            type="button"
            onClick={() => setNotificationOpen((o) => !o)}
            className="relative rounded-lg border border-navy-200 bg-white p-2.5 text-navy-800 hover:bg-navy-50 focus:outline-none focus:ring-2 focus:ring-navy-300 dark:border-navy-700 dark:bg-navy-800 dark:text-navy-300 dark:hover:bg-navy-700"
            aria-label="Notifications"
          >
            <Bell size={20} />
            {recentReports.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                {recentReports.length > 15 ? "15+" : recentReports.length}
              </span>
            )}
          </button>
          {notificationOpen && (
            <div className="absolute right-0 top-full z-50 mt-1 w-80 overflow-hidden rounded-xl border border-navy-200 bg-white shadow-lg dark:border-navy-700 dark:bg-navy-800">
              <div className="border-b border-navy-100 bg-navy-50 px-3 py-2 dark:border-navy-700 dark:bg-navy-900">
                <h3 className="text-sm font-semibold text-navy-900 dark:text-white">
                  New reports
                </h3>
                <p className="text-xs text-navy-600 dark:text-navy-400">
                  Employee and office (branch) for each report
                </p>
              </div>
              <div className="max-h-72 overflow-y-auto">
                {recentReports.length === 0 ? (
                  <p className="px-3 py-4 text-center text-sm text-navy-600 dark:text-navy-400">
                    No recent reports
                  </p>
                ) : (
                  <ul className="divide-y divide-navy-100 dark:divide-navy-700">
                    {recentReports.map((report) => {
                      const emp =
                        typeof report.employee === "string"
                          ? null
                          : (report.employee as EmployeeProfile);
                      const branch = emp?.branch || "—";
                      const name = emp?.fullName || "Unknown";
                      return (
                        <li key={report.id}>
                          <Link
                            to={`/admin/reports/${report.id}`}
                            onClick={() => setNotificationOpen(false)}
                            className="block px-3 py-2.5 text-left text-sm hover:bg-navy-50 dark:hover:bg-navy-700"
                          >
                            <span className="font-medium text-navy-900 dark:text-white">
                              {name}
                            </span>
                            <span className="text-navy-600 dark:text-navy-400">
                              {" "}
                              — Office: {branch}
                            </span>
                            <span className="mt-0.5 block text-xs text-navy-500">
                              {report.projectName || 'No Project'} ·{" "}
                              {new Date(report.capturedAt).toLocaleString()}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-3 rounded-xl border border-navy-200 bg-navy-50 p-3 md:grid-cols-4 dark:border-navy-700 dark:bg-navy-800">
        <select
          value={filters.projectName}
          onChange={(e) =>
            setFilters((prev) => ({ ...prev, projectName: e.target.value }))
          }
          className="rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100"
        >
          <option value="">All Projects</option>
          <option value="Road Damage">Road Damage</option>
          <option value="Flood">Flood</option>
          <option value="Telecom Outage">Telecom Outage</option>
          <option value="Power Interruption">Power Interruption</option>
          <option value="Public Safety Incident">Public Safety Incident</option>
        </select>

        <input
          type="date"
          value={filters.date}
          onChange={(e) =>
            setFilters((prev) => ({ ...prev, date: e.target.value }))
          }
          className="rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100"
        />

        <input
          type="text"
          value={filters.employee}
          placeholder="Employee name or No."
          onChange={(e) =>
            setFilters((prev) => ({ ...prev, employee: e.target.value }))
          }
          className="rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100 dark:placeholder-navy-500"
        />
      </div>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
          {error}
        </p>
      )}

      {isLoading ? (
        <div className="rounded-xl border border-navy-200 bg-white p-8 text-center text-sm text-navy-700 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-400">
          Loading reports...
        </div>
      ) : !reports.length ? (
        <div className="rounded-xl border border-navy-200 bg-white p-8 text-center text-sm text-navy-700 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-400">
          No reports found for the current filters.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-navy-200 dark:border-navy-700">
          <table className="min-w-full divide-y divide-navy-200 bg-white text-sm dark:divide-navy-700 dark:bg-navy-900">
            <thead className="bg-navy-50 text-left text-xs uppercase tracking-wide text-navy-800 dark:bg-navy-800 dark:text-navy-300">
              <tr>
                <th className="px-3 py-3">Photo</th>
                <th className="px-3 py-3">Project</th>
                <th className="px-3 py-3">Captured At</th>
                <th className="px-3 py-3">Address</th>
                <th className="px-3 py-3">Captured By</th>
                <th className="px-3 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-100 dark:divide-navy-700">
              {reports.map((report) => {
                const employee =
                  typeof report.employee === "string"
                    ? null
                    : (report.employee as EmployeeProfile);

                return (
                  <tr key={report.id} className="align-top">
                    <td className="px-3 py-3">
                      <img
                        src={getImageUrl(report.imageUrl)}
                        alt={report.projectName || 'Report'}
                        className="h-14 w-20 rounded-md object-cover"
                      />
                    </td>
                    <td className="px-3 py-3 font-medium text-navy-900 dark:text-white">{report.projectName || 'No Project'}</td>
                    <td className="px-3 py-3 text-navy-800 dark:text-navy-300">
                      {new Date(report.capturedAt).toLocaleString()}
                    </td>
                    <td className="max-w-xs px-3 py-3 text-navy-800 dark:text-navy-300">{report.address}</td>
                    <td className="px-3 py-3 text-navy-800 dark:text-navy-300">
                      Captured by: {employee?.fullName || "Unknown"} (
                      {employee?.employeeNo || "N/A"})
                    </td>
                    <td className="px-3 py-3">
                      <Link
                        to={`/admin/reports/${report.id}`}
                        className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800 dark:bg-navy-600 dark:hover:bg-navy-500"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
