import axios from "axios";
import { CheckCircle2, Eye, SquarePen, Trash2, Users, X } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { isSystemAdmin } from "../../lib/adminPermissions";
import {
  dedupeProjectsByName,
  isProjectGroupSelected,
  reconcileAdminProjectIds,
  toggleAdminProjectSelection,
} from "../../lib/projectPicker";
import AdminPageTitleBanner from "../../components/AdminPageTitleBanner";
import AdminTablePaginationFooter from "../../components/AdminTablePaginationFooter";
import { addActivityLog } from "../../lib/adminActivityLog";
import { api, getImageUrl } from "../../lib/api";
import {
  readStoredTablePageSize,
  writeStoredTablePageSize,
} from "../../lib/tablePageSize";
import type { AdminScope, Designation, EmployeeProfile, Project } from "../../types";

const EMPLOYEES_PAGE_STORAGE_KEY = "dict_admin_employees_page_size";

interface CreateEmployeeForm {
  employeeNo: string;
  fullName: string;
  email: string;
  cpNumber: string;
  position: string;
  projects: string;
  branch: string;
  role: "ADMIN" | "EMPLOYEE";
  status: "ACTIVE" | "INACTIVE";
  password: string;
  adminScope: AdminScope;
  adminProjectIds: string[];
}

interface EditEmployeeForm {
  employeeNo: string;
  fullName: string;
  email: string;
  cpNumber: string;
  position: string;
  projects: string;
  branch: string;
  role: "ADMIN" | "EMPLOYEE";
  status: "ACTIVE" | "INACTIVE";
  password: string;
  adminScope: AdminScope;
  adminProjectIds: string[];
}

function formatNameInput(value: string) {
  return value.toLowerCase().replace(/\b[a-z]/g, (char) => char.toUpperCase());
}

function getInitials(fullName: string) {
  const pieces = fullName.trim().split(/\s+/).filter(Boolean);
  if (pieces.length === 0) return "?";
  if (pieces.length === 1) return pieces[0].slice(0, 2).toUpperCase();
  return `${pieces[0][0] ?? ""}${pieces[1][0] ?? ""}`.toUpperCase();
}

export default function AdminEmployeesPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const sysAdmin = isSystemAdmin(user);
  const adminLabel = user?.fullName ?? user?.email ?? "Admin";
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
  const [projectFilter, setProjectFilter] = useState("");
  const [createError, setCreateError] = useState("");
  const [createSuccess, setCreateSuccess] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [deletingEmployee, setDeletingEmployee] = useState<EmployeeProfile | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [fullNameErrorCreate, setFullNameErrorCreate] = useState("");
  const [fullNameErrorEdit, setFullNameErrorEdit] = useState("");
  const [cpErrorCreate, setCpErrorCreate] = useState("");
  const [cpErrorEdit, setCpErrorEdit] = useState("");
  const [createProfileImage, setCreateProfileImage] = useState<File | null>(null);
  const [createProfilePreview, setCreateProfilePreview] = useState("");
  const [editProfileImage, setEditProfileImage] = useState<File | null>(null);
  const [editProfileRemoteUrl, setEditProfileRemoteUrl] = useState("");
  const [editProfileObjectUrl, setEditProfileObjectUrl] = useState("");

  const [form, setForm] = useState<CreateEmployeeForm>({
    employeeNo: "",
    fullName: "",
    email: "",
    cpNumber: "",
    position: "",
    projects: "",
    branch: "",
    role: "EMPLOYEE",
    status: "ACTIVE",
    password: "",
    adminScope: "SYSTEM",
    adminProjectIds: [],
  });
  const [editForm, setEditForm] = useState<EditEmployeeForm>({
    employeeNo: "",
    fullName: "",
    email: "",
    cpNumber: "",
    position: "",
    projects: "",
    branch: "",
    role: "EMPLOYEE",
    status: "ACTIVE",
    password: "",
    adminScope: "SYSTEM",
    adminProjectIds: [],
  });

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

  const loadOptions = useCallback(async (): Promise<{
    projects: Project[];
    designations: Designation[];
  }> => {
    try {
      const [projectsRes, designationsRes] = await Promise.all([
        api.get<{ projects: Project[] }>("/admin/projects", { params: { limit: "5000" } }),
        api.get<{ designations: Designation[] }>("/admin/designations", {
          params: { limit: "5000" },
        }),
      ]);
      const pl = projectsRes.data.projects ?? [];
      const dl = designationsRes.data.designations ?? [];
      setProjects(pl);
      setDesignations(dl);
      return { projects: pl, designations: dl };
    } catch {
      return { projects: [], designations: [] };
    }
  }, []);

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    const modalOpen = Boolean(
      editingEmployeeId || isCreateModalOpen || deletingEmployee || createSuccess,
    );
    if (!modalOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [editingEmployeeId, isCreateModalOpen, deletingEmployee, createSuccess]);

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

  const projectsPickEdit = useMemo(
    () => dedupeProjectsByName(projects, editForm.adminProjectIds),
    [projects, editForm.adminProjectIds],
  );
  const projectsPickCreate = useMemo(
    () => dedupeProjectsByName(projects, form.adminProjectIds),
    [projects, form.adminProjectIds],
  );

  const closeCreateModal = () => {
    setIsCreateModalOpen(false);
    setCreateProfileImage(null);
    setCreateProfilePreview((prev) => {
      if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
      return "";
    });
  };

  const closeEditModal = () => {
    setEditingEmployeeId(null);
    setEditProfileImage(null);
    if (editProfileObjectUrl) {
      URL.revokeObjectURL(editProfileObjectUrl);
    }
    setEditProfileObjectUrl("");
    setEditProfileRemoteUrl("");
  };

  const openEditModal = async (employee: EmployeeProfile) => {
    setCreateError("");
    setEditProfileImage(null);
    if (editProfileObjectUrl) {
      URL.revokeObjectURL(editProfileObjectUrl);
    }
    setEditProfileObjectUrl("");
    setEditProfileRemoteUrl(employee.profileImageUrl ? getImageUrl(employee.profileImageUrl) : "");
    const { projects: freshProjects } = await loadOptions();
    setEditingEmployeeId(employee.id);
    setEditForm({
      employeeNo: employee.employeeNo,
      fullName: employee.fullName,
      email: employee.email,
      cpNumber: employee.cpNumber || "",
      position: employee.position || "",
      projects: employee.projects || "",
      branch: employee.branch || "",
      role: employee.role,
      status: employee.status || "ACTIVE",
      password: "",
      adminScope: employee.adminScope === "PROJECT" ? "PROJECT" : "SYSTEM",
      adminProjectIds: reconcileAdminProjectIds(employee.adminProjectIds, freshProjects),
    });
  };

  const handleUpdateEmployee = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingEmployeeId) return;

    setCreateError("");

    const fullNamePattern = /^[A-Za-z\s]+$/;
    if (!fullNamePattern.test(editForm.fullName.trim())) {
      setCreateError("Full Name must not contain special characters (letters and spaces only).");
      return;
    }
    const cpPattern = /^09[0-9]{9}$/;
    if (!cpPattern.test(editForm.cpNumber.trim())) {
      setCreateError("CP Number must start with 09 and be exactly 11 digits.");
      return;
    }
    setEditing(true);
    try {
      const fd = new FormData();
      fd.append("employeeNo", editForm.employeeNo.trim());
      fd.append("fullName", editForm.fullName.trim());
      fd.append("email", editForm.email.trim());
      fd.append("cpNumber", editForm.cpNumber.trim());
      fd.append("position", editForm.position.trim());
      fd.append("projects", editForm.projects.trim());
      fd.append("branch", editForm.branch.trim());
      fd.append("role", editForm.role);
      fd.append("status", editForm.status);
      if (editForm.password.trim()) {
        fd.append("password", editForm.password);
      }
      if (sysAdmin && editForm.role === "ADMIN") {
        fd.append("adminScope", editForm.adminScope);
        fd.append(
          "adminProjectIds",
          JSON.stringify(editForm.adminScope === "PROJECT" ? editForm.adminProjectIds : []),
        );
      }
      if (editProfileImage) {
        fd.append("profileImage", editProfileImage);
      }

      await api.put(`/admin/employees/${editingEmployeeId}`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      addActivityLog(`Updated employee "${editForm.fullName.trim()}"`, adminLabel);
      closeEditModal();
      setCreateSuccess("Employee account updated.");
      reloadEmployees();
    } catch (err) {
      setCreateError(getApiErrorMessage(err, "Failed to update employee."));
    } finally {
      setEditing(false);
    }
  };

  const handleDeleteEmployee = async () => {
    if (!deletingEmployee) return;
    const name = deletingEmployee.fullName;

    setCreateError("");
    try {
      await api.delete(`/admin/employees/${deletingEmployee.id}`);
      addActivityLog(`Deleted employee "${name}"`, adminLabel);
      setCreateSuccess("Employee account deleted.");
      setDeletingEmployee(null);
      reloadEmployees();
    } catch (err) {
      setCreateError(getApiErrorMessage(err, "Failed to delete employee."));
      setDeletingEmployee(null);
    }
  };

  const handleCreateEmployee = async (event: FormEvent) => {
    event.preventDefault();
    setCreateError("");
    setCreateSuccess("");
    setCreating(true);

    const fullNamePattern = /^[A-Za-z\s]+$/;
    if (!fullNamePattern.test(form.fullName.trim())) {
      setCreating(false);
      setCreateError("Full Name must not contain special characters (letters and spaces only).");
      return;
    }
    const cpPattern = /^09[0-9]{9}$/;
    if (!cpPattern.test(form.cpNumber.trim())) {
      setCreating(false);
      setCreateError("CP Number must start with 09 and be exactly 11 digits.");
      return;
    }

    try {
      const fd = new FormData();
      fd.append("employeeNo", form.employeeNo.trim());
      fd.append("fullName", form.fullName.trim());
      fd.append("email", form.email.trim());
      fd.append("cpNumber", form.cpNumber.trim());
      fd.append("position", form.position.trim());
      fd.append("projects", form.projects.trim());
      fd.append("branch", form.branch.trim());
      fd.append("role", form.role);
      fd.append("status", form.status);
      fd.append("password", form.password);
      if (sysAdmin && form.role === "ADMIN") {
        fd.append("adminScope", form.adminScope);
        fd.append(
          "adminProjectIds",
          JSON.stringify(form.adminScope === "PROJECT" ? form.adminProjectIds : []),
        );
      }
      if (createProfileImage) {
        fd.append("profileImage", createProfileImage);
      }

      await api.post<{ employee: EmployeeProfile }>("/admin/employees", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      addActivityLog(`Created employee "${form.fullName.trim()}"`, adminLabel);
      setCreateSuccess("Employee account created.");

      setForm({
        employeeNo: "",
        fullName: "",
        email: "",
        cpNumber: "",
        position: "",
        projects: "",
        branch: "",
        role: "EMPLOYEE",
        status: "ACTIVE",
        password: "",
        adminScope: "SYSTEM",
        adminProjectIds: [],
      });
      setCreateProfileImage(null);
      setCreateProfilePreview((prev) => {
        if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
        return "";
      });
      reloadEmployees();
      closeCreateModal();
    } catch (err) {
      setCreateError(getApiErrorMessage(err, "Failed to create employee."));
    } finally {
      setCreating(false);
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

      {editingEmployeeId && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-navy-950/40 backdrop-blur-sm p-3 sm:p-4">
          <div className="flex max-h-[calc(100dvh-1rem)] min-h-0 w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-navy-200 bg-white shadow-soft dark:border-navy-700 dark:bg-navy-800">
            <div className="flex shrink-0 items-center justify-between border-b border-navy-200 px-4 py-3 dark:border-navy-700">
              <h2 className="text-lg font-semibold text-navy-950 dark:text-white">Edit Account</h2>
              <button
                type="button"
                onClick={closeEditModal}
                className="rounded-lg p-1 text-navy-700 hover:bg-navy-100 dark:text-navy-400 dark:hover:bg-navy-700"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleUpdateEmployee}
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 [-webkit-overflow-scrolling:touch]">
                <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Employee No *
                    </span>
                    <input
                      value={editForm.employeeNo}
                      onChange={(e) =>
                        setEditForm((prev) => ({ ...prev, employeeNo: e.target.value }))
                      }
                      required
                      className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Full Name *
                    </span>
                    <input
                      value={editForm.fullName}
                      onChange={(e) => {
                        const value = e.target.value;
                        setEditForm((prev) => ({
                          ...prev,
                          fullName: formatNameInput(value),
                        }));
                        const fullNamePattern = /^[A-Za-z\s]+$/;
                        if (value && !fullNamePattern.test(value.trim())) {
                          setFullNameErrorEdit(
                            "Full Name must not contain special characters (letters and spaces only)."
                          );
                        } else {
                          setFullNameErrorEdit("");
                        }
                      }}
                      required
                      className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-navy-900 outline-none dark:bg-navy-900 dark:text-navy-100 ${fullNameErrorEdit
                          ? "border-red-500 focus:border-red-500"
                          : "border-navy-200 focus:border-navy-400 dark:border-navy-600"
                        }`}
                    />
                    {fullNameErrorEdit && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                        {fullNameErrorEdit}
                      </p>
                    )}
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Email *
                    </span>
                    <input
                      type="email"
                      value={editForm.email}
                      onChange={(e) =>
                        setEditForm((prev) => ({ ...prev, email: e.target.value }))
                      }
                      required
                      className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      CP Number *
                    </span>
                    <input
                      value={editForm.cpNumber}
                      onChange={(e) => {
                        const value = e.target.value.replace(/\D/g, "").slice(0, 11);
                        setEditForm((prev) => ({
                          ...prev,
                          cpNumber: value,
                        }));
                        const fullPattern = /^09[0-9]{9}$/;
                        if (!value) {
                          setCpErrorEdit("");
                          return;
                        }
                        if (!value.startsWith("0")) {
                          setCpErrorEdit("CP Number must start with 09 and be exactly 11 digits.");
                          return;
                        }
                        if (value.length >= 2 && !value.startsWith("09")) {
                          setCpErrorEdit("CP Number must start with 09 and be exactly 11 digits.");
                          return;
                        }
                        if (value.length === 11 && !fullPattern.test(value)) {
                          setCpErrorEdit("CP Number must start with 09 and be exactly 11 digits.");
                          return;
                        }
                        setCpErrorEdit("");
                      }}
                      required
                      maxLength={11}
                      pattern="^09[0-9]{9}$"
                      inputMode="numeric"
                      title="CP Number must start with 09 and be exactly 11 digits"
                      className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-navy-900 outline-none dark:bg-navy-900 dark:text-navy-100 ${cpErrorEdit
                          ? "border-red-500 focus:border-red-500"
                          : "border-navy-200 focus:border-navy-400 dark:border-navy-600"
                        }`}
                    />
                    {cpErrorEdit && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">{cpErrorEdit}</p>
                    )}
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Position *
                    </span>
                    <input
                      value={editForm.position}
                      onChange={(e) =>
                        setEditForm((prev) => ({ ...prev, position: e.target.value }))
                      }
                      required
                      className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Project{editForm.role === "EMPLOYEE" && !sysAdmin ? " *" : ""}
                    </span>
                    <select
                      value={editForm.projects}
                      onChange={(e) =>
                        setEditForm((prev) => ({ ...prev, projects: e.target.value }))
                      }
                      required={editForm.role === "EMPLOYEE" && !sysAdmin}
                      className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100"
                    >
                      <option value="">Select project</option>
                      {projects.map((project) => (
                        <option key={project.id} value={project.name}>
                          {project.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Branch
                    </span>
                    <select
                      value={editForm.branch}
                      onChange={(e) =>
                        setEditForm((prev) => ({ ...prev, branch: e.target.value }))
                      }
                      className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100"
                    >
                      <option value="">Select branch / designation</option>
                      {designations.map((d) => (
                        <option key={d.id} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Role *
                    </span>
                    <select
                      value={editForm.role}
                      onChange={(e) =>
                        setEditForm((prev) => ({
                          ...prev,
                          role: e.target.value as "ADMIN" | "EMPLOYEE",
                          adminScope: e.target.value === "ADMIN" ? prev.adminScope : "SYSTEM",
                          adminProjectIds: e.target.value === "ADMIN" ? prev.adminProjectIds : [],
                        }))
                      }
                      required
                      disabled={!sysAdmin}
                      className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 disabled:cursor-not-allowed disabled:opacity-70 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100"
                    >
                      <option value="EMPLOYEE">EMPLOYEE</option>
                      {sysAdmin && <option value="ADMIN">ADMIN</option>}
                    </select>
                  </label>
                  {sysAdmin && editForm.role === "ADMIN" && (
                    <>
                      <label className="block md:col-span-2 xl:col-span-3">
                        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                          Administrator access *
                        </span>
                        <select
                          value={editForm.adminScope}
                          onChange={(e) =>
                            setEditForm((prev) => ({
                              ...prev,
                              adminScope: e.target.value as AdminScope,
                              adminProjectIds: e.target.value === "PROJECT" ? prev.adminProjectIds : [],
                            }))
                          }
                          className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100"
                        >
                          <option value="SYSTEM">System (all projects)</option>
                          <option value="PROJECT">Project only</option>
                        </select>
                      </label>
                      {editForm.adminScope === "PROJECT" && (
                        <div className="md:col-span-2 xl:col-span-3">
                          <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                            Assigned projects *
                          </span>
                          <div className="flex max-h-24 flex-wrap gap-2 overflow-y-auto rounded-lg border border-navy-200 p-2 dark:border-navy-600 sm:max-h-28">
                            {projectsPickEdit.map((p) => (
                              <label key={p.id} className="flex cursor-pointer items-center gap-2 text-sm text-navy-900 dark:text-navy-100">
                                <input
                                  type="checkbox"
                                  checked={isProjectGroupSelected(editForm.adminProjectIds, p, projects)}
                                  onChange={(e) =>
                                    setEditForm((prev) => ({
                                      ...prev,
                                      adminProjectIds: toggleAdminProjectSelection(
                                        prev.adminProjectIds,
                                        p,
                                        e.target.checked,
                                        projects,
                                      ),
                                    }))
                                  }
                                  className="rounded border-navy-300"
                                />
                                {p.name}
                              </label>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Status *
                    </span>
                    <select
                      value={editForm.status}
                      onChange={(e) =>
                        setEditForm((prev) => ({
                          ...prev,
                          status: e.target.value as "ACTIVE" | "INACTIVE",
                        }))
                      }
                      required
                      className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100"
                    >
                      <option value="ACTIVE">Active</option>
                      <option value="INACTIVE">Inactive</option>
                    </select>
                  </label>
                  <label className="block md:col-span-2 xl:col-span-2">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      New Password
                    </span>
                    <input
                      type="password"
                      value={editForm.password}
                      onChange={(e) =>
                        setEditForm((prev) => ({ ...prev, password: e.target.value }))
                      }
                      minLength={8}
                      title="Password must be at least 8 characters"
                      placeholder="Leave blank to keep current password"
                      className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100 dark:placeholder-navy-500"
                    />
                  </label>
                  <label className="block md:col-span-2 xl:col-span-2">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Profile picture
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        setEditProfileImage(file);
                        if (editProfileObjectUrl) {
                          URL.revokeObjectURL(editProfileObjectUrl);
                        }
                        setEditProfileObjectUrl(file ? URL.createObjectURL(file) : "");
                      }}
                      className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none file:mr-3 file:rounded-md file:border-0 file:bg-navy-100 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-navy-800 hover:file:bg-navy-200 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100 dark:file:bg-navy-700 dark:file:text-navy-100 dark:hover:file:bg-navy-600"
                    />
                    <p className="mt-1 text-xs text-navy-600 dark:text-navy-400">
                      Optional. Leave empty to keep the current photo. Max 5MB, images only.
                    </p>
                  </label>
                  {(editProfileObjectUrl || editProfileRemoteUrl) && (
                    <div className="flex items-end md:col-span-2 xl:col-span-1">
                      <img
                        src={editProfileObjectUrl || editProfileRemoteUrl}
                        alt="Profile preview"
                        className="h-16 w-16 rounded-full border border-navy-200 object-cover dark:border-navy-600"
                      />
                    </div>
                  )}
                </div>
              </div>
              <div className="shrink-0 border-t border-navy-200 bg-white px-4 py-3 dark:border-navy-700 dark:bg-navy-800">
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeEditModal}
                    className="rounded-lg border border-navy-200 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-navy-50 dark:border-navy-600 dark:bg-navy-700 dark:text-navy-100 dark:hover:bg-navy-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={editing}
                    className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-navy-600 dark:hover:bg-navy-500"
                  >
                    {editing ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {isCreateModalOpen && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-navy-950/40 backdrop-blur-sm p-3 sm:p-4">
          <div className="flex max-h-[calc(100dvh-1rem)] min-h-0 w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-navy-200 bg-white shadow-soft dark:border-navy-700 dark:bg-navy-800">
            <div className="flex shrink-0 items-center justify-between border-b border-navy-200 px-4 py-3 dark:border-navy-700">
              <h2 className="text-lg font-semibold text-navy-950 dark:text-white">Add Employee Account</h2>
              <button
                type="button"
                onClick={closeCreateModal}
                className="rounded-lg p-1 text-navy-700 hover:bg-navy-100 dark:text-navy-400 dark:hover:bg-navy-700"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleCreateEmployee}
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 [-webkit-overflow-scrolling:touch]">
                <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Employee No *
                    </span>
                    <input
                      value={form.employeeNo}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, employeeNo: e.target.value }))
                      }
                      placeholder="Employee No"
                      required
                      className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100 dark:placeholder-navy-500"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Full Name *
                    </span>
                    <input
                      value={form.fullName}
                      onChange={(e) => {
                        const value = e.target.value;
                        setForm((prev) => ({
                          ...prev,
                          fullName: formatNameInput(value),
                        }));
                        const fullNamePattern = /^[A-Za-z\s]+$/;
                        if (value && !fullNamePattern.test(value.trim())) {
                          setFullNameErrorCreate(
                            "Full Name must not contain special characters (letters and spaces only)."
                          );
                        } else {
                          setFullNameErrorCreate("");
                        }
                      }}
                      placeholder="Full name"
                      required
                      className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-navy-900 outline-none dark:bg-navy-900 dark:text-navy-100 dark:placeholder-navy-500 ${fullNameErrorCreate
                          ? "border-red-500 focus:border-red-500"
                          : "border-navy-200 focus:border-navy-400 dark:border-navy-600"
                        }`}
                    />
                    {fullNameErrorCreate && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                        {fullNameErrorCreate}
                      </p>
                    )}
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Email *
                    </span>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, email: e.target.value }))
                      }
                      placeholder="Email"
                      required
                      className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100 dark:placeholder-navy-500"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      CP Number *
                    </span>
                    <input
                      value={form.cpNumber}
                      onChange={(e) => {
                        const value = e.target.value.replace(/\D/g, "").slice(0, 11);
                        setForm((prev) => ({
                          ...prev,
                          cpNumber: value,
                        }));
                        const fullPattern = /^09[0-9]{9}$/;
                        if (!value) {
                          setCpErrorCreate("");
                          return;
                        }
                        if (!value.startsWith("0")) {
                          setCpErrorCreate("CP Number must start with 09 and be exactly 11 digits.");
                          return;
                        }
                        if (value.length >= 2 && !value.startsWith("09")) {
                          setCpErrorCreate("CP Number must start with 09 and be exactly 11 digits.");
                          return;
                        }
                        if (value.length === 11 && !fullPattern.test(value)) {
                          setCpErrorCreate("CP Number must start with 09 and be exactly 11 digits.");
                          return;
                        }
                        setCpErrorCreate("");
                      }}
                      placeholder="CP Number"
                      required
                      maxLength={11}
                      pattern="^09[0-9]{9}$"
                      inputMode="numeric"
                      title="CP Number must start with 09 and be exactly 11 digits"
                      className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-navy-900 outline-none dark:bg-navy-900 dark:text-navy-100 dark:placeholder-navy-500 ${cpErrorCreate
                          ? "border-red-500 focus:border-red-500"
                          : "border-navy-200 focus:border-navy-400 dark:border-navy-600"
                        }`}
                    />
                    {cpErrorCreate && (
                      <p className="mt-1 text-xs text-red-600 dark:text-red-400">{cpErrorCreate}</p>
                    )}
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Position *
                    </span>
                    <input
                      value={form.position}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, position: e.target.value }))
                      }
                      placeholder="Position"
                      required
                      className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100 dark:placeholder-navy-500"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Project{form.role === "EMPLOYEE" && !sysAdmin ? " *" : ""}
                    </span>
                    <select
                      value={form.projects}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, projects: e.target.value }))
                      }
                      required={form.role === "EMPLOYEE" && !sysAdmin}
                      className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100"
                    >
                      <option value="">Select project</option>
                      {projects.map((project) => (
                        <option key={project.id} value={project.name}>
                          {project.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Branch
                    </span>
                    <select
                      value={form.branch}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, branch: e.target.value }))
                      }
                      className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100"
                    >
                      <option value="">Select branch / designation</option>
                      {designations.map((d) => (
                        <option key={d.id} value={d.name}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Role *
                    </span>
                    <select
                      value={form.role}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          role: e.target.value as "ADMIN" | "EMPLOYEE",
                          adminScope: e.target.value === "ADMIN" ? prev.adminScope : "SYSTEM",
                          adminProjectIds: e.target.value === "ADMIN" ? prev.adminProjectIds : [],
                        }))
                      }
                      required
                      disabled={!sysAdmin}
                      className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 disabled:cursor-not-allowed disabled:opacity-70 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100"
                    >
                      <option value="EMPLOYEE">EMPLOYEE</option>
                      {sysAdmin && <option value="ADMIN">ADMIN</option>}
                    </select>
                  </label>
                  {sysAdmin && form.role === "ADMIN" && (
                    <>
                      <label className="block md:col-span-2 xl:col-span-3">
                        <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                          Administrator access *
                        </span>
                        <select
                          value={form.adminScope}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              adminScope: e.target.value as AdminScope,
                              adminProjectIds: e.target.value === "PROJECT" ? prev.adminProjectIds : [],
                            }))
                          }
                          className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100"
                        >
                          <option value="SYSTEM">System (all projects)</option>
                          <option value="PROJECT">Project only</option>
                        </select>
                      </label>
                      {form.adminScope === "PROJECT" && (
                        <div className="md:col-span-2 xl:col-span-3">
                          <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                            Assigned projects *
                          </span>
                          <div className="flex max-h-24 flex-wrap gap-2 overflow-y-auto rounded-lg border border-navy-200 p-2 dark:border-navy-600 sm:max-h-28">
                            {projectsPickCreate.map((p) => (
                              <label key={p.id} className="flex cursor-pointer items-center gap-2 text-sm text-navy-900 dark:text-navy-100">
                                <input
                                  type="checkbox"
                                  checked={isProjectGroupSelected(form.adminProjectIds, p, projects)}
                                  onChange={(e) =>
                                    setForm((prev) => ({
                                      ...prev,
                                      adminProjectIds: toggleAdminProjectSelection(
                                        prev.adminProjectIds,
                                        p,
                                        e.target.checked,
                                        projects,
                                      ),
                                    }))
                                  }
                                  className="rounded border-navy-300"
                                />
                                {p.name}
                              </label>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Password *
                    </span>
                    <input
                      type="password"
                      value={form.password}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, password: e.target.value }))
                      }
                      placeholder="Password"
                      required
                      minLength={8}
                      title="Password must be at least 8 characters"
                      className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100 dark:placeholder-navy-500"
                    />
                  </label>
                  <label className="block md:col-span-2 xl:col-span-2">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                      Profile picture
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        setCreateProfileImage(file);
                        setCreateProfilePreview((prev) => {
                          if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
                          return file ? URL.createObjectURL(file) : "";
                        });
                      }}
                      className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none file:mr-3 file:rounded-md file:border-0 file:bg-navy-100 file:px-2.5 file:py-1.5 file:text-xs file:font-semibold file:text-navy-800 hover:file:bg-navy-200 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100 dark:file:bg-navy-700 dark:file:text-navy-100 dark:hover:file:bg-navy-600"
                    />
                    <p className="mt-1 text-xs text-navy-600 dark:text-navy-400">
                      Optional. Max 5MB, images only.
                    </p>
                  </label>
                  {createProfilePreview && (
                    <div className="flex items-end md:col-span-2 xl:col-span-1">
                      <img
                        src={createProfilePreview}
                        alt="Profile preview"
                        className="h-16 w-16 rounded-full border border-navy-200 object-cover dark:border-navy-600"
                      />
                    </div>
                  )}
                </div>
              </div>
              {createError && (
                <p className="shrink-0 border-b border-red-100 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-900/20 dark:text-red-400">
                  {createError}
                </p>
              )}
              <div className="shrink-0 border-t border-navy-200 bg-white px-4 py-3 dark:border-navy-700 dark:bg-navy-800">
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeCreateModal}
                    className="rounded-lg border border-navy-200 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-navy-50 dark:border-navy-600 dark:bg-navy-700 dark:text-navy-100 dark:hover:bg-navy-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-navy-600 dark:hover:bg-navy-500"
                  >
                    {creating ? "Adding..." : "ADD EMPLOYEE ACCOUNT"}
                  </button>
                </div>
              </div>
            </form>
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
            onClick={() => {
              setCreateError("");
              setCreateProfileImage(null);
              setCreateProfilePreview((prev) => {
                if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
                return "";
              });
              void loadOptions().then(() => setIsCreateModalOpen(true));
            }}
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
                      onClick={() => void openEditModal(employee)}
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
                <thead className="bg-gradient-to-r from-[#0f3d6b] to-indigo-800">
                  <tr>
                    <th className="px-3 py-3 text-left">Name</th>
                    <th className="px-3 py-3 text-left">Project</th>
                    <th className="px-3 py-3 text-left">Position</th>
                    <th className="px-3 py-3 text-left">Status</th>
                    <th className="px-3 py-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100 dark:divide-navy-700">
                  {employees.map((employee) => (
                    <tr key={employee.id}>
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
                      <td className="px-3 py-3 text-center">
                        <div className="flex justify-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/admin/employees/${employee.id}`)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-navy-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-800 hover:bg-navy-50 dark:border-navy-700 dark:bg-navy-800 dark:text-navy-300 dark:hover:bg-navy-700"
                            title="View details"
                          >
                            <Eye size={14} aria-hidden />
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => void openEditModal(employee)}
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
