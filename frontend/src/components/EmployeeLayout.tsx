import { Camera, ListChecks } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import LogoutButton from "./LogoutButton";
import { useAuth } from "../context/AuthContext";
import AppLogo from "./AppLogo";

export default function EmployeeLayout() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-gradient-to-b from-navy-100 via-white to-white">
      <header className="sticky top-0 z-20 border-b border-navy-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between px-4 py-3">
          <Link to="/employee/camera" className="text-navy-900">
            <AppLogo
              showLabel={false}
              imageClassName="h-9 w-9"
              className="gap-0"
            />
          </Link>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-navy-900">{user?.fullName}</p>
              <p className="text-xs text-navy-700">{user?.employeeNo}</p>
            </div>
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl px-4 pb-20 pt-4">
        <Outlet />
      </main>

      <nav className="fixed bottom-0 left-0 right-0 border-t border-navy-200 bg-white/95 backdrop-blur sm:hidden">
        <div className="mx-auto grid max-w-4xl grid-cols-2">
          <NavLink
            to="/employee/camera"
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 px-2 py-3 text-xs ${
                isActive ? "bg-navy-50 text-navy-900" : "text-navy-700"
              }`
            }
          >
            <Camera size={18} />
            Camera
          </NavLink>
          <NavLink
            to="/employee/my-reports"
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 px-2 py-3 text-xs ${
                isActive ? "bg-navy-50 text-navy-900" : "text-navy-700"
              }`
            }
          >
            <ListChecks size={18} />
            My Reports
          </NavLink>
        </div>
      </nav>
    </div>
  );
}
