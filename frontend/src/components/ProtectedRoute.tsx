import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import type { Role } from "../types";

function defaultPathByRole(role: Role) {
  return role === "ADMIN" ? "/admin/dashboard" : "/employee/camera";
}

export default function ProtectedRoute({
  allowedRoles,
}: {
  allowedRoles?: Role[];
}) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-navy-50 to-white">
        <div className="rounded-xl bg-white px-6 py-4 text-sm font-medium text-navy-800 shadow-soft">
          Loading...
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={defaultPathByRole(user.role)} replace />;
  }

  return <Outlet />;
}
