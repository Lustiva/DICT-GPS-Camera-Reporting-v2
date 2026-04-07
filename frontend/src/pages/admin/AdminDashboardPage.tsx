import axios from "axios";
import { useRef, useEffect, useCallback, useState, useContext } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  Bell,
  CalendarDays,
  Camera,
  FileSpreadsheet,
  Filter,
  FolderKanban,
  Layers,
  Printer,
  Search,
  Sparkles,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { AdminHeaderToolbarContext } from "../../context/AdminHeaderToolbarContext";
import { addActivityLog } from "../../lib/adminActivityLog";
import { api, getImageUrl } from "../../lib/api";
import {
  readStoredTablePageSize,
  writeStoredTablePageSize,
} from "../../lib/tablePageSize";
import type { EmployeeProfile, Project, Report } from "../../types";
import TablePageSizeControl from "../../components/TablePageSizeControl";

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

/** Query params for legacy `/admin/reports` list (no pagination). */
function buildReportListParams(filters: ReportFilters): Record<string, string> {
  const params: Record<string, string> = {};
  if (filters.projectName) params.projectName = filters.projectName;
  if (filters.employee) params.employee = filters.employee;
  if (filters.date) {
    params.from = toUtcDateStart(filters.date);
    params.to = toUtcDateEnd(filters.date);
  }
  return params;
}

const REPORTS_PAGE_SIZE_STORAGE_KEY = "dict_admin_reports_page_size";
/** Legacy export uses the same cap as GET /admin/reports?limit= */
const EXPORT_REPORTS_MAX = 5000;

/** Rotating vibrant gradients for project summary cards (mockup-style). */
const PROJECT_CARD_GRADIENTS = [
  "from-violet-600 to-purple-600",
  "from-teal-500 to-emerald-600",
  "from-rose-500 to-pink-600",
  "from-sky-500 to-blue-600",
  "from-fuchsia-600 to-purple-500",
  "from-amber-500 to-orange-500",
] as const;

const PROJECT_CARD_ICONS = [Camera, FolderKanban, Layers, Sparkles, Camera, FolderKanban] as const;

export default function AdminDashboardPage() {
  const headerToolbarEl = useContext(AdminHeaderToolbarContext);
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
  const [reportsPage, setReportsPage] = useState(1);
  const [reportsPageSize, setReportsPageSize] = useState(() =>
    readStoredTablePageSize(REPORTS_PAGE_SIZE_STORAGE_KEY),
  );
  /** Total rows matching current filters (from API). */
  const [filteredTotal, setFilteredTotal] = useState(0);
  const [totalReportPages, setTotalReportPages] = useState(1);
  /** Per-projectName counts for current filter (from API aggregate). */
  const [projectCounts, setProjectCounts] = useState<Record<string, number>>({});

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

  const loadReports = useCallback(
    async (nextFilters: ReportFilters, page: number, pageSize: number) => {
      setIsLoading(true);
      setError("");
      try {
        const params: Record<string, string> = {
          page: String(page),
          pageSize: String(pageSize),
          ...buildReportListParams(nextFilters),
        };

        const response = await api.get<{
          reports: Report[];
          total: number;
          totalPages: number;
          projectCounts: Record<string, number>;
        }>("/admin/reports", {
          params,
        });
        setReports(response.data.reports ?? []);
        setFilteredTotal(response.data.total ?? 0);
        setTotalReportPages(Math.max(1, response.data.totalPages ?? 1));
        setProjectCounts(response.data.projectCounts ?? {});
      } catch (err) {
        if (axios.isAxiosError(err)) {
          setError(err.response?.data?.message || "Failed to load reports.");
        } else {
          setError("Failed to load reports.");
        }
        setReports([]);
        setFilteredTotal(0);
        setTotalReportPages(1);
        setProjectCounts({});
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadReports(filters, reportsPage, reportsPageSize);
    // filters fields listed explicitly so we don't depend on object identity
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    filters.projectName,
    filters.employee,
    filters.date,
    reportsPage,
    reportsPageSize,
    loadReports,
  ]);

  const handleReportsPageSizeChange = (next: number) => {
    writeStoredTablePageSize(REPORTS_PAGE_SIZE_STORAGE_KEY, next);
    setReportsPageSize(next);
    setReportsPage(1);
  };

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
        const response = await api.get<{ total: number }>("/admin/reports", {
          params: { countOnly: "1" },
        });
        setTotalReports(response.data.total ?? 0);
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

  const fetchReportsMatchingFilters = async (): Promise<Report[]> => {
    const response = await api.get<{ reports: Report[] }>("/admin/reports", {
      params: {
        ...buildReportListParams(filters),
        limit: String(EXPORT_REPORTS_MAX),
      },
    });
    return response.data.reports ?? [];
  };

  const handleDownloadExcel = async () => {
    let sourceReports: Report[];
    try {
      const allMatching = await fetchReportsMatchingFilters();
      sourceReports =
        selectedReportIds.length > 0
          ? allMatching.filter((r) => selectedReportIds.includes(r.id))
          : allMatching;
    } catch {
      setError("Failed to load reports for download.");
      return;
    }

    if (!sourceReports.length) return;

    const header = [
      "No.",
      "Project",
      "Captured At",
      "Address",
      "Employee Name",
      "Employee No.",
    ];

    const rows = sourceReports.map((report, index) => {
      const employee =
        typeof report.employee === "string"
          ? null
          : (report.employee as EmployeeProfile);

      return [
        String(index + 1),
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

  const handlePrint = async () => {
    let sourceReports: Report[];
    try {
      const allMatching = await fetchReportsMatchingFilters();
      sourceReports =
        selectedReportIds.length > 0
          ? allMatching.filter((r) => selectedReportIds.includes(r.id))
          : allMatching;
    } catch {
      setError("Failed to load reports for print.");
      return;
    }

    if (!sourceReports.length) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    const rowsHtml = sourceReports
      .map((report, index) => {
        const employee =
          typeof report.employee === "string"
            ? null
            : (report.employee as EmployeeProfile);

        return `
          <tr>
            <td>${index + 1}</td>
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
            th, td { border: 1px solid #e2e8f0; padding: 8px; font-size: 11px; text-align: left; }
            th { background-color: #f1f5f9; }
          </style>
        </head>
        <body>
          <h2>Reports (${sourceReports.length} ${sourceReports.length === 1 ? "report" : "reports"})</h2>
          <table>
            <thead>
              <tr>
                <th>No.</th>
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
    const count = projectCounts[project.name] ?? 0;
    return { id: project.id, name: project.name, count };
  });

  const totalReportsLabel = totalReports;

  const currentPageIds = reports.map((r) => r.id);

  const allVisibleSelected =
    reports.length > 0 &&
    reports.every((report) => selectedReportIds.includes(report.id));

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedReportIds((prev) => prev.filter((id) => !currentPageIds.includes(id)));
    } else {
      setSelectedReportIds((prev) => [...new Set([...prev, ...currentPageIds])]);
    }
  };

  const toggleSelectReport = (reportId: string) => {
    setSelectedReportIds((prev) =>
      prev.includes(reportId)
        ? prev.filter((id) => id !== reportId)
        : [...prev, reportId],
    );
  };

  const exportActionCount =
    selectedReportIds.length > 0
      ? selectedReportIds.length
      : Math.min(filteredTotal, EXPORT_REPORTS_MAX);

  /** Square icon buttons in the header (same width × height) */
  const headerToolbarBtnClass =
    "relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg p-0 shadow-sm focus:outline-none focus:ring-1 disabled:cursor-not-allowed disabled:opacity-50";

  const headerToolbar =
    headerToolbarEl &&
    createPortal(
      <>
        <button
          type="button"
          onClick={handleDownloadExcel}
          title={
            exportActionCount === 0
              ? "No reports to export"
              : `Download ${exportActionCount} report${exportActionCount === 1 ? "" : "s"} as CSV (Excel)`
          }
          aria-label={
            exportActionCount === 0
              ? "Download Excel — no reports"
              : `Download ${exportActionCount} report${exportActionCount === 1 ? "" : "s"} as CSV`
          }
          className={`${headerToolbarBtnClass} bg-gradient-to-br from-amber-500 to-yellow-500 text-white hover:from-amber-600 hover:to-yellow-600 focus:ring-amber-300`}
          disabled={exportActionCount === 0}
        >
          <FileSpreadsheet className="h-4 w-4" strokeWidth={2.25} aria-hidden />
        </button>
        <button
          type="button"
          onClick={handlePrint}
          title={
            exportActionCount === 0
              ? "No reports to print"
              : `Print ${exportActionCount} report${exportActionCount === 1 ? "" : "s"}`
          }
          aria-label={
            exportActionCount === 0
              ? "Print — no reports"
              : `Print ${exportActionCount} report${exportActionCount === 1 ? "" : "s"}`
          }
          className={`${headerToolbarBtnClass} bg-gradient-to-br from-sky-500 to-blue-600 text-white hover:from-sky-600 hover:to-blue-700 focus:ring-sky-300`}
          disabled={exportActionCount === 0}
        >
          <Printer className="h-4 w-4" strokeWidth={2.25} aria-hidden />
        </button>
        <div className="relative" ref={notificationRef}>
          <button
            type="button"
            onClick={() => setNotificationOpen((o) => !o)}
            className={`${headerToolbarBtnClass} bg-gradient-to-br from-rose-500 to-red-600 text-white hover:from-rose-600 hover:to-red-700 focus:ring-rose-300`}
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" strokeWidth={2.25} aria-hidden />
            {visibleNotifications.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-3 min-w-3 items-center justify-center rounded-full bg-red-800 px-px text-[8px] font-bold leading-none text-white">
                {visibleNotifications.length > 15 ? "15+" : visibleNotifications.length}
              </span>
            )}
          </button>
          {notificationOpen && (
            <div className="absolute right-0 top-full z-[60] mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-lift dark:border-navy-600 dark:bg-navy-800">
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
      </>,
      headerToolbarEl,
    );

  return (
    <>
      {headerToolbar}
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              Report Dashboard
            </h1>
          </div>
        </div>

      {projectStats.length > 0 && (
        <div className="flex flex-wrap gap-2 pb-2 pt-1 sm:gap-3">
          <div className="flex min-w-[145px] flex-none flex-col items-start justify-between rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 px-2 py-2 text-left text-white shadow-[0_8px_16px_rgba(15,23,42,0.4)]">
            <div className="flex w-full items-start justify-between gap-1">
              <span className="text-[10px] font-semibold uppercase tracking-wide opacity-90 sm:text-[11px]">
                All Projects
              </span>
              <span className="shrink-0 rounded-md bg-white/20 p-1">
                <Layers className="h-3.5 w-3.5 text-white" aria-hidden />
              </span>
            </div>
            <p className="mt-1 text-lg font-bold tabular-nums sm:text-xl">{totalReportsLabel}</p>
            <p className="mt-0.5 text-[9px] opacity-90 sm:text-[10px]">
              Total reports in the system
            </p>
          </div>
          {projectStats.map((stat, i) => {
            const grad = PROJECT_CARD_GRADIENTS[i % PROJECT_CARD_GRADIENTS.length];
            const Icon = PROJECT_CARD_ICONS[i % PROJECT_CARD_ICONS.length];
            return (
              <div
                key={stat.id}
                className={`flex min-w-[145px] flex-none flex-col items-start justify-between rounded-xl bg-gradient-to-br px-2 py-2 text-left text-white shadow-[0_8px_16px_rgba(15,23,42,0.4)] ${grad}`}
              >
                <div className="flex w-full items-start justify-between gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wide opacity-90 sm:text-[11px]">
                    Project
                  </span>
                  <span className="shrink-0 rounded-md bg-white/20 p-1">
                    <Icon className="h-3.5 w-3.5 text-white" aria-hidden />
                  </span>
                </div>
                <p className="mt-0.5 line-clamp-2 text-[10px] font-semibold leading-snug sm:text-[11px]">
                  {stat.name || "No Project"}
                </p>
                <p className="mt-1 text-lg font-bold tabular-nums sm:text-xl">{stat.count}</p>
                <p className="mt-0.5 text-[9px] opacity-90 sm:text-[10px]">
                  report{stat.count === 1 ? "" : "s"} (current filters)
                </p>
              </div>
            );
          })}
        </div>
      )}

      <div className="relative overflow-hidden rounded-3xl border border-indigo-200/60 bg-gradient-to-br from-sky-50/95 via-white to-violet-50/90 p-4 shadow-[0_12px_40px_-12px_rgba(79,70,229,0.18)] backdrop-blur-sm dark:border-indigo-500/25 dark:from-navy-900 dark:via-navy-900/95 dark:to-indigo-950/80 dark:shadow-[0_12px_40px_-12px_rgba(0,0,0,0.45)]">
        <div
          className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-gradient-to-br from-sky-300/35 to-indigo-400/25 blur-2xl dark:from-indigo-600/20 dark:to-violet-600/15"
          aria-hidden
        />
        <div className="relative mb-3 flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 shadow-sm ring-2 ring-white/80 dark:ring-navy-800/80" />
          <p className="bg-gradient-to-r from-indigo-700 via-violet-600 to-sky-600 bg-clip-text text-xs font-bold uppercase tracking-[0.12em] text-transparent dark:from-indigo-300 dark:via-violet-300 dark:to-sky-300">
            Search & filters
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <label className="group block">
            <span className="sr-only">Project</span>
            <div className="flex items-stretch overflow-hidden rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/90 to-white shadow-sm transition-[box-shadow,border-color] focus-within:border-indigo-400 focus-within:shadow-[0_0_0_3px_rgba(99,102,241,0.2)] dark:border-indigo-600/45 dark:from-indigo-950/50 dark:to-navy-950 dark:focus-within:border-indigo-400 dark:focus-within:shadow-[0_0_0_3px_rgba(129,140,248,0.25)]">
              <span className="flex shrink-0 items-center bg-indigo-100/80 px-3 dark:bg-indigo-950/60">
                <Filter
                  className="h-4 w-4 text-indigo-600 dark:text-indigo-300"
                  aria-hidden
                />
              </span>
              <select
                value={filters.projectName}
                onChange={(e) => {
                  setFilters((prev) => ({ ...prev, projectName: e.target.value }));
                  setReportsPage(1);
                }}
                className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent py-2.5 pl-2 pr-3 text-sm text-slate-900 outline-none ring-0 focus:ring-0 dark:text-navy-100"
              >
                <option value="">All Projects</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.name}>
                    {project.name}
                  </option>
                ))}
              </select>
            </div>
          </label>

          <label className="group block">
            <span className="sr-only">Date</span>
            <div className="flex items-stretch overflow-hidden rounded-2xl border border-teal-200/80 bg-gradient-to-br from-teal-50/90 to-white shadow-sm transition-[box-shadow,border-color] focus-within:border-teal-400 focus-within:shadow-[0_0_0_3px_rgba(45,212,191,0.22)] dark:border-teal-600/40 dark:from-teal-950/40 dark:to-navy-950 dark:focus-within:border-teal-400 dark:focus-within:shadow-[0_0_0_3px_rgba(45,212,191,0.2)]">
              <span className="flex shrink-0 items-center bg-teal-100/80 px-3 dark:bg-teal-950/50">
                <CalendarDays
                  className="h-4 w-4 text-teal-600 dark:text-teal-300"
                  aria-hidden
                />
              </span>
              <input
                type="date"
                value={filters.date}
                onChange={(e) => {
                  setFilters((prev) => ({ ...prev, date: e.target.value }));
                  setReportsPage(1);
                }}
                className="min-w-0 flex-1 border-0 bg-transparent py-2.5 pl-2 pr-3 text-sm text-slate-900 outline-none ring-0 [color-scheme:light] focus:ring-0 dark:text-navy-100 dark:[color-scheme:dark]"
              />
            </div>
          </label>

          <label className="group block">
            <span className="sr-only">Employee</span>
            <div className="flex items-stretch overflow-hidden rounded-2xl border border-amber-200/85 bg-gradient-to-br from-amber-50/90 to-white shadow-sm transition-[box-shadow,border-color] focus-within:border-amber-400 focus-within:shadow-[0_0_0_3px_rgba(251,191,36,0.28)] dark:border-amber-600/35 dark:from-amber-950/35 dark:to-navy-950 dark:focus-within:border-amber-400 dark:focus-within:shadow-[0_0_0_3px_rgba(251,191,36,0.22)]">
              <span className="flex shrink-0 items-center bg-amber-100/80 px-3 dark:bg-amber-950/45">
                <Search
                  className="h-4 w-4 text-amber-600 dark:text-amber-300"
                  aria-hidden
                />
              </span>
              <input
                type="text"
                value={filters.employee}
                placeholder="Employee name or number…"
                onChange={(e) => {
                  setFilters((prev) => ({ ...prev, employee: e.target.value }));
                  setReportsPage(1);
                }}
                className="min-w-0 flex-1 border-0 bg-transparent py-2.5 pl-2 pr-3 text-sm text-black outline-none ring-0 placeholder:text-black focus:ring-0 dark:text-navy-100 dark:placeholder:text-navy-300"
              />
            </div>
          </label>
        </div>
      </div>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
          {error}
        </p>
      )}

      {isLoading ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white/90 p-10 text-center text-sm text-slate-600 shadow-card backdrop-blur-sm dark:border-navy-700 dark:bg-navy-900/70 dark:text-navy-400">
          Loading reports…
        </div>
      ) : filteredTotal === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 p-10 text-center text-sm text-slate-600 dark:border-navy-600 dark:bg-navy-900/40 dark:text-navy-400">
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
                  className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card dark:border-navy-600 dark:bg-navy-900/80"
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

          <div className="hidden w-full overflow-x-auto rounded-3xl border border-slate-200/80 bg-white shadow-card md:block dark:border-navy-600 dark:bg-navy-900/70">
            <table className="min-w-full divide-y divide-slate-100 bg-white dark:divide-navy-700 dark:bg-navy-900/50">
              <thead className="bg-gradient-to-r from-[#0f3d6b] to-indigo-800 text-left text-xs uppercase tracking-wide text-white">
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
                    <tr key={report.id} className="align-top transition-colors hover:bg-sky-50/60 dark:hover:bg-navy-800/50">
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

          {filteredTotal > 0 && (
            <div className="flex flex-col items-stretch gap-3 rounded-3xl border border-slate-200/80 bg-white/90 px-4 py-3 shadow-card backdrop-blur-sm dark:border-navy-600 dark:bg-navy-900/60 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <p className="text-center text-xs text-navy-600 dark:text-navy-400 sm:text-left">
                Showing{" "}
                <span className="font-semibold text-navy-800 dark:text-navy-200">
                  {(reportsPage - 1) * reportsPageSize + 1}
                </span>
                –
                <span className="font-semibold text-navy-800 dark:text-navy-200">
                  {Math.min(reportsPage * reportsPageSize, filteredTotal)}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-navy-800 dark:text-navy-200">
                  {filteredTotal}
                </span>
              </p>

              <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center sm:gap-4">
                <TablePageSizeControl
                  inputId="admin-dashboard-rows-per-page"
                  value={reportsPageSize}
                  onChange={handleReportsPageSizeChange}
                />

                {totalReportPages > 1 && (
                  <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-end">
                    <button
                      type="button"
                      onClick={() => setReportsPage((p) => Math.max(1, p - 1))}
                      disabled={reportsPage <= 1}
                      className="rounded-lg border border-navy-200 bg-white px-2.5 py-1.5 text-xs font-medium text-navy-800 hover:bg-navy-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-200 dark:hover:bg-navy-700"
                    >
                      Previous
                    </button>

                    {totalReportPages <= 12 ? (
                      Array.from({ length: totalReportPages }, (_, i) => i + 1).map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setReportsPage(num)}
                          className={`min-w-[2rem] rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                            reportsPage === num
                              ? "bg-navy-900 text-white dark:bg-navy-600"
                              : "border border-navy-200 bg-white text-navy-800 hover:bg-navy-50 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-200 dark:hover:bg-navy-700"
                          }`}
                        >
                          {num}
                        </button>
                      ))
                    ) : (
                      <span className="px-2 text-xs font-medium text-navy-700 dark:text-navy-300">
                        Page {reportsPage} / {totalReportPages}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setReportsPage((p) => Math.min(totalReportPages, p + 1))
                      }
                      disabled={reportsPage >= totalReportPages}
                      className="rounded-lg border border-navy-200 bg-white px-2.5 py-1.5 text-xs font-medium text-navy-800 hover:bg-navy-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-200 dark:hover:bg-navy-700"
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
    </>
  );
}
