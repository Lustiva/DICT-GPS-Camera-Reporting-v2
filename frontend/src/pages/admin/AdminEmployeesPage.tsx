import axios from "axios";
import { FormEvent, useEffect, useState } from "react";
import { api } from "../../lib/api";
import type { EmployeeProfile } from "../../types";

interface CreateEmployeeForm {
  employeeNo: string;
  fullName: string;
  email: string;
  password: string;
}

export default function AdminEmployeesPage() {
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [createError, setCreateError] = useState("");
  const [createSuccess, setCreateSuccess] = useState("");
  const [generatedTempPassword, setGeneratedTempPassword] = useState("");
  const [creating, setCreating] = useState(false);

  const [form, setForm] = useState<CreateEmployeeForm>({
    employeeNo: "",
    fullName: "",
    email: "",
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

  useEffect(() => {
    loadEmployees();
  }, []);

  const handleCreateEmployee = async (event: FormEvent) => {
    event.preventDefault();
    setCreateError("");
    setCreateSuccess("");
    setGeneratedTempPassword("");
    setCreating(true);

    try {
      const payload: Record<string, string> = {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
      };
      if (form.employeeNo.trim()) payload.employeeNo = form.employeeNo.trim();
      if (form.password.trim()) payload.password = form.password;

      const response = await api.post<{
        employee: EmployeeProfile;
        tempPasswordGenerated: boolean;
        tempPassword?: string;
      }>("/admin/employees", payload);

      setCreateSuccess("Employee account created.");
      if (response.data.tempPasswordGenerated && response.data.tempPassword) {
        setGeneratedTempPassword(response.data.tempPassword);
      }

      setForm({
        employeeNo: "",
        fullName: "",
        email: "",
        password: "",
      });
      loadEmployees(search.trim());
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setCreateError(err.response?.data?.message || "Failed to create employee.");
      } else {
        setCreateError("Failed to create employee.");
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-navy-200 bg-navy-50 p-4">
        <h1 className="text-lg font-semibold text-navy-950">Create Employee Account</h1>
        <p className="mt-1 text-sm text-navy-700">
          Fill details to register an employee. Leave password empty to auto-generate
          a temporary password.
        </p>

        <form
          onSubmit={handleCreateEmployee}
          className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4"
        >
          <input
            value={form.employeeNo}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, employeeNo: e.target.value }))
            }
            placeholder="Employee No (optional)"
            className="rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400"
          />
          <input
            value={form.fullName}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, fullName: e.target.value }))
            }
            placeholder="Full name"
            required
            className="rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400"
          />
          <input
            type="email"
            value={form.email}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, email: e.target.value }))
            }
            placeholder="Email"
            required
            className="rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400"
          />
          <input
            type="password"
            value={form.password}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, password: e.target.value }))
            }
            placeholder="Password (optional)"
            className="rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400"
          />

          <button
            type="submit"
            disabled={creating}
            className="rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {creating ? "Creating..." : "Create Employee"}
          </button>
        </form>

        {createError && (
          <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {createError}
          </p>
        )}
        {createSuccess && (
          <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {createSuccess}
          </p>
        )}
        {generatedTempPassword && (
          <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Generated temporary password: <strong>{generatedTempPassword}</strong>
          </p>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by employee name / number"
            className="w-full rounded-lg border border-navy-200 px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400 md:w-80"
          />
          <button
            type="button"
            onClick={() => loadEmployees(search.trim())}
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
            Loading employees...
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-navy-200">
            <table className="min-w-full divide-y divide-navy-200 bg-white text-sm">
              <thead className="bg-navy-50 text-left text-xs uppercase tracking-wide text-navy-800">
                <tr>
                  <th className="px-3 py-3">Employee No</th>
                  <th className="px-3 py-3">Full Name</th>
                  <th className="px-3 py-3">Email</th>
                  <th className="px-3 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {employees.map((employee) => (
                  <tr key={employee.id}>
                    <td className="px-3 py-3 font-medium text-navy-900">
                      {employee.employeeNo}
                    </td>
                    <td className="px-3 py-3 text-navy-900">{employee.fullName}</td>
                    <td className="px-3 py-3 text-navy-800">{employee.email}</td>
                    <td className="px-3 py-3 text-navy-800">
                      {employee.createdAt
                        ? new Date(employee.createdAt).toLocaleString()
                        : "-"}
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
