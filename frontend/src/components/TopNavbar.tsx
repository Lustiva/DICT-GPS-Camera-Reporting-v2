import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Settings } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import AppLogo from "./AppLogo";
import { getImageUrl } from "../lib/api";

export default function TopNavbar() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [avatarBroken, setAvatarBroken] = useState(false);

  useEffect(() => {
    setAvatarBroken(false);
  }, [user?.profileImageUrl]);

  return (
    <header className="fixed inset-x-0 top-0 z-40 shrink-0 rounded-b-2xl glass-panel sm:rounded-b-3xl">
      <div className="app-shell flex h-14 w-full items-center justify-between">
        <Link to="/employee/camera" className="shrink-0 transition-transform hover:scale-105">
          <AppLogo
            showLabel={true}
            imageClassName="h-9 w-9 drop-shadow-sm"
            className="gap-2"
          />
        </Link>

        <div className="flex items-center gap-3">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-bold text-surface-900 dark:text-white">{user?.fullName}</p>
            <p className="text-[10px] font-medium uppercase tracking-wider text-surface-500 dark:text-surface-400">{user?.employeeNo}</p>
          </div>
          
          {user?.profileImageUrl && !avatarBroken ? (
            <img
              src={getImageUrl(user.profileImageUrl)}
              alt=""
              onError={() => setAvatarBroken(true)}
              className="h-10 w-10 shrink-0 rounded-full object-cover shadow-sm ring-2 ring-white dark:ring-surface-700"
            />
          ) : (
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-400 to-accent-violet text-sm font-bold text-white shadow-sm ring-2 ring-white dark:ring-surface-700"
              aria-hidden
            >
              {(user?.fullName || user?.email || "?").charAt(0).toUpperCase()}
            </div>
          )}
          
          <div className="mx-0.5 sm:mx-1 h-6 w-px bg-surface-200 dark:bg-surface-700"></div>

          <button
            onClick={() => navigate("/employee/settings")}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-100 text-surface-600 transition-all hover:bg-brand-50 hover:text-brand-600 hover:shadow-glow dark:bg-surface-800 dark:text-surface-300 dark:hover:bg-brand-500/20 dark:hover:text-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-500"
            title="Settings"
          >
            <Settings size={20} className="transition-transform hover:rotate-90" />
          </button>
        </div>
      </div>
    </header>
  );
}