import { LayoutDashboard, Users, FolderKanban, MapPin, Settings, ScrollText, Menu, X } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { useEffect, useState } from "react";
import LogoutButton from "./LogoutButton";
import { useAuth } from "../context/AuthContext";
import AppLogo from "./AppLogo";

export default function AdminLayout() {
  const { user } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const navLinkClass = (isActive: boolean) =>
    [
      "admin-sidebar-link text-xs sm:text-sm whitespace-nowrap",
      isActive ? "admin-sidebar-link--active" : "",
    ].join(" ");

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
            <div className="hidden sm:block text-right">
              <p className="text-sm font-semibold text-navy-900 dark:text-white">{user?.fullName}</p>
              <p className="text-xs text-navy-700 dark:text-navy-400">{user?.email}</p>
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