import {
  LayoutDashboard,
  Users,
  FolderKanban,
  FileText,
  MapPin,
  Settings,
  ScrollText,
  Menu,
  X,
  LogOut,
  ChevronDown,
} from "lucide-react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "../context/AuthContext";
import { AdminHeaderToolbarContext } from "../context/AdminHeaderToolbarContext";
import { isSystemAdmin } from "../lib/adminPermissions";
import AppLogo from "./AppLogo";
import { getImageUrl } from "../lib/api";
import AdminNotificationBell from "./AdminNotificationBell";

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [headerToolbarEl, setHeaderToolbarEl] = useState<HTMLDivElement | null>(null);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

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

  // Reset avatar when profile image changes
  useEffect(() => {
    setAvatarBroken(false);
  }, [user?.profileImageUrl]);

  // Lock body scroll when mobile nav is open
  useEffect(() => {
    if (!mobileNavOpen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileNavOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileNavOpen]);

  // Close profile dropdown on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // Avatar element (reused in header)
  const avatarEl = user?.profileImageUrl && !avatarBroken ? (
    <img
      src={getImageUrl(user.profileImageUrl)}
      alt=""
      onError={() => setAvatarBroken(true)}
      className="h-8 w-8 shrink-0 rounded-full object-cover ring-2 ring-white/60 dark:ring-surface-700"
    />
  ) : (
    <div
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-accent-violet text-sm font-bold text-white ring-2 ring-white/60 dark:ring-surface-700"
      aria-hidden
    >
      {(user?.fullName || user?.email || "A").charAt(0).toUpperCase()}
    </div>
  );

  return (
    <AdminHeaderToolbarContext.Provider value={headerToolbarEl}>
    <div className="flex min-h-screen w-full flex-col bg-mesh font-sans">

      {/* ── Top Header ─────────────────────────────────────────────── */}
      <header className="fixed inset-x-0 top-0 z-50 flex h-16 flex-none shrink-0 items-center whitespace-nowrap glass-panel border-b-0 rounded-b-2xl sm:rounded-b-3xl">
        <div className="app-shell flex h-full min-w-0 items-center justify-between gap-2">

          {/* Left: hamburger + logo */}
          <div className="flex min-w-0 items-center gap-3">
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
                className="gap-2 sm:gap-3 [&_p:first-of-type]:text-sm [&_p:first-of-type]:font-bold [&_p:first-of-type]:text-surface-900 dark:[&_p:first-of-type]:text-white sm:[&_p:first-of-type]:text-base [&_p:last-of-type]:text-[11px] [&_p:last-of-type]:text-surface-500 dark:[&_p:last-of-type]:text-surface-400"
                imageClassName="h-9 w-auto object-contain sm:h-11 drop-shadow-md"
                labelClassName="leading-tight"
              />
            </Link>
          </div>

          {/* Right: page-specific toolbar slots + notification + profile */}
          <div
            ref={setHeaderToolbarEl}
            className="flex min-w-0 flex-1 flex-nowrap items-center justify-end gap-1.5 sm:gap-2"
          >
            <AdminNotificationBell />

            {/* ── Compact Profile Button + Dropdown ── */}
            <div className="hidden md:block relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-sm font-medium text-surface-700 transition-colors hover:bg-surface-100/80 dark:text-surface-200 dark:hover:bg-surface-800/80 focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                aria-label="User profile menu"
              >
                {avatarEl}
                <span className="hidden max-w-[140px] truncate font-semibold sm:inline">
                  {user?.fullName || "Admin"}
                </span>
                <ChevronDown
                  size={14}
                  className={`hidden sm:block shrink-0 text-surface-400 transition-transform duration-200 ${profileOpen ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>

              {/* Dropdown */}
              {profileOpen && (
                <div className="absolute right-0 top-full z-[60] mt-2 w-64 overflow-hidden rounded-2xl border border-surface-200/80 bg-white shadow-xl dark:border-surface-700 dark:bg-surface-800 animate-fade-in-up">
                  {/* Profile info header */}
                  <div className="flex items-center gap-3 border-b border-surface-100 px-4 py-3 dark:border-surface-700">
                    {avatarEl}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-surface-900 dark:text-white">
                        {user?.fullName || "Admin"}
                      </p>
                      <p className="truncate text-xs text-surface-500 dark:text-surface-400">
                        {user?.email}
                      </p>
                      {adminRoleLine && (
                        <p
                          className="mt-0.5 truncate text-[10px] font-bold uppercase tracking-wider text-accent-cyan"
                          title={adminRoleTitle}
                        >
                          {adminRoleLine}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="p-1.5">
                    <Link
                      to="/admin/settings"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-surface-700 transition-colors hover:bg-surface-100 dark:text-surface-300 dark:hover:bg-surface-700"
                    >
                      <Settings size={16} className="shrink-0 text-surface-500" aria-hidden />
                      Settings
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        setShowLogoutModal(true);
                      }}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/30"
                    >
                      <LogOut size={16} className="shrink-0" aria-hidden />
                      Log Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Reserve space for fixed header */}
      <div className="shrink-0 h-[calc(4rem+0.75rem)] sm:h-[calc(4rem+1rem)]" aria-hidden />

      {/* ── Body: sidebar + content ─────────────────────────────────── */}
      <div className="flex w-full min-w-0 flex-1">

        {/* Sidebar — nav links only, no profile card */}
        <aside
          className={`
            fixed left-4 right-4 z-50 w-auto max-w-[20rem] flex flex-col transform overflow-y-auto overscroll-contain scrollbar-none rounded-3xl glass-panel p-4 sm:p-5
            top-[calc(4rem+0.75rem)] h-[calc(100vh-4rem-0.75rem-1rem)]
            sm:top-[calc(4rem+1rem)] sm:h-[calc(100vh-4rem-1rem-1rem)]
            transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]
            md:fixed md:left-4 md:z-30 md:w-64 md:max-w-none md:translate-x-0 md:shadow-glass
            md:top-[calc(4rem+1rem)] md:h-[calc(100vh-4rem-1rem-1rem)]
            ${mobileNavOpen ? "translate-x-0 shadow-2xl" : "-translate-x-[120%] md:translate-x-0"}
          `}
        >
          {/* Mobile-only Profile Section */}
          <div className="md:hidden mb-4 space-y-4 border-b border-surface-100 pb-4 dark:border-surface-700">
            <div className="flex items-center gap-3 px-2">
              {avatarEl}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-surface-900 dark:text-white">
                  {user?.fullName || "Admin"}
                </p>
                <p className="truncate text-xs text-surface-500 dark:text-surface-400">
                  {user?.email}
                </p>
              </div>
            </div>
            
            <Link
              to="/admin/settings"
              onClick={() => setMobileNavOpen(false)}
              className="flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-medium text-surface-700 transition-colors hover:bg-surface-100 dark:text-surface-300 dark:hover:bg-surface-800"
            >
              <Settings size={18} className="text-surface-500" />
              Settings
            </Link>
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
              to="/admin/reports"
              onClick={() => setMobileNavOpen(false)}
              className={({ isActive }) => navLinkClass(isActive)}
            >
              <FileText size={18} className="transition-transform group-hover:scale-110" />
              Reports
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

          {/* Logout — pinned to the very bottom of the sidebar */}
          <div className="mt-auto pt-4">
            <button
              type="button"
              onClick={() => setShowLogoutModal(true)}
              className="w-full flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium whitespace-nowrap transition-all duration-300 text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-900/30 dark:hover:text-red-300 group"
            >
              <LogOut size={18} className="transition-transform group-hover:scale-110" />
              Log Out
            </button>
          </div>
        </aside>

        {/* Logout Modal */}
        {showLogoutModal && createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-surface-900/40 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-surface-200 border-t-2 border-t-red-500 bg-white p-6 shadow-xl dark:border-surface-700 dark:border-t-red-500 dark:bg-surface-800">
              <h2 className="text-lg font-bold text-surface-900 dark:text-white">Log Out</h2>
              <p className="mt-2 text-sm text-surface-600 dark:text-surface-300">
                Are you sure you want to log out?
              </p>
              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowLogoutModal(false)}
                  className="rounded-lg border border-surface-200 bg-white px-4 py-2 text-sm font-semibold text-surface-900 hover:bg-surface-50 dark:border-surface-600 dark:bg-surface-700 dark:text-surface-100 dark:hover:bg-surface-600 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 transition-colors"
                >
                  Log Out
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* Backdrop for mobile */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-40 bg-surface-900/40 backdrop-blur-sm md:hidden transition-opacity"
            onClick={() => setMobileNavOpen(false)}
          />
        )}

        {/* Main content */}
        <main className="app-content-pad !pt-2 sm:!pt-4 lg:!pt-4 flex min-w-0 flex-1 flex-col md:ml-[17.5rem] animate-fade-in-up">
          <Outlet />
        </main>
      </div>
    </div>
    </AdminHeaderToolbarContext.Provider>
  );
}