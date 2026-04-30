import axios from "axios";
import { CheckCircle2, MapPin, SquarePen, Trash2, X } from "lucide-react";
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
import type { Designation } from "../../types";
import AdminPageTitleBanner from "../../components/AdminPageTitleBanner";
import AdminTablePaginationFooter from "../../components/AdminTablePaginationFooter";

const DESIGNATIONS_PAGE_STORAGE_KEY = "dict_admin_designations_page_size";

export default function AdminDesignationsPage() {
  const { user } = useAuth();
  const canManageDesignations = isSystemAdmin(user);
  const adminLabel = user?.fullName ?? user?.email ?? "Admin";
  const [designations, setDesignations] = useState<Designation[]>([]);
  const [designationsPage, setDesignationsPage] = useState(1);
  const [designationsPageSize, setDesignationsPageSize] = useState(() =>
    readStoredTablePageSize(DESIGNATIONS_PAGE_STORAGE_KEY),
  );
  const [designationsTotal, setDesignationsTotal] = useState(0);
  const [designationsTotalPages, setDesignationsTotalPages] = useState(1);
  const [newDesignationName, setNewDesignationName] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [uiError, setUiError] = useState("");
  const [createSuccess, setCreateSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [searchDebounced, setSearchDebounced] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [deletingDesignation, setDeletingDesignation] = useState<Designation | null>(null);

  const loadDesignationsPage = useCallback(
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
          designations: Designation[];
          total: number;
          totalPages: number;
        }>("/admin/designations", { params });
        setDesignations(response.data.designations ?? []);
        setDesignationsTotal(response.data.total ?? 0);
        setDesignationsTotalPages(Math.max(1, response.data.totalPages ?? 1));
      } catch (err) {
        if (axios.isAxiosError(err)) {
          setError(err.response?.data?.message || "Failed to load designations.");
        } else {
          setError("Failed to load designations.");
        }
        setDesignations([]);
        setDesignationsTotal(0);
        setDesignationsTotalPages(1);
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const reloadDesignations = useCallback(() => {
    void loadDesignationsPage(searchDebounced, designationsPage, designationsPageSize);
  }, [loadDesignationsPage, searchDebounced, designationsPage, designationsPageSize]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSearchDebounced(search.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setDesignationsPage(1);
  }, [searchDebounced]);

  useEffect(() => {
    void loadDesignationsPage(searchDebounced, designationsPage, designationsPageSize);
  }, [searchDebounced, designationsPage, designationsPageSize, loadDesignationsPage]);

  const handleDesignationsPageSizeChange = (next: number) => {
    writeStoredTablePageSize(DESIGNATIONS_PAGE_STORAGE_KEY, next);
    setDesignationsPageSize(next);
    setDesignationsPage(1);
  };

  useEffect(() => {
    if (!createSuccess) return;
    const timer = window.setTimeout(() => setCreateSuccess(""), 2200);
    return () => window.clearTimeout(timer);
  }, [createSuccess]);

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    setUiError("");
    const name = newDesignationName.trim();
    if (!name) {
      setUiError("Designation name is required.");
      return;
    }
    setCreateSuccess("");
    setCreating(true);
    try {
      await api.post<{ designation: Designation }>("/admin/designations", { name });
      addActivityLog(`Created designation "${name}"`, adminLabel);
      setNewDesignationName("");
      setCreateSuccess("Designation successfully created.");
      reloadDesignations();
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
      addActivityLog(`Updated designation to "${trimmed}"`, adminLabel);
      setEditingId(null);
      reloadDesignations();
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
    const name = deletingDesignation.name;
    setUiError("");
    try {
      await api.delete(`/admin/designations/${deletingDesignation.id}`);
      addActivityLog(`Deleted designation "${name}"`, adminLabel);
      setDeletingDesignation(null);
      reloadDesignations();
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
      <AdminPageTitleBanner
        icon={MapPin}
        iconBoxClassName="bg-gradient-to-br from-rose-500 to-pink-600"
        title="Designations"
        description="Manage office branch / designation entries"
        endSlot={
          designationsTotal > 0 ? (
            <span className="w-fit rounded-full border border-navy-200 bg-navy-50 px-3 py-1 text-xs font-semibold text-navy-700 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-300">
              {designationsTotal} designation{designationsTotal === 1 ? "" : "s"}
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
      {deletingDesignation && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-navy-950/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-800">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-950 dark:text-white">Delete Designation</h2>
              <button
                type="button"
                onClick={() => setDeletingDesignation(null)}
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
                onClick={() => setDeletingDesignation(null)}
                className="rounded-lg border border-navy-200 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-navy-50 dark:border-navy-600 dark:bg-navy-700 dark:text-navy-100 dark:hover:bg-navy-600"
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
        </div>,
        document.body
      )}

      {editingId && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-navy-950/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-800">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-950 dark:text-white">Edit Designation</h2>
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setUiError("");
                }}
                className="rounded-lg p-1 text-navy-700 hover:bg-navy-100 dark:text-navy-400 dark:hover:bg-navy-700"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleUpdate} className="space-y-4">
              {uiError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
                  {uiError}
                </p>
              )}
              <label className="block">
                <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
                  Name
                </span>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Enter designation"
                  required
                  className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100 dark:placeholder-navy-500"
                />
              </label>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setUiError("");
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

      {canManageDesignations && (
        <section className="rounded-xl border border-navy-200 bg-navy-50 p-3 dark:border-navy-700 dark:bg-navy-800">
          <form
            onSubmit={handleCreate}
            className="flex flex-col gap-2 sm:flex-row sm:flex-nowrap sm:items-center sm:gap-3"
          >
            <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
              Add designation
            </span>
            <input
              type="text"
              value={newDesignationName}
              onChange={(e) => setNewDesignationName(e.target.value)}
              placeholder="Enter designation"
              className="h-9 min-w-0 flex-1 rounded-lg border border-navy-200 bg-white px-2.5 text-sm text-navy-900 outline-none focus:border-navy-400 sm:max-w-md dark:border-navy-600 dark:bg-navy-900 dark:text-navy-100 dark:placeholder-navy-500"
            />
            <button
              type="submit"
              disabled={creating}
              className="h-9 shrink-0 rounded-lg bg-navy-900 px-4 text-xs font-semibold text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-navy-600 dark:hover:bg-navy-500"
            >
              {creating ? "Saving…" : "Add Designation"}
            </button>
          </form>
          {uiError && !editingId && (
            <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
              {uiError}
            </p>
          )}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-200">
          All Designations
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") reloadDesignations();
            }}
            placeholder="Search designations"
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
            Loading designations...
          </div>
        ) : designationsTotal === 0 && !search.trim() ? (
          <div className="rounded-xl border border-navy-200 bg-white p-6 text-center text-sm text-navy-700 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-400">
            No designations have been created yet.
          </div>
        ) : designationsTotal === 0 ? (
          <div className="rounded-xl border border-navy-200 bg-white p-6 text-center text-sm text-navy-700 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-400">
            No designations match your search.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="w-full overflow-x-auto rounded-xl border border-navy-200 dark:border-navy-700">
              <table className="min-w-full divide-y divide-navy-200 bg-white dark:divide-navy-700 dark:bg-navy-900">
                <thead className="bg-[#0f3d6b] text-left text-white">
                  <tr>
                    <th className="px-3 py-3">Designation</th>
                    <th className="px-3 py-3">Created</th>
                    {canManageDesignations && (
                      <th className="sticky right-0 z-20 bg-[#0f3d6b] px-3 py-3 text-right shadow-[-8px_0_12px_-6px_rgba(0,0,0,0.2)]">Actions</th>
                    )}
                  </tr>
                </thead>
                  <tbody className="divide-y divide-navy-100 dark:divide-navy-700">
                    {designations.map((designation) => (
                      <tr key={designation.id} className="group hover:bg-navy-50/50 dark:hover:bg-navy-800/50">
                        <td className="px-3 py-3 font-medium text-navy-900 dark:text-white">
                          {designation.name}
                        </td>
                        <td className="px-3 py-3 text-navy-800 dark:text-navy-300">
                          {designation.createdAt
                            ? new Date(designation.createdAt).toLocaleString()
                            : "-"}
                        </td>
                        {canManageDesignations && (
                          <td className="sticky right-0 z-10 bg-white px-3 py-3 shadow-[-12px_0_15px_-10px_rgba(0,0,0,0.1)] group-hover:bg-navy-50/50 dark:bg-navy-900 dark:group-hover:bg-navy-800/50">
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => openEditModal(designation)}
                                className="rounded-lg border border-navy-200 bg-white p-2 text-navy-800 hover:bg-navy-50 dark:border-navy-700 dark:bg-navy-800 dark:text-navy-300 dark:hover:bg-navy-700"
                                title="Edit designation"
                              >
                                <SquarePen size={16} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingDesignation(designation)}
                                className="rounded-lg border border-red-200 bg-white p-2 text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-navy-800 dark:text-red-400 dark:hover:bg-red-900/30"
                                title="Delete designation"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <AdminTablePaginationFooter
              page={designationsPage}
              pageSize={designationsPageSize}
              total={designationsTotal}
              totalPages={designationsTotalPages}
              onPageChange={setDesignationsPage}
              onPageSizeChange={handleDesignationsPageSizeChange}
              pageSizeInputId="admin-designations-rows-per-page"
            />
          </div>
        )}
      </section>
    </div>
  );
}
