import axios from "axios";
import { useRef, useEffect, useCallback, useState, useContext, useMemo } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  Bell,
  CalendarDays,
  Camera,
  FileSpreadsheet,
  Filter,
  FileText,
  FolderKanban,
  Layers,
  Printer,
  Search,
  Users,
  Folder,
  FolderOpen,
  UserCircle,
  ChevronRight,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { AdminHeaderToolbarContext } from "../../context/AdminHeaderToolbarContext";
import { addActivityLog } from "../../lib/adminActivityLog";
import { api, getImageUrl } from "../../lib/api";
import { isSystemAdmin } from "../../lib/adminPermissions";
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
  employeeId?: string;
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
  if (filters.employeeId) params.employeeId = filters.employeeId;
  if (filters.date) {
    params.from = toUtcDateStart(filters.date);
    params.to = toUtcDateEnd(filters.date);
  }
  return params;
}

const REPORTS_PAGE_SIZE_STORAGE_KEY = "dict_admin_reports_page_size";
/** Legacy export uses the same cap as GET /admin/reports?limit= */
const EXPORT_REPORTS_MAX = 5000;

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
  const [totalEmployees, setTotalEmployees] = useState(0);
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
  const [projectCounts, setProjectCounts] = useState<Record<string, number>>({});
  const [employeeCounts, setEmployeeCounts] = useState<Record<string, number>>({});
  
  type DrillDownLevel = "PROJECTS" | "EMPLOYEES" | "REPORTS";
  const [drillDownLevel, setDrillDownLevel] = useState<DrillDownLevel>("PROJECTS");
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<{ id: string; fullName: string } | null>(null);
  const [projectEmployees, setProjectEmployees] = useState<EmployeeProfile[]>([]);
  const [isLoadingEmployees, setIsLoadingEmployees] = useState(false);

  // Initialize drill down level based on role
  useEffect(() => {
    if (user && !isSystemAdmin(user)) {
      setDrillDownLevel("EMPLOYEES");
      // Default to first assigned project if available, or rely on filter empty state
      if (user.assignedProjects?.length) {
        setSelectedProject(user.assignedProjects[0].name);
      }
    }
  }, [user]);

  // Fetch employees when drilling down into a project
  useEffect(() => {
    if (drillDownLevel === "EMPLOYEES" && selectedProject) {
      const loadEmployeesForProject = async () => {
        setIsLoadingEmployees(true);
        try {
          const response = await api.get<{ employees: EmployeeProfile[] }>("/admin/employees", {
            params: { projectName: selectedProject, pageSize: 100 },
          });
          setProjectEmployees(response.data.employees || []);
        } catch (err) {
          console.error("Failed to load employees for project", err);
        } finally {
          setIsLoadingEmployees(false);
        }
      };
      void loadEmployeesForProject();
    }
  }, [drillDownLevel, selectedProject]);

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
          employeeCounts: Record<string, number>;
        }>("/admin/reports", {
          params,
        });
        setReports(response.data.reports ?? []);
        setFilteredTotal(response.data.total ?? 0);
        setTotalReportPages(Math.max(1, response.data.totalPages ?? 1));
        if (response.data.projectCounts) setProjectCounts(response.data.projectCounts);
        if (response.data.employeeCounts) setEmployeeCounts(response.data.employeeCounts);
      } catch (err) {
        if (axios.isAxiosError(err)) {
          setError(err.response?.data?.message || "Failed to load reports.");
        } else {
          setError("Failed to load reports.");
        }
        setReports([]);
        setFilteredTotal(0);
        setTotalReportPages(1);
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
    const loadOverallEmployeeCount = async () => {
      try {
        const response = await api.get<{ total: number }>("/admin/employees", {
          params: { page: "1", pageSize: "1" },
        });
        setTotalEmployees(response.data.total ?? 0);
      } catch {
        // ignore employee count load errors
      }
    };

    loadProjects();
    loadOverallReportCount();
    loadOverallEmployeeCount();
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
            th, td { border: 1px solid #e2e8f0; padding: 8px; text-align: left; }
            th { background: linear-gradient(90deg, #0f3d6b, #3730a3); color: #fff; font-size: 12px; font-weight: 600; letter-spacing: 0.05em; text-transform: uppercase; }
            td { font-size: 11px; }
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

  const totalProjects = useMemo(() => {
    const names = new Set(
      projects
        .map((project) => (project.name || "").trim().toLowerCase())
        .filter(Boolean),
    );
    return names.size;
  }, [projects]);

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

  const handleProjectClick = (projectName: string) => {
    setSelectedProject(projectName);
    setDrillDownLevel("EMPLOYEES");
  };

  const handleEmployeeClick = (employee: { id: string; fullName: string }) => {
    setSelectedEmployee(employee);
    setFilters((prev) => ({
      ...prev,
      projectName: selectedProject || "",
      employee: "",
      employeeId: employee.id
    }));
    setReportsPage(1);
    setDrillDownLevel("REPORTS");
  };

  const handleBreadcrumbClick = (level: DrillDownLevel) => {
    if (level === "PROJECTS") {
      setSelectedProject(null);
      setSelectedEmployee(null);
      setFilters((prev) => ({ ...prev, projectName: "", employee: "", employeeId: undefined }));
      setDrillDownLevel("PROJECTS");
    } else if (level === "EMPLOYEES") {
      setSelectedEmployee(null);
      setFilters((prev) => ({ ...prev, employee: "", employeeId: undefined }));
      setDrillDownLevel("EMPLOYEES");
    }
  };

  return (
    <>
      {headerToolbar}
      <div className="space-y-4">
        {/* Welcome banner */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-900 via-brand-800 to-accent-violet px-4 py-4 sm:px-5 sm:py-4 text-white shadow-soft-xl">
          {/* Decorative background elements */}
          <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl"></div>
          <div className="absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-accent-cyan/20 blur-3xl"></div>
          
          <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div>
              <p className="text-xs font-medium text-brand-200 sm:text-sm">
                {new Date().toLocaleDateString("en-US", {
                  weekday: "long",
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                Report Dashboard
              </h1>
              <p className="mt-1.5 text-sm text-brand-100 max-w-xl leading-snug">
                Welcome back, <span className="font-semibold text-white">{adminLabel}</span>. Here's your overview of all captured reports and field activity.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-3 rounded-xl bg-white/10 px-3 py-2.5 backdrop-blur-md border border-white/20 shadow-glass transition-transform hover:scale-[1.02]">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/20 text-white shadow-inner">
                <Camera className="h-5 w-5" aria-hidden />
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-brand-200 sm:text-xs">
                  Total Reports
                </p>
                <p className="font-display text-xl font-bold leading-none text-white sm:text-2xl">{totalReports}</p>
              </div>
            </div>
          </div>
        </div>

      <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        <div className="flex flex-nowrap gap-3 pt-0">
          <div className="group relative flex min-w-[180px] flex-none flex-col items-start justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-surface-800 to-surface-950 p-4 text-left text-white shadow-soft-xl transition-all duration-300 hover:-translate-y-1 hover:shadow-glass-dark">
            <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/5 blur-2xl transition-transform duration-500 group-hover:scale-150"></div>
            <div className="relative z-10 flex w-full items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-surface-300">
                All Projects
              </span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 shadow-inner backdrop-blur-md">
                <Layers className="h-3.5 w-3.5 text-white" aria-hidden />
              </span>
            </div>
            <div className="relative z-10 mt-3">
              <p className="font-display text-xl font-bold tabular-nums text-white sm:text-2xl">{totalProjects}</p>
              <p className="mt-0.5 text-[10px] font-medium text-surface-400">
                Total projects in system
              </p>
            </div>
          </div>

          <div className="group relative flex min-w-[180px] flex-none flex-col items-start justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600 to-purple-600 p-4 text-left text-white shadow-soft-xl transition-all duration-300 hover:-translate-y-1 hover:shadow-glass">
            <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/10 blur-2xl transition-transform duration-500 group-hover:scale-150"></div>
            <div className="relative z-10 flex w-full items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/95">
                Number of Reports
              </span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/25 shadow-inner backdrop-blur-md">
                <FileText className="h-3.5 w-3.5 text-white" aria-hidden />
              </span>
            </div>
            <div className="relative z-10 mt-3">
              <p className="font-display text-xl font-bold tabular-nums text-white sm:text-2xl">{totalReports}</p>
              <p className="mt-0.5 text-[10px] font-medium text-white/90">
                Total reports in system
              </p>
            </div>
          </div>

          <div className="group relative flex min-w-[180px] flex-none flex-col items-start justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 p-4 text-left text-white shadow-soft-xl transition-all duration-300 hover:-translate-y-1 hover:shadow-glass">
            <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/10 blur-2xl transition-transform duration-500 group-hover:scale-150"></div>
            <div className="relative z-10 flex w-full items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/95">
                Total Employees
              </span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/25 shadow-inner backdrop-blur-md">
                <Users className="h-3.5 w-3.5 text-white" aria-hidden />
              </span>
            </div>
            <div className="relative z-10 mt-3">
              <p className="font-display text-xl font-bold tabular-nums text-white sm:text-2xl">{totalEmployees}</p>
              <p className="mt-0.5 text-[10px] font-medium text-white/90">
                Active and inactive users
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Breadcrumb Navigation */}
      <div className="flex items-center gap-2 px-2 pb-2 text-sm font-medium text-surface-600 dark:text-surface-400">
        <button
          type="button"
          onClick={() => isSystemAdmin(user) ? handleBreadcrumbClick("PROJECTS") : handleBreadcrumbClick("EMPLOYEES")}
          className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
        >
          Dashboard
        </button>
        {drillDownLevel !== "PROJECTS" && selectedProject && (
          <>
            <ChevronRight size={16} className="text-surface-400 shrink-0" aria-hidden />
            <button
              type="button"
              onClick={() => handleBreadcrumbClick("EMPLOYEES")}
              className={`transition-colors truncate max-w-[200px] sm:max-w-xs ${drillDownLevel === "EMPLOYEES" ? "text-surface-900 dark:text-white font-bold cursor-default" : "hover:text-brand-600 dark:hover:text-brand-400"}`}
              disabled={drillDownLevel === "EMPLOYEES"}
              title={selectedProject}
            >
              {selectedProject}
            </button>
          </>
        )}
        {drillDownLevel === "REPORTS" && selectedEmployee && (
          <>
            <ChevronRight size={16} className="text-surface-400 shrink-0" aria-hidden />
            <span className="text-surface-900 dark:text-white font-bold truncate max-w-[200px] sm:max-w-xs" title={selectedEmployee.fullName}>
              {selectedEmployee.fullName}
            </span>
          </>
        )}
      </div>

      {drillDownLevel === "PROJECTS" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-fade-in-up">
          {projects.map(project => {
            const count = projectCounts[project.name] || 0;
            return (
              <button
                key={project.id}
                type="button"
                onClick={() => handleProjectClick(project.name)}
                className="group relative flex flex-col items-start gap-3 rounded-2xl glass-card p-5 text-left transition-all hover:-translate-y-1 hover:shadow-glass hover:ring-2 hover:ring-brand-500/50"
              >
                <div className="flex w-full items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-brand-100 to-brand-50 text-brand-600 shadow-sm dark:from-brand-900/40 dark:to-brand-800/20 dark:text-brand-400">
                    <Folder className="h-6 w-6 transition-transform group-hover:scale-110" aria-hidden />
                  </div>
                  {count > 0 && (
                    <span className="inline-flex items-center rounded-full bg-brand-100 px-2.5 py-1 text-xs font-semibold text-brand-700 dark:bg-brand-500/20 dark:text-brand-300">
                      {count} {count === 1 ? 'Report' : 'Reports'}
                    </span>
                  )}
                </div>
                <div className="w-full">
                  <h3 className="font-display text-lg font-bold text-surface-900 dark:text-white truncate" title={project.name}>{project.name}</h3>
                  <div className="mt-1 flex items-center justify-between text-xs text-surface-500 dark:text-surface-400">
                    <span>Click to view employees</span>
                    <ChevronRight size={14} className="opacity-0 -translate-x-2 transition-all group-hover:opacity-100 group-hover:translate-x-0" aria-hidden />
                  </div>
                </div>
              </button>
            );
          })}
          {projects.length === 0 && (
            <div className="col-span-full py-10 text-center text-surface-500">
              No projects available.
            </div>
          )}
        </div>
      )}

      {drillDownLevel === "EMPLOYEES" && (
        isLoadingEmployees ? (
          <div className="flex min-h-[200px] items-center justify-center rounded-2xl glass-card p-6">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-500 border-t-transparent"></div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-fade-in-up">
            {projectEmployees.map(employee => {
              const count = employeeCounts[employee.id] || 0;
              return (
                <button
                  key={employee.id}
                  type="button"
                  onClick={() => handleEmployeeClick({ id: employee.id, fullName: employee.fullName })}
                  className="group relative flex flex-col items-start gap-3 rounded-2xl glass-card p-5 text-left transition-all hover:-translate-y-1 hover:shadow-glass hover:ring-2 hover:ring-accent-cyan/50"
                >
                  <div className="flex w-full items-center justify-between">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-accent-cyan/20 to-sky-100 text-accent-cyan shadow-sm dark:from-sky-900/40 dark:to-cyan-800/20 dark:text-cyan-400">
                      <UserCircle className="h-6 w-6 transition-transform group-hover:scale-110" aria-hidden />
                    </div>
                    {count > 0 && (
                      <span className="inline-flex items-center rounded-full bg-cyan-100 px-2.5 py-1 text-xs font-semibold text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-300">
                        {count} {count === 1 ? 'Report' : 'Reports'}
                      </span>
                    )}
                  </div>
                  <div className="w-full">
                    <h3 className="font-display text-base font-bold text-surface-900 dark:text-white truncate" title={employee.fullName}>{employee.fullName}</h3>
                    <div className="mt-1 flex items-center justify-between text-xs text-surface-500 dark:text-surface-400">
                      <span className="truncate">{employee.position || 'Employee'}</span>
                      <ChevronRight size={14} className="opacity-0 -translate-x-2 transition-all group-hover:opacity-100 group-hover:translate-x-0" aria-hidden />
                    </div>
                  </div>
                </button>
              );
            })}
            {projectEmployees.length === 0 && (
              <div className="col-span-full py-10 text-center text-surface-500">
                No employees found for this project.
              </div>
            )}
          </div>
        )
      )}

      <div className={drillDownLevel === "REPORTS" ? "block animate-fade-in-up space-y-4" : "hidden"}>
        <div className="relative overflow-hidden rounded-2xl glass-card p-4 md:p-5">
        <div
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-brand-400/20 blur-3xl dark:bg-brand-600/20"
          aria-hidden
        />
        <div className="relative mb-4 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-accent-violet shadow-md">
            <Filter className="h-4 w-4 text-white" aria-hidden />
          </div>
          <h2 className="font-display text-lg font-bold tracking-tight text-surface-900 dark:text-white">
            Search & Filters
          </h2>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <label className="group block">
            <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-surface-800 dark:text-surface-200">Project</span>
            <div className="flex items-stretch overflow-hidden rounded-2xl border border-surface-200 bg-white/50 shadow-sm transition-all focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/10 dark:border-surface-700 dark:bg-surface-800/50">
              <span className="flex shrink-0 items-center bg-surface-100/50 px-4 dark:bg-surface-800/50">
                <FolderKanban
                  className="h-4 w-4 text-brand-500 dark:text-brand-400"
                  aria-hidden
                />
              </span>
              <select
                value={filters.projectName}
                onChange={(e) => {
                  setFilters((prev) => ({ ...prev, projectName: e.target.value }));
                  setReportsPage(1);
                }}
                className="min-w-0 flex-1 cursor-pointer border-0 bg-transparent py-3 pl-2 pr-4 text-sm font-medium text-surface-900 outline-none ring-0 focus:ring-0 dark:text-white"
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
            <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-surface-800 dark:text-surface-200">Date</span>
            <div className="flex items-stretch overflow-hidden rounded-2xl border border-surface-200 bg-white/50 shadow-sm transition-all focus-within:border-accent-cyan focus-within:ring-4 focus-within:ring-accent-cyan/10 dark:border-surface-700 dark:bg-surface-800/50">
              <span className="flex shrink-0 items-center bg-surface-100/50 px-4 dark:bg-surface-800/50">
                <CalendarDays
                  className="h-4 w-4 text-accent-cyan dark:text-accent-cyan"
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
                className="min-w-0 flex-1 border-0 bg-transparent py-3 pl-2 pr-4 text-sm font-medium text-surface-900 outline-none ring-0 [color-scheme:light] focus:ring-0 dark:text-white dark:[color-scheme:dark]"
              />
            </div>
          </label>

          <label className="group block">
            <span className="mb-2 block text-xs font-bold uppercase tracking-wider text-surface-800 dark:text-surface-200">Employee</span>
            <div className="flex items-stretch overflow-hidden rounded-2xl border border-surface-200 bg-white/50 shadow-sm transition-all focus-within:border-accent-amber focus-within:ring-4 focus-within:ring-accent-amber/10 dark:border-surface-700 dark:bg-surface-800/50">
              <span className="flex shrink-0 items-center bg-surface-100/50 px-4 dark:bg-surface-800/50">
                <Search
                  className="h-4 w-4 text-accent-amber dark:text-accent-amber"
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
                className="min-w-0 flex-1 border-0 bg-transparent py-3 pl-2 pr-4 text-sm font-medium text-surface-900 outline-none ring-0 placeholder:text-surface-400 focus:ring-0 dark:text-white dark:placeholder:text-surface-500"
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
        <div className="flex min-h-[320px] items-center justify-center rounded-2xl glass-card p-6">
          <div className="flex flex-col items-center gap-3">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-500 border-t-transparent"></div>
            <p className="text-sm font-medium text-surface-500 dark:text-surface-400">Loading reports...</p>
          </div>
        </div>
      ) : filteredTotal === 0 ? (
        <div className="flex min-h-[280px] flex-col items-center justify-center rounded-2xl glass-card p-6 text-center">
          <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-surface-100 dark:bg-surface-800">
            <Search className="h-8 w-8 text-surface-400" />
          </div>
          <h3 className="font-display text-lg font-semibold text-surface-900 dark:text-white">No reports found</h3>
          <p className="mt-1 text-sm text-surface-500 dark:text-surface-400">Try adjusting your search or filters to find what you're looking for.</p>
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
                  className="group overflow-hidden rounded-2xl glass-card"
                >
                  <div className="flex items-start gap-3 p-3">
                    <div className="mt-1 flex shrink-0 items-center justify-center">
                      <input
                        type="checkbox"
                        checked={selectedReportIds.includes(report.id)}
                        onChange={() => toggleSelectReport(report.id)}
                        className="h-5 w-5 rounded-md border-surface-300 text-brand-600 transition-all focus:ring-brand-500 dark:border-surface-600 dark:bg-surface-800 dark:checked:bg-brand-500"
                      />
                    </div>

                    <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl shadow-sm">
                      <img
                        src={getImageUrl(report.imageUrl)}
                        alt={report.projectName || "Report"}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-display text-sm font-bold text-surface-900 dark:text-white">
                            {report.projectName || "No Project"}
                          </p>
                          <p className="mt-0.5 text-[11px] font-medium text-surface-500 dark:text-surface-400">
                            {new Date(report.capturedAt).toLocaleString()}
                          </p>
                        </div>
                      </div>

                      <p className="mt-2 line-clamp-2 text-xs text-surface-600 dark:text-surface-300">
                        {report.address}
                      </p>
                      
                      <div className="mt-3 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-[9px] font-bold text-brand-700 dark:bg-brand-900/50 dark:text-brand-300">
                            {(employee?.fullName || "U").charAt(0).toUpperCase()}
                          </div>
                          <p className="truncate text-xs font-medium text-surface-700 dark:text-surface-300">
                            {employee?.fullName || "Unknown"}
                          </p>
                        </div>
                        <Link
                          to={`/admin/reports/${report.id}`}
                          className="shrink-0 rounded-xl bg-surface-100 px-3 py-1.5 text-xs font-semibold text-surface-700 transition-colors hover:bg-brand-50 hover:text-brand-600 dark:bg-surface-800 dark:text-surface-300 dark:hover:bg-brand-500/20 dark:hover:text-brand-300"
                        >
                          View
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="hidden w-full overflow-x-auto rounded-2xl glass-card md:block">
            <table className="min-w-full divide-y divide-surface-200 dark:divide-surface-700">
              <thead className="bg-gradient-to-r from-[#0f3d6b] to-indigo-800 text-left">
                <tr>
                  <th className="px-4 py-3 text-left">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      className="h-4 w-4 rounded border-surface-300 text-brand-600 transition-all focus:ring-brand-500 dark:border-surface-600 dark:bg-surface-800 dark:checked:bg-brand-500"
                    />
                  </th>
                  <th className="px-4 py-3 text-left">Photo</th>
                  <th className="px-4 py-3 text-left">Project</th>
                  <th className="px-4 py-3 text-left">Captured At</th>
                  <th className="px-4 py-3 text-center">Address</th>
                  <th className="px-4 py-3 text-left">Captured By</th>
                  <th className="px-4 py-3 text-center whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-100 dark:divide-surface-800">
                {reports.map((report) => {
                  const employee =
                    typeof report.employee === "string"
                      ? null
                      : (report.employee as EmployeeProfile);

                  return (
                    <tr key={report.id} className="group transition-colors hover:bg-surface-50/50 dark:hover:bg-surface-800/50">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedReportIds.includes(report.id)}
                          onChange={() => toggleSelectReport(report.id)}
                          className="h-4 w-4 rounded border-surface-300 text-brand-600 transition-all focus:ring-brand-500 dark:border-surface-600 dark:bg-surface-800 dark:checked:bg-brand-500"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="relative h-14 w-20 overflow-hidden rounded-xl shadow-sm">
                          <img
                            src={getImageUrl(report.imageUrl)}
                            alt={report.projectName || "Report"}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium text-surface-900 dark:text-white">
                        {report.projectName || "No Project"}
                      </td>
                      <td className="px-4 py-3 text-surface-600 dark:text-surface-300">
                        {new Date(report.capturedAt).toLocaleString()}
                      </td>
                      <td className="max-w-xs px-4 py-3 text-center text-surface-600 dark:text-surface-300">
                        <p className="truncate" title={report.address}>{report.address}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700 dark:bg-brand-900/50 dark:text-brand-300">
                            {(employee?.fullName || "U").charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-surface-900 dark:text-white">
                              {employee?.fullName || "Unknown"}
                            </p>
                            <p className="truncate text-[10px] text-surface-500 dark:text-surface-400">
                              {employee?.employeeNo || "N/A"}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <Link
                          to={`/admin/reports/${report.id}`}
                          className="inline-flex min-w-[88px] items-center justify-center rounded-xl bg-surface-100 px-4 py-2 text-sm font-semibold text-surface-700 shadow-sm transition-all hover:bg-surface-200 dark:bg-surface-700 dark:text-surface-200 dark:hover:bg-surface-600"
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
            <div className="flex flex-col items-stretch gap-3 rounded-2xl glass-card px-4 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <p className="text-center text-sm text-surface-600 dark:text-surface-400 sm:text-left">
                Showing{" "}
                <span className="font-semibold text-surface-900 dark:text-white">
                  {(reportsPage - 1) * reportsPageSize + 1}
                </span>
                –
                <span className="font-semibold text-surface-900 dark:text-white">
                  {Math.min(reportsPage * reportsPageSize, filteredTotal)}
                </span>{" "}
                of{" "}
                <span className="font-semibold text-surface-900 dark:text-white">
                  {filteredTotal}
                </span>
              </p>

              <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
                <TablePageSizeControl
                  inputId="admin-dashboard-rows-per-page"
                  value={reportsPageSize}
                  onChange={handleReportsPageSizeChange}
                />

                {totalReportPages > 1 && (
                  <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-end">
                    <button
                      type="button"
                      onClick={() => setReportsPage((p) => Math.max(1, p - 1))}
                      disabled={reportsPage <= 1}
                      className="rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm font-medium text-surface-700 transition-all hover:bg-surface-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-surface-700 dark:bg-surface-800 dark:text-surface-300 dark:hover:bg-surface-700"
                    >
                      Prev
                    </button>

                    {totalReportPages <= 7 ? (
                      Array.from({ length: totalReportPages }, (_, i) => i + 1).map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setReportsPage(num)}
                          className={`min-w-[2.5rem] rounded-xl px-3 py-2 text-sm font-semibold transition-all ${
                            reportsPage === num
                              ? "bg-brand-600 text-white shadow-md"
                              : "border border-surface-200 bg-white text-surface-700 hover:bg-surface-50 dark:border-surface-700 dark:bg-surface-800 dark:text-surface-300 dark:hover:bg-surface-700"
                          }`}
                        >
                          {num}
                        </button>
                      ))
                    ) : (
                      <span className="px-3 text-sm font-medium text-surface-600 dark:text-surface-400">
                        Page {reportsPage} of {totalReportPages}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setReportsPage((p) => Math.min(totalReportPages, p + 1))
                      }
                      disabled={reportsPage >= totalReportPages}
                      className="rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm font-medium text-surface-700 transition-all hover:bg-surface-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-surface-700 dark:bg-surface-800 dark:text-surface-300 dark:hover:bg-surface-700"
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
    </div>
    </>
  );
}
