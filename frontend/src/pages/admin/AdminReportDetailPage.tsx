import axios from "axios";
import { ArrowLeft, MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import { api, getImageUrl } from "../../lib/api";
import { userPinpointIcon } from "../../lib/mapIcons";
import type { EmployeeProfile, Report } from "../../types";

export default function AdminReportDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [report, setReport] = useState<Report | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) {
      setError("Invalid report id.");
      setIsLoading(false);
      return;
    }

    api
      .get<{ report: Report }>(`/admin/reports/${id}`)
      .then((response) => {
        setReport(response.data.report);
      })
      .catch((err) => {
        if (axios.isAxiosError(err)) {
          setError(err.response?.data?.message || "Failed to load report.");
        } else {
          setError("Failed to load report.");
        }
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, [id]);

  if (isLoading) {
    return (
      <div className="rounded-xl border border-navy-200 bg-white p-8 text-center text-sm text-navy-700 dark:border-navy-700 dark:bg-navy-900 dark:text-navy-400">
        Loading report details...
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="space-y-4">
        <Link
          to="/admin/dashboard"
          className="inline-flex items-center gap-2 text-sm font-medium text-navy-900 dark:text-navy-200"
        >
          <ArrowLeft size={14} />
          Back to Dashboard
        </Link>
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/30 dark:text-red-400">
          {error || "Report not found."}
        </p>
      </div>
    );
  }

  const employee =
    typeof report.employee === "string"
      ? null
      : (report.employee as EmployeeProfile);

  return (
    <div className="space-y-6">
      <Link
        to="/admin/dashboard"
        className="inline-flex items-center gap-2 text-sm font-medium text-navy-900 dark:text-navy-200"
      >
        <ArrowLeft size={14} />
        Back to Dashboard
      </Link>

      <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
        <section className="space-y-3">
          <h1 className="text-xl font-semibold text-navy-950 dark:text-white">
            {report.eventType} Report
          </h1>
          <img
            src={getImageUrl(report.imageUrl)}
            alt={report.eventType}
            className="w-full rounded-xl border border-navy-200 dark:border-navy-700"
          />
        </section>

        <section className="space-y-4">
          <div className="rounded-xl border border-navy-200 bg-navy-50 p-4 dark:border-navy-700 dark:bg-navy-800">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
              Employee Profile
            </h2>
            <div className="mt-2 space-y-1 text-sm text-navy-900 dark:text-navy-100">
              <p>
                <span className="font-medium">Full Name:</span>{" "}
                {employee?.fullName || "Unknown"}
              </p>
              <p>
                <span className="font-medium">Employee No:</span>{" "}
                {employee?.employeeNo || "N/A"}
              </p>
              <p>
                <span className="font-medium">Email:</span>{" "}
                {employee?.email || "N/A"}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-navy-200 bg-white p-4 dark:border-navy-700 dark:bg-navy-900">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-navy-800 dark:text-navy-300">
              Capture Metadata
            </h2>
            <div className="mt-2 space-y-1 text-sm text-navy-900 dark:text-navy-100">
              <p>
                <span className="font-medium">Address:</span> {report.address}
              </p>
              <p>
                <span className="font-medium">Coordinates:</span>{" "}
                {Number(report.lat).toFixed(6)}, {Number(report.lng).toFixed(6)}
              </p>
              <p>
                <span className="font-medium">Captured At:</span>{" "}
                {new Date(report.capturedAt).toLocaleString()}
              </p>
              {report.description && (
                <p>
                  <span className="font-medium">Description:</span>{" "}
                  {report.description}
                </p>
              )}
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-navy-200 p-4 dark:border-navy-700">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-navy-900 dark:text-white">
          <MapPin size={16} />
          Report Location
        </div>
        <div className="h-80 overflow-hidden rounded-xl border border-navy-200 dark:border-navy-700">
          <MapContainer
            center={[Number(report.lat), Number(report.lng)]}
            zoom={16}
            scrollWheelZoom
            className="h-full w-full"
          >
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution="&copy; OpenStreetMap contributors"
            />
            <Marker
              position={[Number(report.lat), Number(report.lng)]}
              icon={userPinpointIcon}
            />
          </MapContainer>
        </div>
      </section>
    </div>
  );
}
