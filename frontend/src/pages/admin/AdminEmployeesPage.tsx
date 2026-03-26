import axios from "axios";
import { CheckCircle2, Eye, SquarePen, Trash2, X } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { addActivityLog } from "../../lib/adminActivityLog";
import { api } from "../../lib/api";
import type { Designation, EmployeeProfile, Project } from "../../types";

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
}

function formatNameInput(value: string) {
  return value.toLowerCase().replace(/\b[a-z]/g, (char) => char.toUpperCase());
}

export default function AdminEmployeesPage() {
  const { user } = useAuth();
  const adminLabel = user?.fullName ?? user?.email ?? "Admin";
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [createError, setCreateError] = useState("");
  const [createSuccess, setCreateSuccess] = useState("");
  const [creating, setCreating] = useState(false);
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [deletingEmployee, setDeletingEmployee] = useState<EmployeeProfile | null>(null);
  const [viewingEmployee, setViewingEmployee] = useState<EmployeeProfile | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [fullNameErrorCreate, setFullNameErrorCreate] = useState("");
  const [fullNameErrorEdit, setFullNameErrorEdit] = useState("");
  const [cpErrorCreate, setCpErrorCreate] = useState("");
  const [cpErrorEdit, setCpErrorEdit] = useState("");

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
  });

  const loadEmployees = async (queryText = "") => {
    setIsLoading(true);
    setError("");
    try {
      const response = await api.get<{ employees: EmployeeProfile[] }>(
        "/admin/employees",
        {
          params: queryText ? { q: queryText } : {},
        }
      );
      setEmployees(response.data.employees);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.message || "Failed to load employees.");
      } else {
        setError("Failed to load employees.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const loadOptions = async () => {
    try {
      const [projectsRes, designationsRes] = await Promise.all([
        api.get<{ projects: Project[] }>("/admin/projects"),
        api.get<{ designations: Designation[] }>("/admin/designations"),
      ]);
      setProjects(projectsRes.data.projects);
      setDesignations(designationsRes.data.designations);
    } catch {
      // ignore project/designation load errors
    }
  };

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadEmployees(search.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!createSuccess) return;
    const timer = window.setTimeout(() => setCreateSuccess(""), 2200);
    return () => window.clearTimeout(timer);
  }, [createSuccess]);

  const projectEmployeeStats = projects.map((project) => {
    const count = employees.filter(
      (emp) => (emp.projects || "") === project.name,
    ).length;
    return { id: project.id, name: project.name, count };
  });

  const filteredEmployees =
    projectFilter.trim() === ""
      ? employees
      : employees.filter(
          (emp) => (emp.projects || "") === projectFilter.trim(),
        );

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

  const openEditModal = (employee: EmployeeProfile) => {
    setCreateError("");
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
      const payload: Record<string, string> = {
        employeeNo: editForm.employeeNo.trim(),
        fullName: editForm.fullName.trim(),
        email: editForm.email.trim(),
        cpNumber: editForm.cpNumber.trim(),
        position: editForm.position.trim(),
        projects: editForm.projects.trim(),
        branch: editForm.branch.trim(),
        role: editForm.role,
        status: editForm.status,
      };
      if (editForm.password.trim()) {
        payload.password = editForm.password;
      }

      await api.put(`/admin/employees/${editingEmployeeId}`, payload);
      addActivityLog(`Updated employee "${payload.fullName}"`, adminLabel);
      setEditingEmployeeId(null);
      setCreateSuccess("Employee account updated.");
      loadEmployees(search.trim());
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
      loadEmployees(search.trim());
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
      const payload: Record<string, string> = {
        employeeNo: form.employeeNo.trim(),
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        cpNumber: form.cpNumber.trim(),
        position: form.position.trim(),
        projects: form.projects.trim(),
        branch: form.branch.trim(),
        role: form.role,
        status: form.status,
        password: form.password,
      };

      await api.post<{ employee: EmployeeProfile }>("/admin/employees", payload);
      addActivityLog(`Created employee "${payload.fullName}"`, adminLabel);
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
      });
      loadEmployees(search.trim());
      setIsCreateModalOpen(false);
    } catch (err) {
      setCreateError(getApiErrorMessage(err, "Failed to create employee."));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {createSuccess && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border-2 border-emerald-300 bg-white px-8 py-7 text-center shadow-soft dark:border-emerald-600 dark:bg-navy-800">
            <CheckCircle2 className="mx-auto h-20 w-20 text-emerald-600 dark:text-emerald-400" />
            <p className="mt-4 text-2xl font-bold tracking-wide text-emerald-800 dark:text-emerald-300">SUCCESS</p>
            <p className="mt-2 text-base text-navy-800 dark:text-navy-300">{createSuccess}</p>
          </div>
        </div>
      )}
      {viewingEmployee && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-navy-950/40 p-4">
          <div
            className="w-full max-w-lg rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-800"
            role="dialog"
            aria-labelledby="employee-details-title"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 id="employee-details-title" className="text-lg font-semibold text-navy-950 dark:text-white">
                Employee details
              </h2>
              <button
                type="button"
                onClick={() => setViewingEmployee(null)}
                className="rounded-lg p-1 text-navy-700 hover:bg-navy-100 dark:text-navy-400 dark:hover:bg-navy-700"
              >
                <X size={18} />
              </button>
            </div>
            <dl className="space-y-3 text-sm">
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <dt className="shrink-0 font-semibold text-navy-700 dark:text-navy-400">Employee No</dt>
                <dd className="text-navy-950 dark:text-navy-100">{viewingEmployee.employeeNo || "—"}</dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <dt className="shrink-0 font-semibold text-navy-700 dark:text-navy-400">Full name</dt>
                <dd className="text-navy-950 dark:text-navy-100">{viewingEmployee.fullName}</dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <dt className="shrink-0 font-semibold text-navy-700 dark:text-navy-400">Email</dt>
                <dd className="break-all text-navy-950 dark:text-navy-100">{viewingEmployee.email}</dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <dt className="shrink-0 font-semibold text-navy-700 dark:text-navy-400">CP number</dt>
                <dd className="text-navy-950 dark:text-navy-100">{viewingEmployee.cpNumber || "—"}</dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <dt className="shrink-0 font-semibold text-navy-700 dark:text-navy-400">Position</dt>
                <dd className="text-navy-950 dark:text-navy-100">{viewingEmployee.position || "—"}</dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <dt className="shrink-0 font-semibold text-navy-700 dark:text-navy-400">Project</dt>
                <dd className="text-navy-950 dark:text-navy-100">{viewingEmployee.projects || "—"}</dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <dt className="shrink-0 font-semibold text-navy-700 dark:text-navy-400">Branch</dt>
                <dd className="text-navy-950 dark:text-navy-100">{viewingEmployee.branch || "—"}</dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <dt className="shrink-0 font-semibold text-navy-700 dark:text-navy-400">Role</dt>
                <dd className="text-navy-950 dark:text-navy-100">{viewingEmployee.role}</dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <dt className="shrink-0 font-semibold text-navy-700 dark:text-navy-400">Status</dt>
                <dd className="text-navy-950 dark:text-navy-100">{viewingEmployee.status || "—"}</dd>
              </div>
              <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                <dt className="shrink-0 font-semibold text-navy-700 dark:text-navy-400">Created</dt>
                <dd className="text-navy-950 dark:text-navy-100">
                  {viewingEmployee.createdAt
                    ? new Date(viewingEmployee.createdAt).toLocaleString()
                    : "—"}
                </dd>
              </div>
            </dl>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const emp = viewingEmployee;
                  setViewingEmployee(null);
                  openEditModal(emp);
                }}
                className="rounded-lg border border-navy-200 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-navy-50 dark:border-navy-600 dark:bg-navy-700 dark:text-navy-100 dark:hover:bg-navy-600"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => setViewingEmployee(null)}
                className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800 dark:bg-navy-600 dark:hover:bg-navy-500"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {deletingEmployee && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-navy-950/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-800">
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
        </div>
      )}

      {editingEmployeeId && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-navy-950/40 p-4">
          <div className="w-full max-w-3xl rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-800">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-950 dark:text-white">Edit Account</h2>
              <button
                type="button"
                onClick={() => setEditingEmployeeId(null)}
                className="rounded-lg p-1 text-navy-700 hover:bg-navy-100 dark:text-navy-400 dark:hover:bg-navy-700"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleUpdateEmployee}
              className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"
            >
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
                  className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-navy-900 outline-none dark:bg-navy-900 dark:text-navy-100 ${
                    fullNameErrorEdit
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
                  className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-navy-900 outline-none dark:bg-navy-900 dark:text-navy-100 ${
                    cpErrorEdit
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
                  Project
                </span>
                <select
                  value={editForm.projects}
                  onChange={(e) =>
                    setEditForm((prev) => ({ ...prev, projects: e.target.value }))
                  }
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
                    }))
                  }
                  required
                  className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100"
                >
                  <option value="EMPLOYEE">EMPLOYEE</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </label>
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

              <div className="flex items-end justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingEmployeeId(null)}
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
            </form>
          </div>
        </div>
      )}

      {isCreateModalOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-navy-950/40 p-4">
          <div className="w-full max-w-3xl rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-800">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-950 dark:text-white">Add Employee Account</h2>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="rounded-lg p-1 text-navy-700 hover:bg-navy-100 dark:text-navy-400 dark:hover:bg-navy-700"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleCreateEmployee}
              className="grid gap-3 md:grid-cols-2 xl:grid-cols-3"
            >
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
                  className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-navy-900 outline-none dark:bg-navy-900 dark:text-navy-100 dark:placeholder-navy-500 ${
                    fullNameErrorCreate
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
                  className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-navy-900 outline-none dark:bg-navy-900 dark:text-navy-100 dark:placeholder-navy-500 ${
                    cpErrorCreate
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
                  Project
                </span>
                <select
                  value={form.projects}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, projects: e.target.value }))
                  }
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
                    }))
                  }
                  required
                  className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100"
                >
                  <option value="EMPLOYEE">EMPLOYEE</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </label>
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

              <div className="flex items-end justify-end gap-2 md:col-span-2 xl:col-span-3">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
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
            </form>

            {createError && (
              <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
                {createError}
              </p>
            )}
          </div>
        </div>
      )}

      {projectEmployeeStats.length > 0 && (
        <section className="space-y-1">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-200">
            Projects Overview
          </h2>
          <div className="flex flex-wrap gap-2 pt-1 pb-2 sm:gap-3">
            <div
              className="flex min-w-[145px] flex-none flex-col items-start justify-between rounded-xl bg-gradient-to-br from-navy-900 to-blue-600 px-2 py-2 text-left text-white shadow-[0_8px_16px_rgba(15,23,42,0.45)]"
            >
              <span className="text-[10px] font-semibold uppercase tracking-wide opacity-90 sm:text-[11px]">
                All Projects
              </span>
              <p className="mt-0.5 text-[10px] font-semibold sm:text-[11px]">All accounts</p>
              <p className="mt-1 text-lg font-bold sm:text-xl">{employees.length}</p>
              <p className="mt-0.5 text-[9px] opacity-90 sm:text-[10px]">
                total account{employees.length === 1 ? "" : "s"}
              </p>
            </div>
            {projectEmployeeStats.map((stat) => (
              <div
                key={stat.id}
                className="flex min-w-[145px] flex-none flex-col items-start justify-between rounded-xl bg-gradient-to-br from-navy-900 to-blue-600 px-2 py-2 text-left text-white shadow-[0_8px_16px_rgba(15,23,42,0.45)]"
              >
                <span className="text-[10px] font-semibold uppercase tracking-wide opacity-90 sm:text-[11px]">
                  Project
                </span>
                <p className="mt-0.5 line-clamp-2 text-[10px] font-semibold sm:text-[11px]">
                  {stat.name}
                </p>
                <p className="mt-1 text-lg font-bold sm:text-xl">{stat.count}</p>
                <p className="mt-0.5 text-[9px] opacity-90 sm:text-[10px]">
                  account{stat.count === 1 ? "" : "s"} in this project
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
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
              onKeyDown={(e) => { if (e.key === "Enter") loadEmployees(search.trim()); }}
              placeholder="Search by name, number, email, CP, position, role"
              className="w-full rounded-lg border border-navy-200 px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 md:w-80 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100 dark:placeholder-navy-500"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setCreateError("");
              loadOptions();
              setIsCreateModalOpen(true);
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
        ) : (
          <>
            <div className="space-y-3 md:hidden">
              {filteredEmployees.map((employee) => (
                <article
                  key={employee.id}
                  className="rounded-xl border border-navy-200 bg-white p-4 shadow-soft dark:border-navy-700 dark:bg-navy-900"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-navy-950 dark:text-white">
                        {employee.fullName}
                      </p>
                      <p className="mt-1 text-xs text-navy-700 dark:text-navy-300">
                        <span className="font-medium text-navy-800 dark:text-navy-200">Project:</span>{" "}
                        {employee.projects || "—"}
                      </p>
                      <p className="mt-0.5 text-xs text-navy-700 dark:text-navy-300">
                        <span className="font-medium text-navy-800 dark:text-navy-200">Role:</span>{" "}
                        {employee.position || "—"}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium shadow-sm ${
                        employee.status === "ACTIVE"
                          ? "border-green-200 bg-green-50 text-green-800 dark:border-green-700/50 dark:bg-green-500/15 dark:text-green-300"
                          : employee.status === "INACTIVE"
                            ? "border-red-200 bg-red-50 text-red-800 dark:border-red-700/50 dark:bg-red-500/15 dark:text-red-300"
                            : "border-navy-200 bg-navy-50 text-navy-700 dark:border-navy-600 dark:bg-navy-700/50 dark:text-navy-300"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          employee.status === "ACTIVE"
                            ? "bg-green-500 dark:bg-green-400"
                            : employee.status === "INACTIVE"
                              ? "bg-red-500 dark:bg-red-400"
                              : "bg-navy-400"
                        }`}
                        aria-hidden
                      />
                      {employee.status || "—"}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setViewingEmployee(employee)}
                      className="rounded-lg border border-navy-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-800 hover:bg-navy-50 dark:border-navy-700 dark:bg-navy-800 dark:text-navy-300 dark:hover:bg-navy-700"
                    >
                      View details
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(employee)}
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

            <div className="hidden w-full overflow-x-auto rounded-xl border border-navy-200 dark:border-navy-700 md:block">
              <table className="min-w-full whitespace-nowrap divide-y divide-navy-200 bg-white dark:divide-navy-700 dark:bg-navy-900">
                <thead className="bg-navy-800 text-xs uppercase tracking-wide text-white dark:bg-navy-800 dark:text-white">
                  <tr>
                    <th className="px-3 py-3 text-left">Name</th>
                    <th className="px-3 py-3 text-left">Project</th>
                    <th className="px-3 py-3 text-left">Role</th>
                    <th className="px-3 py-3 text-left">Status</th>
                    <th className="px-3 py-3 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100 dark:divide-navy-700">
                  {filteredEmployees.map((employee) => (
                    <tr key={employee.id}>
                      <td className="px-3 py-3 text-left font-medium text-navy-900 dark:text-white">
                        {employee.fullName}
                      </td>
                      <td className="max-w-[12rem] truncate px-3 py-3 text-left text-navy-800 dark:text-navy-300">
                        {employee.projects || "—"}
                      </td>
                      <td className="max-w-[12rem] truncate px-3 py-3 text-left text-navy-800 dark:text-navy-300">
                        {employee.position || "—"}
                      </td>
                      <td className="px-3 py-3 text-left">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium shadow-sm ${
                            employee.status === "ACTIVE"
                              ? "border-green-200 bg-green-50 text-green-800 dark:border-green-700/50 dark:bg-green-500/15 dark:text-green-300"
                              : employee.status === "INACTIVE"
                                ? "border-red-200 bg-red-50 text-red-800 dark:border-red-700/50 dark:bg-red-500/15 dark:text-red-300"
                                : "border-navy-200 bg-navy-50 text-navy-700 dark:border-navy-600 dark:bg-navy-700/50 dark:text-navy-300"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              employee.status === "ACTIVE"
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
                            onClick={() => setViewingEmployee(employee)}
                            className="inline-flex items-center gap-1 rounded-lg border border-navy-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-800 hover:bg-navy-50 dark:border-navy-700 dark:bg-navy-800 dark:text-navy-300 dark:hover:bg-navy-700"
                            title="View details"
                          >
                            <Eye size={14} aria-hidden />
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(employee)}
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
          </>
        )}
      </section>
    </div>
  );
}
