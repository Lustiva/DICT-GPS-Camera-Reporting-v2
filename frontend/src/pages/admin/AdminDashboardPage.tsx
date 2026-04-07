import axios from "axios";
import { useRef, useEffect, useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { Bell } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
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
            onClick={handlePrint}
            title={
              exportActionCount === 0
                ? "No reports to print"
                : `Print ${exportActionCount} report${exportActionCount === 1 ? "" : "s"}`
            }
            className="rounded-lg bg-blue-500 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-300 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600 dark:focus:ring-blue-600"
            disabled={exportActionCount === 0}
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
      </div>

      {projectStats.length > 0 && (
        <div className="flex flex-wrap gap-2 pb-2 pt-1 sm:gap-3">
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
          onChange={(e) => {
            setFilters((prev) => ({ ...prev, projectName: e.target.value }));
            setReportsPage(1);
          }}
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
          onChange={(e) => {
            setFilters((prev) => ({ ...prev, date: e.target.value }));
            setReportsPage(1);
          }}
          className="rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100"
        />

        <input
          type="text"
          value={filters.employee}
          placeholder="Employee name or No."
          onChange={(e) => {
            setFilters((prev) => ({ ...prev, employee: e.target.value }));
            setReportsPage(1);
          }}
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
      ) : filteredTotal === 0 ? (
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

          <div className="hidden w-full overflow-x-auto rounded-xl border border-navy-200 md:block dark:border-navy-700">
            <table className="min-w-full divide-y divide-navy-200 bg-white dark:divide-navy-700 dark:bg-navy-900">
              <thead className="bg-navy-800 text-left text-xs uppercase tracking-wide text-white dark:bg-navy-800 dark:text-white">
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

          {filteredTotal > 0 && (
            <div className="flex flex-col items-stretch gap-3 rounded-xl border border-navy-200 bg-navy-50 px-3 py-3 dark:border-navy-700 dark:bg-navy-900/40 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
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
  );
}
