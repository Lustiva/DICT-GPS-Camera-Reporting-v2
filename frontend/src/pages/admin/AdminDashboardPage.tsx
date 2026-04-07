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

const REPORT_HEADER_PUBLIC_PATH = "/report-header.png";
const REPORT_FOOTER_PUBLIC_PATH = "/report-footer.png";

function escapeHtml(text: unknown): string {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Embedded data URLs work in print windows and saved HTML; relative /public URLs often do not. */
async function loadReportBrandingDataUrls(): Promise<{
  header: string;
  footer: string;
} | null> {
  const origin = window.location.origin;
  try {
    const [headerRes, footerRes] = await Promise.all([
      fetch(`${origin}${REPORT_HEADER_PUBLIC_PATH}`),
      fetch(`${origin}${REPORT_FOOTER_PUBLIC_PATH}`),
    ]);
    if (!headerRes.ok || !footerRes.ok) return null;
    const [headerBlob, footerBlob] = await Promise.all([
      headerRes.blob(),
      footerRes.blob(),
    ]);
    const [header, footer] = await Promise.all([
      blobToDataUrl(headerBlob),
      blobToDataUrl(footerBlob),
    ]);
    return { header, footer };
  } catch {
    return null;
  }
}

function buildReportsExportHtml(
  sourceReports: Report[],
  branding: { header: string; footer: string } | null,
): string {
  const rowsHtml = sourceReports
    .map((report, index) => {
      const employee =
        typeof report.employee === "string"
          ? null
          : (report.employee as EmployeeProfile);

      return `
          <tr>
            <td>${index + 1}</td>
            <td>${escapeHtml(report.projectName || "No Project")}</td>
            <td>${escapeHtml(new Date(report.capturedAt).toLocaleString())}</td>
            <td>${escapeHtml(report.address ?? "")}</td>
            <td>${escapeHtml(employee?.fullName || "Unknown")}</td>
            <td>${escapeHtml(employee?.employeeNo || "N/A")}</td>
          </tr>
        `;
    })
    .join("");

  const headerBlock = branding
    ? `<div class="report-banner report-header"><img src="${branding.header}" alt="DICT Region 2 header" /></div>`
    : "";
  const footerBlock = branding
    ? `<div class="report-banner report-footer"><img src="${branding.footer}" alt="DICT Region 2 footer" /></div>`
    : "";

  return `
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Reports</title>
          <style>
            html, body { background: #ffffff; color: #0f172a; }
            body { font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; padding: 16px; margin: 0; }
            .report-banner { width: 100%; text-align: center; margin: 0 0 12px; background: #ffffff; }
            .report-header img,
            .report-footer img {
              display: inline-block;
              max-width: min(100%, 520px);
              max-height: 72px;
              width: auto;
              height: auto;
              object-fit: contain;
              vertical-align: middle;
            }
            .report-header { page-break-after: avoid; break-after: avoid-page; }
            .report-footer {
              margin: 20px 0 0;
              page-break-inside: avoid;
              break-inside: avoid;
              background: #ffffff;
            }
            h2 { font-size: 1.1rem; margin: 0 0 12px; page-break-after: avoid; break-after: avoid; }
            table { width: 100%; border-collapse: collapse; page-break-inside: auto; }
            thead { display: table-header-group; }
            tbody tr {
              page-break-inside: avoid;
              break-inside: avoid;
            }
            th, td { border: 1px solid #e2e8f0; padding: 8px; font-size: 11px; text-align: left; vertical-align: top; }
            th { background-color: #f1f5f9; }
            @media print {
              html, body { background: #ffffff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
              body { padding: 8px; }
              .report-header { margin-bottom: 10px; }
              thead { display: table-header-group; }
              tbody { display: table-row-group; }
            }
          </style>
        </head>
        <body>
          ${headerBlock}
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
          ${footerBlock}
        </body>
      </html>
    `;
}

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

    const branding = await loadReportBrandingDataUrls();
    const htmlDoc = buildReportsExportHtml(sourceReports, branding);
    const htmlBlob = new Blob([htmlDoc], { type: "text/html;charset=utf-8" });
    const htmlUrl = URL.createObjectURL(htmlBlob);
    const htmlLink = document.createElement("a");
    htmlLink.href = htmlUrl;
    htmlLink.setAttribute("download", "reports.html");
    document.body.appendChild(htmlLink);
    htmlLink.click();
    document.body.removeChild(htmlLink);
    URL.revokeObjectURL(htmlUrl);

    const csvBlob = new Blob([csvContent], {
      type: "text/csv;charset=utf-8;",
    });
    const scheduleCsv = () => {
      const url = URL.createObjectURL(csvBlob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "reports.csv");
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    };
    window.setTimeout(scheduleCsv, 400);

    addActivityLog(
      `Downloaded reports (${sourceReports.length} ${sourceReports.length === 1 ? "report" : "reports"}) as HTML (with letterhead) and CSV`,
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

    const branding = await loadReportBrandingDataUrls();
    const html = buildReportsExportHtml(sourceReports, branding);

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

  const exportActionDescription =
    selectedReportIds.length > 0
      ? selectedReportIds.length === 1
        ? "Download and print will include 1 selected report."
        : `Download and print will include ${selectedReportIds.length} selected reports.`
      : filteredTotal === 0
        ? "No reports match your filters — nothing to download or print."
        : filteredTotal > EXPORT_REPORTS_MAX
          ? `Download and print will include up to ${EXPORT_REPORTS_MAX} reports (${filteredTotal} match your filters; export is limited to ${EXPORT_REPORTS_MAX}).`
          : filteredTotal === 1
            ? "Download and print will include 1 report matching your filters."
            : `Download and print will include all ${filteredTotal} reports matching your filters.`;

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
        <h1 className="text-xl font-semibold text-navy-950 dark:text-white">Report Dashboard</h1>
        <div className="flex w-full flex-col items-stretch gap-1.5 sm:w-auto sm:items-end">
          <p className="text-right text-[11px] leading-snug text-navy-600 dark:text-navy-400 sm:max-w-xs">
            {exportActionDescription}
          </p>
          <div className="flex flex-wrap items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={handleDownloadExcel}
            title={
              exportActionCount === 0
                ? "No reports to export"
                : `Download ${exportActionCount} report${exportActionCount === 1 ? "" : "s"} as HTML (DICT header/footer) and CSV`
            }
            className="rounded-lg bg-yellow-500 px-3 py-2 text-xs font-semibold text-white hover:bg-yellow-600 focus:outline-none focus:ring-2 focus:ring-yellow-300 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-yellow-400 dark:hover:bg-yellow-500 dark:focus:ring-yellow-500"
            disabled={exportActionCount === 0}
          >
            Download Excel
          </button>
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

      {projectStats.length > 0 && (
        <div className="flex flex-wrap gap-3 pb-2 pt-0">
          <div className="group relative flex min-w-[140px] flex-none flex-col items-start justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-surface-800 to-surface-950 p-4 text-left text-white shadow-soft-xl transition-all duration-300 hover:-translate-y-1 hover:shadow-glass-dark">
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
              <p className="font-display text-xl font-bold tabular-nums text-white sm:text-2xl">{totalReportsLabel}</p>
              <p className="mt-0.5 text-[10px] font-medium text-surface-400">
                Total reports in system
              </p>
            </div>
          </div>
          {projectStats.map((stat, i) => {
            const grad = PROJECT_CARD_GRADIENTS[i % PROJECT_CARD_GRADIENTS.length];
            const Icon = PROJECT_CARD_ICONS[i % PROJECT_CARD_ICONS.length];
            return (
              <div
                key={stat.id}
                className={`group relative flex min-w-[140px] flex-none flex-col items-start justify-between overflow-hidden rounded-2xl bg-gradient-to-br p-4 text-left text-white shadow-soft-xl transition-all duration-300 hover:-translate-y-1 hover:shadow-glass ${grad}`}
              >
                <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/10 blur-2xl transition-transform duration-500 group-hover:scale-150"></div>
                <div className="relative z-10 flex w-full items-start justify-between gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-white drop-shadow-sm sm:text-xs">
                    Project
                  </span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/25 shadow-inner backdrop-blur-md">
                    <Icon className="h-3.5 w-3.5 text-white" aria-hidden />
                  </span>
                </div>
                <div className="relative z-10 mt-3 w-full">
                  <p className="truncate font-display text-sm font-bold text-white drop-shadow-sm" title={stat.name || "No Project"}>
                    {stat.name || "No Project"}
                  </p>
                  <p className="font-display text-xl font-bold tabular-nums text-white sm:text-2xl">{stat.count}</p>
                  <p className="mt-0.5 text-[10px] font-medium text-white/90">
                    report{stat.count === 1 ? "" : "s"} filtered
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}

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
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-surface-500 dark:text-surface-400">Project</span>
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
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-surface-500 dark:text-surface-400">Date</span>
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
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-surface-500 dark:text-surface-400">Employee</span>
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
              <thead className="bg-surface-50/50 dark:bg-surface-800/50">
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
                  <th className="px-4 py-3 text-left">Address</th>
                  <th className="px-4 py-3 text-left">Captured By</th>
                  <th className="px-4 py-3 text-right">Action</th>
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
                      <td className="max-w-xs px-4 py-3 text-surface-600 dark:text-surface-300">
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
                      <td className="px-4 py-3 text-right">
                        <Link
                          to={`/admin/reports/${report.id}`}
                          className="inline-flex items-center justify-center rounded-xl bg-surface-100 px-4 py-2 text-sm font-semibold text-surface-700 transition-all hover:bg-brand-50 hover:text-brand-600 dark:bg-surface-800 dark:text-surface-300 dark:hover:bg-brand-500/20 dark:hover:text-brand-300"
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
    </>
  );
}
