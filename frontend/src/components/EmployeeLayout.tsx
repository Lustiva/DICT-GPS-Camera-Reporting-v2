import { Camera, ListChecks } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import TopNavbar from "./TopNavbar";

export default function EmployeeLayout() {
  return (
    <div className="flex min-h-screen w-full flex-col bg-mesh font-sans">
      <TopNavbar />

<<<<<<< HEAD
      <main className="app-shell flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden bg-transparent pt-3 sm:pt-4 pb-24 animate-fade-in-up">
=======
      <main className="flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden bg-transparent pt-4 pb-24 px-4">
>>>>>>> eb90e50538cc210f8d6e3ee577212b238249dfc6
        <Outlet />
      </main>

      {/* Floating Bottom Navigation */}
      <div className="fixed bottom-4 sm:bottom-6 left-0 right-0 z-50 flex justify-center px-4 sm:px-6 pointer-events-none">
        <nav className="flex h-16 w-full max-w-sm sm:max-w-md items-center justify-around rounded-full glass-panel pointer-events-auto px-2 shadow-glass">
          <NavLink
            to="/employee/camera"
            className={({ isActive }) =>
              [
                "group relative flex h-full w-full flex-col items-center justify-center gap-1 text-[10px] font-semibold tracking-wide transition-all duration-300",
                isActive
                  ? "text-brand-600 dark:text-brand-400"
                  : "text-surface-500 hover:text-surface-800 dark:text-surface-400 dark:hover:text-surface-100",
              ].join(" ")
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={[
                    "flex h-10 w-10 items-center justify-center rounded-full transition-all duration-300",
                    isActive
                      ? "bg-brand-50 shadow-glow dark:bg-brand-500/20"
                      : "bg-transparent group-hover:bg-surface-100 dark:group-hover:bg-surface-800",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <Camera
                    className={
                      isActive
                        ? "text-brand-600 dark:text-brand-400"
                        : "text-surface-500 group-hover:text-surface-800 dark:text-surface-300 dark:group-hover:text-white"
                    }
                    size={22}
                  />
                </span>
                <span className={isActive ? "opacity-100 scale-100" : "opacity-0 scale-90 absolute bottom-1 transition-all"}>
                  Camera
                </span>
              </>
            )}
          </NavLink>

          <NavLink
            to="/employee/my-reports"
            className={({ isActive }) =>
              [
                "group relative flex h-full w-full flex-col items-center justify-center gap-1 text-[10px] font-semibold tracking-wide transition-all duration-300",
                isActive
                  ? "text-brand-600 dark:text-brand-400"
                  : "text-surface-500 hover:text-surface-800 dark:text-surface-400 dark:hover:text-surface-100",
              ].join(" ")
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className={[
                    "flex h-10 w-10 items-center justify-center rounded-full transition-all duration-300",
                    isActive
                      ? "bg-brand-50 shadow-glow dark:bg-brand-500/20"
                      : "bg-transparent group-hover:bg-surface-100 dark:group-hover:bg-surface-800",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <ListChecks
                    className={
                      isActive
                        ? "text-brand-600 dark:text-brand-400"
                        : "text-surface-500 group-hover:text-surface-800 dark:text-surface-300 dark:group-hover:text-white"
                    }
                    size={22}
                  />
                </span>
                <span className={isActive ? "opacity-100 scale-100" : "opacity-0 scale-90 absolute bottom-1 transition-all"}>
                  Reports
                </span>
              </>
            )}
          </NavLink>
        </nav>
      </div>
    </div>
  );
}