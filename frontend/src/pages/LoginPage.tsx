import axios from "axios";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import MatrixPixelLogo from "../components/MatrixPixelLogo";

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

  const fromPath = useMemo(() => {
    const state = location.state as { from?: string } | null;
    return state?.from;
  }, [location.state]);

  // Always start with a clean form when visiting the login page
  useEffect(() => {
    setEmail("");
    setPassword("");
  }, []);

  // FORCE LIGHT MODE ON LOGIN PAGE
  // Remove the dark class from document to ensure Login page stays in light mode
  // This prevents the user's saved dark mode preference from bleeding into the login screen
  useEffect(() => {
    document.documentElement.classList.remove("dark");
  }, []);

  useEffect(() => {
    if (user) {
      navigate(roleHome(user.role), { replace: true });
    }
  }, [user, navigate]);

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
          setError("Login failed.");
        }
      } else {
        setError("Login failed.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-navy-950 px-4 py-8">
      <div className="pointer-events-none absolute left-[-100px] top-[-120px] h-72 w-72 rounded-full bg-navy-200/20 blur-3xl" />
      <div className="pointer-events-none absolute bottom-[-120px] right-[-100px] h-80 w-80 rounded-full bg-white/20 blur-3xl" />

      <div className="relative grid w-full max-w-5xl overflow-hidden rounded-2xl border border-white/20 bg-white shadow-soft lg:grid-cols-[1.1fr_1fr]">
        <section className="hidden bg-navy-900 p-10 text-white lg:flex lg:flex-col lg:justify-start">
          <div>
            <div className="flex items-center gap-5">
              <MatrixPixelLogo src="/dict-logo.png" size={112} />
              <div className="text-base font-semibold leading-snug text-white">
                <p>
                  <span className="font-bold"></span>Department of Information
                </p>
                <p>and Communications Technology</p>
              </div>
            </div>

            <p className="mt-4 inline-flex rounded-full border border-white/30 px-3 py-1 text-xs uppercase tracking-wider text-white/90">
              DICT Operations
            </p>
            <h1 className="mt-6 text-2xl font-semibold leading-tight">
              GPS Camera Reporting
            </h1>
            <p className="mt-4 max-w-md text-sm text-navy-100">
              Secure reporting for field employees with geotagged and stamped
              photo evidence.
            </p>
          </div>
        </section>

        <section className="p-6 sm:p-8 lg:p-10">
          <div className="mb-6 flex items-center justify-center lg:hidden">
            <div className="flex flex-col items-center text-center">
              <MatrixPixelLogo src="/dict-logo.png" size={84} />
              <p className="mt-3 text-lg font-semibold text-navy-950">
                DICT GPS Camera
              </p>
              <p className="text-xs text-navy-600">Reporting System</p>
            </div>
          </div>

          <h2 className="text-2xl font-semibold text-navy-950">Sign In</h2>
          <p className="mt-2 text-sm text-navy-700">Use your DICT account credentials to continue.</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-navy-900">
                Email
              </span>
              <div className="flex items-center rounded-xl border border-navy-200 bg-white px-3">
                <Mail size={16} className="text-navy-500" />
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  autoComplete="off"
                  required
                  className="w-full rounded-xl border-0 px-3 py-3 text-sm text-navy-950 outline-none"
                  placeholder="name@dict.local"
                />
              </div>
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-navy-900">
                Password
              </span>
              <div className="flex items-center rounded-xl border border-navy-200 bg-white px-3">
                <Lock size={16} className="text-navy-500" />
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  type={showPassword ? "text" : "password"}
                  required
                  className="w-full rounded-xl border-0 px-3 py-3 text-sm text-navy-950 outline-none"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="text-navy-500 hover:text-navy-800"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            {error && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-xl bg-navy-900 px-4 py-3 text-sm font-semibold text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? "Signing in..." : "Sign In"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
