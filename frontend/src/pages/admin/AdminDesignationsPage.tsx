import axios from "axios";
import { SquarePen, Trash2, X } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { api } from "../../lib/api";
import type { Designation } from "../../types";

interface CreateDesignationForm {
  name: string;
}

export default function AdminDesignationsPage() {
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [form, setForm] = useState<CreateDesignationForm>({ name: "" });
  const [isLoading, setIsLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [uiError, setUiError] = useState("");
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [deletingDesignation, setDeletingDesignation] = useState<Designation | null>(null);

  const loadDesignations = async (queryText = "") => {
    setIsLoading(true);
    setError("");
    try {
      const response = await api.get<{ designations: Designation[] }>("/admin/designations", {
        params: queryText ? { q: queryText } : {},
      });
      setDesignations(response.data.designations);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.message || "Failed to load designations.");
      } else {
        setError("Failed to load designations.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (search === "") {
      loadDesignations();
    }
  }, [search]);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setUiError("");
    setCreating(true);
    try {
      const payload = { name: form.name.trim() };
      if (!payload.name) {
        setUiError("Designation name is required.");
        return;
      }
      await api.post<{ designation: Designation }>("/admin/designations", payload);
      setForm({ name: "" });
      loadDesignations(search.trim());
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        setUiError(data?.message || "Failed to create designation.");
      } else {
        setUiError("Failed to create designation.");
      }
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (designation: Designation) => {
    setUiError("");
    setEditingId(designation.id);
    setEditName(designation.name);
  };

  const handleUpdate = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingId) return;
    const trimmed = editName.trim();
    if (!trimmed) return;

    setUiError("");
    setEditing(true);
    try {
      await api.put<{ designation: Designation }>(`/admin/designations/${editingId}`, {
        name: trimmed,
      });
      setEditingId(null);
      loadDesignations(search.trim());
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        setUiError(data?.message || "Failed to update designation.");
      } else {
        setUiError("Failed to update designation.");
      }
    } finally {
      setEditing(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingDesignation) return;
    setUiError("");
    try {
      await api.delete(`/admin/designations/${deletingDesignation.id}`);
      setDeletingDesignation(null);
      loadDesignations(search.trim());
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        setUiError(data?.message || "Failed to delete designation.");
      } else {
        setUiError("Failed to delete designation.");
      }
      setDeletingDesignation(null);
    }
  };

  return (
    <div className="space-y-6">
      {deletingDesignation && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-navy-950/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-navy-200 bg-white p-5 shadow-soft">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-950">Delete Designation</h2>
              <button
                type="button"
                onClick={() => setDeletingDesignation(null)}
                className="rounded-lg p-1 text-navy-700 hover:bg-navy-100"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-sm text-navy-800">
              Are you sure you want to delete?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingDesignation(null)}
                className="rounded-lg border border-navy-200 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-navy-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {editingId && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-navy-950/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-navy-200 bg-white p-5 shadow-soft">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-950">Edit Designation</h2>
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setUiError("");
                }}
                className="rounded-lg p-1 text-navy-700 hover:bg-navy-100"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleUpdate} className="space-y-4">
              {uiError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {uiError}
                </p>
              )}
              <label className="block">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800">
                  Name
                </span>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Enter designation"
                  required
                  className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setUiError("");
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
        <h1 className="text-lg font-semibold text-navy-950">Designation</h1>

        <form onSubmit={handleCreate} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm({ name: e.target.value })}
            placeholder="Enter designation"
            className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400"
          />
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center justify-center rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {creating ? "Saving..." : "Add Designation"}
          </button>
        </form>

        {uiError && (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {uiError}
          </p>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") loadDesignations(search.trim()); }}
            placeholder="Search designations"
            className="w-full rounded-lg border border-navy-200 px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 sm:w-80"
          />
          <button
            type="button"
            onClick={() => loadDesignations(search.trim())}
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
            Loading designations...
          </div>
        ) : designations.length === 0 ? (
          <div className="rounded-xl border border-navy-200 bg-white p-6 text-center text-sm text-navy-700">
            No designations have been created yet.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-navy-200">
            <table className="min-w-full divide-y divide-navy-200 bg-white text-sm">
              <thead className="bg-navy-50 text-left text-xs uppercase tracking-wide text-navy-800">
                <tr>
                  <th className="px-3 py-3">Designation</th>
                  <th className="px-3 py-3">Created</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {designations.map((designation) => (
                  <tr key={designation.id}>
                    <td className="px-3 py-3 font-medium text-navy-900">
                      {designation.name}
                    </td>
                    <td className="px-3 py-3 text-navy-800">
                      {designation.createdAt
                        ? new Date(designation.createdAt).toLocaleString()
                        : "-"}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(designation)}
                          className="rounded-lg border border-navy-200 bg-white p-2 text-navy-800 hover:bg-navy-50"
                          title="Edit designation"
                        >
                          <SquarePen size={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingDesignation(designation)}
                          className="rounded-lg border border-red-200 bg-white p-2 text-red-700 hover:bg-red-50"
                          title="Delete designation"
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

