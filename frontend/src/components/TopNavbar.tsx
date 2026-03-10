import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AppLogo from "./AppLogo";
import LogoutButton from "./LogoutButton";

export default function TopNavbar() {
  const { user } = useAuth();

  return (
    <header className="flex-none border-b border-gray-200 bg-white">
      <div className="flex h-12 w-full items-center justify-between px-3">
        <Link to="/employee/camera" className="shrink-0">
          <AppLogo
            showLabel={false}
            imageClassName="h-8 w-8"
            className="gap-0"
          />
        </Link>

        <div className="flex items-center gap-2">
          <div className="hidden text-right sm:block">
            <p className="text-sm font-semibold text-gray-900">{user?.fullName}</p>
            <p className="text-xs text-gray-500">{user?.employeeNo}</p>
          </div>
          <LogoutButton />
        </div>
      </div>
    </header>
  );
}

