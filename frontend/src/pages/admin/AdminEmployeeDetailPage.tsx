import axios from "axios";
import { ArrowLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, getImageUrl } from "../../lib/api";
import type { EmployeeProfile } from "../../types";

function getInitials(fullName: string) {
  const pieces = fullName.trim().split(/\s+/).filter(Boolean);
  if (pieces.length === 0) return "?";
  if (pieces.length === 1) return pieces[0].slice(0, 2).toUpperCase();
  return `${pieces[0][0] ?? ""}${pieces[1][0] ?? ""}`.toUpperCase();
}

export default function AdminEmployeeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [employee, setEmployee] = useState<EmployeeProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) {
      setError("Invalid employee id.");
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    api
      .get<{ employee: EmployeeProfile }>(`/admin/employees/${id}`)
      .then((res) => {
        if (!cancelled) setEmployee(res.data.employee);
      })
      .catch((err) => {
        if (cancelled) return;
        if (axios.isAxiosError(err)) {
          setError(err.response?.data?.message || "Failed to load employee.");
        } else {
          setError("Failed to load employee.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  if (isLoading) {
    return (
      <div className="rounded-xl border border-navy-200 bg-white p-8 text-center text-sm text-navy-700 dark:border-navy-700 dark:bg-navy-900 dark:text-slate-200">
        Loading employee…
      </div>
    );
  }

  if (error || !employee) {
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
          {error || "Employee not found."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        to="/admin/employees"
        className="inline-flex items-center gap-2 text-sm font-medium text-navy-900 dark:text-slate-100"
      >
        <ArrowLeft size={14} />
        Back to Employees
      </Link>

      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-navy-600 dark:bg-navy-900 sm:flex-row sm:items-center sm:gap-6 sm:p-5">
        {employee.profileImageUrl ? (
          <img
            src={getImageUrl(employee.profileImageUrl)}
            alt={`Profile photo of ${employee.fullName}`}
            className="h-24 w-24 shrink-0 rounded-full border border-slate-200 object-cover dark:border-navy-600 sm:h-28 sm:w-28"
          />
        ) : (
          <div
            className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-2xl font-semibold text-slate-700 dark:border-navy-600 dark:bg-navy-800 dark:text-slate-200 sm:h-28 sm:w-28 sm:text-3xl"
            aria-hidden
          >
            {getInitials(employee.fullName)}
          </div>
        )}
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white sm:text-xl">
            {employee.fullName}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {employee.position || "—"}
            {employee.employeeNo ? (
              <span className="text-slate-500 dark:text-slate-500">
                {" "}
                · {employee.employeeNo}
              </span>
            ) : null}
          </p>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-navy-600">
        <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-blue-600 text-white dark:bg-blue-700">
                <th className="px-3 py-3 text-base font-bold uppercase tracking-wider sm:px-4">
                  Feature description
                </th>
                <th className="px-3 py-3 text-base font-bold uppercase tracking-wider sm:px-4">
                  Information
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-navy-500/80">
              {(
                [
                  ["Employee No", employee.employeeNo || "—"],
                  ["Full name", employee.fullName],
                  ["Email", employee.email],
                  ["CP number", employee.cpNumber || "—"],
                  ["Position", employee.position || "—"],
                  ["Project", employee.projects || "—"],
                  ["Branch", employee.branch || "—"],
                  ["Account role", employee.role],
                  [
                    "Created",
                    employee.createdAt
                      ? new Date(employee.createdAt).toLocaleString()
                      : "—",
                  ],
                ] as const
              ).map(([label, value], i) => (
                <tr
                  key={label}
                  className={
                    i % 2 === 0
                      ? "bg-white dark:bg-navy-900"
                      : "bg-slate-50 dark:bg-navy-900"
                  }
                >
                  <td className="px-3 py-2.5 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-100 sm:px-4">
                    {label}
                  </td>
                  <td className="break-words px-3 py-2.5 text-[11px] leading-snug text-slate-900 dark:text-white sm:px-4">
                    {label === "Email" ? (
                      <span className="break-all">{value}</span>
                    ) : (
                      value
                    )}
                  </td>
                </tr>
              ))}
              <tr
                className={
                  9 % 2 === 0
                    ? "bg-white dark:bg-navy-900"
                    : "bg-slate-50 dark:bg-navy-900"
                }
              >
                <td className="px-3 py-2.5 text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-100 sm:px-4">
                  Status
                </td>
                <td className="px-3 py-2.5 text-[11px] leading-snug text-slate-900 dark:text-white sm:px-4">
                  <span className="inline-flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        employee.status === "ACTIVE"
                          ? "bg-green-500 dark:bg-green-400"
                          : employee.status === "INACTIVE"
                            ? "bg-red-500 dark:bg-red-400"
                            : "bg-slate-300 dark:bg-navy-600"
                      }`}
                      aria-hidden
                    />
                    <span className="font-medium text-slate-900 dark:text-white">
                      {employee.status || "—"}
                    </span>
                  </span>
                </td>
              </tr>
            </tbody>
        </table>
      </div>
    </div>
  );
}
