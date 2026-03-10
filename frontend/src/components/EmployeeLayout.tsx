import { Camera, ListChecks } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import TopNavbar from "./TopNavbar";

export default function EmployeeLayout() {
  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden bg-slate-50 dark:bg-navy-900">
      <TopNavbar />

      <main className="flex-1 relative overflow-hidden bg-slate-50 dark:bg-navy-950">
        <Outlet />
      </main>

      <nav className="fixed bottom-0 left-0 right-0 w-full bg-white dark:bg-navy-800 border-t border-gray-200 dark:border-navy-700 flex justify-around items-center h-12 md:h-14 pb-safe z-50">
        <NavLink
          to="/employee/camera"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center w-full h-full text-xs font-medium ${
              isActive ? "text-blue-600" : "text-gray-500"
            }`
          }
        >
          {({ isActive }) => (
            <>
              <Camera className={isActive ? "text-blue-600" : "text-gray-500"} size={20} />
              <span>Camera</span>
            </>
          )}
        </NavLink>

        <NavLink
          to="/employee/my-reports"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center w-full h-full text-xs font-medium ${
              isActive ? "text-blue-600" : "text-gray-500"
            }`
          }
        >
          {({ isActive }) => (
            <>
              <ListChecks
                className={isActive ? "text-blue-600" : "text-gray-500"}
                size={20}
              />
              <span>My Reports</span>
            </>
          )}
        </NavLink>
      </nav>
    </div>
  );
}
