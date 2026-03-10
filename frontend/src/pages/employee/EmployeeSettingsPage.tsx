import { Moon, Sun, LogOut } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../../context/ThemeContext";

export default function EmployeeSettingsPage() {
  const { theme, toggleTheme, isThemeLoading } = useTheme();
  const navigate = useNavigate();
  const isDark = theme === "dark";

  const handleLogout = () => {
    localStorage.removeItem("dict_token");
    localStorage.removeItem("dict_profile");
    window.location.href = "/login";
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4 bg-slate-50 dark:bg-navy-950 min-h-full">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white">Settings</h1>

      <div className="rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-800">
        <h2 className="mb-4 text-lg font-semibold text-navy-950 dark:text-white">Appearance</h2>

        <div className="flex items-center justify-between rounded-xl border border-navy-100 p-4 dark:border-navy-700 dark:bg-navy-900/50">
          <div className="flex items-center gap-3">
            {isDark ? (
              <Moon size={20} className="text-navy-300" />
            ) : (
              <Sun size={20} className="text-navy-600" />
            )}
            <div>
              <p className="text-sm font-medium text-navy-900 dark:text-white">Dark Mode</p>
              <p className="text-xs text-navy-600 dark:text-navy-400">
                {isDark ? "Dark theme is enabled" : "Light theme is enabled"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            disabled={isThemeLoading}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ${
              isDark ? "bg-navy-500" : "bg-navy-200"
            } ${isThemeLoading ? "opacity-50" : ""}`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                isDark ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-800">
        <h2 className="mb-4 text-lg font-semibold text-navy-950 dark:text-white">Account</h2>

        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center justify-between rounded-xl border border-navy-100 p-4 text-red-600 hover:bg-red-50 dark:border-navy-700 dark:hover:bg-red-900/20"
        >
          <div className="flex items-center gap-3">
            <LogOut size={20} />
            <p className="text-sm font-medium">Logout</p>
          </div>
        </button>
      </div>
    </div>
  );
}