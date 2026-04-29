import axios from "axios";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Download, X, Trash2 } from "lucide-react";
import { api, getImageUrl } from "../../lib/api";
import type { Report } from "../../types";

export default function EmployeeReportsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [reportToDelete, setReportToDelete] = useState<string | null>(null);

  // Lightbox state
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [lightboxAlt, setLightboxAlt] = useState("");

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

  const openLightbox = (imageUrl: string, alt: string) => {
    setLightboxSrc(getImageUrl(imageUrl));
    setLightboxAlt(alt);
  };

  const closeLightbox = () => {
    setLightboxSrc(null);
    setLightboxAlt("");
  };

  const requestDelete = (e: React.MouseEvent, reportId: string) => {
    e.stopPropagation();
    setReportToDelete(reportId);
  };

  const confirmDelete = async () => {
    if (!reportToDelete) return;
    const reportId = reportToDelete;
    
    setIsDeleting(reportId);
    setError("");
    setReportToDelete(null);
    
    try {
      await api.delete(`/reports/${reportId}`);
      setReports((prev) => prev.filter((r) => r.id !== reportId));
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setError(err.response?.data?.message || "Failed to delete report.");
      } else {
        setError("Failed to delete report.");
      }
    } finally {
      setIsDeleting(null);
    }
  };

  const cancelDelete = () => {
    setReportToDelete(null);
  };

  const handleDownload = useCallback(async () => {
    if (!lightboxSrc) return;
    try {
      const response = await fetch(lightboxSrc);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      // Extract filename from URL or use a default
      const filename = lightboxSrc.split("/").pop() || "report-image.jpg";
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // Fallback: open in new tab
      window.open(lightboxSrc, "_blank");
    }
  }, [lightboxSrc]);

  // Close lightbox on Escape key
  useEffect(() => {
    if (!lightboxSrc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeLightbox();
    };
    window.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [lightboxSrc]);

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center bg-slate-50 dark:bg-navy-900">
        <div className="rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-800 p-6 text-center text-sm text-navy-700 dark:text-navy-300">
          Loading your reports...
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 bg-slate-50 p-4 pb-20 dark:bg-navy-900">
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
              <button
                type="button"
                onClick={() => openLightbox(report.imageUrl, report.projectName || "Report")}
                className="block w-full cursor-pointer overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-navy-500"
              >
                <img
                  src={getImageUrl(report.imageUrl)}
                  alt={report.projectName || 'Report'}
                  className="h-44 w-full object-cover transition-transform duration-300 hover:scale-105"
                />
              </button>
              <div className="space-y-2 p-3 relative">
                <button
                  type="button"
                  onClick={(e) => requestDelete(e, report.id)}
                  disabled={isDeleting === report.id}
                  className="absolute top-3 right-3 p-1.5 text-navy-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-md transition-colors disabled:opacity-50"
                  title="Delete report"
                >
                  <Trash2 size={16} />
                </button>
                <p className="text-sm pr-6 font-semibold text-navy-900 dark:text-white">{report.projectName || 'No Project'}</p>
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

      {/* Lightbox / Image Viewer */}
      {lightboxSrc && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          onClick={closeLightbox}
          role="dialog"
          aria-modal="true"
          aria-label="Image viewer"
        >
          {/* Top bar with close + download */}
          <div className="pointer-events-none fixed inset-x-0 top-0 z-10 flex items-center justify-between p-4">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                closeLightbox();
              }}
              className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white/90 backdrop-blur-md transition-colors hover:bg-black/70 hover:text-white"
              aria-label="Close image viewer"
            >
              <X size={22} />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleDownload();
              }}
              className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white/90 backdrop-blur-md transition-colors hover:bg-black/70 hover:text-white"
              aria-label="Download image"
            >
              <Download size={20} />
            </button>
          </div>

          {/* Centered image */}
          <img
            src={lightboxSrc}
            alt={lightboxAlt}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-[95vw] rounded-lg object-contain shadow-2xl sm:max-w-[85vw]"
            draggable={false}
          />
        </div>,
        document.body
      )}

      {/* Delete Confirmation Modal */}
      {reportToDelete && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-navy-950/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-navy-200 border-t-2 border-t-red-500 bg-white p-6 shadow-xl dark:border-navy-700 dark:border-t-red-500 dark:bg-navy-800">
            <h2 className="text-lg font-bold text-navy-950 dark:text-white">Delete Report</h2>
            <p className="mt-2 text-sm text-navy-600 dark:text-navy-300">
              Are you sure you want to delete this report? This action cannot be undone.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={cancelDelete}
                className="rounded-lg border border-navy-200 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-navy-50 transition-colors dark:border-navy-600 dark:bg-navy-700 dark:text-navy-100 dark:hover:bg-navy-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
