import axios from "axios";
import { Eye, EyeOff, Lock, Mail, ArrowRight, X, Camera, MapPin, Clock } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";

const LOGIN_BG_IMAGE = "/DICT-09202022-01-1536x864.png";

function roleHome(role: "ADMIN" | "EMPLOYEE") {
  return role === "ADMIN" ? "/admin/dashboard" : "/employee/camera";
}

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [verifyCodeLoading, setVerifyCodeLoading] = useState(false);
  const [forgotStep, setForgotStep] = useState<1 | 2 | 3>(1);
  const [forgotMessage, setForgotMessage] = useState("");
  const [forgotError, setForgotError] = useState("");
  const [forgotCode, setForgotCode] = useState("");
  const [forgotNewPassword, setForgotNewPassword] = useState("");
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState("");

  const fromPath = useMemo(() => {
    const state = location.state as { from?: string } | null;
    return state?.from;
  }, [location.state]);

  useEffect(() => {
    setEmail("");
    setPassword("");
    setPanelOpen(false);
  }, []);

  useEffect(() => {
    document.documentElement.classList.remove("dark");
  }, []);

  useEffect(() => {
    if (user) {
      navigate(roleHome(user.role), { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    document.body.style.overflow = panelOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [panelOpen]);

  useEffect(() => {
    if (!panelOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPanelOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panelOpen]);

  useEffect(() => {
    if (!panelOpen) return;
    const t = window.setTimeout(() => {
      const el = document.getElementById("login-email") as HTMLInputElement | null;
      el?.focus();
    }, 320);
    return () => window.clearTimeout(t);
  }, [panelOpen]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const profile = await login(email.trim(), password);
      navigate(fromPath || roleHome(profile.role), { replace: true });
    } catch (err) {
      if (axios.isAxiosError(err)) {
        const msg = err.response?.data?.message;
        if (msg) {
          setError(msg);
        } else if (err.code === "ERR_NETWORK" || !err.response) {
          setError(
            "Cannot connect to the API. Start the backend: cd server → npm run dev. Set VITE_API_BASE_URL in frontend/.env to match the server (e.g. http://localhost:4000). Ensure MONGODB_URI in server/.env is valid (this app uses MongoDB, not MySQL)."
          );
        } else {
          setError("Login failed. Please check your credentials.");
        }
      } else {
        setError("An unexpected error occurred. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const openPanel = () => {
    setError("");
    setPanelOpen(true);
  };

  const closePanel = () => {
    setPanelOpen(false);
  };

  const openForgotModal = () => {
    setForgotError("");
    setForgotMessage("");
    setForgotEmail(email.trim());
    setForgotStep(1);
    setForgotCode("");
    setForgotNewPassword("");
    setForgotConfirmPassword("");
    setForgotOpen(true);
  };

  const handleForgotRequestCode = async (e: FormEvent) => {
    e.preventDefault();
    setForgotError("");
    setForgotMessage("");
    const addr = forgotEmail.trim();
    if (!addr) {
      setForgotError("Enter your email address.");
      return;
    }
    setForgotLoading(true);
    try {
      const res = await api.post<{ message: string }>("/auth/forgot-password", { email: addr });
      setForgotMessage(res.data.message || "Verification code sent to your email.");
      setForgotStep(2);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setForgotError(err.response?.data?.message || "Could not send reset email.");
      } else {
        setForgotError("Something went wrong.");
      }
    } finally {
      setForgotLoading(false);
    }
  };

  const handleForgotReset = async (e: FormEvent) => {
    e.preventDefault();
    setForgotError("");
    setForgotMessage("");
    if (forgotCode.trim().length !== 6) {
      setForgotError("Enter the 6-digit verification code.");
      return;
    }
    if (forgotNewPassword.length < 8) {
      setForgotError("New password must be at least 8 characters.");
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setForgotError("Passwords do not match.");
      return;
    }
    setResetLoading(true);
    try {
      const res = await api.post<{ message: string }>("/auth/reset-password", {
        email: forgotEmail.trim(),
        code: forgotCode.trim(),
        newPassword: forgotNewPassword,
      });
      setForgotMessage(res.data.message || "Password updated.");
      setTimeout(() => {
        setForgotOpen(false);
      }, 1200);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setForgotError(err.response?.data?.message || "Could not reset password.");
      } else {
        setForgotError("Something went wrong.");
      }
    } finally {
      setResetLoading(false);
    }
  };

  const handleVerifyCode = async (e: FormEvent) => {
    e.preventDefault();
    setForgotError("");
    setForgotMessage("");
    const code = forgotCode.trim();
    if (code.length !== 6) {
      setForgotError("Enter the 6-digit verification code.");
      return;
    }

    setVerifyCodeLoading(true);
    try {
      const res = await api.post<{ message: string }>("/auth/verify-reset-code", {
        email: forgotEmail.trim(),
        code,
      });
      setForgotMessage(res.data.message || "Verification successful.");
      setForgotStep(3);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setForgotError(err.response?.data?.message || "Verification failed.");
      } else {
        setForgotError("Something went wrong.");
      }
    } finally {
      setVerifyCodeLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-950 font-sans">
      {/* Background (extra dark/soft so UI stands out) */}
      <div
        className="absolute inset-0 z-0 scale-110 bg-cover bg-center bg-no-repeat blur-[2.5px] opacity-30"
        style={{ backgroundImage: `url(${LOGIN_BG_IMAGE})` }}
        aria-hidden
      />
      <div
        className="absolute inset-0 z-[1] bg-[#090b12]/82"
        aria-hidden
      />
      <div
        className="absolute inset-0 z-[1] bg-[radial-gradient(ellipse_at_center,rgba(15,23,42,0.06)_0%,rgba(2,6,23,0.78)_100%)]"
        aria-hidden
      />
      <div
        className="absolute inset-y-0 right-0 z-[1] w-[55%] bg-gradient-to-l from-[#06080f]/92 via-[#06080f]/70 to-transparent"
        aria-hidden
      />

      <div className="relative z-10 mx-auto grid min-h-screen w-full max-w-[1200px] grid-cols-1 gap-8 sm:gap-10 app-shell py-8 sm:py-10 lg:grid-cols-2 lg:items-center">
        <div className="flex flex-col justify-center text-center lg:text-left">
          <div className="mb-5 inline-flex items-center justify-center gap-3 lg:justify-start">
            <img src="/dict-logo.png" alt="DICT Logo" className="h-24 w-24 object-contain" />
            <p className="max-w-[320px] text-left text-base font-semibold uppercase leading-tight tracking-wide text-slate-200/95">
              Department of Information and Communications Technology
            </p>
          </div>

          <h1 className="font-display text-3xl font-bold tracking-tight text-white drop-shadow-sm sm:text-4xl lg:text-5xl">
            DICT{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-sky-300 to-cyan-300">
              GPS Camera
            </span>
          </h1>

          <p className="mt-3 text-base leading-relaxed text-slate-200/95 drop-shadow-sm">
            Secure, geotagged, and timestamped reporting system for field operations. Experience a
            modern workflow designed for speed and accuracy.
          </p>

          <div className="mt-8 hidden flex-col gap-5 lg:flex">
            {/* GPS Camera */}
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15 text-cyan-200 shadow-inner ring-1 ring-white/20">
                <Camera className="h-6 w-6" />
              </div>
              <div>
                <span className="block text-sm font-bold text-slate-200">Smart GPS Camera</span>
                <span className="block text-xs text-slate-400 mt-0.5">Capture field photos with embedded geolocation and metadata.</span>
              </div>
            </div>

            {/* Real-time Geotagging */}
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15 text-cyan-200 shadow-inner ring-1 ring-white/20">
                <MapPin className="h-6 w-6" />
              </div>
              <div>
                <span className="block text-sm font-bold text-slate-200">Real-Time Geotagging</span>
                <span className="block text-xs text-slate-400 mt-0.5">High-precision location tracking for personnel and reports.</span>
              </div>
            </div>

            {/* Tamper-proof Timestamps */}
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15 text-cyan-200 shadow-inner ring-1 ring-white/20">
                <Clock className="h-6 w-6" />
              </div>
              <div>
                <span className="block text-sm font-bold text-slate-200">Tamper-Proof Timestamps</span>
                <span className="block text-xs text-slate-400 mt-0.5">Verifiable time data to ensure operational accountability.</span>
              </div>
            </div>
          </div>

          <p className="mt-10 text-center text-xs text-slate-300/90 lg:text-left">
            &copy; {new Date().getFullYear()} Department of Information and Communications Technology.
            All rights reserved.
          </p>
        </div>

        <div className="mx-auto w-full max-w-[460px] lg:ml-auto lg:mr-0">
          <div className="rounded-2xl border border-white/20 bg-white/12 p-5 sm:p-6 lg:p-8 shadow-2xl backdrop-blur-xl">
            {!panelOpen ? (
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-white">Welcome Back</h2>
                  <p className="mt-1 text-sm text-slate-300">Log in to your account to continue.</p>
                </div>
                <button
                  type="button"
                  onClick={openPanel}
                  className="group relative flex w-full items-center justify-center overflow-hidden rounded-xl bg-brand-700 px-4 py-3.5 text-sm font-semibold text-white shadow-md transition-all duration-200 hover:-translate-y-0.5 hover:bg-brand-800 hover:shadow-lg focus:outline-none focus:ring-4 focus:ring-brand-400/30"
                >
                  <span className="relative z-10 flex items-center gap-2">
                    Sign In
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </span>
                  <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-500 group-hover:translate-x-full" />
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">Welcome Back</h2>
                    <p className="mt-1 text-sm text-slate-300">Sign in to your account to continue.</p>
                  </div>
                  <button
                    type="button"
                    onClick={closePanel}
                    className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Close"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="group relative rounded-2xl p-[1px]">
                    <div className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-r from-brand-400/50 via-blue-400/40 to-brand-500/50 opacity-15 transition-opacity duration-300 group-focus-within:opacity-75" />
                    <div className="relative rounded-[15px] border border-slate-200 bg-white">
                      <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
                        <Mail className="h-5 w-5 text-slate-400 transition-colors group-focus-within:text-brand-600" />
                      </div>
                      <input
                        id="login-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        autoComplete="email"
                        className="peer block w-full rounded-[15px] bg-transparent pb-3 pt-6 pl-12 pr-4 text-sm font-medium text-slate-900 placeholder:text-transparent outline-none transition-all focus:ring-0"
                        placeholder=" "
                      />
                      <label
                        htmlFor="login-email"
                        className="pointer-events-none absolute left-12 top-3 text-[11px] font-semibold uppercase tracking-wider text-brand-600 transition-all duration-200 peer-placeholder-shown:top-1/2 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:text-sm peer-placeholder-shown:font-medium peer-placeholder-shown:tracking-normal peer-placeholder-shown:text-slate-500 peer-focus:top-3 peer-focus:translate-y-0 peer-focus:text-[11px] peer-focus:font-semibold peer-focus:uppercase peer-focus:tracking-wider peer-focus:text-brand-600"
                      >
                        Email Address
                      </label>
                    </div>
                  </div>

                  <div className="group relative rounded-2xl p-[1px]">
                    <div className="pointer-events-none absolute inset-0 rounded-2xl bg-gradient-to-r from-brand-400/50 via-blue-400/40 to-brand-500/50 opacity-15 transition-opacity duration-300 group-focus-within:opacity-75" />
                    <div className="relative rounded-[15px] border border-slate-200 bg-white">
                      <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4">
                        <Lock className="h-5 w-5 text-slate-400 transition-colors group-focus-within:text-brand-600" />
                      </div>
                      <input
                        id="login-password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        autoComplete="current-password"
                        className="peer block w-full rounded-[15px] bg-transparent pb-3 pt-6 pl-12 pr-12 text-sm font-medium text-slate-900 placeholder:text-transparent outline-none transition-all focus:ring-0"
                        placeholder=" "
                      />
                      <label
                        htmlFor="login-password"
                        className="pointer-events-none absolute left-12 top-3 text-[11px] font-semibold uppercase tracking-wider text-brand-600 transition-all duration-200 peer-placeholder-shown:top-1/2 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:text-sm peer-placeholder-shown:font-medium peer-placeholder-shown:tracking-normal peer-placeholder-shown:text-slate-500 peer-focus:top-3 peer-focus:translate-y-0 peer-focus:text-[11px] peer-focus:font-semibold peer-focus:uppercase peer-focus:tracking-wider peer-focus:text-brand-600"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 flex items-center pr-4 text-slate-400 transition-colors hover:text-slate-700 focus:outline-none"
                      >
                        {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                      </button>
                    </div>
                  </div>

                  <div className="-mt-1 flex justify-start">
                    <button
                      type="button"
                      onClick={openForgotModal}
                      className="text-sm font-medium text-slate-200 underline decoration-slate-400/70 underline-offset-4 transition-colors hover:text-white"
                    >
                      Forgot password?
                    </button>
                  </div>

                  {error && (
                    <div className="animate-fade-in rounded-xl border border-red-400/40 bg-red-500/10 p-4 backdrop-blur-sm">
                      <div className="flex">
                        <div className="flex-shrink-0">
                          <svg className="h-5 w-5 text-red-300" viewBox="0 0 20 20" fill="currentColor">
                            <path
                              fillRule="evenodd"
                              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                              clipRule="evenodd"
                            />
                          </svg>
                        </div>
                        <div className="ml-3">
                          <p className="text-sm font-medium text-red-100">{error}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="group relative flex w-full items-center justify-center overflow-hidden rounded-xl bg-brand-700 px-4 py-3.5 text-sm font-semibold text-white shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:bg-brand-800 hover:shadow-xl focus:outline-none focus:ring-4 focus:ring-brand-400/30 disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <span className="relative z-10 flex items-center gap-2">
                      {isSubmitting ? (
                        <>
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/45 border-t-white" />
                          Signing in...
                        </>
                      ) : (
                        <>
                          Sign In
                          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                        </>
                      )}
                    </span>
                    <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-500 group-hover:translate-x-full" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>

      {forgotOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Reset password"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-white/15 bg-[#0f172a]/95 p-4 sm:p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => setForgotOpen(false)}
              className="absolute right-3 top-3 rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
            <h3 className="font-display text-lg font-bold text-white">Reset password</h3>
            <p className="mt-2 text-sm text-slate-300">
              Step 1: send code to Gmail. Step 2: verify code. Step 3: set new password.
            </p>
            {forgotStep === 1 && (
              <form onSubmit={handleForgotRequestCode} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="forgot-email" className="mb-1.5 block text-xs font-medium text-slate-300">
                    Email
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    required
                    autoComplete="email"
                    className="w-full rounded-xl border border-slate-600 bg-slate-900/60 px-4 py-3 text-white outline-none ring-brand-500/30 focus:ring-2"
                  />
                </div>
                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="w-full rounded-xl bg-brand-700 px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-brand-800 disabled:opacity-60"
                >
                  {forgotLoading ? "Sending…" : "Send verification code"}
                </button>
              </form>
            )}

            {forgotStep === 2 && (
              <form onSubmit={handleVerifyCode} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="forgot-code" className="mb-1.5 block text-xs font-medium text-slate-300">
                    Verification code
                  </label>
                  <input
                    id="forgot-code"
                    type="text"
                    value={forgotCode}
                    onChange={(e) => setForgotCode(e.target.value.replace(/\D/g, ""))}
                    maxLength={6}
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    className="w-full rounded-xl border border-slate-600 bg-slate-900/60 px-4 py-3 text-white outline-none ring-brand-500/30 focus:ring-2"
                    placeholder="6-digit code"
                  />
                </div>
                <button
                  type="submit"
                  disabled={verifyCodeLoading}
                  className="w-full rounded-xl bg-brand-700 px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-brand-800 disabled:opacity-60"
                >
                  {verifyCodeLoading ? "Verifying…" : "Verify code"}
                </button>
              </form>
            )}

            {forgotStep === 3 && (
              <form onSubmit={handleForgotReset} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="forgot-new-password" className="mb-1.5 block text-xs font-medium text-slate-300">
                    New password
                  </label>
                  <input
                    id="forgot-new-password"
                    type="password"
                    value={forgotNewPassword}
                    onChange={(e) => setForgotNewPassword(e.target.value)}
                    minLength={8}
                    className="w-full rounded-xl border border-slate-600 bg-slate-900/60 px-4 py-3 text-white outline-none ring-brand-500/30 focus:ring-2"
                    placeholder="At least 8 characters"
                  />
                </div>
                <div>
                  <label htmlFor="forgot-confirm-password" className="mb-1.5 block text-xs font-medium text-slate-300">
                    Confirm password
                  </label>
                  <input
                    id="forgot-confirm-password"
                    type="password"
                    value={forgotConfirmPassword}
                    onChange={(e) => setForgotConfirmPassword(e.target.value)}
                    minLength={8}
                    className="w-full rounded-xl border border-slate-600 bg-slate-900/60 px-4 py-3 text-white outline-none ring-brand-500/30 focus:ring-2"
                    placeholder="Re-enter password"
                  />
                </div>
                <button
                  type="submit"
                  disabled={resetLoading}
                  className="w-full rounded-xl bg-brand-700 px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-brand-800 disabled:opacity-60"
                >
                  {resetLoading ? "Resetting…" : "Reset password"}
                </button>
              </form>
            )}

            {forgotError && (
              <p className="mt-3 text-sm text-red-300">{forgotError}</p>
            )}
            {forgotMessage && (
              <p className="mt-3 text-sm text-emerald-300">{forgotMessage}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
