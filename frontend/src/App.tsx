import { Navigate, Route, Routes } from "react-router-dom";
import AdminLayout from "./components/AdminLayout";
import EmployeeLayout from "./components/EmployeeLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import { useAuth } from "./context/AuthContext";
import LoginPage from "./pages/LoginPage";
import AdminDashboardPage from "./pages/admin/AdminDashboardPage";
import AdminReportsPage from "./pages/admin/AdminReportsPage";
import AdminEmployeesPage from "./pages/admin/AdminEmployeesPage";
import AdminAddEmployeePage from "./pages/admin/AdminAddEmployeePage";
import AdminEditEmployeePage from "./pages/admin/AdminEditEmployeePage";
import AdminEmployeeDetailPage from "./pages/admin/AdminEmployeeDetailPage";
import AdminReportDetailPage from "./pages/admin/AdminReportDetailPage";
import AdminProjectsPage from "./pages/admin/AdminProjectsPage";
import AdminDesignationsPage from "./pages/admin/AdminDesignationsPage";
import AdminSettingsPage from "./pages/admin/AdminSettingsPage";
import AdminActivityLogPage from "./pages/admin/AdminActivityLogPage";
import EmployeeCameraPage from "./pages/employee/EmployeeCameraPage";
import EmployeeReportsPage from "./pages/employee/EmployeeReportsPage";
import EmployeeSettingsPage from "./pages/employee/EmployeeSettingsPage";
import EditProfilePage from "./pages/EditProfilePage";

function HomeRedirect() {
  const { user, isLoading } = useAuth();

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
    return <Navigate to="/login" replace />;
  }

  return (
    <Navigate
      to={user.role === "ADMIN" ? "/admin/dashboard" : "/employee/camera"}
      replace
    />
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute allowedRoles={["EMPLOYEE"]} />}>
        <Route element={<EmployeeLayout />}>
          <Route path="/employee/camera" element={<EmployeeCameraPage />} />
          <Route path="/employee/my-reports" element={<EmployeeReportsPage />} />
          <Route path="/employee/settings" element={<EmployeeSettingsPage />} />
          <Route path="/employee/settings/edit-profile" element={<EditProfilePage />} />
        </Route>
      </Route>

      <Route element={<ProtectedRoute allowedRoles={["ADMIN"]} />}>
        <Route element={<AdminLayout />}>
          <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
          <Route path="/admin/reports" element={<AdminReportsPage />} />
          <Route path="/admin/employees" element={<AdminEmployeesPage />} />
          <Route path="/admin/employees/new" element={<AdminAddEmployeePage />} />
          <Route path="/admin/employees/:id/edit" element={<AdminEditEmployeePage />} />
          <Route
            path="/admin/employees/:id"
            element={<AdminEmployeeDetailPage />}
          />
          <Route path="/admin/projects" element={<AdminProjectsPage />} />
          <Route path="/admin/designations" element={<AdminDesignationsPage />} />
          <Route path="/admin/settings" element={<AdminSettingsPage />} />
          <Route path="/admin/settings/edit-profile" element={<EditProfilePage />} />
          <Route path="/admin/activity-log" element={<AdminActivityLogPage />} />
          <Route path="/admin/reports/:id" element={<AdminReportDetailPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}