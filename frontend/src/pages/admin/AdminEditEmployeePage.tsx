import axios from "axios";
import { ArrowLeft, Camera } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { addActivityLog } from "../../lib/adminActivityLog";
import { isSystemAdmin } from "../../lib/adminPermissions";
import { api, getImageUrl } from "../../lib/api";
import {
  dedupeProjectsByName,
  isProjectGroupSelected,
  reconcileAdminProjectIds,
  toggleAdminProjectSelection,
} from "../../lib/projectPicker";
import type { AdminScope, Designation, EmployeeProfile, Project } from "../../types";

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

export default function AdminEditEmployeePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const sysAdmin = isSystemAdmin(user);
  const adminLabel = user?.fullName ?? user?.email ?? "Admin";

  const [form, setForm] = useState<EditEmployeeForm>({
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
  const [projects, setProjects] = useState<Project[]>([]);
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [fullNameError, setFullNameError] = useState("");
  const [cpError, setCpError] = useState("");
  const [editProfileImage, setEditProfileImage] = useState<File | null>(null);
  const [editProfileRemoteUrl, setEditProfileRemoteUrl] = useState("");
  const [editProfileObjectUrl, setEditProfileObjectUrl] = useState("");
  const photoInputRef = useRef<HTMLInputElement>(null);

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
    let active = true;
    void (async () => {
      if (!id) {
        setError("Invalid employee id.");
        setLoading(false);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const [{ projects: freshProjects }, employeeRes] = await Promise.all([
          loadOptions(),
          api.get<{ employee: EmployeeProfile }>(`/admin/employees/${id}`),
        ]);
        if (!active) return;
        const employee = employeeRes.data.employee;
        setEditProfileRemoteUrl(employee.profileImageUrl ? getImageUrl(employee.profileImageUrl) : "");
        setForm({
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
      } catch (err) {
        if (!active) return;
        const message =
          axios.isAxiosError(err) && err.response?.data?.message
            ? String(err.response.data.message)
            : "Failed to load employee.";
        setError(message);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [id, loadOptions]);

  useEffect(() => {
    return () => {
      if (editProfileObjectUrl.startsWith("blob:")) {
        URL.revokeObjectURL(editProfileObjectUrl);
      }
    };
  }, [editProfileObjectUrl]);

  const projectsPickEdit = useMemo(
    () => dedupeProjectsByName(projects, form.adminProjectIds),
    [projects, form.adminProjectIds],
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

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!id) return;
    setError("");

    const fullNamePattern = /^[A-Za-z\s]+$/;
    if (!fullNamePattern.test(form.fullName.trim())) {
      setError("Full Name must not contain special characters (letters and spaces only).");
      return;
    }
    const cpPattern = /^09[0-9]{9}$/;
    if (!cpPattern.test(form.cpNumber.trim())) {
      setError("CP Number must start with 09 and be exactly 11 digits.");
      return;
    }

    setSaving(true);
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
      if (form.password.trim()) {
        fd.append("password", form.password);
      }
      if (sysAdmin && form.role === "ADMIN") {
        fd.append("adminScope", form.adminScope);
        fd.append(
          "adminProjectIds",
          JSON.stringify(form.adminScope === "PROJECT" ? form.adminProjectIds : []),
        );
      }
      if (editProfileImage) {
        fd.append("profileImage", editProfileImage);
      }

      await api.put(`/admin/employees/${id}`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      addActivityLog(`Updated employee "${form.fullName.trim()}"`, adminLabel);
      navigate(`/admin/employees/${id}`);
    } catch (err) {
      setError(getApiErrorMessage(err, "Failed to update employee."));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-navy-200 bg-white p-8 text-center text-sm text-navy-700 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-200">
        Loading employee account...
      </div>
    );
  }

  if (error && !form.employeeNo) {
    return (
      <div className="space-y-4">
        <Link
          to="/admin/employees"
          className="inline-flex items-center gap-2 text-sm font-medium text-navy-900 dark:text-slate-100"
        >
          <ArrowLeft size={14} />
          Back to Employees
        </Link>
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
          {error}
        </p>
      </div>
    );
  }

  const avatarSrc = editProfileObjectUrl || editProfileRemoteUrl;
  const displayInitials = form.fullName.trim().length ? getInitials(form.fullName) : "?";
  const sectionHeading =
    "mb-5 flex items-center gap-2 border-b border-slate-100 pb-3 text-xs font-bold uppercase tracking-[0.12em] text-slate-600 dark:border-navy-700 dark:text-slate-300";
  const sectionCardClass =
    "rounded-2xl border border-slate-200/90 border-t-indigo-200 bg-white p-6 shadow-soft dark:border-navy-700 dark:border-t-indigo-700/70 dark:bg-navy-800";
  const labelClass =
    "text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400";
  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition focus:border-navy-400 focus:ring-2 focus:ring-navy-500/10 dark:border-navy-600 dark:bg-navy-900 dark:text-slate-100";

  return (
    <div className="relative mx-auto w-full max-w-6xl pb-8">
      <div className="rounded-3xl border border-slate-200/80 bg-gradient-to-br from-slate-50 via-white to-indigo-50/50 p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.6)] dark:border-navy-700/60 dark:from-navy-950 dark:via-navy-900 dark:to-indigo-950/40 sm:p-6 md:p-8">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-soft backdrop-blur-sm dark:border-navy-700 dark:bg-navy-900/95 sm:p-6 md:p-8"
        >
          <div className="mb-8 rounded-2xl border border-slate-100 bg-gradient-to-r from-white to-slate-50 px-4 py-5 dark:border-navy-700 dark:from-navy-900 dark:to-navy-900/80 sm:px-5">
            <Link
              to="/admin/employees"
              className="inline-flex items-center gap-2 text-sm font-medium text-navy-800 transition-colors hover:text-navy-950 dark:text-slate-200 dark:hover:text-white"
            >
              <ArrowLeft size={16} className="opacity-80" aria-hidden />
              Back to Employees
            </Link>

            <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-start sm:gap-8">
              <div className="flex shrink-0 flex-col items-center sm:items-start">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    setEditProfileImage(file);
                    setEditProfileObjectUrl((prev) => {
                      if (prev.startsWith("blob:")) URL.revokeObjectURL(prev);
                      return file ? URL.createObjectURL(file) : "";
                    });
                  }}
                />
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt="Profile preview"
                    className="h-[7.5rem] w-[7.5rem] rounded-full border-2 border-white object-cover shadow-md ring-4 ring-indigo-100 dark:border-navy-600 dark:ring-indigo-900/60 sm:h-32 sm:w-32"
                  />
                ) : (
                  <div
                    className="flex h-[7.5rem] w-[7.5rem] items-center justify-center rounded-full border-2 border-dashed border-indigo-200 bg-gradient-to-br from-indigo-50 to-slate-50 text-3xl font-semibold text-slate-500 shadow-inner dark:border-indigo-800/70 dark:bg-gradient-to-br dark:from-navy-800 dark:to-indigo-900/30 dark:text-slate-300 sm:h-32 sm:w-32"
                    aria-hidden
                  >
                    {displayInitials}
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="mt-3 inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-navy-800 shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-50 dark:border-navy-600 dark:bg-navy-800 dark:text-slate-100 dark:hover:bg-navy-700"
                >
                  <Camera size={14} aria-hidden />
                  {avatarSrc ? "Change photo" : "Upload photo"}
                </button>
                <p className="mt-2 max-w-[12rem] text-center text-[11px] leading-snug text-slate-500 dark:text-slate-400 sm:text-left">
                  Max 5MB, images only. Optional.
                </p>
              </div>

              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-indigo-700 dark:border-indigo-700/70 dark:bg-indigo-900/20 dark:text-indigo-300">
                  Account update
                </span>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-[1.65rem]">
                  Edit Employee Account
                </h1>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Update the account details below. Leave password blank to keep the current one.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-8">
            <div className={`${sectionCardClass} border-l-4 border-l-indigo-300 dark:border-l-indigo-500/70`}>
              <h2 className={sectionHeading}>
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 dark:bg-indigo-300" />
                Basic information
              </h2>
              <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                <label className="flex flex-col gap-1">
                  <span className={labelClass}>Employee No *</span>
                  <input
                    value={form.employeeNo}
                    onChange={(e) => setForm((prev) => ({ ...prev, employeeNo: e.target.value }))}
                    required
                    className={inputClass}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className={labelClass}>Full Name *</span>
                  <input
                    value={form.fullName}
                    onChange={(e) => {
                      const value = e.target.value;
                      setForm((prev) => ({ ...prev, fullName: formatNameInput(value) }));
                      const fullNamePattern = /^[A-Za-z\s]+$/;
                      setFullNameError(value && !fullNamePattern.test(value.trim()) ? "Full Name must not contain special characters (letters and spaces only)." : "");
                    }}
                    required
                    className={`${inputClass} ${fullNameError ? "border-red-500 focus:border-red-500" : ""}`}
                  />
                  {fullNameError ? <p className="text-xs text-red-600 dark:text-red-400">{fullNameError}</p> : null}
                </label>
                <label className="flex flex-col gap-1">
                  <span className={labelClass}>Email *</span>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                    required
                    className={inputClass}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className={labelClass}>CP Number *</span>
                  <input
                    value={form.cpNumber}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, "").slice(0, 11);
                      setForm((prev) => ({ ...prev, cpNumber: value }));
                      const fullPattern = /^09[0-9]{9}$/;
                      if (!value) return setCpError("");
                      if (!value.startsWith("0") || (value.length >= 2 && !value.startsWith("09")) || (value.length === 11 && !fullPattern.test(value))) {
                        return setCpError("CP Number must start with 09 and be exactly 11 digits.");
                      }
                      setCpError("");
                    }}
                    required
                    maxLength={11}
                    pattern="^09[0-9]{9}$"
                    inputMode="numeric"
                    title="CP Number must start with 09 and be exactly 11 digits"
                    className={`${inputClass} ${cpError ? "border-red-500 focus:border-red-500" : ""}`}
                  />
                  {cpError ? <p className="text-xs text-red-600 dark:text-red-400">{cpError}</p> : null}
                </label>
              </div>
            </div>

            <div className={`${sectionCardClass} border-l-4 border-l-sky-300 dark:border-l-sky-500/70`}>
              <h2 className={sectionHeading}>
                <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 dark:bg-indigo-300" />
                Role & assignment
              </h2>
              <div className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                <label className="flex flex-col gap-1">
                  <span className={labelClass}>Position *</span>
                  <input value={form.position} onChange={(e) => setForm((prev) => ({ ...prev, position: e.target.value }))} required className={inputClass} />
                </label>
                <label className="flex flex-col gap-1">
                  <span className={labelClass}>Project{form.role === "EMPLOYEE" && !sysAdmin ? " *" : ""}</span>
                  <select value={form.projects} onChange={(e) => setForm((prev) => ({ ...prev, projects: e.target.value }))} required={form.role === "EMPLOYEE" && !sysAdmin} className={inputClass}>
                    <option value="">Select project</option>
                    {projects.map((project) => <option key={project.id} value={project.name}>{project.name}</option>)}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className={labelClass}>Branch</span>
                  <select value={form.branch} onChange={(e) => setForm((prev) => ({ ...prev, branch: e.target.value }))} className={inputClass}>
                    <option value="">Select branch / designation</option>
                    {designations.map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className={labelClass}>Role *</span>
                  <select value={form.role} onChange={(e) => setForm((prev) => ({ ...prev, role: e.target.value as "ADMIN" | "EMPLOYEE", adminScope: e.target.value === "ADMIN" ? prev.adminScope : "SYSTEM", adminProjectIds: e.target.value === "ADMIN" ? prev.adminProjectIds : [] }))} required disabled={!sysAdmin} className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-70`}>
                    <option value="EMPLOYEE">Employee</option>
                    {sysAdmin ? <option value="ADMIN">Administrator</option> : null}
                  </select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className={labelClass}>Status *</span>
                  <select value={form.status} onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value as "ACTIVE" | "INACTIVE" }))} required className={inputClass}>
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 sm:col-span-2 lg:col-span-2">
                  <span className={labelClass}>Password</span>
                  <input type="password" value={form.password} onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))} minLength={8} title="Password must be at least 8 characters" placeholder="Leave blank to keep current password" className={`${inputClass} dark:placeholder-navy-500`} />
                </label>
              </div>

              {sysAdmin && form.role === "ADMIN" ? (
                <div className="mt-6 space-y-4 border-t border-slate-100 pt-6 dark:border-navy-700">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">Administrator scope</h3>
                  <label className="flex flex-col gap-1 max-w-md">
                    <span className={labelClass}>Administrator access *</span>
                    <select value={form.adminScope} onChange={(e) => setForm((prev) => ({ ...prev, adminScope: e.target.value as AdminScope, adminProjectIds: e.target.value === "PROJECT" ? prev.adminProjectIds : [] }))} className={inputClass}>
                      <option value="SYSTEM">System (all projects)</option>
                      <option value="PROJECT">Project only</option>
                    </select>
                  </label>
                  {form.adminScope === "PROJECT" ? (
                    <div className="rounded-xl border border-slate-100 p-3 dark:border-navy-700">
                      <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Assigned projects *</span>
                      <div className="flex max-h-32 flex-wrap gap-3 overflow-y-auto">
                        {projectsPickEdit.map((p) => (
                          <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-sm text-slate-900 hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-navy-900/50">
                            <input
                              type="checkbox"
                              checked={isProjectGroupSelected(form.adminProjectIds, p, projects)}
                              onChange={(e) => setForm((prev) => ({ ...prev, adminProjectIds: toggleAdminProjectSelection(prev.adminProjectIds, p, e.target.checked, projects) }))}
                              className="rounded border-slate-300 dark:border-navy-500"
                            />
                            {p.name}
                          </label>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            {error ? (
              <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
                {error}
              </p>
            ) : null}

            <div className="mt-2 flex flex-col gap-3 border-t border-slate-200 pt-8 sm:flex-row sm:justify-end sm:gap-4 dark:border-navy-700">
              <button
                type="button"
                onClick={() => navigate(`/admin/employees/${id}`)}
                className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-50 dark:border-navy-600 dark:bg-navy-800 dark:text-slate-100 dark:hover:bg-navy-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-gradient-to-r from-navy-800 to-indigo-700 px-5 py-2.5 text-sm font-semibold text-white shadow-md transition hover:-translate-y-0.5 hover:from-navy-700 hover:to-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:from-navy-600 dark:to-indigo-500"
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
