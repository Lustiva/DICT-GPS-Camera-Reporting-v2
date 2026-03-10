import { LayoutDashboard, Users, FolderKanban, ChevronRight, Settings } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import LogoutButton from "./LogoutButton";
import { useAuth } from "../context/AuthContext";
import AppLogo from "./AppLogo";

export default function AdminLayout() {
  const { user } = useAuth();

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-gradient-to-br from-navy-50 via-white to-navy-100 dark:from-navy-950 dark:via-navy-950 dark:to-navy-900">
      <header className="flex-none h-14 shrink-0 whitespace-nowrap border-b border-navy-200 bg-white/90 backdrop-blur dark:border-navy-700 dark:bg-navy-900/90">
        <div className="flex h-full w-full items-center justify-between px-4">
          <Link to="/admin/dashboard" className="flex items-center gap-2">
            <AppLogo imageClassName="h-8" labelClassName="leading-tight" />
          </Link>
          <div className="flex items-center gap-2">
            <div className="text-right">
              <p className="text-sm font-semibold text-navy-900 dark:text-white">{user?.fullName}</p>
              <p className="text-xs text-navy-700 dark:text-navy-400">{user?.email}</p>
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <aside className="flex w-64 flex-col h-full shrink-0 border-r border-navy-200 bg-white p-3 dark:border-navy-700 dark:bg-navy-900">
          <nav className="space-y-2">
            <NavLink
              to="/admin/dashboard"
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
                  isActive ? "bg-navy-900 text-white dark:bg-navy-600" : "text-navy-900 hover:bg-navy-50 dark:text-navy-200 dark:hover:bg-navy-800"
                }`
              }
            >
              <LayoutDashboard size={16} />
              Dashboard
            </NavLink>
            <NavLink
              to="/admin/employees"
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
                  isActive ? "bg-navy-900 text-white dark:bg-navy-600" : "text-navy-900 hover:bg-navy-50 dark:text-navy-200 dark:hover:bg-navy-800"
                }`
              }
            >
              <Users size={16} />
              Employees
            </NavLink>
            <NavLink
              to="/admin/projects"
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
                  isActive ? "bg-navy-900 text-white dark:bg-navy-600" : "text-navy-900 hover:bg-navy-50 dark:text-navy-200 dark:hover:bg-navy-800"
                }`
              }
            >
              <FolderKanban size={16} />
              Projects
            </NavLink>
            <NavLink
              to="/admin/designations"
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
                  isActive ? "bg-navy-900 text-white dark:bg-navy-600" : "text-navy-900 hover:bg-navy-50 dark:text-navy-200 dark:hover:bg-navy-800"
                }`
              }
            >
              <ChevronRight size={16} className="opacity-70" />
              Designation
            </NavLink>
            <NavLink
              to="/admin/settings"
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
                  isActive ? "bg-navy-900 text-white dark:bg-navy-600" : "text-navy-900 hover:bg-navy-50 dark:text-navy-200 dark:hover:bg-navy-800"
                }`
              }
            >
              <Settings size={16} />
              Settings
            </NavLink>
          </nav>
        </aside>

        <main className="flex-1 flex h-full min-w-0 flex-col overflow-hidden bg-white p-4 lg:p-6 dark:bg-navy-950">
          <div className="w-full h-full overflow-y-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
