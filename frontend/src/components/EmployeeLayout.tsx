import { Camera, ListChecks } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import TopNavbar from "./TopNavbar";

export default function EmployeeLayout() {
  return (
    <div className="flex min-h-screen w-full flex-col bg-gradient-to-b from-slate-50 via-sky-50/30 to-indigo-50/20 dark:bg-navy-900">
      <TopNavbar />

      <main className="flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden bg-transparent dark:bg-navy-950">
        <Outlet />
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-50 flex h-14 md:h-16 w-full items-center justify-around border-t border-slate-200/90 bg-white/95 backdrop-blur-lg pb-safe shadow-[0_-6px_18px_rgba(15,23,42,0.22)] dark:border-navy-700/80 dark:bg-navy-900/95">
        <NavLink
          to="/employee/camera"
          className={({ isActive }) =>
            [
              "group relative flex h-full w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium tracking-wide transition-all duration-200",
              isActive
                ? "text-blue-600 dark:text-sky-400"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100",
            ].join(" ")
          }
        >
          {({ isActive }) => (
            <>
              <span
                className={[
                  "absolute inset-x-4 -top-px h-0.5 rounded-full bg-blue-500/0 transition-all duration-200",
                  isActive && "bg-blue-500/80",
                ]
                  .filter(Boolean)
                  .join(" ")}
              />
              <span
                className={[
                  "flex h-9 w-9 items-center justify-center rounded-full border border-transparent bg-transparent shadow-none transition-all duration-200",
                  isActive &&
                    "border-blue-100 bg-blue-50 shadow-[0_8px_20px_rgba(37,99,235,0.25)] dark:border-sky-500/40 dark:bg-sky-500/10",
                  "group-hover:border-blue-100 group-hover:bg-blue-50/70 dark:group-hover:border-sky-500/40 dark:group-hover:bg-sky-500/10",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <Camera
                  className={
                    isActive
                      ? "text-blue-600 dark:text-sky-400"
                      : "text-slate-500 group-hover:text-slate-800 dark:text-slate-300 dark:group-hover:text-white"
                  }
                  size={20}
                />
              </span>
              <span className="mt-0.5">
                Camera
              </span>
            </>
          )}
        </NavLink>

        <NavLink
          to="/employee/my-reports"
          className={({ isActive }) =>
            [
              "group relative flex h-full w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium tracking-wide transition-all duration-200",
              isActive
                ? "text-blue-600 dark:text-sky-400"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100",
            ].join(" ")
          }
        >
          {({ isActive }) => (
            <>
              <span
                className={[
                  "absolute inset-x-4 -top-px h-0.5 rounded-full bg-blue-500/0 transition-all duration-200",
                  isActive && "bg-blue-500/80",
                ]
                  .filter(Boolean)
                  .join(" ")}
              />
              <span
                className={[
                  "flex h-9 w-9 items-center justify-center rounded-full border border-transparent bg-transparent shadow-none transition-all duration-200",
                  isActive &&
                    "border-blue-100 bg-blue-50 shadow-[0_8px_20px_rgba(37,99,235,0.25)] dark:border-sky-500/40 dark:bg-sky-500/10",
                  "group-hover:border-blue-100 group-hover:bg-blue-50/70 dark:group-hover:border-sky-500/40 dark:group-hover:bg-sky-500/10",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <ListChecks
                  className={
                    isActive
                      ? "text-blue-600 dark:text-sky-400"
                      : "text-slate-500 group-hover:text-slate-800 dark:text-slate-300 dark:group-hover:text-white"
                  }
                  size={20}
                />
              </span>
              <span className="mt-0.5">
                My Reports
              </span>
            </>
          )}
        </NavLink>
      </nav>
    </div>
  );
}
