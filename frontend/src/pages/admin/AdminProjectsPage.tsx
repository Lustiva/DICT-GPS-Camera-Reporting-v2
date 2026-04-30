import axios from "axios";
import { CheckCircle2, FolderKanban, SquarePen, Trash2, X } from "lucide-react";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "../../context/AuthContext";
import { isSystemAdmin } from "../../lib/adminPermissions";
import { addActivityLog } from "../../lib/adminActivityLog";
import { api } from "../../lib/api";
import {
  readStoredTablePageSize,
  writeStoredTablePageSize,
} from "../../lib/tablePageSize";
import type { Project } from "../../types";
import AdminPageTitleBanner from "../../components/AdminPageTitleBanner";
import AdminTablePaginationFooter from "../../components/AdminTablePaginationFooter";

const PROJECTS_PAGE_STORAGE_KEY = "dict_admin_projects_page_size";

export default function AdminProjectsPage() {
  const { user } = useAuth();
  const canManageAllProjects = isSystemAdmin(user);
  const adminLabel = user?.fullName ?? user?.email ?? "Admin";
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectsPage, setProjectsPage] = useState(1);
  const [projectsPageSize, setProjectsPageSize] = useState(() =>
    readStoredTablePageSize(PROJECTS_PAGE_STORAGE_KEY),
  );
  const [projectsTotal, setProjectsTotal] = useState(0);
  const [projectsTotalPages, setProjectsTotalPages] = useState(1);
  const [newProjectName, setNewProjectName] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [createError, setCreateError] = useState("");
  const [createSuccess, setCreateSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [searchDebounced, setSearchDebounced] = useState("");
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [deletingProject, setDeletingProject] = useState<Project | null>(null);

  const loadProjectsPage = useCallback(
    async (q: string, page: number, pageSize: number) => {
      setIsLoading(true);
      setError("");
      try {
        const params: Record<string, string> = {
          page: String(page),
          pageSize: String(pageSize),
        };
        if (q) params.q = q;
        const response = await api.get<{
          projects: Project[];
          total: number;
          totalPages: number;
        }>("/admin/projects", { params });
        setProjects(response.data.projects ?? []);
        setProjectsTotal(response.data.total ?? 0);
        setProjectsTotalPages(Math.max(1, response.data.totalPages ?? 1));
      } catch (err) {
        if (axios.isAxiosError(err)) {
          setError(err.response?.data?.message || "Failed to load projects.");
        } else {
          setError("Failed to load projects.");
        }
        setProjects([]);
        setProjectsTotal(0);
        setProjectsTotalPages(1);
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const reloadProjects = useCallback(() => {
    void loadProjectsPage(searchDebounced, projectsPage, projectsPageSize);
  }, [loadProjectsPage, searchDebounced, projectsPage, projectsPageSize]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearchDebounced(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setProjectsPage(1);
  }, [searchDebounced]);

  useEffect(() => {
    void loadProjectsPage(searchDebounced, projectsPage, projectsPageSize);
  }, [searchDebounced, projectsPage, projectsPageSize, loadProjectsPage]);

  const handleProjectsPageSizeChange = (next: number) => {
    writeStoredTablePageSize(PROJECTS_PAGE_STORAGE_KEY, next);
    setProjectsPageSize(next);
    setProjectsPage(1);
  };

  useEffect(() => {
    if (!createSuccess) return;
    const timer = window.setTimeout(() => setCreateSuccess(""), 2200);
    return () => window.clearTimeout(timer);
  }, [createSuccess]);

  const handleCreateProject = async (event: FormEvent) => {
    event.preventDefault();
    setCreateError("");
    const name = newProjectName.trim();
    if (!name) {
      setCreateError("Project name is required.");
      return;
    }
    setCreateSuccess("");
    setCreating(true);
    try {
      await api.post<{ project: Project }>("/admin/projects", { name });
      addActivityLog(`Created project "${name}"`, adminLabel);
      setNewProjectName("");
      setCreateSuccess("Project successfully created.");
      reloadProjects();
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        setCreateError(data?.message || "Failed to create project.");
      } else {
        setCreateError("Failed to create project.");
      }
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (project: Project) => {
    setCreateError("");
    setEditingProjectId(project.id);
    setEditName(project.name);
  };

  const handleUpdateProject = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingProjectId) return;
    const trimmed = editName.trim();
    if (!trimmed) return;

    setCreateError("");
    setEditing(true);
    try {
      await api.put<{ project: Project }>(`/admin/projects/${editingProjectId}`, {
        name: trimmed,
      });
      addActivityLog(`Updated project to "${trimmed}"`, adminLabel);
      setEditingProjectId(null);
      reloadProjects();
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        setCreateError(data?.message || "Failed to update project.");
      } else {
        setCreateError("Failed to update project.");
      }
    } finally {
      setEditing(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!deletingProject) return;
    const name = deletingProject.name;
    setCreateError("");
    try {
      await api.delete(`/admin/projects/${deletingProject.id}`);
      addActivityLog(`Deleted project "${name}"`, adminLabel);
      setDeletingProject(null);
      reloadProjects();
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        setCreateError(data?.message || "Failed to delete project.");
      } else {
        setCreateError("Failed to delete project.");
      }
      // Don't setDeletingProject(null) so they can see the error in the modal
    }
  };

  return (
    <div className="space-y-6">
      <AdminPageTitleBanner
        icon={FolderKanban}
        iconBoxClassName="bg-gradient-to-br from-teal-500 to-emerald-600"
        title="Projects"
        description="Manage all project entries"
        endSlot={
          projectsTotal > 0 ? (
            <span className="w-fit rounded-full border border-navy-200 bg-navy-50 px-3 py-1 text-xs font-semibold text-navy-700 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-300">
              {projectsTotal} project{projectsTotal === 1 ? "" : "s"}
            </span>
          ) : null
        }
      />

      {createSuccess && createPortal(
        <div className="pointer-events-none fixed inset-0 z-[100] flex items-center justify-center bg-navy-950/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border-2 border-emerald-300 bg-white px-8 py-7 text-center shadow-soft dark:border-emerald-600 dark:bg-navy-800">
            <CheckCircle2 className="mx-auto h-20 w-20 text-emerald-600 dark:text-emerald-400" />
            <p className="mt-4 text-2xl font-bold tracking-wide text-emerald-800 dark:text-emerald-300">
              SUCCESS
            </p>
            <p className="mt-2 text-base text-navy-800 dark:text-navy-300">{createSuccess}</p>
          </div>
        </div>,
        document.body
      )}
      {deletingProject && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-navy-950/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-800">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-950 dark:text-white">Delete Project</h2>
              <button
                type="button"
                onClick={() => setDeletingProject(null)}
                className="rounded-lg p-1 text-navy-700 hover:bg-navy-100 dark:text-navy-400 dark:hover:bg-navy-700"
              >
                <X size={18} />
              </button>
            </div>
            {createError && deletingProject && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800/50 dark:bg-red-900/20 dark:text-red-400">
                {createError}
              </div>
            )}
            <p className="text-sm text-navy-800 dark:text-navy-300">
              Are you sure you want to delete <span className="font-bold text-navy-950 dark:text-white">"{deletingProject.name}"</span>?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingProject(null)}
                className="rounded-lg border border-navy-200 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-navy-50 dark:border-navy-600 dark:bg-navy-700 dark:text-navy-100 dark:hover:bg-navy-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteProject}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {editingProjectId && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-navy-950/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-800">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-950 dark:text-white">Rename Project</h2>
              <button
                type="button"
                onClick={() => {
                  setEditingProjectId(null);
                  setCreateError("");
                }}
                className="rounded-lg p-1 text-navy-700 hover:bg-navy-100 dark:text-navy-400 dark:hover:bg-navy-700"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleUpdateProject} className="space-y-4">
              {createError && editingProjectId && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
                  {createError}
                </p>
              )}
              <label className="block">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                  Project Name
                </span>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Enter project name"
                  required
                  className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100 dark:placeholder-navy-500"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingProjectId(null);
                    setCreateError("");
                  }}
                  className="rounded-lg border border-navy-200 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-navy-50 dark:border-navy-600 dark:bg-navy-700 dark:text-navy-100 dark:hover:bg-navy-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editing}
                  className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-navy-600 dark:hover:bg-navy-500"
                >
                  {editing ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {canManageAllProjects && (
        <section className="rounded-xl border border-navy-200 bg-navy-50 p-3 dark:border-navy-700 dark:bg-navy-800">
          <form
            onSubmit={handleCreateProject}
            className="flex flex-col gap-2 sm:flex-row sm:flex-nowrap sm:items-center sm:gap-3"
          >
            <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
              Add project
            </span>
            <input
              type="text"
              value={newProjectName}
              onChange={(e) => setNewProjectName(e.target.value)}
              placeholder="Enter project name"
              className="h-9 min-w-0 flex-1 rounded-lg border border-navy-200 bg-white px-2.5 text-sm text-navy-900 outline-none focus:border-navy-400 sm:max-w-md dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100 dark:placeholder-navy-500"
            />
            <button
              type="submit"
              disabled={creating}
              className="h-9 shrink-0 rounded-lg bg-navy-900 px-4 text-xs font-semibold text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-navy-600 dark:hover:bg-navy-500"
            >
              {creating ? "Saving…" : "Add Project"}
            </button>
          </form>
          {createError && !editingProjectId && (
            <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
              {createError}
            </p>
          )}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-200">
          All Projects
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") reloadProjects();
            }}
            placeholder="Search projects"
            className="w-full rounded-lg border border-navy-200 px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 sm:w-80 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-100 dark:placeholder-navy-500"
          />
        </div>

        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
            {error}
          </p>
        )}

        {isLoading ? (
          <div className="rounded-xl border border-navy-200 bg-white p-6 text-center text-sm text-navy-700 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-400">
            Loading projects...
          </div>
        ) : projectsTotal === 0 && !search.trim() ? (
          <div className="rounded-xl border border-navy-200 bg-white p-6 text-center text-sm text-navy-700 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-400">
            No projects have been created yet.
          </div>
        ) : projectsTotal === 0 ? (
          <div className="rounded-xl border border-navy-200 bg-white p-6 text-center text-sm text-navy-700 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-400">
            No projects match your search.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="w-full overflow-x-auto rounded-xl border border-navy-200 dark:border-navy-700">
              <table className="min-w-full divide-y divide-navy-200 bg-white dark:divide-navy-700 dark:bg-navy-900">
                <thead className="bg-gradient-to-r from-[#0f3d6b] to-indigo-800 text-left">
                  <tr>
                    <th className="px-3 py-3">Project Name</th>
                    <th className="px-3 py-3">Created</th>
                    <th className="px-3 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100 dark:divide-navy-700">
                  {projects.map((project) => (
                    <tr key={project.id}>
                      <td className="px-3 py-3 font-medium text-navy-900 dark:text-white">
                        {project.name}
                      </td>
                      <td className="px-3 py-3 text-navy-800 dark:text-navy-300">
                        {project.createdAt
                          ? new Date(project.createdAt).toLocaleString()
                          : "-"}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(project)}
                            className="rounded-lg border border-navy-200 bg-white p-2 text-navy-800 hover:bg-navy-50 dark:border-navy-700 dark:bg-navy-800 dark:text-navy-300 dark:hover:bg-navy-700"
                            title="Edit project"
                          >
                            <SquarePen size={16} />
                          </button>
                          {canManageAllProjects && (
                            <button
                              type="button"
                              onClick={() => {
                                setCreateError("");
                                setDeletingProject(project);
                              }}
                              className="rounded-lg border border-red-200 bg-white p-2 text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-navy-800 dark:text-red-400 dark:hover:bg-red-900/30"
                              title="Delete project"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <AdminTablePaginationFooter
              page={projectsPage}
              pageSize={projectsPageSize}
              total={projectsTotal}
              totalPages={projectsTotalPages}
              onPageChange={setProjectsPage}
              onPageSizeChange={handleProjectsPageSizeChange}
              pageSizeInputId="admin-projects-rows-per-page"
            />
          </div>
        )}
      </section>
    </div>
  );
}
