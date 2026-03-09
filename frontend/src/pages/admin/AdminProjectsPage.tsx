import axios from "axios";
import { SquarePen, Trash2, X } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { api } from "../../lib/api";
import type { Project } from "../../types";
import { PROJECT_BRANCHES } from "../../types";

interface CreateProjectForm {
  name: string;
  branch: string;
}

export default function AdminProjectsPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [form, setForm] = useState<CreateProjectForm>({
    name: "",
    branch: PROJECT_BRANCHES[0],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [createError, setCreateError] = useState("");
  const [search, setSearch] = useState("");
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editBranch, setEditBranch] = useState<string>(PROJECT_BRANCHES[0]);

  const loadProjects = async (queryText = "") => {
    setIsLoading(true);
    setError("");
    try {
      const response = await api.get<{ projects: Project[] }>("/admin/projects", {
        params: queryText ? { q: queryText } : {},
      });
      setProjects(response.data.projects);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.message || "Failed to load projects.");
      } else {
        setError("Failed to load projects.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadProjects();
  }, []);

  const handleCreateProject = async (event: FormEvent) => {
    event.preventDefault();
    setCreateError("");
    setCreating(true);

    try {
      const payload = { name: form.name.trim(), branch: form.branch };
      if (!payload.name) {
        setCreateError("Project name is required.");
        return;
      }

      await api.post<{ project: Project }>("/admin/projects", payload);
      setForm({ name: "", branch: PROJECT_BRANCHES[0] });
      loadProjects(search.trim());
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
    setEditBranch(project.branch ?? PROJECT_BRANCHES[0]);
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
        branch: editBranch,
      });
      setEditingProjectId(null);
      loadProjects(search.trim());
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

  const handleDeleteProject = async (project: Project) => {
    const ok = window.confirm(`Delete project "${project.name}"?`);
    if (!ok) return;
    setCreateError("");
    try {
      await api.delete(`/admin/projects/${project.id}`);
      loadProjects(search.trim());
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        setCreateError(data?.message || "Failed to delete project.");
      } else {
        setCreateError("Failed to delete project.");
      }
    }
  };

  return (
    <div className="space-y-6">
      {editingProjectId && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-navy-950/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-navy-200 bg-white p-5 shadow-soft">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-950">Rename Project</h2>
              <button
                type="button"
                onClick={() => {
                  setEditingProjectId(null);
                  setCreateError("");
                }}
                className="rounded-lg p-1 text-navy-700 hover:bg-navy-100"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleUpdateProject} className="space-y-4">
              {createError && editingProjectId && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {createError}
                </p>
              )}
              <label className="block">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800">
                  Project Name
                </span>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Enter project name"
                  required
                  className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800">
                  Branch
                </span>
                <select
                  value={editBranch}
                  onChange={(e) => setEditBranch(e.target.value)}
                  className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400"
                >
                  {PROJECT_BRANCHES.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingProjectId(null);
                    setCreateError("");
                  }}
                  className="rounded-lg border border-navy-200 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-navy-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editing}
                  className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {editing ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <section className="rounded-xl border border-navy-200 bg-navy-50 p-4">
        <h1 className="text-lg font-semibold text-navy-950">Projects</h1>

        <form
          onSubmit={handleCreateProject}
          className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:flex-wrap"
        >
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            placeholder="Enter project name"
            className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 sm:max-w-xs"
          />
          <select
            value={form.branch}
            onChange={(e) => setForm((prev) => ({ ...prev, branch: e.target.value }))}
            className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 sm:w-auto sm:min-w-[180px]"
          >
            {PROJECT_BRANCHES.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center justify-center rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {creating ? "Saving..." : "Add Project"}
          </button>
        </form>

        {createError && (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {createError}
          </p>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects"
            className="w-full rounded-lg border border-navy-200 px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 sm:w-80"
          />
          <button
            type="button"
            onClick={() => loadProjects(search.trim())}
            className="rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm font-semibold text-navy-900 hover:bg-navy-50"
          >
            Search
          </button>
        </div>

        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        {isLoading ? (
          <div className="rounded-xl border border-navy-200 bg-white p-6 text-center text-sm text-navy-700">
            Loading projects...
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-xl border border-navy-200 bg-white p-6 text-center text-sm text-navy-700">
            No projects have been created yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-navy-200">
            <table className="min-w-full divide-y divide-navy-200 bg-white text-sm">
              <thead className="bg-navy-50 text-left text-xs uppercase tracking-wide text-navy-800">
                <tr>
                  <th className="px-3 py-3">Project Name</th>
                  <th className="px-3 py-3">Branch</th>
                  <th className="px-3 py-3">Created</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {projects.map((project) => (
                  <tr key={project.id}>
                    <td className="px-3 py-3 font-medium text-navy-900">
                      {project.name}
                    </td>
                    <td className="px-3 py-3 text-navy-800">
                      {project.branch ?? "—"}
                    </td>
                    <td className="px-3 py-3 text-navy-800">
                      {project.createdAt
                        ? new Date(project.createdAt).toLocaleString()
                        : "-"}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(project)}
                          className="rounded-lg border border-navy-200 bg-white p-2 text-navy-800 hover:bg-navy-50"
                          title="Edit project"
                        >
                          <SquarePen size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProject(project)}
                          className="rounded-lg border border-red-200 bg-white p-2 text-red-700 hover:bg-red-50"
                          title="Delete project"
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
        )}
      </section>
    </div>
  );
}
