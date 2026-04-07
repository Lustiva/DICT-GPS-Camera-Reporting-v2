import {
  LayoutDashboard,
  Users,
  FolderKanban,
  MapPin,
  Settings,
  ScrollText,
  Menu,
  X,
} from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { AdminHeaderToolbarContext } from "../context/AdminHeaderToolbarContext";
import { isSystemAdmin } from "../lib/adminPermissions";
import AppLogo from "./AppLogo";
import { getImageUrl } from "../lib/api";

export default function AdminLayout() {
  const { user } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [headerToolbarEl, setHeaderToolbarEl] = useState<HTMLDivElement | null>(null);
  const [sidebarAvatarBroken, setSidebarAvatarBroken] = useState(false);

  const navLinkClass = (isActive: boolean) =>
    [
      "admin-sidebar-link text-xs sm:text-sm whitespace-nowrap",
      isActive ? "admin-sidebar-link--active" : "",
    ].join(" ");

  const adminRoleTitle =
    user?.adminScope === "PROJECT"
      ? `Project admin — ${user.assignedProjects?.map((p) => p.name).join(", ") || "assigned projects"}`
      : "";

  const adminRoleLine =
    user?.role === "ADMIN" && user?.adminScope === "PROJECT"
      ? `Project admin${user.assignedProjects?.length ? ` · ${user.assignedProjects.map((p) => p.name).join(", ")}` : ""}`
      : "";

  useEffect(() => {
    setSidebarAvatarBroken(false);
  }, [user?.profileImageUrl]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileNavOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileNavOpen]);

  return (
    <AdminHeaderToolbarContext.Provider value={headerToolbarEl}>
    <div className="flex min-h-screen w-full flex-col bg-mesh font-sans">
      {/* Top bar — Glassmorphism */}
      <header className="sticky top-0 z-50 flex h-16 flex-none shrink-0 items-center whitespace-nowrap glass-panel border-b-0 rounded-b-2xl mx-2 mt-2">
        <div className="app-shell flex h-full min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-3">
            {/* Mobile menu button */}
            <button
              type="button"
              onClick={() => setMobileNavOpen((o) => !o)}
              className="mr-1 inline-flex items-center justify-center rounded-xl p-2 text-surface-600 hover:bg-surface-100 focus:outline-none focus:ring-2 focus:ring-brand-500/50 dark:text-surface-300 dark:hover:bg-surface-800 md:hidden transition-colors"
              aria-label="Toggle admin menu"
            >
              {mobileNavOpen ? <X size={20} /> : <Menu size={20} />}
            </button>

            <Link
              to="/admin/dashboard"
              className="rounded-xl transition-transform hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
            >
              <AppLogo
                className="gap-3 [&_p:first-of-type]:text-sm [&_p:first-of-type]:font-bold [&_p:first-of-type]:text-surface-900 dark:[&_p:first-of-type]:text-white sm:[&_p:first-of-type]:text-base [&_p:last-of-type]:text-[11px] [&_p:last-of-type]:text-surface-500 dark:[&_p:last-of-type]:text-surface-400"
                imageClassName="h-10 w-auto object-contain sm:h-11 drop-shadow-md"
                labelClassName="leading-tight"
              />
            </Link>
          </div>

          <div
            ref={setHeaderToolbarEl}
            className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-2"
          />
        </div>
      </header>

      {/* Body: sidebar + content */}
      <div className="flex w-full min-w-0 flex-1 pt-3 sm:pt-4">
        {/* Sidebar */}
        <aside
          className={`
            fixed left-0 top-14 z-50 h-[calc(100vh-3.5rem)] w-[88vw] max-w-[20rem] transform overflow-y-auto overflow-x-hidden overscroll-contain bg-white p-4 shadow-2xl
            border-r border-navy-200 transition-transform duration-200 ease-out
            dark:border-navy-700 dark:bg-navy-900
            md:fixed md:left-0 md:top-14 md:z-30 md:h-[calc(100vh-3.5rem)] md:w-64 md:max-w-none md:translate-x-0 md:overflow-y-auto md:shadow-none
            ${mobileNavOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
          `}
        >
          <nav className="flex flex-col gap-1 pt-1">
            <NavLink
              to="/admin/dashboard"
              end
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <span className="flex w-full items-center gap-3">
                <LayoutDashboard size={18} strokeWidth={2} className="shrink-0" />
                Dashboard
              </span>
            </NavLink>
            <NavLink
              to="/admin/employees"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <span className="flex w-full items-center gap-3">
                <Users size={18} strokeWidth={2} className="shrink-0" />
                Employees
              </span>
            </NavLink>
            <NavLink
              to="/admin/projects"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <span className="flex w-full items-center gap-3">
                <FolderKanban size={18} strokeWidth={2} className="shrink-0" />
                Projects
              </span>
            </NavLink>
            <NavLink
              to="/admin/designations"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <span className="flex w-full items-center gap-3">
                <MapPin size={18} strokeWidth={2} className="shrink-0" />
                Designations
              </span>
            </NavLink>
            <NavLink
              to="/admin/settings"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <span className="flex w-full items-center gap-3">
                <Settings size={18} strokeWidth={2} className="shrink-0" />
                Settings
              </span>
            </NavLink>
            <NavLink
              to="/admin/activity-log"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <span className="flex w-full items-center gap-3">
                <ScrollText size={18} strokeWidth={2} className="shrink-0" />
                Activity Log
              </span>
            </NavLink>
          </nav>
        </aside>

        {/* Backdrop for mobile when menu open */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-40 bg-surface-900/40 backdrop-blur-sm md:hidden transition-opacity"
            onClick={() => setMobileNavOpen(false)}
          />
        )}

        {/* Main content */}
        <main className="app-content-pad flex min-w-0 flex-1 flex-col md:ml-[17.5rem] animate-fade-in-up">
          <Outlet />
        </main>
      </div>
    </div>
    </AdminHeaderToolbarContext.Provider>
  );
}