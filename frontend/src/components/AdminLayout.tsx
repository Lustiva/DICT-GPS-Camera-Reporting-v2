import { LayoutDashboard, Users, FolderKanban, ChevronRight } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import LogoutButton from "./LogoutButton";
import { useAuth } from "../context/AuthContext";
import AppLogo from "./AppLogo";

export default function AdminLayout() {
  const { user } = useAuth();

  return (
    <div className="flex h-screen bg-gradient-to-br from-navy-50 via-white to-navy-100">
        <aside className="w-56 flex-shrink-0 flex flex-col border-r border-navy-200 bg-white">
          <div className="flex h-14 items-center border-b border-navy-200 px-4">
            <Link to="/admin/dashboard" className="text-lg font-semibold text-navy-900">
              <AppLogo className="text-navy-900" />
            </Link>
          </div>
          <nav className="space-y-2 p-3">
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

    <div className="flex flex-1 flex-col overflow-hidden">
          <header className="flex h-14 shrink-0 items-center justify-end border-b border-navy-200 bg-white/90 px-4">
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="text-sm font-semibold text-navy-900">{user?.fullName}</p>
                <p className="text-xs text-navy-700">{user?.email}</p>
              </div>
              <LogoutButton />
            </div>
          </header>

          <main className="flex-1 overflow-y-auto p-6">
            <div className="rounded-xl border border-navy-200 bg-white p-6 shadow-sm">
              <Outlet />
            </div>
          </main>
        </div>
    </div>
  );
}
