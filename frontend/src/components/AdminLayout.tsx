import {
  LayoutDashboard,
  Users,
  FolderKanban,
  MapPin,
  Settings,
  ScrollText,
  Menu,
  X,
  LogOut,
} from "lucide-react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { AdminHeaderToolbarContext } from "../context/AdminHeaderToolbarContext";
import { isSystemAdmin } from "../lib/adminPermissions";
import AppLogo from "./AppLogo";

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [headerToolbarEl, setHeaderToolbarEl] = useState<HTMLDivElement | null>(null);

  const handleLogout = () => {
    logout();
    navigate("/login");
    setMobileNavOpen(false);
  };

  const navLinkClass = (isActive: boolean) =>
    `flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
      isActive
        ? "bg-white/20 text-white shadow-inner ring-1 ring-white/20"
        : "text-sky-100/90 hover:bg-white/10 hover:text-white"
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
    <div className="flex min-h-screen w-full flex-col dark:bg-navy-950">
      {/* Top bar — darker blue; toolbar via portal */}
      <header className="sticky top-0 z-50 flex h-14 flex-none shrink-0 items-center whitespace-nowrap border-b border-sky-400/25 bg-gradient-to-r from-[#0f3d6b] via-[#0c2847] to-[#0a2540] shadow-md shadow-black/25">
        <div className="flex h-full w-full min-w-0 items-center justify-between gap-2 px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            {/* Mobile menu button */}
            <button
              type="button"
              onClick={() => setMobileNavOpen((o) => !o)}
              className="mr-1 inline-flex items-center justify-center rounded-lg border border-white/20 bg-white/10 p-1.5 text-white hover:bg-white/15 focus:outline-none focus:ring-2 focus:ring-sky-400/50 md:hidden"
              aria-label="Toggle admin menu"
            >
              {mobileNavOpen ? <X size={18} /> : <Menu size={18} />}
            </button>

            <Link
              to="/admin/dashboard"
              className="rounded-xl ring-1 ring-transparent transition-shadow hover:ring-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <AppLogo
                className="gap-2.5 [&_p:first-of-type]:text-sm [&_p:first-of-type]:font-bold [&_p:first-of-type]:text-white sm:[&_p:first-of-type]:text-base [&_p:last-of-type]:text-[11px] [&_p:last-of-type]:text-sky-200/90"
                imageClassName="h-10 w-auto object-contain sm:h-11"
                labelClassName="leading-tight"
              />
            </Link>
          </div>

          <div
            ref={setHeaderToolbarEl}
            className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-1"
          />
        </div>
      </header>

      {/* Body: sidebar + content */}
      <div className="flex w-full min-w-0 flex-1">
        {/* Sidebar */}
        <aside
          className={`
            fixed left-0 top-14 z-50 h-[calc(100vh-3.5rem)] w-[88vw] max-w-[20rem] transform overflow-y-auto overscroll-contain border-r border-white/10 bg-gradient-to-b from-[#0f3d6b] via-[#0c2847] to-[#071a2e] p-4 shadow-2xl
            transition-transform duration-200 ease-out
            md:fixed md:left-0 md:top-14 md:z-30 md:h-[calc(100vh-3.5rem)] md:w-64 md:max-w-none md:translate-x-0 md:overflow-y-auto md:border-r md:shadow-none
            ${mobileNavOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
          `}
        >
          <div className="mb-5 flex items-center gap-3 rounded-2xl bg-gradient-to-r from-sky-400/15 via-white/10 to-violet-500/15 p-3 ring-1 ring-white/15">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-orange-400 text-xs font-bold text-slate-900 shadow-sm ring-2 ring-amber-200/40"
              aria-hidden
            >
              {(user?.fullName || user?.email || "A").charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold leading-tight text-white">
                {user?.fullName || "Admin"}
              </p>
              <p className="mt-0.5 truncate text-[11px] font-normal text-sky-200/90">
                {user?.email}
              </p>
              {adminRoleLine ? (
                <p
                  className="mt-0.5 truncate text-[11px] font-semibold text-amber-300"
                  title={adminRoleTitle}
                >
                  {adminRoleLine}
                </p>
              ) : null}
            </div>
          </div>
          <nav className="space-y-1.5">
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
            <button
              type="button"
              onClick={handleLogout}
              className={`${navLinkClass(false)} w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30`}
            >
              <LogOut size={16} aria-hidden />
              Logout
            </button>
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
        <main className="flex min-w-0 flex-1 flex-col p-3 sm:p-4 lg:p-6 md:ml-64">
          <Outlet />
        </main>
      </div>
    </div>
    </AdminHeaderToolbarContext.Provider>
  );
}