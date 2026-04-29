import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  Moon,
  Sun,
  LogOut,
  Lock,
  Mail,
  Eye,
  EyeOff,
  CheckCircle,
  AlertCircle,
  Loader2,
  X,
  Pencil,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "../../context/ThemeContext";
import { useAuth } from "../../context/AuthContext";
import { api, getImageUrl } from "../../lib/api";
import axios from "axios";

interface AlertState {
  type: "success" | "error";
  message: string;
}

export default function EmployeeSettingsPage() {
  const navigate = useNavigate();
  const { theme, toggleTheme, isThemeLoading } = useTheme();
  const { user, refreshProfile } = useAuth();
  const isDark = theme === "dark";

  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [avatarBroken, setAvatarBroken] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordAlert, setPasswordAlert] = useState<AlertState | null>(null);

  const [newEmail, setNewEmail] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [emailStep, setEmailStep] = useState<"request" | "verify">("request");
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailAlert, setEmailAlert] = useState<AlertState | null>(null);

  const handleLogout = () => {
    localStorage.removeItem("dict_token");
    localStorage.removeItem("dict_profile");
    window.location.href = "/login";
  };

  const closePasswordModal = () => {
    setShowPasswordModal(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShowCurrentPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setPasswordAlert(null);
  };

  const closeEmailModal = () => {
    setShowEmailModal(false);
    setNewEmail("");
    setEmailCode("");
    setEmailStep("request");
    setEmailAlert(null);
  };

  const handleChangePassword = async () => {
    setPasswordAlert(null);

    if (!currentPassword.trim()) {
      setPasswordAlert({ type: "error", message: "Current password is required" });
      return;
    }
    if (newPassword.length < 8) {
      setPasswordAlert({ type: "error", message: "New password must be at least 8 characters" });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordAlert({ type: "error", message: "New passwords do not match" });
      return;
    }

    setPasswordLoading(true);
    try {
      const res = await api.post<{ message: string }>("/auth/change-password", {
        currentPassword,
        newPassword,
      });
      setPasswordAlert({ type: "success", message: res.data.message });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: unknown) {
      const message =
        axios.isAxiosError(err) && err.response?.data?.message
          ? err.response.data.message
          : "Failed to change password";
      setPasswordAlert({ type: "error", message });
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleRequestEmailChange = async () => {
    setEmailAlert(null);

    if (!newEmail.trim()) {
      setEmailAlert({ type: "error", message: "Please enter a new email address" });
      return;
    }

    setEmailLoading(true);
    try {
      const res = await api.post<{ message: string }>("/auth/request-email-change", {
        newEmail: newEmail.trim(),
      });
      setEmailAlert({ type: "success", message: res.data.message });
      setEmailStep("verify");
    } catch (err: unknown) {
      const message =
        axios.isAxiosError(err) && err.response?.data?.message
          ? err.response.data.message
          : "Failed to send verification code";
      setEmailAlert({ type: "error", message });
    } finally {
      setEmailLoading(false);
    }
  };

  useEffect(() => {
    setAvatarBroken(false);
  }, [user?.profileImageUrl]);

  const handleVerifyEmailChange = async () => {
    setEmailAlert(null);

    if (!emailCode.trim()) {
      setEmailAlert({ type: "error", message: "Please enter the verification code" });
      return;
    }

    setEmailLoading(true);
    try {
      const res = await api.post<{ message: string; email: string }>("/auth/verify-email-change", {
        code: emailCode.trim(),
      });
      setEmailAlert({ type: "success", message: res.data.message });
      setNewEmail("");
      setEmailCode("");
      setEmailStep("request");
      await refreshProfile();
    } catch (err: unknown) {
      const message =
        axios.isAxiosError(err) && err.response?.data?.message
          ? err.response.data.message
          : "Failed to verify email";
      setEmailAlert({ type: "error", message });
    } finally {
      setEmailLoading(false);
    }
  };

  return (
    <div className="h-full min-h-0 overflow-y-auto bg-slate-50 dark:bg-navy-950 pb-16">
      <div className="mx-auto w-full max-w-6xl space-y-6 p-4">
      <h1 className="text-2xl font-bold text-navy-950 dark:text-white">Settings</h1>

      <div className="rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-800">
        <h2 className="mb-4 text-lg font-semibold text-navy-950 dark:text-white">Profile</h2>
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
          <div className="flex shrink-0 items-center">
            {user?.profileImageUrl && !avatarBroken ? (
              <img
                src={getImageUrl(user.profileImageUrl)}
                alt=""
                onError={() => setAvatarBroken(true)}
                className="h-20 w-20 rounded-full object-cover ring-4 ring-navy-100 dark:ring-navy-700"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-navy-600 to-navy-800 text-2xl font-bold text-white ring-4 ring-navy-100 dark:ring-navy-700">
                {(user?.fullName || user?.email || "?").charAt(0).toUpperCase()}
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 text-center sm:text-left">
            <p className="text-lg font-semibold text-navy-950 dark:text-white">{user?.fullName}</p>
            <p className="text-sm text-navy-600 dark:text-navy-400">{user?.email}</p>
            <button
              type="button"
              onClick={() => navigate("/employee/settings/edit-profile")}
              className="mt-3 inline-flex items-center gap-2 rounded-lg border-2 border-navy-300 bg-white px-4 py-2 text-sm font-medium text-navy-700 shadow-sm transition-colors hover:border-navy-400 hover:bg-navy-50 dark:border-navy-600 dark:bg-navy-900 dark:text-navy-200 dark:hover:bg-navy-800"
            >
              <Pencil size={16} aria-hidden />
              Edit profile
            </button>
          </div>
        </div>
      </div>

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

      {/* Account */}
      <div className="rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-800">
        <h2 className="mb-4 text-lg font-semibold text-navy-950 dark:text-white">Account</h2>

        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setShowPasswordModal(true)}
            className="flex w-full items-center justify-between rounded-xl border border-navy-100 p-4 text-navy-700 hover:bg-navy-50 dark:border-navy-700 dark:text-navy-300 dark:hover:bg-navy-900/50"
          >
            <div className="flex items-center gap-3">
              <Lock size={20} />
              <p className="text-sm font-medium">Change Password</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setShowEmailModal(true)}
            className="flex w-full items-center justify-between rounded-xl border border-navy-100 p-4 text-navy-700 hover:bg-navy-50 dark:border-navy-700 dark:text-navy-300 dark:hover:bg-navy-900/50"
          >
            <div className="flex items-center gap-3">
              <Mail size={20} />
              <p className="text-sm font-medium">Change Email</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setShowLogoutModal(true)}
            className="flex w-full items-center justify-between rounded-xl border border-navy-100 p-4 text-red-600 hover:bg-red-50 dark:border-navy-700 dark:hover:bg-red-900/20"
          >
            <div className="flex items-center gap-3">
              <LogOut size={20} />
              <p className="text-sm font-medium">Logout</p>
            </div>
          </button>
        </div>
      </div>

      {/* Change Password Modal */}
      {showPasswordModal && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-navy-950/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-800">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-950 dark:text-white">Change Password</h2>
              <button
                type="button"
                onClick={closePasswordModal}
                className="rounded-lg p-1 text-navy-700 hover:bg-navy-100 dark:text-navy-400 dark:hover:bg-navy-700"
              >
                <X size={18} />
              </button>
            </div>

            {passwordAlert && (
              <div
                className={`mb-4 flex items-center gap-2 rounded-xl border p-3 text-sm ${
                  passwordAlert.type === "success"
                    ? "border-green-200 bg-green-50 text-green-700 dark:border-green-800 dark:bg-green-900/20 dark:text-green-400"
                    : "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-400"
                }`}
              >
                {passwordAlert.type === "success" ? (
                  <CheckCircle size={16} className="shrink-0" />
                ) : (
                  <AlertCircle size={16} className="shrink-0" />
                )}
                <span>{passwordAlert.message}</span>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-navy-700 dark:text-navy-300">
                  Current Password
                </label>
                <div className="relative">
                  <input
                    type={showCurrentPassword ? "text" : "password"}
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full rounded-xl border border-navy-200 bg-white px-4 py-2.5 pr-10 text-sm text-navy-900 outline-none transition-colors focus:border-navy-500 focus:ring-1 focus:ring-navy-500 dark:border-navy-600 dark:bg-navy-900 dark:text-white dark:focus:border-navy-400"
                    placeholder="Enter current password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-400 hover:text-navy-600 dark:hover:text-navy-300"
                  >
                    {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-navy-700 dark:text-navy-300">
                  New Password
                </label>
                <div className="relative">
                  <input
                    type={showNewPassword ? "text" : "password"}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-xl border border-navy-200 bg-white px-4 py-2.5 pr-10 text-sm text-navy-900 outline-none transition-colors focus:border-navy-500 focus:ring-1 focus:ring-navy-500 dark:border-navy-600 dark:bg-navy-900 dark:text-white dark:focus:border-navy-400"
                    placeholder="Min 8 characters"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-400 hover:text-navy-600 dark:hover:text-navy-300"
                  >
                    {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-navy-700 dark:text-navy-300">
                  Confirm New Password
                </label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full rounded-xl border border-navy-200 bg-white px-4 py-2.5 pr-10 text-sm text-navy-900 outline-none transition-colors focus:border-navy-500 focus:ring-1 focus:ring-navy-500 dark:border-navy-600 dark:bg-navy-900 dark:text-white dark:focus:border-navy-400"
                    placeholder="Re-enter new password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((p) => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-navy-400 hover:text-navy-600 dark:hover:text-navy-300"
                  >
                    {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleChangePassword}
                disabled={passwordLoading}
                className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-navy-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-navy-700 disabled:opacity-50 dark:bg-navy-500 dark:hover:bg-navy-400"
              >
                {passwordLoading ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Lock size={16} />
                )}
                {passwordLoading ? "Changing..." : "Change Password"}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Change Email Modal */}
      {showEmailModal && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-navy-950/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-800">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-950 dark:text-white">Change Email</h2>
              <button
                type="button"
                onClick={closeEmailModal}
                className="rounded-lg p-1 text-navy-700 hover:bg-navy-100 dark:text-navy-400 dark:hover:bg-navy-700"
              >
                <X size={18} />
              </button>
            </div>

            <p className="mb-4 text-sm text-navy-600 dark:text-navy-400">
              Current email:{" "}
              <span className="font-medium text-navy-900 dark:text-white">{user?.email}</span>
            </p>

            {emailAlert && (
              <div
                className={`mb-4 flex items-center gap-2 rounded-xl border p-3 text-sm ${
                  emailAlert.type === "success"
                    ? "border-green-200 bg-green-50 text-green-700 dark:border-green-800 dark:bg-green-900/20 dark:text-green-400"
                    : "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-400"
                }`}
              >
                {emailAlert.type === "success" ? (
                  <CheckCircle size={16} className="shrink-0" />
                ) : (
                  <AlertCircle size={16} className="shrink-0" />
                )}
                <span>{emailAlert.message}</span>
              </div>
            )}

            <div className="space-y-3">
              {emailStep === "request" ? (
                <>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-navy-700 dark:text-navy-300">
                      New Email Address
                    </label>
                    <input
                      type="email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      className="w-full rounded-xl border border-navy-200 bg-white px-4 py-2.5 text-sm text-navy-900 outline-none transition-colors focus:border-navy-500 focus:ring-1 focus:ring-navy-500 dark:border-navy-600 dark:bg-navy-900 dark:text-white dark:focus:border-navy-400"
                      placeholder="Enter new email"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleRequestEmailChange}
                    disabled={emailLoading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-navy-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-navy-700 disabled:opacity-50 dark:bg-navy-500 dark:hover:bg-navy-400"
                  >
                    {emailLoading ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Mail size={16} />
                    )}
                    {emailLoading ? "Sending..." : "Send Verification Code"}
                  </button>
                </>
              ) : (
                <>
                  <p className="text-sm text-navy-600 dark:text-navy-400">
                    A verification code has been sent to{" "}
                    <span className="font-medium text-navy-900 dark:text-white">{newEmail}</span>
                  </p>

                  <div>
                    <label className="mb-1 block text-sm font-medium text-navy-700 dark:text-navy-300">
                      Verification Code
                    </label>
                    <input
                      type="text"
                      value={emailCode}
                      className="w-full rounded-xl border border-navy-200 bg-white px-4 py-2.5 text-sm text-navy-900 outline-none transition-colors focus:border-navy-500 focus:ring-1 focus:ring-navy-500 dark:border-navy-600 dark:bg-navy-900 dark:text-white dark:focus:border-navy-400"
                      placeholder="Enter 6-digit code"
                      maxLength={6}
                      inputMode="numeric"
                      onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, ""))}
                    />
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEmailStep("request");
                        setEmailCode("");
                        setEmailAlert(null);
                      }}
                      className="flex flex-1 items-center justify-center rounded-xl border border-navy-200 px-4 py-2.5 text-sm font-medium text-navy-700 transition-colors hover:bg-navy-50 dark:border-navy-600 dark:text-navy-300 dark:hover:bg-navy-700"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={handleVerifyEmailChange}
                      disabled={emailLoading}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-navy-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-navy-700 disabled:opacity-50 dark:bg-navy-500 dark:hover:bg-navy-400"
                    >
                      {emailLoading ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <CheckCircle size={16} />
                      )}
                      {emailLoading ? "Verifying..." : "Verify & Change"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Logout Confirmation Modal */}
      {showLogoutModal && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-navy-950/40 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-navy-200 border-t-2 border-t-red-500 bg-white p-6 shadow-xl dark:border-navy-700 dark:border-t-red-500 dark:bg-navy-800">
            <h2 className="text-lg font-bold text-navy-950 dark:text-white">Log Out</h2>
            <p className="mt-2 text-sm text-navy-600 dark:text-navy-300">
              Are you sure you want to log out?
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowLogoutModal(false)}
                className="rounded-lg border border-navy-200 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-navy-50 dark:border-navy-600 dark:bg-navy-700 dark:text-navy-100 dark:hover:bg-navy-600 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 transition-colors"
              >
                Log Out
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
      </div>
    </div>
  );
}
