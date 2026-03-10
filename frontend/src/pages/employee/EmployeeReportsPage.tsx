import axios from "axios";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, getImageUrl } from "../../lib/api";
import type { Report } from "../../types";

export default function EmployeeReportsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<{ reports: Report[] }>("/reports/mine")
      .then((response) => {
        setReports(response.data.reports);
      })
      .catch((err) => {
        if (axios.isAxiosError(err)) {
          setError(err.response?.data?.message || "Failed to load reports.");
        } else {
          setError("Failed to load reports.");
        }
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full bg-slate-50 dark:bg-navy-900">
        <div className="rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-800 p-6 text-center text-sm text-navy-700 dark:text-navy-300">
          Loading your reports...
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-4 pb-20 overflow-y-auto h-full bg-slate-50 dark:bg-navy-900">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-navy-950 dark:text-white">My Reports</h1>
        <Link
          to="/employee/camera"
          className="rounded-lg bg-navy-900 dark:bg-navy-700 px-3 py-2 text-xs font-semibold text-white hover:bg-navy-800 dark:hover:bg-navy-600"
        >
          New Capture
        </Link>
      </div>

      {error && (
        <p className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/30 px-3 py-2 text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}

      {!reports.length ? (
        <div className="rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-800 p-6 text-sm text-navy-700 dark:text-navy-300">
          No reports yet.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {reports.map((report) => (
            <article
              key={report.id}
              className="overflow-hidden rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-800 shadow-soft"
            >
              <img
                src={getImageUrl(report.imageUrl)}
                alt={report.projectName || 'Report'}
                className="h-44 w-full object-cover"
              />
              <div className="space-y-2 p-3">
                <p className="text-sm font-semibold text-navy-900 dark:text-white">{report.projectName || 'No Project'}</p>
                <p className="text-xs text-navy-700 dark:text-navy-400">
                  {new Date(report.capturedAt).toLocaleString()}
                </p>
                <p className="line-clamp-2 text-xs text-navy-700 dark:text-navy-400">{report.address}</p>
                <p className="text-xs text-navy-700 dark:text-navy-400">
                  {Number(report.lat).toFixed(6)}, {Number(report.lng).toFixed(6)}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
