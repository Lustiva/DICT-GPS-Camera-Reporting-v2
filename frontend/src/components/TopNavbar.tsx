import { Link, useNavigate } from "react-router-dom";
import { Settings } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import AppLogo from "./AppLogo";

export default function TopNavbar() {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-40 shrink-0 border-b border-gray-200 bg-white dark:border-navy-700 dark:bg-navy-900">
      <div className="flex h-12 w-full items-center justify-between px-3">
        <Link to="/employee/camera" className="shrink-0">
          <AppLogo
            showLabel={true}
            imageClassName="h-9 w-9"
            className="gap-1"
          />
        </Link>

        <div className="flex items-center gap-2">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-semibold text-gray-900 dark:text-white">{user?.fullName}</p>
            <p className="text-xs text-gray-500 dark:text-navy-400">{user?.employeeNo}</p>
          </div>
          <button
            onClick={() => navigate("/employee/settings")}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-navy-200 bg-white text-navy-600 transition-colors hover:bg-navy-50 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-300 dark:hover:bg-navy-700"
            title="Settings"
          >
            <Settings size={18} />
          </button>
        </div>
      </div>
    </header>
  );
}

