import { useEffect, useContext, useState, useMemo } from "react";
import { Camera, FileText, Layers, Users, TrendingUp, PieChart as PieChartIcon, Trophy, Activity, MapPin } from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import icon from "leaflet/dist/images/marker-icon.png";
import iconShadow from "leaflet/dist/images/marker-shadow.png";

// Fix for default Leaflet markers in React
const DefaultIcon = L.icon({
  iconUrl: icon,
  shadowUrl: iconShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  tooltipAnchor: [16, -28],
  shadowSize: [41, 41],
});
L.Marker.prototype.options.icon = DefaultIcon;

import { useAuth } from "../../context/AuthContext";
import { AdminHeaderToolbarContext } from "../../context/AdminHeaderToolbarContext";
import { api } from "../../lib/api";
import type { Project } from "../../types";

export default function AdminDashboardPage() {
  const headerToolbarEl = useContext(AdminHeaderToolbarContext);
  const { user } = useAuth();
  const adminLabel = user?.fullName ?? user?.email ?? "Admin";

  const [totalReports, setTotalReports] = useState(0);
  const [totalEmployees, setTotalEmployees] = useState(0);
  const [projects, setProjects] = useState<Project[]>([]);

  // --- MOCK DATA FOR ANALYTICS ---
  const [reportsOverTime, setReportsOverTime] = useState<any[]>([]);
  const [projectDistribution, setProjectDistribution] = useState<any[]>([]);
  const [topContributors, setTopContributors] = useState<any[]>([]);
  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [mapMarkers, setMapMarkers] = useState<any[]>([]);

  const COLORS = ["#8b5cf6", "#06b6d4", "#10b981", "#f59e0b", "#f43f5e"]; // Purple, Cyan, Emerald, Amber, Rose

  const totalProjects = useMemo(() => {
    const names = new Set(
      projects
        .map((p) => (p.name || "").trim().toLowerCase())
        .filter(Boolean),
    );
    return names.size;
  }, [projects]);

  useEffect(() => {
    const loadProjects = async () => {
      try {
        const res = await api.get<{ projects: Project[] }>("/admin/projects");
        setProjects(res.data.projects);
      } catch {
        // ignore
      }
    };
    const loadReportCount = async () => {
      try {
        const res = await api.get<{ total: number }>("/admin/reports", {
          params: { countOnly: "1" },
        });
        setTotalReports(res.data.total ?? 0);
      } catch {
        // ignore
      }
    };
    const loadEmployeeCount = async () => {
      try {
        const res = await api.get<{ total: number }>("/admin/employees", {
          params: { page: "1", pageSize: "1" },
        });
        setTotalEmployees(res.data.total ?? 0);
      } catch {
        // ignore
      }
    };

    // Simulate fetching analytics data
    const fetchDashboardAnalytics = () => {
      // 1. Reports Over Time (Last 7 Days)
      const mockReportsOverTime = [
        { date: "Mon", reports: 12 },
        { date: "Tue", reports: 19 },
        { date: "Wed", reports: 15 },
        { date: "Thu", reports: 22 },
        { date: "Fri", reports: 28 },
        { date: "Sat", reports: 9 },
        { date: "Sun", reports: 14 },
      ];
      setReportsOverTime(mockReportsOverTime);

      // 2. Reports by Project
      const mockProjectDistribution = [
        { name: "Learning Together", value: 45 },
        { name: "eGov Orientation", value: 30 },
        { name: "Bayanihan Sim", value: 25 },
      ];
      setProjectDistribution(mockProjectDistribution);

      // 3. Top Contributors
      const mockTopContributors = [
        { id: "1", name: "Jaym Lustiva", reports: 142, avatar: "J" },
        { id: "2", name: "Maria Garcia", reports: 98, avatar: "M" },
        { id: "3", name: "Alex Santos", reports: 85, avatar: "A" },
        { id: "4", name: "Sarah Lee", reports: 64, avatar: "S" },
      ];
      setTopContributors(mockTopContributors);

      // 4. Recent Activity
      const mockRecentActivity = [
        { id: "101", user: "Jaym Lustiva", project: "Learning Together", time: "10 minutes ago" },
        { id: "102", user: "Alex Santos", project: "eGov Orientation", time: "1 hour ago" },
        { id: "103", user: "Maria Garcia", project: "Bayanihan Sim", time: "2 hours ago" },
        { id: "104", user: "Sarah Lee", project: "Learning Together", time: "4 hours ago" },
        { id: "105", user: "Jaym Lustiva", project: "eGov Orientation", time: "5 hours ago" },
      ];
      setRecentActivity(mockRecentActivity);

      // 5. Map Markers (around Santiago, Philippines)
      const mockMapMarkers = [
        { id: 1, lat: 16.691, lng: 121.551, title: "Report #101 by Jaym" },
        { id: 2, lat: 16.685, lng: 121.560, title: "Report #105 by Sarah" },
        { id: 3, lat: 16.698, lng: 121.545, title: "Report #108 by Alex" },
        { id: 4, lat: 16.700, lng: 121.555, title: "Report #112 by Maria" },
      ];
      setMapMarkers(mockMapMarkers);
    };

    loadProjects();
    loadReportCount();
    loadEmployeeCount();
    fetchDashboardAnalytics();
  }, []);

  // Suppress unused warning — headerToolbarEl kept for context consistency
  void headerToolbarEl;

  return (
    <div className="space-y-4">
      {/* Welcome banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-brand-900 via-brand-800 to-accent-violet px-4 py-4 sm:px-5 sm:py-4 text-white shadow-soft-xl">
        <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl"></div>
        <div className="absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-accent-cyan/20 blur-3xl"></div>
        <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div>
            <p className="text-xs font-medium text-brand-200 sm:text-sm">
              {new Date().toLocaleDateString("en-US", {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Report Dashboard
            </h1>
            <p className="mt-1.5 text-sm text-brand-100 max-w-xl leading-snug">
              Welcome back, <span className="font-semibold text-white">{adminLabel}</span>. Here's your overview of all captured reports and field activity.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3 rounded-xl bg-white/10 px-3 py-2.5 backdrop-blur-md border border-white/20 shadow-glass transition-transform hover:scale-[1.02]">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/20 text-white shadow-inner">
              <Camera className="h-5 w-5" aria-hidden />
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-brand-200 sm:text-xs">
                Total Reports
              </p>
              <p className="font-display text-xl font-bold leading-none text-white sm:text-2xl">{totalReports}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Stat cards */}
      <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        <div className="flex flex-nowrap gap-3 pt-0">
          <div className="group relative flex min-w-[180px] flex-none flex-col items-start justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-surface-800 to-surface-950 p-4 text-left text-white shadow-soft-xl transition-all duration-300 hover:-translate-y-1 hover:shadow-glass-dark">
            <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/5 blur-2xl transition-transform duration-500 group-hover:scale-150"></div>
            <div className="relative z-10 flex w-full items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-surface-300">All Projects</span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 shadow-inner backdrop-blur-md">
                <Layers className="h-3.5 w-3.5 text-white" aria-hidden />
              </span>
            </div>
            <div className="relative z-10 mt-3">
              <p className="font-display text-xl font-bold tabular-nums text-white sm:text-2xl">{totalProjects}</p>
              <p className="mt-0.5 text-[10px] font-medium text-surface-400">Total projects in system</p>
              <div className="mt-3 flex items-center gap-1.5 text-emerald-400 bg-emerald-400/10 w-fit px-2 py-0.5 rounded-md">
                <TrendingUp size={12} />
                <span className="text-[10px] font-semibold">+2% from last month</span>
              </div>
            </div>
          </div>

          <div className="group relative flex min-w-[180px] flex-none flex-col items-start justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-violet-600 to-purple-600 p-4 text-left text-white shadow-soft-xl transition-all duration-300 hover:-translate-y-1 hover:shadow-glass">
            <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/10 blur-2xl transition-transform duration-500 group-hover:scale-150"></div>
            <div className="relative z-10 flex w-full items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/95">Number of Reports</span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/25 shadow-inner backdrop-blur-md">
                <FileText className="h-3.5 w-3.5 text-white" aria-hidden />
              </span>
            </div>
            <div className="relative z-10 mt-3">
              <p className="font-display text-xl font-bold tabular-nums text-white sm:text-2xl">{totalReports}</p>
              <p className="mt-0.5 text-[10px] font-medium text-white/90">Total reports in system</p>
              <div className="mt-3 flex items-center gap-1.5 text-emerald-300 bg-emerald-400/20 w-fit px-2 py-0.5 rounded-md border border-emerald-400/20">
                <TrendingUp size={12} />
                <span className="text-[10px] font-semibold">+15% from last week</span>
              </div>
            </div>
          </div>

          <div className="group relative flex min-w-[180px] flex-none flex-col items-start justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-600 p-4 text-left text-white shadow-soft-xl transition-all duration-300 hover:-translate-y-1 hover:shadow-glass">
            <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/10 blur-2xl transition-transform duration-500 group-hover:scale-150"></div>
            <div className="relative z-10 flex w-full items-start justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/95">Total Employees</span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/25 shadow-inner backdrop-blur-md">
                <Users className="h-3.5 w-3.5 text-white" aria-hidden />
              </span>
            </div>
            <div className="relative z-10 mt-3">
              <p className="font-display text-xl font-bold tabular-nums text-white sm:text-2xl">{totalEmployees}</p>
              <p className="mt-0.5 text-[10px] font-medium text-white/90">Active and inactive users</p>
              <div className="mt-3 flex items-center gap-1.5 text-emerald-200 bg-emerald-400/20 w-fit px-2 py-0.5 rounded-md border border-emerald-400/20">
                <TrendingUp size={12} />
                <span className="text-[10px] font-semibold">+4 new users</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Analytics Grid */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {/* Widget 1: Reports Over Time */}
        <div className="col-span-1 md:col-span-2 lg:col-span-2 flex flex-col rounded-2xl bg-surface-50 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-surface-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-brand-500" />
              Reports Over Time
            </h2>
            <select className="text-xs rounded-md border border-surface-200 bg-white px-2 py-1 dark:border-surface-700 dark:bg-surface-800 dark:text-surface-300 focus:outline-none focus:ring-1 focus:ring-brand-500">
              <option>Last 7 Days</option>
              <option>Last 30 Days</option>
            </select>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={reportsOverTime} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorReports" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" opacity={0.2} />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155', borderRadius: '8px', color: '#f8fafc' }}
                  itemStyle={{ color: '#c084fc' }}
                />
                <Area type="monotone" dataKey="reports" stroke="#8b5cf6" strokeWidth={3} fillOpacity={1} fill="url(#colorReports)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Widget 2: Reports by Project */}
        <div className="col-span-1 flex flex-col rounded-2xl bg-surface-50 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-surface-900 dark:text-white flex items-center gap-2">
              <PieChartIcon className="h-4 w-4 text-accent-cyan" />
              Reports by Project
            </h2>
          </div>
          <div className="h-64 w-full flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={projectDistribution}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                  stroke="none"
                >
                  {projectDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155', borderRadius: '8px', color: '#f8fafc' }}
                  itemStyle={{ color: '#c084fc' }}
                />
                <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Widget 3: Map Widget (Spans 2 columns) */}
        <div className="col-span-1 md:col-span-1 lg:col-span-2 flex flex-col rounded-2xl bg-surface-50 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 p-5 shadow-sm overflow-hidden min-h-[400px]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-surface-900 dark:text-white flex items-center gap-2">
              <MapPin className="h-4 w-4 text-blue-500" />
              Recent Field Activity Map
            </h2>
            <button className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline">
              View Full Map
            </button>
          </div>
          <div className="flex-1 w-full rounded-xl overflow-hidden border border-surface-200 dark:border-surface-700 isolate relative z-0">
            <MapContainer
              center={[16.69, 121.55]}
              zoom={13}
              scrollWheelZoom={false}
              className="h-full w-full"
            >
              <TileLayer
                attribution='&copy; <a href="https://carto.com/attributions">CARTO</a>'
                url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
              />
              {mapMarkers.map((marker) => (
                <Marker key={marker.id} position={[marker.lat, marker.lng]}>
                  <Popup>
                    <span className="font-semibold">{marker.title}</span>
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          </div>
        </div>

        {/* Widget 4: Recent Activity Feed (Spans 1 column) */}
        <div className="col-span-1 md:col-span-1 flex flex-col rounded-2xl bg-surface-50 dark:bg-surface-900 border border-surface-200 dark:border-surface-800 p-5 shadow-sm min-h-[400px]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-surface-900 dark:text-white flex items-center gap-2">
              <Activity className="h-4 w-4 text-emerald-500" />
              Recent Activity
            </h2>
            <button className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline">
              View All
            </button>
          </div>
          <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
            <ul className="space-y-4">
              {recentActivity.map((activity, i) => (
                <li key={activity.id} className="relative flex items-start gap-4 pb-4">
                  {i !== recentActivity.length - 1 && (
                    <span className="absolute left-[11px] top-6 h-full w-[2px] bg-surface-200 dark:bg-surface-700" aria-hidden="true" />
                  )}
                  <div className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 ring-4 ring-surface-50 dark:bg-brand-900/30 dark:ring-surface-900">
                    <div className="h-2 w-2 rounded-full bg-brand-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-surface-600 dark:text-surface-300">
                      <span className="font-semibold text-surface-900 dark:text-white">{activity.user}</span> captured a report for <span className="font-semibold text-surface-900 dark:text-white">{activity.project}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-surface-500 dark:text-surface-400">
                      {activity.time}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
