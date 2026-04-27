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
    `flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium whitespace-nowrap transition-all duration-300 ${
      isActive
        ? "bg-brand-500/10 text-brand-600 dark:bg-brand-400/10 dark:text-brand-400 shadow-sm"
        : "text-surface-600 hover:bg-surface-100 hover:text-surface-900 dark:text-surface-400 dark:hover:bg-surface-800 dark:hover:text-surface-100"
    }`;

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
<<<<<<< HEAD
      <header className="sticky top-0 z-50 flex h-16 flex-none shrink-0 items-center whitespace-nowrap glass-panel border-b-0 rounded-b-2xl mx-2 mt-2">
        <div className="app-shell flex h-full min-w-0 items-center justify-between gap-2">
=======
      <header className="fixed left-0 right-0 top-0 z-50 flex h-16 flex-none shrink-0 items-center whitespace-nowrap glass-panel border-b-0 rounded-none">
        <div className="flex h-full w-full min-w-0 items-center justify-between gap-2 px-4 sm:px-6">
>>>>>>> eb90e50538cc210f8d6e3ee577212b238249dfc6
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
<<<<<<< HEAD
      <div className="flex w-full min-w-0 flex-1 pt-3 sm:pt-4">
=======
      <div className="flex w-full min-w-0 flex-1 pt-16">
>>>>>>> eb90e50538cc210f8d6e3ee577212b238249dfc6
        {/* Sidebar */}
        <aside
          className={`
            fixed left-4 right-4 top-24 z-50 h-[calc(100vh-7rem)] w-auto max-w-[20rem] transform overflow-y-auto overscroll-contain scrollbar-none rounded-3xl glass-panel p-4 sm:p-5
            transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]
            md:fixed md:left-4 md:top-24 md:z-30 md:h-[calc(100vh-7rem)] md:w-64 md:max-w-none md:translate-x-0 md:shadow-glass
            ${mobileNavOpen ? "translate-x-0 shadow-2xl" : "-translate-x-[120%] md:translate-x-0"}
          `}
        >
          <div className="mb-8 flex items-center gap-4 rounded-2xl bg-surface-50/50 p-4 shadow-sm ring-1 ring-surface-200/50 dark:bg-surface-800/50 dark:ring-surface-700/50 backdrop-blur-sm">
            {user?.profileImageUrl && !sidebarAvatarBroken ? (
              <img
                src={getImageUrl(user.profileImageUrl)}
                alt=""
                onError={() => setSidebarAvatarBroken(true)}
                className="h-12 w-12 shrink-0 rounded-full object-cover shadow-md ring-2 ring-white dark:ring-surface-700"
              />
            ) : (
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-accent-violet text-lg font-bold text-white shadow-md ring-2 ring-white dark:ring-surface-700"
                aria-hidden
              >
                {(user?.fullName || user?.email || "A").charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold leading-tight text-surface-900 dark:text-white">
                {user?.fullName || "Admin"}
              </p>
              <p className="mt-1 truncate text-xs font-medium text-surface-500 dark:text-surface-400">
                {user?.email}
              </p>
              {adminRoleLine ? (
                <p
                  className="mt-1 truncate text-[10px] font-bold uppercase tracking-wider text-accent-cyan"
                  title={adminRoleTitle}
                >
                  {adminRoleLine}
                </p>
              ) : null}
            </div>
          </div>
          <nav className="space-y-2">
            <NavLink
              to="/admin/dashboard"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <LayoutDashboard size={18} className="transition-transform group-hover:scale-110" />
              Dashboard
            </NavLink>
            <NavLink
              to="/admin/employees"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <Users size={18} className="transition-transform group-hover:scale-110" />
              Employees
            </NavLink>
            <NavLink
              to="/admin/projects"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <FolderKanban size={18} className="transition-transform group-hover:scale-110" />
              Projects
            </NavLink>
            <NavLink
              to="/admin/designations"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <MapPin size={18} className="transition-transform group-hover:scale-110" />
              Designations
            </NavLink>
            <NavLink
              to="/admin/settings"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <Settings size={18} className="transition-transform group-hover:scale-110" />
              Settings
            </NavLink>
            {isSystemAdmin(user) && (
              <NavLink
                to="/admin/activity-log"
                onClick={() => setMobileNavOpen(false)}
                className={({ isActive }) => navLinkClass(isActive)}
              >
                <ScrollText size={18} className="transition-transform group-hover:scale-110" />
                Activity Log
              </NavLink>
            )}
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
<<<<<<< HEAD
        <main className="app-content-pad flex min-w-0 flex-1 flex-col md:ml-[17.5rem] animate-fade-in-up">
=======
        <main className="flex min-w-0 flex-1 flex-col p-4 sm:p-6 lg:p-8 md:ml-[17.5rem]">
>>>>>>> eb90e50538cc210f8d6e3ee577212b238249dfc6
          <Outlet />
        </main>
      </div>
    </div>
    </AdminHeaderToolbarContext.Provider>
  );
}