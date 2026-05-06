import axios from "axios";
import { useEffect, useCallback, useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarDays,
  FileSpreadsheet,
  Filter,
  FolderKanban,
  Printer,
  Search,
  Folder,
  FolderOpen,
  UserCircle,
  ChevronRight,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { addActivityLog } from "../../lib/adminActivityLog";
import { api, getImageUrl } from "../../lib/api";
import { isSystemAdmin } from "../../lib/adminPermissions";
import {
  readStoredTablePageSize,
  writeStoredTablePageSize,
} from "../../lib/tablePageSize";
import type { EmployeeProfile, Project, Report } from "../../types";
import TablePageSizeControl from "../../components/TablePageSizeControl";

function getInitials(fullName: string) {
  const pieces = fullName.trim().split(/\s+/).filter(Boolean);
  if (pieces.length === 0) return "?";
  if (pieces.length === 1) return pieces[0].slice(0, 2).toUpperCase();
  return `${pieces[0][0] ?? ""}${pieces[1][0] ?? ""}`.toUpperCase();
}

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

export default function AdminReportsPage() {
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
  const [projects, setProjects] = useState<Project[]>([]);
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
  const [projectSearch, setProjectSearch] = useState("");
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
    // Only fetch reports when the user is actually viewing the REPORTS level
    // and a specific employee has been selected. This prevents stale data from
    // a previous employee flashing when navigating between folders.
    if (drillDownLevel !== "REPORTS" || !filters.employeeId) return;
    void loadReports(filters, reportsPage, reportsPageSize);
    // filters fields listed explicitly so we don't depend on object identity
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    drillDownLevel,
    filters.projectName,
    filters.employee,
    filters.date,
    filters.employeeId,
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

    void loadProjects();
    const interval = setInterval(loadProjects, 15000);
    return () => clearInterval(interval);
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

    // 1. Group reports by employee
    const reportsByEmployee = new Map<string, Report[]>();
    const employees: EmployeeProfile[] = [];
    const employeeIds: string[] = [];

    sourceReports.forEach(report => {
      const emp = typeof report.employee === "string" ? null : (report.employee as EmployeeProfile);
      const empId = emp?.id || "unknown";
      if (!reportsByEmployee.has(empId)) {
        reportsByEmployee.set(empId, []);
        if (emp) {
          employees.push(emp);
          employeeIds.push(empId);
        }
      }
      reportsByEmployee.get(empId)?.push(report);
    });

    // If no employees found (all reports have string IDs), fallback to one big group
    if (employeeIds.length === 0) {
      employeeIds.push("all");
      reportsByEmployee.set("all", sourceReports);
    }

    // 2. Prepare Data Structure
    const maxRows = Math.max(...Array.from(reportsByEmployee.values()).map(r => r.length));
    const numEmployees = employeeIds.length;
    const spacerColumns = ["", ""];

    const finalRows: string[][] = [];

    // Header Rows (1 to 6) - ONLY ONCE
    const reportHeaderMetadata = [
      ["Republic of the Philippines"],
      ["Department of Information and Communications Technology"],
      ["GPS Camera Reporting System - Official Report"],
      [`Project: ${selectedProject || "All Projects"}`],
      [`Generated on: ${new Date().toLocaleString()}`],
      [], // Empty row
    ];

    for (let i = 0; i < 6; i++) {
      const combinedHeaderRow: string[] = [];
      employeeIds.forEach((empId, idx) => {
        if (idx === 0) {
          combinedHeaderRow.push(...reportHeaderMetadata[i]);
        } else {
          // Empty cells for other employee columns (9 columns)
          combinedHeaderRow.push("", "", "", "", "", "", "", "", "");
        }
        if (idx < numEmployees - 1) {
          combinedHeaderRow.push(...spacerColumns);
        }
      });
      finalRows.push(combinedHeaderRow);
    }

    // Table Header Row (Row 7) - REPEATED
    const tableHeaderRow: string[] = [];
    employeeIds.forEach((empId, idx) => {
      tableHeaderRow.push("No.", "Project", "Employee Name", "Employee No.", "Position", "Captured At", "Address", "Latitude", "Longitude");
      if (idx < numEmployees - 1) {
        tableHeaderRow.push(...spacerColumns);
      }
    });
    finalRows.push(tableHeaderRow);

    // Data Rows (8 onwards)
    for (let r = 0; r < maxRows; r++) {
      const combinedDataRow: string[] = [];
      employeeIds.forEach((empId, idx) => {
        const reports = reportsByEmployee.get(empId) || [];
        const report = reports[r];
        if (report) {
          const emp = typeof report.employee === "string" ? null : (report.employee as EmployeeProfile);
          combinedDataRow.push(
            String(r + 1),
            report.projectName || "No Project",
            emp?.fullName || "Unknown",
            emp?.employeeNo || "N/A",
            emp?.position || "N/A",
            new Date(report.capturedAt).toLocaleString(),
            report.address,
            String(report.lat),
            String(report.lng)
          );
        } else {
          // Fill with empty strings for this employee's block
          combinedDataRow.push("", "", "", "", "", "", "", "", "");
        }

        if (idx < numEmployees - 1) {
          combinedDataRow.push(...spacerColumns);
        }
      });
      finalRows.push(combinedDataRow);
    }

    // 4. Combine and Export
    const csvContent = finalRows
      .map((row) =>
        row
          .map((value) => `"${String(value).replace(/"/g, '""')}"`)
          .join(","),
      )
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const fileName = `${(selectedProject || "All_Projects").replace(/\s+/g, "_")}_${new Date().toLocaleDateString("en-CA")}.csv`;
    link.setAttribute("download", fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    addActivityLog(
      `Downloaded multi-column reports CSV (${sourceReports.length} records)`,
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

        return [
          `<tr>`,
          `<td>${index + 1}</td>`,
          `<td>${report.projectName || "No Project"}</td>`,
          `<td>${employee?.fullName || "Unknown"}</td>`,
          `<td>${employee?.employeeNo || "N/A"}</td>`,
          `<td>${employee?.position || "N/A"}</td>`,
          `<td>${new Date(report.capturedAt).toLocaleString()}</td>`,
          `<td>${report.address}</td>`,
          `<td>${report.lat}</td>`,
          `<td>${report.lng}</td>`,
          `</tr>`,
        ].join("");
      })
      .join("");

    const html = `
      <html>
        <head>
          <title>DICT GPS Camera Report - ${selectedProject || "General"}</title>
          <style>
            @media print {
              @page { margin: 2cm; }
              body { -webkit-print-color-adjust: exact; }
            }
            body { 
              font-family: "Inter", system-ui, -apple-system, sans-serif; 
              color: #1e293b;
              line-height: 1.5;
              margin: 0;
              padding: 40px;
            }
            .header {
              display: flex;
              align-items: center;
              gap: 24px;
              border-bottom: 2px solid #0f172a;
              padding-bottom: 24px;
              margin-bottom: 32px;
            }
            .header img {
              height: 70px;
              width: auto;
            }
            .header-text h1 {
              margin: 0;
              font-size: 14px;
              text-transform: uppercase;
              letter-spacing: 0.05em;
              color: #64748b;
            }
            .header-text h2 {
              margin: 4px 0 0;
              font-size: 20px;
              color: #0f172a;
              font-weight: 800;
            }
            .report-meta {
              display: flex;
              justify-content: space-between;
              align-items: flex-end;
              margin-bottom: 24px;
            }
            .report-title {
              margin: 0;
              font-size: 24px;
              color: #1e293b;
              font-weight: 700;
            }
            .meta-info {
              text-align: right;
              font-size: 12px;
              color: #64748b;
            }
            table { 
              width: 100%; 
              border-collapse: collapse; 
              font-size: 11px;
              box-shadow: 0 1px 3px rgba(0,0,0,0.1);
            }
            th { 
              background-color: #0f172a; 
              color: white; 
              font-weight: 600; 
              text-align: left; 
              padding: 12px 8px;
              text-transform: uppercase;
              letter-spacing: 0.02em;
            }
            td { 
              border-bottom: 1px solid #e2e8f0; 
              padding: 10px 8px; 
            }
            tr:nth-child(even) { background-color: #f8fafc; }
            .footer {
              margin-top: 40px;
              padding-top: 20px;
              border-top: 1px solid #e2e8f0;
              font-size: 10px;
              color: #94a3b8;
              text-align: center;
            }
          </style>
        </head>
        <body>
          <div class="header">
            <img src="/dict-logo.png" alt="DICT Logo">
            <div class="header-text">
              <h1>Republic of the Philippines</h1>
              <h2>Department of Information and Communications Technology</h2>
            </div>
          </div>
          
          <div class="report-meta">
            <div>
              <h3 class="report-title">Field Activity Report</h3>
              <p style="margin: 4px 0 0; color: #64748b; font-size: 14px;">
                Project: <strong>${selectedProject || "All Projects"}</strong>
                ${selectedEmployee ? ` | Employee: <strong>${selectedEmployee.fullName}</strong>` : ""}
              </p>
            </div>
            <div class="meta-info">
              <p style="margin: 0;">Generated on: ${new Date().toLocaleString()}</p>
              <p style="margin: 4px 0 0;">Total Records: ${sourceReports.length}</p>
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th style="width: 40px;">No.</th>
                <th>Project</th>
                <th>Employee Name</th>
                <th>Employee No.</th>
                <th>Position</th>
                <th>Captured At</th>
                <th>Address</th>
                <th style="width: 70px;">Lat</th>
                <th style="width: 70px;">Lng</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <div class="footer">
            <p>DICT GPS Camera Reporting System - Confidential & Official Record</p>
            <p style="margin-top: 4px;">&copy; ${new Date().getFullYear()} Department of Information and Communications Technology</p>
          </div>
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

  const handleProjectClick = (projectName: string) => {
    // Clear employees list so stale data from a previously viewed project doesn't flash
    setProjectEmployees([]);
    setSelectedProject(projectName);
    setFilters({
      projectName,
      employee: "",
      employeeId: undefined,
      date: "",
    });
    setDrillDownLevel("EMPLOYEES");
  };

  const handleEmployeeClick = (employee: { id: string; fullName: string }) => {
    // Clear reports immediately so the old employee's reports don't flash
    setReports([]);
    setFilteredTotal(0);
    setReportsPage(1);
    setSelectedEmployee(employee);
    setFilters({
      projectName: selectedProject || "",
      employee: "",
      employeeId: employee.id,
      date: "",
    });
    setDrillDownLevel("REPORTS");
  };

  // Fetch total count for project when at EMPLOYEES level for exporting
  useEffect(() => {
    if (drillDownLevel === "EMPLOYEES" && selectedProject) {
      const fetchProjectTotal = async () => {
        try {
          const res = await api.get<{ total: number }>("/admin/reports", {
            params: { projectName: selectedProject, countOnly: "1" },
          });
          setFilteredTotal(res.data.total ?? 0);
        } catch {
          // ignore
        }
      };
      void fetchProjectTotal();
    }
  }, [drillDownLevel, selectedProject]);

  const handleBreadcrumbClick = (level: DrillDownLevel) => {
    if (level === "PROJECTS") {
      setSelectedProject(null);
      setSelectedEmployee(null);
      setProjectEmployees([]);
      setReports([]);
      setFilteredTotal(0);
      setFilters({ projectName: "", employee: "", date: "", employeeId: undefined });
      setDrillDownLevel("PROJECTS");
    } else if (level === "EMPLOYEES") {
      setSelectedEmployee(null);
      setReports([]);
      setFilteredTotal(0);
      setFilters((prev) => ({ ...prev, employee: "", employeeId: undefined }));
      setDrillDownLevel("EMPLOYEES");
    }
  };

  /** Square icon buttons (same width × height) */
  const headerToolbarBtnClass =
    "relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg p-0 shadow-sm focus:outline-none focus:ring-1 disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <>
      {/* Page Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between px-2">
        <div>
          {/* Breadcrumb Navigation */}
          <div className="flex items-center gap-2 text-sm font-medium text-surface-600 dark:text-surface-400">
            <button
              type="button"
              onClick={() => isSystemAdmin(user) ? handleBreadcrumbClick("PROJECTS") : handleBreadcrumbClick("EMPLOYEES")}
              className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
            >
              Reports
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
            <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-surface-900 dark:text-white">
              Project Folders
            </h1>
          )}
        </div>

        {drillDownLevel === "PROJECTS" ? (
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-surface-400" aria-hidden />
              <input
                type="text"
                placeholder="Search projects..."
                value={projectSearch}
                onChange={(e) => setProjectSearch(e.target.value)}
                className="h-10 w-full sm:w-64 rounded-xl border border-surface-200 bg-white/50 pl-9 pr-4 text-sm focus:border-brand-500 focus:ring-brand-500 dark:border-surface-700 dark:bg-surface-800/50 dark:text-white transition-colors"
              />
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2">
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
              className={`${headerToolbarBtnClass} h-10 w-10 bg-gradient-to-br from-amber-500 to-yellow-500 text-white hover:from-amber-600 hover:to-yellow-600 focus:ring-amber-300 shadow-md`}
              disabled={exportActionCount === 0}
            >
              <FileSpreadsheet className="h-5 w-5" strokeWidth={2.25} aria-hidden />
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
              className={`${headerToolbarBtnClass} h-10 w-10 bg-gradient-to-br from-sky-500 to-blue-600 text-white hover:from-sky-600 hover:to-blue-700 focus:ring-sky-300 shadow-md`}
              disabled={exportActionCount === 0}
            >
              <Printer className="h-5 w-5" strokeWidth={2.25} aria-hidden />
            </button>
          </div>
        )}
      </div>

      {drillDownLevel === "PROJECTS" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-fade-in-up">
          {projects.filter(p => p.name.toLowerCase().includes(projectSearch.toLowerCase())).map((project, idx) => {
            const count = projectCounts[project.name] || 0;
            return (
              <button
                key={project.id}
                type="button"
                onClick={() => handleProjectClick(project.name)}
                className="group relative flex flex-col items-start gap-3 rounded-2xl bg-white/70 dark:bg-surface-900/70 p-5 text-left transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_8px_30px_rgb(0,0,0,0.12)] dark:hover:shadow-[0_8px_30px_rgba(139,92,246,0.15)] border border-surface-200/50 dark:border-surface-700/50 overflow-hidden backdrop-blur-xl"
              >
                {/* Thin top colored border based on index to add unique accent */}
                <div className={`absolute left-0 top-0 h-1 w-full opacity-70 ${idx % 4 === 0 ? "bg-purple-500" :
                  idx % 4 === 1 ? "bg-cyan-500" :
                    idx % 4 === 2 ? "bg-amber-500" : "bg-brand-500"
                  }`}></div>

                {/* Radial gradient background accent on hover */}
                <div className={`absolute -right-10 -top-10 h-32 w-32 rounded-full blur-3xl transition-transform duration-500 group-hover:scale-150 ${idx % 4 === 0 ? "bg-purple-500/10 dark:bg-purple-500/20" :
                  idx % 4 === 1 ? "bg-cyan-500/10 dark:bg-cyan-500/20" :
                    idx % 4 === 2 ? "bg-amber-500/10 dark:bg-amber-500/20" : "bg-brand-500/10 dark:bg-brand-500/20"
                  }`}></div>

                <div className="relative z-10 flex w-full items-center justify-between">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-surface-100 dark:bg-surface-800 text-surface-500 dark:text-surface-400 shadow-sm transition-colors duration-300 group-hover:bg-purple-50 group-hover:text-purple-500 dark:group-hover:bg-purple-900/30 dark:group-hover:text-purple-400">
                    <Folder className="h-6 w-6 transition-transform duration-300 group-hover:scale-110" aria-hidden />
                  </div>
                  {count > 0 && (
                    <span className="inline-flex items-center rounded-full bg-purple-100/80 px-2.5 py-1 text-[10px] font-bold text-purple-700 dark:bg-purple-500/20 dark:text-purple-300 backdrop-blur-sm shadow-sm transition-colors group-hover:bg-purple-200/80 dark:group-hover:bg-purple-500/30">
                      {count} {count === 1 ? 'REPORT' : 'REPORTS'}
                    </span>
                  )}
                </div>

                <div className="relative z-10 w-full mt-2">
                  <h3 className="font-display text-lg font-bold text-surface-900 dark:text-white truncate group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors" title={project.name}>{project.name}</h3>
                  <p className="mt-1 text-[10px] text-surface-500 dark:text-surface-400">
                    {project.lastUpdated
                      ? `Last updated: ${new Date(project.lastUpdated).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
                      : "No reports yet"}
                  </p>

                  <div className="mt-4 flex items-center justify-between">
                    <div className="flex -space-x-2">
                      {project.employees && project.employees.length > 0 ? (
                        <>
                          {project.employees.slice(0, 3).map((emp, i) => (
                            <div
                              key={i}
                              className="inline-flex h-6 w-6 items-center justify-center overflow-hidden rounded-full bg-brand-100 text-[9px] font-bold text-brand-700 ring-2 ring-white dark:bg-brand-900/50 dark:text-brand-300 dark:ring-surface-900"
                              title={emp.fullName}
                            >
                              {emp.profileImageUrl ? (
                                <img
                                  src={getImageUrl(emp.profileImageUrl)}
                                  alt={emp.fullName}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                getInitials(emp.fullName)
                              )}
                            </div>
                          ))}
                          {project.totalEmployees && project.totalEmployees > 3 ? (
                            <div
                              className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-surface-100 text-[9px] font-bold text-surface-600 ring-2 ring-white dark:bg-surface-800 dark:text-surface-300 dark:ring-surface-900"
                              title={`${project.totalEmployees - 3} more employees`}
                            >
                              +{project.totalEmployees - 3}
                            </div>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-[10px] text-surface-400">No employees assigned</span>
                      )}
                    </div>
                    <ChevronRight size={16} className="text-surface-400 opacity-0 -translate-x-2 transition-all group-hover:opacity-100 group-hover:translate-x-0 group-hover:text-purple-500" aria-hidden />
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
          <div className="relative mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-accent-violet shadow-md">
                <Filter className="h-4 w-4 text-white" aria-hidden />
              </div>
              <h2 className="font-display text-lg font-bold tracking-tight text-surface-900 dark:text-white">
                Search & Filters
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {/* Buttons moved to top header */}
            </div>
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
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = "https://placehold.co/400x400/e2e8f0/64748b?text=No+Image";
                          }}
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
                <thead className="bg-[#0f3d6b] text-left text-white">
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
                    <th className="sticky right-0 z-20 bg-[#0f3d6b] px-4 py-3 text-center whitespace-nowrap shadow-[-8px_0_12px_-6px_rgba(0,0,0,0.2)]">Action</th>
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
                              onError={(e) => {
                                (e.target as HTMLImageElement).src = "https://placehold.co/400x400/e2e8f0/64748b?text=No+Image";
                              }}
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3 font-medium text-surface-900 dark:text-white max-w-[100px] sm:max-w-[150px] truncate">
                          {report.projectName || "No Project"}
                        </td>
                        <td className="px-4 py-3 text-surface-600 dark:text-surface-300 whitespace-nowrap">
                          {new Date(report.capturedAt).toLocaleString()}
                        </td>
                        <td className="max-w-[120px] sm:max-w-[180px] lg:max-w-xs px-4 py-3 text-center text-surface-600 dark:text-surface-300">
                          <p className="truncate" title={report.address}>{report.address}</p>
                        </td>
                        <td className="px-4 py-3 max-w-[120px] sm:max-w-[160px]">
                          <div className="flex items-center gap-2">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700 dark:bg-brand-900/50 dark:text-brand-300">
                              {(employee?.fullName || "U").charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-medium text-surface-900 dark:text-white">
                                {employee?.fullName || "Unknown"}
                              </p>
                              <p className="truncate text-[10px] text-surface-500 dark:text-surface-400">
                                {employee?.employeeNo || "N/A"}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="sticky right-0 z-10 bg-white px-4 py-3 text-center whitespace-nowrap shadow-[-12px_0_15px_-10px_rgba(0,0,0,0.1)] group-hover:bg-surface-50 dark:bg-surface-900 dark:group-hover:bg-surface-800">
                          <Link
                            to={`/admin/reports/${report.id}`}
                            className="inline-flex min-w-[88px] items-center justify-center rounded-xl bg-[#0f3d6b] px-4 py-2 text-sm font-semibold text-white shadow-md transition-all hover:bg-indigo-900 hover:shadow-lg active:scale-95"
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
                            className={`min-w-[2.5rem] rounded-xl px-3 py-2 text-sm font-semibold transition-all ${reportsPage === num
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
