import { LayoutDashboard, Users, FolderKanban, ChevronRight } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import LogoutButton from "./LogoutButton";
import { useAuth } from "../context/AuthContext";
import AppLogo from "./AppLogo";

export default function AdminLayout() {
  const { user } = useAuth();

  return (
    <div className="flex h-screen flex-col bg-gradient-to-br from-navy-50 via-white to-navy-100">
      <header className="flex-none border-b border-navy-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-4">
          <Link to="/admin/dashboard" className="text-lg font-semibold text-navy-900">
            <AppLogo className="text-navy-900" />
          </Link>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-sm font-semibold text-navy-900">{user?.fullName}</p>
              <p className="text-xs text-navy-700">{user?.email}</p>
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <aside className="w-56 flex-none border-r border-navy-200 bg-white p-3">
          <nav className="space-y-2">
            <NavLink
              to="/admin/dashboard"
              className={({ isActive }) =>
                `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${
                  isActive ? "bg-navy-900 text-white" : "text-navy-900 hover:bg-navy-50"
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
                  isActive ? "bg-navy-900 text-white" : "text-navy-900 hover:bg-navy-50"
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
                  isActive ? "bg-navy-900 text-white" : "text-navy-900 hover:bg-navy-50"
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
                  isActive ? "bg-navy-900 text-white" : "text-navy-900 hover:bg-navy-50"
                }`
              }
            >
              <ChevronRight size={16} className="opacity-70" />
              Designation
            </NavLink>
          </nav>
        </aside>

        <main className="flex-1 overflow-auto bg-white p-4 lg:p-6">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
