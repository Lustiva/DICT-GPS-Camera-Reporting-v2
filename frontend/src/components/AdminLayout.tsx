import { LayoutDashboard, Users, FolderKanban, MapPin, Settings, ScrollText, Menu, X } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { useEffect, useState } from "react";
import LogoutButton from "./LogoutButton";
import { useAuth } from "../context/AuthContext";
import { isSystemAdmin } from "../lib/adminPermissions";
import AppLogo from "./AppLogo";

export default function AdminLayout() {
  const { user } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const navLinkClass = (isActive: boolean) =>
    `flex items-center gap-2 rounded-lg px-3 py-2 text-xs sm:text-sm font-medium whitespace-nowrap ${
      isActive
        ? "bg-navy-900 text-white dark:bg-navy-600"
        : "text-navy-900 hover:bg-navy-50 dark:text-navy-200 dark:hover:bg-navy-800"
    }`;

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
    <div className="flex min-h-screen w-full flex-col bg-gradient-to-br from-navy-50 via-white to-navy-100 dark:from-navy-950 dark:via-navy-950 dark:to-navy-900">
      {/* Top bar — sticky so the page uses the browser’s main scrollbar */}
      <header className="sticky top-0 z-50 flex-none h-14 shrink-0 whitespace-nowrap border-b border-navy-200 bg-white/90 backdrop-blur dark:border-navy-700 dark:bg-navy-900/90">
        <div className="flex h-full w-full items-center justify-between px-3 sm:px-4">
          <div className="flex items-center gap-2">
            {/* Mobile menu button */}
            <button
              type="button"
              onClick={() => setMobileNavOpen((o) => !o)}
              className="mr-1 inline-flex items-center justify-center rounded-lg border border-navy-200 bg-white p-1.5 text-navy-800 hover:bg-navy-50 focus:outline-none focus:ring-2 focus:ring-navy-300 dark:border-navy-700 dark:bg-navy-800 dark:text-navy-200 dark:hover:bg-navy-700 md:hidden"
              aria-label="Toggle admin menu"
            >
              {mobileNavOpen ? <X size={18} /> : <Menu size={18} />}
            </button>

            <Link to="/admin/dashboard" className="flex items-center gap-2">
              <AppLogo imageClassName="h-9" labelClassName="leading-tight" />
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <div className="max-w-[min(100vw-8rem,14rem)] text-right sm:max-w-none">
              <p className="truncate text-sm font-semibold text-navy-900 dark:text-white">{user?.fullName}</p>
              <p className="truncate text-xs text-navy-700 dark:text-navy-400">{user?.email}</p>
              {user?.role === "ADMIN" && (
                <p
                  className="mt-0.5 truncate text-[11px] font-semibold text-emerald-800 dark:text-emerald-400"
                  title={
                    user.adminScope === "PROJECT"
                      ? `Project admin — ${user.assignedProjects?.map((p) => p.name).join(", ") || "assigned projects"}`
                      : "Full access to all projects and settings"
                  }
                >
                  {user.adminScope === "PROJECT"
                    ? `Project admin${user.assignedProjects?.length ? ` · ${user.assignedProjects.map((p) => p.name).join(", ")}` : ""}`
                    : "System administrator"}
                </p>
              )}
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>

      {/* Body: sidebar + content */}
      <div className="flex w-full min-w-0 flex-1">
        {/* Sidebar */}
        <aside
          className={`
            fixed left-0 top-14 z-50 h-[calc(100vh-3.5rem)] w-[88vw] max-w-[20rem] transform overflow-y-auto overscroll-contain bg-white p-4 shadow-2xl
            border-r border-navy-200 dark:border-navy-700 dark:bg-navy-900
            transition-transform duration-200 ease-out
            md:fixed md:left-0 md:top-14 md:z-30 md:h-[calc(100vh-3.5rem)] md:w-64 md:max-w-none md:translate-x-0 md:overflow-y-auto md:shadow-none
            ${mobileNavOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
          `}
        >
          <nav className="space-y-2">
            <NavLink
              to="/admin/dashboard"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <LayoutDashboard size={16} />
              Dashboard
            </NavLink>
            <NavLink
              to="/admin/employees"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <Users size={16} />
              Employees
            </NavLink>
            <NavLink
              to="/admin/projects"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <FolderKanban size={16} />
              Projects
            </NavLink>
            <NavLink
              to="/admin/designations"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <MapPin size={16} />
              Designations
            </NavLink>
            <NavLink
              to="/admin/settings"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <Settings size={16} />
              Settings
            </NavLink>
            {isSystemAdmin(user) && (
              <NavLink
                to="/admin/activity-log"
                onClick={() => setMobileNavOpen(false)}
                className={({ isActive }) => navLinkClass(isActive)}
              >
                <ScrollText size={16} />
                Activity Log
              </NavLink>
            )}
          </nav>
        </aside>

        {/* Backdrop for mobile when menu open */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 top-14 z-40 bg-black/45 backdrop-blur-[1px] md:hidden"
            onClick={() => setMobileNavOpen(false)}
          />
        )}

        {/* Main content — scrolls with the document (native browser scrollbar) */}
        <main className="flex min-w-0 flex-1 flex-col bg-white p-3 sm:p-4 lg:p-6 dark:bg-navy-950 md:ml-64">
          <Outlet />
        </main>
      </div>
    </div>
  );
}