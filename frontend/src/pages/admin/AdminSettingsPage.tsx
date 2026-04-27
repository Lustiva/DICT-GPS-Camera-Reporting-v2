import { useCallback, useEffect, useState } from "react";
import { Moon, Send, Sun, Mail, Lock, X, Eye, EyeOff, Pencil, LogOut, Settings } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../../context/ThemeContext";
import { useAuth } from "../../context/AuthContext";
import { isSystemAdmin } from "../../lib/adminPermissions";
import { addActivityLog } from "../../lib/adminActivityLog";
import { api, getImageUrl } from "../../lib/api";
import AdminPageTitleBanner from "../../components/AdminPageTitleBanner";
import EditProfileModal from "../../components/EditProfileModal";

export default function AdminSettingsPage() {
  const {
    theme,
    toggleTheme,
    autoSendReport,
    isAutoSendReportLoading,
    toggleAutoSendReport,
  } = useTheme();
  const { user, refreshProfile, logout } = useAuth();
  const navigate = useNavigate();
  const canChangeGlobalSettings = isSystemAdmin(user);
  const isDark = theme === "dark";

  const adminLabel = user?.fullName ?? user?.email ?? "Admin";

  // Modal states
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  const [avatarBroken, setAvatarBroken] = useState(false);

  // Email change states
  const [newEmail, setNewEmail] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [emailError, setEmailError] = useState("");
  const [emailSuccess, setEmailSuccess] = useState("");
  const [emailLoading, setEmailLoading] = useState(false);

  // Password change states
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const handleToggleTheme = useCallback(async () => {
    await toggleTheme();
  }, [toggleTheme]);

  const addActivityAndToggleAutoSend = useCallback(async () => {
    const next = !autoSendReport;
    const action = next ? "Auto send report enabled" : "Auto send report disabled";
    try {
      await toggleAutoSendReport();
      addActivityLog(action, adminLabel);
    } catch {
      // ignore save errors here; toggleAutoSendReport already reverts UI
    }
  }, [autoSendReport, toggleAutoSendReport, adminLabel]);

  const handleEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError("");
    setEmailSuccess("");
    setEmailLoading(true);

    try {
      await api.post("/auth/change-email", {
        newEmail,
        password: emailPassword,
      });
      setEmailSuccess("Email changed successfully!");
      setNewEmail("");
      setEmailPassword("");
      void refreshProfile();
      addActivityLog("Email changed", adminLabel);
      setTimeout(() => {
        setShowEmailModal(false);
        setEmailSuccess("");
      }, 2000);
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      setEmailError(error.response?.data?.message || "Failed to change email");
    } finally {
      setEmailLoading(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");

    if (newPassword !== confirmPassword) {
      setPasswordError("Passwords do not match");
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError("Password must be at least 8 characters");
      return;
    }

    setPasswordLoading(true);

    try {
      await api.post("/auth/change-password", {
        currentPassword,
        newPassword,
      });
      setPasswordSuccess("Password changed successfully!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      addActivityLog("Password changed", adminLabel);
      setTimeout(() => {
        setShowPasswordModal(false);
        setPasswordSuccess("");
      }, 2000);
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      setPasswordError(error.response?.data?.message || "Failed to change password");
    } finally {
      setPasswordLoading(false);
    }
  };

  const closeEmailModal = () => {
    setShowEmailModal(false);
    setNewEmail("");
    setEmailPassword("");
    setEmailError("");
    setEmailSuccess("");
  };

  const closePasswordModal = () => {
    setShowPasswordModal(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordError("");
    setPasswordSuccess("");
  };

  const userInitial = (user?.fullName || user?.email || "A").charAt(0).toUpperCase();

  useEffect(() => {
    setAvatarBroken(false);
  }, [user?.profileImageUrl]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-4 sm:px-0">
<<<<<<< HEAD
      <AdminPageTitleBanner
        icon={Settings}
        iconBoxClassName="bg-gradient-to-br from-indigo-500 to-violet-600"
        title="Settings"
        description="Account, appearance, and security"
      />
=======
      <h1 className="text-xl font-bold text-navy-950 dark:text-white">Settings</h1>
>>>>>>> f1efb0b4054908c0e5e69a4b52d27ae5599b7303

      {/* Account & Security Section */}
      <div className="w-full rounded-2xl border border-navy-200 bg-white p-4 shadow-soft dark:border-navy-700 dark:bg-navy-900 sm:p-5">
        <h2 className="mb-4 text-base font-semibold text-navy-950 dark:text-white">Account & Security</h2>

        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:gap-5">
          {/* Profile Picture */}
          <div className="relative shrink-0">
            {user?.profileImageUrl && !avatarBroken ? (
              <img
                src={getImageUrl(user.profileImageUrl)}
                alt=""
                onError={() => setAvatarBroken(true)}
                className="h-16 w-16 rounded-full object-cover shadow-sm ring-2 ring-navy-200 dark:ring-navy-600 sm:h-20 sm:w-20"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-navy-600 to-navy-800 text-2xl font-bold text-white shadow-sm ring-2 ring-navy-200 dark:ring-navy-600 sm:h-20 sm:w-20 sm:text-3xl">
                {userInitial}
              </div>
            )}
          </div>

          {/* User Info & Actions */}
          <div className="flex flex-col items-center gap-3 sm:items-start w-full sm:w-auto">
            <div className="text-center sm:text-left">
              <h3 className="text-lg font-bold text-navy-950 dark:text-white sm:text-xl">
                {user?.fullName || "Admin User"}
              </h3>
              <p className="text-xs text-navy-600 dark:text-navy-400 sm:text-sm">
                {user?.email}
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setShowEditProfileModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-navy-300 bg-white px-3 py-1.5 text-xs font-medium text-navy-700 shadow-sm transition-all hover:border-navy-400 hover:bg-navy-50 focus:outline-none focus:ring-2 focus:ring-navy-500 focus:ring-offset-2 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-200 dark:hover:border-navy-500 dark:hover:bg-navy-700 sm:text-sm"
              >
                <Pencil size={14} aria-hidden />
                Edit profile
              </button>
              <button
                type="button"
                onClick={() => setShowEmailModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-navy-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-all hover:bg-navy-700 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-navy-500 focus:ring-offset-2 dark:bg-navy-500 dark:hover:bg-navy-400 sm:text-sm"
              >
                <Mail size={14} />
                Change Email
              </button>
              <button
                type="button"
                onClick={() => setShowPasswordModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-navy-300 bg-white px-3 py-1.5 text-xs font-medium text-navy-700 shadow-sm transition-all hover:border-navy-400 hover:bg-navy-50 focus:outline-none focus:ring-2 focus:ring-navy-500 focus:ring-offset-2 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-200 dark:hover:border-navy-500 dark:hover:bg-navy-700 sm:text-sm"
              >
                <Lock size={14} />
                Change Password
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 shadow-sm transition-all hover:border-red-300 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500/30 focus:ring-offset-2 dark:border-red-900/40 dark:bg-navy-800 dark:text-red-400 dark:hover:bg-red-950/30 sm:text-sm"
              >
                <LogOut size={14} aria-hidden />
                Logout
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Appearance Section */}
      <div className="w-full rounded-2xl border border-navy-200 bg-white p-4 shadow-soft dark:border-navy-700 dark:bg-navy-900 sm:p-5">
        <h2 className="mb-3 text-base font-semibold text-navy-950 dark:text-white">Appearance</h2>

        <div className="grid gap-3 sm:grid-cols-2">
          {/* Dark Mode Toggle */}
          <div className="flex w-full items-center justify-between gap-3 rounded-xl border border-navy-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {isDark ? (
                <Moon size={20} className="text-navy-400" />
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
              onClick={handleToggleTheme}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ${
                isDark ? "bg-navy-500" : "bg-navy-200"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                  isDark ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* Auto Send Report Toggle */}
          {canChangeGlobalSettings && (
            <div className="flex w-full items-center justify-between gap-3 rounded-xl border border-navy-100 bg-white p-4 shadow-sm dark:border-navy-700 dark:bg-navy-800">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Send size={20} className={autoSendReport ? "text-navy-600 dark:text-navy-400" : "text-navy-400 dark:text-navy-500"} />
                <div>
                  <p className="text-sm font-medium text-navy-900 dark:text-white">Auto Send Report</p>
                  <p className="text-xs text-navy-600 dark:text-navy-400">
                    {autoSendReport ? "Auto send report is enabled" : "Auto send report is disabled"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void addActivityAndToggleAutoSend()}
                disabled={isAutoSendReportLoading}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ${
                  autoSendReport ? "bg-navy-500" : "bg-navy-200"
                } ${isAutoSendReportLoading ? "opacity-60 cursor-not-allowed" : ""}`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                    autoSendReport ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Change Email Modal */}
      {showEmailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-navy-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-navy-950 dark:text-white">Change Email</h3>
              <button
                type="button"
                onClick={closeEmailModal}
                className="rounded-lg p-1 text-navy-500 hover:bg-navy-100 dark:text-navy-400 dark:hover:bg-navy-800"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleEmailChange} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-navy-700 dark:text-navy-300">
                  New Email Address
                </label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  required
                  className="w-full rounded-lg border border-navy-200 bg-white px-4 py-2.5 text-navy-900 placeholder-navy-400 focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20 dark:border-navy-700 dark:bg-navy-800 dark:text-white dark:placeholder-navy-500"
                  placeholder="Enter new email"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-navy-700 dark:text-navy-300">
                  Current Password
                </label>
                <input
                  type="password"
                  value={emailPassword}
                  onChange={(e) => setEmailPassword(e.target.value)}
                  required
                  className="w-full rounded-lg border border-navy-200 bg-white px-4 py-2.5 text-navy-900 placeholder-navy-400 focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20 dark:border-navy-700 dark:bg-navy-800 dark:text-white dark:placeholder-navy-500"
                  placeholder="Enter your password"
                />
              </div>

              {emailError && (
                <p className="text-sm text-red-500">{emailError}</p>
              )}
              {emailSuccess && (
                <p className="text-sm text-green-500">{emailSuccess}</p>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeEmailModal}
                  className="flex-1 rounded-lg border border-navy-200 bg-white px-4 py-2.5 text-sm font-medium text-navy-700 hover:bg-navy-50 dark:border-navy-700 dark:bg-navy-800 dark:text-navy-300 dark:hover:bg-navy-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={emailLoading}
                  className="flex-1 rounded-lg bg-navy-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-navy-500 dark:hover:bg-navy-400"
                >
                  {emailLoading ? "Changing..." : "Change Email"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {showPasswordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-navy-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-navy-950 dark:text-white">Change Password</h3>
              <button
                type="button"
                onClick={closePasswordModal}
                className="rounded-lg p-1 text-navy-500 hover:bg-navy-100 dark:text-navy-400 dark:hover:bg-navy-800"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handlePasswordChange} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-navy-700 dark:text-navy-300">
                  Current Password
                </label>
                <div className="relative">
                  <input
                    type={showCurrentPassword ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                    className="w-full rounded-lg border border-navy-200 bg-white px-4 py-2.5 pr-10 text-navy-900 placeholder-navy-400 focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20 dark:border-navy-700 dark:bg-navy-800 dark:text-white dark:placeholder-navy-500"
                    placeholder="Enter current password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-400 hover:text-navy-600 dark:hover:text-navy-300"
                  >
                    {showCurrentPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-navy-700 dark:text-navy-300">
                  New Password
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    className="w-full rounded-lg border border-navy-200 bg-white px-4 py-2.5 pr-10 text-navy-900 placeholder-navy-400 focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20 dark:border-navy-700 dark:bg-navy-800 dark:text-white dark:placeholder-navy-500"
                    placeholder="Enter new password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-400 hover:text-navy-600 dark:hover:text-navy-300"
                  >
                    {showNewPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-navy-700 dark:text-navy-300">
                  Confirm New Password
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    className="w-full rounded-lg border border-navy-200 bg-white px-4 py-2.5 pr-10 text-navy-900 placeholder-navy-400 focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20 dark:border-navy-700 dark:bg-navy-800 dark:text-white dark:placeholder-navy-500"
                    placeholder="Confirm new password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-400 hover:text-navy-600 dark:hover:text-navy-300"
                  >
                    {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {passwordError && (
                <p className="text-sm text-red-500">{passwordError}</p>
              )}
              {passwordSuccess && (
                <p className="text-sm text-green-500">{passwordSuccess}</p>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={closePasswordModal}
                  className="flex-1 rounded-lg border border-navy-200 bg-white px-4 py-2.5 text-sm font-medium text-navy-700 hover:bg-navy-50 dark:border-navy-700 dark:bg-navy-800 dark:text-navy-300 dark:hover:bg-navy-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={passwordLoading}
                  className="flex-1 rounded-lg bg-navy-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-navy-500 dark:hover:bg-navy-400"
                >
                  {passwordLoading ? "Changing..." : "Change Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <EditProfileModal open={showEditProfileModal} onClose={() => setShowEditProfileModal(false)} />
    </div>
  );
}
