import axios from "axios";
import { CheckCircle2, Eye, SquarePen, Trash2, Users, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { isSystemAdmin } from "../../lib/adminPermissions";
import { dedupeProjectsByName } from "../../lib/projectPicker";
import AdminPageTitleBanner from "../../components/AdminPageTitleBanner";
import AdminTablePaginationFooter from "../../components/AdminTablePaginationFooter";
import { addActivityLog } from "../../lib/adminActivityLog";
import { api, getImageUrl } from "../../lib/api";
import {
  readStoredTablePageSize,
  writeStoredTablePageSize,
} from "../../lib/tablePageSize";
import type { EmployeeProfile, Project } from "../../types";

const EMPLOYEES_PAGE_STORAGE_KEY = "dict_admin_employees_page_size";

function getInitials(fullName: string) {
  const pieces = fullName.trim().split(/\s+/).filter(Boolean);
  if (pieces.length === 0) return "?";
  if (pieces.length === 1) return pieces[0].slice(0, 2).toUpperCase();
  return `${pieces[0][0] ?? ""}${pieces[1][0] ?? ""}`.toUpperCase();
}

export default function AdminEmployeesPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const adminLabel = user?.fullName ?? user?.email ?? "Admin";

  // Determine scope: PROJECT admins can only see their assigned project's employees
  const isProjectAdmin = !isSystemAdmin(user);
  const assignedProjectName = isProjectAdmin && user?.assignedProjects?.length
    ? user.assignedProjects[0].name
    : "";

  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [employeesPage, setEmployeesPage] = useState(1);
  const [employeesPageSize, setEmployeesPageSize] = useState(() =>
    readStoredTablePageSize(EMPLOYEES_PAGE_STORAGE_KEY),
  );
  const [employeesTotal, setEmployeesTotal] = useState(0);
  const [employeesTotalPages, setEmployeesTotalPages] = useState(1);
  const [employeesProjectCounts, setEmployeesProjectCounts] = useState<Record<string, number>>(
    {},
  );
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [searchDebounced, setSearchDebounced] = useState("");
  // For project admins, initialize the filter to their assigned project so the backend
  // receives the correct `projectName` param from the very first request.
  const [projectFilter, setProjectFilter] = useState(assignedProjectName);
  const [createSuccess, setCreateSuccess] = useState("");
  const [deletingEmployee, setDeletingEmployee] = useState<EmployeeProfile | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);

  const loadEmployeesPage = useCallback(
    async (q: string, projectName: string, page: number, pageSize: number) => {
      setIsLoading(true);
      setError("");
      try {
        const params: Record<string, string> = {
          page: String(page),
          pageSize: String(pageSize),
        };
        if (q) params.q = q;
        if (projectName) params.projectName = projectName;
        const response = await api.get<{
          employees: EmployeeProfile[];
          total: number;
          totalPages: number;
          projectCounts: Record<string, number>;
        }>("/admin/employees", { params });
        setEmployees(response.data.employees ?? []);
        setEmployeesTotal(response.data.total ?? 0);
        setEmployeesTotalPages(Math.max(1, response.data.totalPages ?? 1));
        setEmployeesProjectCounts(response.data.projectCounts ?? {});
      } catch (err) {
        if (axios.isAxiosError(err)) {
          setError(err.response?.data?.message || "Failed to load employees.");
        } else {
          setError("Failed to load employees.");
        }
        setEmployees([]);
        setEmployeesTotal(0);
        setEmployeesTotalPages(1);
        setEmployeesProjectCounts({});
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const reloadEmployees = useCallback(() => {
    void loadEmployeesPage(
      searchDebounced,
      projectFilter.trim(),
      employeesPage,
      employeesPageSize,
    );
  }, [
    loadEmployeesPage,
    searchDebounced,
    projectFilter,
    employeesPage,
    employeesPageSize,
  ]);

  const loadOptions = useCallback(async (): Promise<{ projects: Project[] }> => {
    try {
      const [projectsRes] = await Promise.all([
        api.get<{ projects: Project[] }>("/admin/projects", { params: { limit: "5000" } }),
      ]);
      const pl = projectsRes.data.projects ?? [];
      setProjects(pl);
      return { projects: pl };
    } catch {
      return { projects: [] };
    }
  }, []);

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    const modalOpen = Boolean(deletingEmployee || createSuccess);
    if (!modalOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [deletingEmployee, createSuccess]);

  useEffect(() => {
    // Lock project filter for project-scoped admins so they cannot see other projects' employees.
    if (isProjectAdmin && assignedProjectName) {
      setProjectFilter(assignedProjectName);
    }
  }, [isProjectAdmin, assignedProjectName]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearchDebounced(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setEmployeesPage(1);
  }, [searchDebounced, projectFilter]);

  useEffect(() => {
    void loadEmployeesPage(
      searchDebounced,
      projectFilter.trim(),
      employeesPage,
      employeesPageSize,
    );
  }, [
    searchDebounced,
    projectFilter,
    employeesPage,
    employeesPageSize,
    loadEmployeesPage,
  ]);

  const handleEmployeesPageSizeChange = (next: number) => {
    writeStoredTablePageSize(EMPLOYEES_PAGE_STORAGE_KEY, next);
    setEmployeesPageSize(next);
    setEmployeesPage(1);
  };

  useEffect(() => {
    if (!createSuccess) return;
    const timer = window.setTimeout(() => setCreateSuccess(""), 2200);
    return () => window.clearTimeout(timer);
  }, [createSuccess]);

  const normalizedEmployeeProjectCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const [projectName, count] of Object.entries(employeesProjectCounts)) {
      const key = projectName.trim().replace(/\s+/g, " ").toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + (count ?? 0));
    }
    return counts;
  }, [employeesProjectCounts]);

  const projectEmployeeStats = useMemo(
    () =>
      dedupeProjectsByName(projects, []).map((project) => ({
        id: project.id,
        name: project.name.trim().replace(/\s+/g, " "),
        count:
          normalizedEmployeeProjectCounts.get(
            project.name.trim().replace(/\s+/g, " ").toLowerCase(),
          ) ?? 0,
      })),
    [projects, normalizedEmployeeProjectCounts],
  );

  const EMPLOYEE_CARD_GRADIENTS = [
    "from-violet-600 to-purple-600",
    "from-teal-500 to-emerald-600",
    "from-rose-500 to-pink-600",
    "from-sky-500 to-blue-600",
    "from-fuchsia-600 to-purple-500",
    "from-amber-500 to-orange-500",
  ] as const;

  const getApiErrorMessage = (err: unknown, fallback: string) => {
    if (axios.isAxiosError(err)) {
      const data = err.response?.data as
        | { message?: string; errors?: Array<{ msg?: string }> }
        | undefined;
      const firstError = data?.errors?.[0]?.msg;
      return firstError || data?.message || fallback;
    }
    return fallback;
  };

  const handleDeleteEmployee = async () => {
    if (!deletingEmployee) return;
    const name = deletingEmployee.fullName;

    setError("");
    try {
      await api.delete(`/admin/employees/${deletingEmployee.id}`);
      addActivityLog(`Deleted employee "${name}"`, adminLabel);
      setCreateSuccess("Employee account deleted.");
      setDeletingEmployee(null);
      reloadEmployees();
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to delete employee."));
      setDeletingEmployee(null);
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageTitleBanner
        icon={Users}
        iconBoxClassName="bg-gradient-to-br from-[#0f3d6b] to-indigo-700"
        title="Employee Management"
        description="Manage employee and admin accounts"
        endSlot={
          employeesTotal > 0 ? (
            <span className="w-fit rounded-full border border-navy-200 bg-navy-50 px-3 py-1 text-xs font-semibold text-navy-700 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-300">
              {employeesTotal} account{employeesTotal === 1 ? "" : "s"}
            </span>
          ) : null
        }
      />

      {createSuccess && createPortal(
        <div className="pointer-events-none fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-navy-950/40 backdrop-blur-sm p-4">
          <div className="max-h-[min(calc(100dvh-2rem),90vh)] w-full max-w-md overflow-y-auto rounded-2xl border-2 border-emerald-300 bg-white px-6 py-6 text-center shadow-soft sm:px-8 sm:py-7 dark:border-emerald-600 dark:bg-navy-800">
            <CheckCircle2 className="mx-auto h-20 w-20 text-emerald-600 dark:text-emerald-400" />
            <p className="mt-4 text-2xl font-bold tracking-wide text-emerald-800 dark:text-emerald-300">SUCCESS</p>
            <p className="mt-2 text-base text-navy-800 dark:text-navy-300">{createSuccess}</p>
          </div>
        </div>,
        document.body
      )}
      {deletingEmployee && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-navy-950/40 backdrop-blur-sm p-4">
          <div className="max-h-[min(calc(100dvh-2rem),90vh)] w-full max-w-md overflow-y-auto rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-800">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-950 dark:text-white">Delete Employee</h2>
              <button
                type="button"
                onClick={() => setDeletingEmployee(null)}
                className="rounded-lg p-1 text-navy-700 hover:bg-navy-100 dark:text-navy-400 dark:hover:bg-navy-700"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-sm text-navy-800 dark:text-navy-300">
              Are you sure you want to delete?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingEmployee(null)}
                className="rounded-lg border border-navy-200 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-navy-50 dark:border-navy-600 dark:bg-navy-700 dark:text-navy-100 dark:hover:bg-navy-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteEmployee}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {projectEmployeeStats.length > 0 && (
        <section className="space-y-1">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-200">
            Projects Overview
          </h2>
          <div className="-mx-4 overflow-x-auto px-4 pb-2 pt-1 sm:mx-0 sm:px-0">
            <div className="flex flex-nowrap gap-2 sm:gap-3">
              {projectEmployeeStats.map((stat, i) => {
                const grad = EMPLOYEE_CARD_GRADIENTS[i % EMPLOYEE_CARD_GRADIENTS.length];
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
                        <Users className="h-3.5 w-3.5 text-white" aria-hidden />
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[10px] font-semibold leading-snug sm:text-[11px]">
                      {stat.name}
                    </p>
                    <p className="mt-1 text-lg font-bold tabular-nums sm:text-xl">{stat.count}</p>
                    <p className="mt-0.5 text-[9px] opacity-90 sm:text-[10px]">
                      account{stat.count === 1 ? "" : "s"} in this project
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Only show project dropdown for SYSTEM admins; project admins are locked to their project */}
            {isSystemAdmin(user) && (
              <select
                value={projectFilter}
                onChange={(e) => {
                  setProjectFilter(e.target.value);
                  setEmployeesPage(1);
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
            )}
            {/* Show a read-only badge for project admins so they know they're scoped */}
            {isProjectAdmin && assignedProjectName && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-navy-200 bg-navy-50 px-3 py-2 text-sm font-medium text-navy-700 dark:border-navy-700 dark:bg-navy-800 dark:text-navy-300">
                📁 {assignedProjectName}
              </span>
            )}
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") reloadEmployees();
              }}
              placeholder="Search by name, number, email, CP, position, role"
              className="w-full rounded-lg border border-navy-200 px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 md:w-80 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100 dark:placeholder-navy-500"
            />
          </div>
          <button
            type="button"
            onClick={() => navigate("/admin/employees/new")}
            className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800 dark:bg-navy-600 dark:hover:bg-navy-500"
          >
            ADD EMPLOYEE ACCOUNT
          </button>
        </div>

        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
            {error}
          </p>
        )}

        {isLoading ? (
          <div className="rounded-xl border border-navy-200 bg-white p-6 text-center text-sm text-navy-700 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-400">
            Loading employees...
          </div>
        ) : employeesTotal === 0 ? (
          <div className="rounded-xl border border-navy-200 bg-white p-6 text-center text-sm text-navy-700 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-400">
            No employees match your current filters.
          </div>
        ) : (
          <>
            {/* Cards (phone + tablet) */}
            <div className="space-y-3 lg:hidden">
              {employees.map((employee) => (
                <article
                  key={employee.id}
                  className="relative rounded-2xl border border-navy-200 bg-white p-4 pt-7 shadow-soft dark:border-navy-700 dark:bg-navy-900"
                >
                  {/* Avatar (upper-left) */}
                  <div className="absolute left-4 top-0 -translate-y-1/2">
                    {employee.profileImageUrl ? (
                      <img
                        src={getImageUrl(employee.profileImageUrl)}
                        alt={`${employee.fullName} profile`}
                        className="h-14 w-14 rounded-full border border-white object-cover shadow-sm ring-2 ring-white dark:border-navy-900 dark:ring-navy-900"
                      />
                    ) : (
                      <div className="flex h-14 w-14 items-center justify-center rounded-full border border-white bg-navy-100 text-sm font-semibold text-navy-700 shadow-sm ring-2 ring-white dark:border-navy-900 dark:bg-navy-700 dark:text-navy-100 dark:ring-navy-900">
                        {getInitials(employee.fullName)}
                      </div>
                    )}
                  </div>

                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 pl-[3.75rem]">
                      <p className="truncate text-sm font-semibold text-navy-950 dark:text-white">
                        {employee.fullName}
                      </p>
                      <p className="mt-0.5 text-[11px] text-navy-500 dark:text-navy-400">
                        {employee.position || "—"}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${employee.status === "ACTIVE"
                          ? "bg-green-500 dark:bg-green-400"
                          : employee.status === "INACTIVE"
                            ? "bg-red-500 dark:bg-red-400"
                            : "bg-navy-400"
                          }`}
                        aria-hidden
                      />
                      <span className="text-[11px] font-medium text-navy-600 dark:text-navy-300">
                        {employee.status || "—"}
                      </span>
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-navy-100 pt-3 text-xs dark:border-navy-700">
                    <div className="min-w-0">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-navy-500 dark:text-navy-400">
                        Department
                      </p>
                      <p className="truncate font-semibold text-navy-900 dark:text-navy-100">
                        {employee.branch || "—"}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-navy-500 dark:text-navy-400">
                        Employee No
                      </p>
                      <p className="truncate font-semibold text-navy-900 dark:text-navy-100">
                        {employee.employeeNo || "—"}
                      </p>
                    </div>
                    <div className="col-span-2 min-w-0">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-navy-500 dark:text-navy-400">
                        Project
                      </p>
                      <p className="truncate font-semibold text-navy-900 dark:text-navy-100">
                        {employee.projects || "—"}
                      </p>
                    </div>
                    <div className="col-span-2 min-w-0">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-navy-500 dark:text-navy-400">
                        Email
                      </p>
                      <p className="truncate font-medium text-navy-800 dark:text-navy-200">
                        {employee.email || "—"}
                      </p>
                    </div>
                    <div className="col-span-2 min-w-0">
                      <p className="text-[10px] font-medium uppercase tracking-wide text-navy-500 dark:text-navy-400">
                        CP Number
                      </p>
                      <p className="font-medium text-navy-800 dark:text-navy-200">
                        {employee.cpNumber || "—"}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/admin/employees/${employee.id}`)
                      }
                      className="rounded-lg border border-navy-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-800 hover:bg-navy-50 dark:border-navy-700 dark:bg-navy-800 dark:text-navy-300 dark:hover:bg-navy-700"
                    >
                      View details
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/admin/employees/${employee.id}/edit`)}
                      className="rounded-lg border border-navy-200 bg-white p-2 text-navy-800 hover:bg-navy-50 dark:border-navy-700 dark:bg-navy-800 dark:text-navy-300 dark:hover:bg-navy-700"
                      title="Edit"
                    >
                      <SquarePen size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingEmployee(employee)}
                      className="rounded-lg border border-red-200 bg-white p-2 text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-navy-800 dark:text-red-400 dark:hover:bg-red-900/30"
                      title="Delete"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden w-full overflow-x-auto rounded-xl border border-navy-200 dark:border-navy-700 lg:block">
              <table className="min-w-full whitespace-nowrap divide-y divide-navy-200 bg-white dark:divide-navy-700 dark:bg-navy-900">
                <thead className="bg-[#0f3d6b]">
                  <tr>
                    <th className="px-3 py-3 text-left">Name</th>
                    <th className="px-3 py-3 text-left">Project</th>
                    <th className="px-3 py-3 text-left">Position</th>
                    <th className="px-3 py-3 text-left">Status</th>
                    <th className="sticky right-0 z-20 bg-[#0f3d6b] px-3 py-3 text-center shadow-[-8px_0_12px_-6px_rgba(0,0,0,0.2)]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100 dark:divide-navy-700">
                  {employees.map((employee) => (
                    <tr key={employee.id} className="group hover:bg-navy-50/50 dark:hover:bg-navy-800/50">
                      <td className="px-3 py-3 text-left">
                        <div className="flex items-center gap-2.5">
                          {employee.profileImageUrl ? (
                            <img
                              src={getImageUrl(employee.profileImageUrl)}
                              alt={`${employee.fullName} profile`}
                              className="h-9 w-9 shrink-0 rounded-full border border-navy-200 object-cover dark:border-navy-600"
                            />
                          ) : (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-navy-200 bg-navy-100 text-[11px] font-semibold text-navy-700 dark:border-navy-600 dark:bg-navy-700 dark:text-navy-100">
                              {getInitials(employee.fullName)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-medium text-navy-900 dark:text-white">
                              {employee.fullName}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-navy-500 dark:text-navy-400">
                              {employee.employeeNo}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="max-w-[12rem] truncate px-3 py-3 text-left text-navy-800 dark:text-navy-300">
                        {employee.projects || "—"}
                      </td>
                      <td className="max-w-[12rem] truncate px-3 py-3 text-left text-navy-800 dark:text-navy-300">
                        {employee.position || "—"}
                      </td>
                      <td className="px-3 py-3 text-left">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium shadow-sm ${employee.status === "ACTIVE"
                            ? "border-green-200 bg-green-50 text-green-800 dark:border-green-700/50 dark:bg-green-500/15 dark:text-green-300"
                            : employee.status === "INACTIVE"
                              ? "border-red-200 bg-red-50 text-red-800 dark:border-red-700/50 dark:bg-red-500/15 dark:text-red-300"
                              : "border-navy-200 bg-navy-50 text-navy-700 dark:border-navy-600 dark:bg-navy-700/50 dark:text-navy-300"
                            }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${employee.status === "ACTIVE"
                              ? "bg-green-500 dark:bg-green-400"
                              : employee.status === "INACTIVE"
                                ? "bg-red-500 dark:bg-red-400"
                                : "bg-navy-400"
                              }`}
                            aria-hidden
                          />
                          {employee.status || "—"}
                        </span>
                      </td>
                      <td className="sticky right-0 z-10 bg-white px-3 py-3 text-center shadow-[-12px_0_15px_-10px_rgba(0,0,0,0.1)] group-hover:bg-navy-50/50 dark:bg-navy-900 dark:group-hover:bg-navy-800/50">
                        <div className="flex justify-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/admin/employees/${employee.id}`)
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0f3d6b] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-900 shadow-sm transition-colors"
                            title="View details"
                          >
                            <Eye size={14} aria-hidden />
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/admin/employees/${employee.id}/edit`)}
                            className="rounded-lg border border-navy-200 bg-white p-2 text-navy-800 hover:bg-navy-50 dark:border-navy-700 dark:bg-navy-800 dark:text-navy-300 dark:hover:bg-navy-700"
                            title="Edit"
                          >
                            <SquarePen size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingEmployee(employee)}
                            className="rounded-lg border border-red-200 bg-white p-2 text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-navy-800 dark:text-red-400 dark:hover:bg-red-900/30"
                            title="Delete"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <AdminTablePaginationFooter
              page={employeesPage}
              pageSize={employeesPageSize}
              total={employeesTotal}
              totalPages={employeesTotalPages}
              onPageChange={setEmployeesPage}
              onPageSizeChange={handleEmployeesPageSizeChange}
              pageSizeInputId="admin-employees-rows-per-page"
            />
          </>
        )}
      </section>
    </div>
  );
}
