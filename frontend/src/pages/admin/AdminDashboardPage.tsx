import axios from "axios";
import { Search } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, getImageUrl } from "../../lib/api";
import type { EmployeeProfile, Report } from "../../types";

interface ReportFilters {
  eventType: string;
  employee: string;
  fromDate: string;
  toDate: string;
}

function toUtcDateStart(dateText: string) {
  return new Date(`${dateText}T00:00:00`).toISOString();
}

function toUtcDateEnd(dateText: string) {
  return new Date(`${dateText}T23:59:59.999`).toISOString();
}

export default function AdminDashboardPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState<ReportFilters>({
    eventType: "",
    employee: "",
    fromDate: "",
    toDate: "",
  });

  const loadReports = async (nextFilters: ReportFilters) => {
    setIsLoading(true);
    setError("");
    try {
      const params: Record<string, string> = {};
      if (nextFilters.eventType) params.eventType = nextFilters.eventType;
      if (nextFilters.employee) params.employee = nextFilters.employee;
      if (nextFilters.fromDate) params.from = toUtcDateStart(nextFilters.fromDate);
      if (nextFilters.toDate) params.to = toUtcDateEnd(nextFilters.toDate);

      const response = await api.get<{ reports: Report[] }>("/admin/reports", {
        params,
      });
      setReports(response.data.reports);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.message || "Failed to load reports.");
      } else {
        setError("Failed to load reports.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadReports(filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFilterSubmit = (event: FormEvent) => {
    event.preventDefault();
    loadReports(filters);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-navy-950">Report Dashboard</h1>
      </div>

      <form
        onSubmit={handleFilterSubmit}
        className="grid gap-3 rounded-xl border border-navy-200 bg-navy-50 p-3 md:grid-cols-5"
      >
        <select
          value={filters.eventType}
          onChange={(e) =>
            setFilters((prev) => ({ ...prev, eventType: e.target.value }))
          }
          className="rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400"
        >
          <option value="">All Event Types</option>
          <option value="Road Damage">Road Damage</option>
          <option value="Flood">Flood</option>
          <option value="Telecom Outage">Telecom Outage</option>
          <option value="Power Interruption">Power Interruption</option>
          <option value="Public Safety Incident">Public Safety Incident</option>
        </select>

        <input
          type="date"
          value={filters.fromDate}
          onChange={(e) =>
            setFilters((prev) => ({ ...prev, fromDate: e.target.value }))
          }
          className="rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400"
        />

        <input
          type="date"
          value={filters.toDate}
          onChange={(e) =>
            setFilters((prev) => ({ ...prev, toDate: e.target.value }))
          }
          className="rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400"
        />

        <input
          type="text"
          value={filters.employee}
          placeholder="Employee name or No."
          onChange={(e) =>
            setFilters((prev) => ({ ...prev, employee: e.target.value }))
          }
          className="rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-navy-400"
        />

        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-navy-900 px-3 py-2 text-sm font-semibold text-white hover:bg-navy-800"
        >
          <Search size={14} />
          Apply Filters
        </button>
      </form>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      {isLoading ? (
        <div className="rounded-xl border border-navy-200 bg-white p-8 text-center text-sm text-navy-700">
          Loading reports...
        </div>
      ) : !reports.length ? (
        <div className="rounded-xl border border-navy-200 bg-white p-8 text-center text-sm text-navy-700">
          No reports found for the current filters.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-navy-200">
          <table className="min-w-full divide-y divide-navy-200 bg-white text-sm">
            <thead className="bg-navy-50 text-left text-xs uppercase tracking-wide text-navy-800">
              <tr>
                <th className="px-3 py-3">Photo</th>
                <th className="px-3 py-3">Event Type</th>
                <th className="px-3 py-3">Captured At</th>
                <th className="px-3 py-3">Address</th>
                <th className="px-3 py-3">Captured By</th>
                <th className="px-3 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-100">
              {reports.map((report) => {
                const employee =
                  typeof report.employee === "string"
                    ? null
                    : (report.employee as EmployeeProfile);

                return (
                  <tr key={report.id} className="align-top">
                    <td className="px-3 py-3">
                      <img
                        src={getImageUrl(report.imageUrl)}
                        alt={report.eventType}
                        className="h-14 w-20 rounded-md object-cover"
                      />
                    </td>
                    <td className="px-3 py-3 font-medium text-navy-900">{report.eventType}</td>
                    <td className="px-3 py-3 text-navy-800">
                      {new Date(report.capturedAt).toLocaleString()}
                    </td>
                    <td className="max-w-xs px-3 py-3 text-navy-800">{report.address}</td>
                    <td className="px-3 py-3 text-navy-800">
                      Captured by: {employee?.fullName || "Unknown"} (
                      {employee?.employeeNo || "N/A"})
                    </td>
                    <td className="px-3 py-3">
                      <Link
                        to={`/admin/reports/${report.id}`}
                        className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-navy-800"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
