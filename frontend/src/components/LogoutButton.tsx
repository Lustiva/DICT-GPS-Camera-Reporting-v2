import { LogOut } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

type LogoutButtonProps = {
  className?: string;
  /** Plain “Logout” text — no icon or button chrome */
  variant?: "default" | "text";
};

export default function LogoutButton({
  className = "",
  variant = "default",
}: LogoutButtonProps) {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  if (variant === "text") {
    return (
      <button
        type="button"
        onClick={handleLogout}
        className={`shrink-0 rounded px-0.5 py-0.5 text-sm font-medium text-white underline-offset-4 transition-colors hover:text-sky-100 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50 ${className}`}
      >
        Logout
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-sky-300/90 bg-white px-3 py-1.5 text-sm font-medium text-blue-900 shadow-sm transition-colors hover:border-sky-400 hover:bg-sky-50 focus:outline-none focus:ring-2 focus:ring-sky-400/40 dark:border-sky-600/60 dark:bg-navy-800 dark:text-sky-100 dark:hover:border-sky-500 dark:hover:bg-navy-700 ${className}`}
    >
      <LogOut size={16} className="text-blue-800 dark:text-sky-200" />
      Logout
    </button>
  );
}
