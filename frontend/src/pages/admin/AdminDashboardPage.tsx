import axios from "axios";
import { useRef, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { addActivityLog } from "../../lib/adminActivityLog";
import { api, getImageUrl } from "../../lib/api";
import type { EmployeeProfile, Project, Report } from "../../types";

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
  const { user } = useAuth();
  const adminLabel = user?.fullName ?? user?.email ?? "Admin";
  const [reports, setReports] = useState<Report[]>([]);
  const [selectedReportIds, setSelectedReportIds] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState<ReportFilters>({
    projectName: "",
    employee: "",
    date: "",
  });
  const [totalReports, setTotalReports] = useState(0);
  const [projects, setProjects] = useState<Project[]>([]);
  const [recentReports, setRecentReports] = useState<Report[]>([]);
  const [dismissedNotificationIds, setDismissedNotificationIds] = useState<string[]>([]);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const notificationRef = useRef<HTMLDivElement>(null);

  const loadViewedReportIds = async () => {
    try {
      const res = await api.get<{ viewedIds: string[] }>("/admin/viewed-report-ids");
      setDismissedNotificationIds(res.data.viewedIds || []);
    } catch {
      // keep current state if fetch fails
    }
  };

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
    const loadProjects = async () => {
      try {
        const response = await api.get<{ projects: Project[] }>("/admin/projects");
        setProjects(response.data.projects);
      } catch {
        // ignore project load errors on dashboard
      }
    };
    const loadOverallReportCount = async () => {
      try {
        const response = await api.get<{ reports: Report[] }>("/admin/reports", {
          params: { limit: "5000" },
        });
        setTotalReports(response.data.reports.length);
      } catch {
        // ignore count load errors
      }
    };

    loadProjects();
    loadOverallReportCount();
  }, []);

  useEffect(() => {
    loadViewedReportIds();
  }, []);

  useEffect(() => {
    loadRecentReports();
    const interval = setInterval(loadRecentReports, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        "dict_admin_dismissed_reports",
        JSON.stringify(dismissedNotificationIds),
      );
    } catch {
      // ignore storage errors
    }
  }, [dismissedNotificationIds]);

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

  const handleDownloadExcel = () => {
    const sourceReports =
      selectedReportIds.length > 0
        ? reports.filter((r) => selectedReportIds.includes(r.id))
        : reports;

    if (!sourceReports.length) return;

    const header = [
      "Project",
      "Captured At",
      "Address",
      "Employee Name",
      "Employee No.",
    ];

    const rows = sourceReports.map((report) => {
      const employee =
        typeof report.employee === "string"
          ? null
          : (report.employee as EmployeeProfile);

      return [
        report.projectName || "No Project",
        new Date(report.capturedAt).toLocaleString(),
        report.address,
        employee?.fullName || "Unknown",
        employee?.employeeNo || "N/A",
      ];
    });

    const csvContent = [header, ...rows]
      .map((row) =>
        row
          .map((value) => `"${String(value).replace(/"/g, '""')}"`)
          .join(","),
      )
      .join("\n");

    const blob = new Blob([csvContent], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "reports.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addActivityLog(
      `Downloaded reports (${sourceReports.length} ${sourceReports.length === 1 ? "report" : "reports"})`,
      adminLabel
    );
  };

  const handlePrint = () => {
    const sourceReports =
      selectedReportIds.length > 0
        ? reports.filter((r) => selectedReportIds.includes(r.id))
        : reports;

    if (!sourceReports.length) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    const rowsHtml = sourceReports
      .map((report) => {
        const employee =
          typeof report.employee === "string"
            ? null
            : (report.employee as EmployeeProfile);

        return `
          <tr>
            <td>${report.projectName || "No Project"}</td>
            <td>${new Date(report.capturedAt).toLocaleString()}</td>
            <td>${report.address}</td>
            <td>${employee?.fullName || "Unknown"}</td>
            <td>${employee?.employeeNo || "N/A"}</td>
          </tr>
        `;
      })
      .join("");

    const html = `
      <html>
        <head>
          <title>Reports</title>
          <style>
            body { font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; padding: 16px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #e2e8f0; padding: 8px; font-size: 12px; text-align: left; }
            th { background-color: #f1f5f9; }
          </style>
        </head>
        <body>
          <h2>Reports</h2>
          <table>
            <thead>
              <tr>
                <th>Project</th>
                <th>Captured At</th>
                <th>Address</th>
                <th>Employee Name</th>
                <th>Employee No.</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
    addActivityLog(
      `Printed reports (${sourceReports.length} ${sourceReports.length === 1 ? "report" : "reports"})`,
      adminLabel
    );
  };

  const visibleNotifications = recentReports.filter(
    (report) => !dismissedNotificationIds.includes(report.id),
  );

  const markReportAsViewed = async (reportId: string) => {
    try {
      await api.post(`/admin/reports/${reportId}/viewed`);
      setDismissedNotificationIds((prev) =>
        prev.includes(reportId) ? prev : [...prev, reportId],
      );
    } catch {
      // still update UI optimistically so notification hides
      setDismissedNotificationIds((prev) =>
        prev.includes(reportId) ? prev : [...prev, reportId],
      );
    }
  };

  const projectStats = projects.map((project) => {
    const count = reports.filter(
      (report) => (report.projectName || "") === project.name,
    ).length;
    return { id: project.id, name: project.name, count };
  });

  const totalReportsLabel = totalReports || reports.length;

  const allVisibleSelected =
    reports.length > 0 &&
    reports.every((report) => selectedReportIds.includes(report.id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedReportIds([]);
    } else {
      setSelectedReportIds(reports.map((r) => r.id));
    }
  };

  const toggleSelectReport = (reportId: string) => {
    setSelectedReportIds((prev) =>
      prev.includes(reportId)
        ? prev.filter((id) => id !== reportId)
        : [...prev, reportId],
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold text-navy-950 dark:text-white">Report Dashboard</h1>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleDownloadExcel}
            className="rounded-lg bg-yellow-500 px-3 py-2 text-xs font-semibold text-white hover:bg-yellow-600 focus:outline-none focus:ring-2 focus:ring-yellow-300 dark:bg-yellow-400 dark:hover:bg-yellow-500 dark:focus:ring-yellow-500"
          >
            Download Excel
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="rounded-lg bg-blue-500 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-300 dark:bg-blue-500 dark:hover:bg-blue-600 dark:focus:ring-blue-600"
          >
            Print
          </button>
          <div className="relative" ref={notificationRef}>
            <button
              type="button"
              onClick={() => setNotificationOpen((o) => !o)}
              className="relative rounded-lg bg-red-500 p-2.5 text-xs font-semibold text-white hover:bg-red-600 focus:outline-none focus:ring-2 focus:ring-red-300 dark:bg-red-500 dark:hover:bg-red-600 dark:focus:ring-red-600"
              aria-label="Notifications"
            >
              <Bell size={20} />
            {visibleNotifications.length > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-700 px-1 text-[10px] font-bold text-white">
                {visibleNotifications.length > 15 ? "15+" : visibleNotifications.length}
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
                {visibleNotifications.length === 0 ? (
                    <p className="px-3 py-4 text-center text-sm text-navy-600 dark:text-navy-400">
                      No recent reports
                    </p>
                  ) : (
                    <ul className="divide-y divide-navy-100 dark:divide-navy-700">
                    {visibleNotifications.map((report) => {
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
                            onClick={() => {
                              setNotificationOpen(false);
                              markReportAsViewed(report.id);
                            }}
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
                          <button
                            type="button"
                            onClick={() => markReportAsViewed(report.id)}
                            className="w-full px-3 pb-2 text-right text-[11px] font-medium text-navy-600 hover:text-navy-800 dark:text-navy-400 dark:hover:text-navy-200"
                          >
                            Mark as viewed
                          </button>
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
      </div>

      {projectStats.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-2 pt-1 sm:gap-3">
          <div
            className="flex min-w-[145px] flex-none flex-col items-start justify-between rounded-xl bg-gradient-to-br from-navy-900 to-blue-600 px-2 py-2 text-left text-white shadow-[0_8px_16px_rgba(15,23,42,0.45)]"
          >
            <span className="text-[10px] font-semibold uppercase tracking-wide opacity-90 sm:text-[11px]">
              All Projects
            </span>
            <p className="mt-0.5 text-[10px] font-semibold sm:text-[11px]">All reports</p>
            <p className="mt-1 text-lg font-bold sm:text-xl">{totalReportsLabel}</p>
            <p className="mt-0.5 text-[9px] opacity-90 sm:text-[10px]">
              total report{totalReportsLabel === 1 ? "" : "s"}
            </p>
          </div>
          {projectStats.map((stat) => (
              <div
                key={stat.id}
                className="flex min-w-[145px] flex-none flex-col items-start justify-between rounded-xl bg-gradient-to-br from-navy-900 to-blue-600 px-2 py-2 text-left text-white shadow-[0_8px_16px_rgba(15,23,42,0.45)]"
              >
                <span className="text-[10px] font-semibold uppercase tracking-wide opacity-90 sm:text-[11px]">
                  Project
                </span>
                <p className="mt-0.5 line-clamp-2 text-[10px] font-semibold sm:text-[11px]">
                  {stat.name || "No Project"}
                </p>
                <p className="mt-1 text-lg font-bold sm:text-xl">{stat.count}</p>
                <p className="mt-0.5 text-[9px] opacity-90 sm:text-[10px]">
                  report{stat.count === 1 ? "" : "s"} in this project
                </p>
              </div>
          ))}
        </div>
      )}

      <div className="grid gap-3 rounded-xl border border-navy-200 bg-navy-50 p-3 md:grid-cols-4 dark:border-navy-700 dark:bg-navy-800">
        <select
          value={filters.projectName}
          onChange={(e) =>
            setFilters((prev) => ({ ...prev, projectName: e.target.value }))
          }
          className="rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100"
        >
          <option value="">All Projects</option>
          {projects.map((project) => (
            <option key={project.id} value={project.name}>
              {project.name}
            </option>
          ))}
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
        <>
          <div className="space-y-3 md:hidden">
            {reports.map((report) => {
              const employee =
                typeof report.employee === "string"
                  ? null
                  : (report.employee as EmployeeProfile);

              return (
                <article
                  key={report.id}
                  className="overflow-hidden rounded-xl border border-navy-200 bg-white shadow-soft dark:border-navy-700 dark:bg-navy-900"
                >
                  <div className="flex items-start gap-3 p-3">
                    <input
                      type="checkbox"
                      checked={selectedReportIds.includes(report.id)}
                      onChange={() => toggleSelectReport(report.id)}
                      className="mt-1 h-4 w-4 shrink-0 rounded border-navy-300 text-navy-900 focus:ring-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100"
                    />

                    <img
                      src={getImageUrl(report.imageUrl)}
                      alt={report.projectName || "Report"}
                      className="h-20 w-20 shrink-0 rounded-md object-cover"
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-navy-900 dark:text-white">
                            {report.projectName || "No Project"}
                          </p>
                          <p className="mt-0.5 text-xs text-navy-700 dark:text-navy-300">
                            {new Date(report.capturedAt).toLocaleString()}
                          </p>
                        </div>
                        <Link
                          to={`/admin/reports/${report.id}`}
                          className="shrink-0 rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800 dark:bg-navy-600 dark:hover:bg-navy-500"
                        >
                          View
                        </Link>
                      </div>

                      <p className="mt-2 line-clamp-3 text-xs text-navy-700 dark:text-navy-300">
                        {report.address}
                      </p>
                      <p className="mt-1 text-xs text-navy-700 dark:text-navy-300">
                        Captured by: {employee?.fullName || "Unknown"} ({employee?.employeeNo || "N/A"})
                      </p>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto rounded-xl border border-navy-200 md:block dark:border-navy-700">
            <table className="min-w-full divide-y divide-navy-200 bg-white text-sm dark:divide-navy-700 dark:bg-navy-900">
              <thead className="bg-navy-50 text-left text-xs uppercase tracking-wide text-navy-800 dark:bg-navy-800 dark:text-navy-300">
                <tr>
                  <th className="px-3 py-3">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      className="h-4 w-4 rounded border-navy-300 text-navy-900 focus:ring-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100"
                    />
                  </th>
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
                        <input
                          type="checkbox"
                          checked={selectedReportIds.includes(report.id)}
                          onChange={() => toggleSelectReport(report.id)}
                          className="h-4 w-4 rounded border-navy-300 text-navy-900 focus:ring-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100"
                        />
                      </td>
                      <td className="px-3 py-3">
                        <img
                          src={getImageUrl(report.imageUrl)}
                          alt={report.projectName || "Report"}
                          className="h-14 w-20 rounded-md object-cover"
                        />
                      </td>
                      <td className="px-3 py-3 font-medium text-navy-900 dark:text-white">
                        {report.projectName || "No Project"}
                      </td>
                      <td className="px-3 py-3 text-navy-800 dark:text-navy-300">
                        {new Date(report.capturedAt).toLocaleString()}
                      </td>
                      <td className="max-w-xs px-3 py-3 text-navy-800 dark:text-navy-300">
                        {report.address}
                      </td>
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
        </>
      )}
    </div>
  );
}
