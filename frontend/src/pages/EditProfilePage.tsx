import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, Trash2, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/AuthContext";
import { api, getImageUrl } from "../lib/api";

export default function EditProfilePage() {
  const { user, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showDiscardModal, setShowDiscardModal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const blobUrlRef = useRef<string | null>(null);

  const settingsPath = user?.role === "ADMIN" ? "/admin/settings" : "/employee/settings";

  const revokeBlob = () => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  };

  useEffect(() => () => revokeBlob(), []);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    revokeBlob();
    setFullName(user.fullName || "");
    setFile(null);
    setPreviewUrl(null);
    setRemovePhoto(false);
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [user]);

  const handlePickFile = () => fileInputRef.current?.click();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    revokeBlob();
    if (f) {
      const url = URL.createObjectURL(f);
      blobUrlRef.current = url;
      setPreviewUrl(url);
      setFile(f);
      setRemovePhoto(false);
    } else {
      setPreviewUrl(null);
      setFile(null);
    }
  };

  const handleRemovePhotoClick = () => {
    revokeBlob();
    setFile(null);
    setPreviewUrl(null);
    setRemovePhoto(true);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError("");
    const trimmed = fullName.trim();
    if (!trimmed) {
      setError("Name is required");
      return;
    }
    const namePattern = /^[A-Za-z\s]+$/;
    if (!namePattern.test(trimmed)) {
      setError("Name may only contain letters and spaces");
      return;
    }

    setSaving(true);
    try {
      if (trimmed !== user.fullName) {
        await api.patch("/auth/me/profile", { fullName: trimmed });
      }

      if (file) {
        const fd = new FormData();
        fd.append("photo", file);
        await api.post("/auth/me/profile-photo", fd);
      } else if (removePhoto && user.profileImageUrl) {
        await api.delete("/auth/me/profile-photo");
      }

      await refreshProfile();
      navigate(settingsPath);
    } catch (err: unknown) {
      const message =
        axios.isAxiosError(err) && err.response?.data?.message
          ? String(err.response.data.message)
          : "Could not update profile";
      setError(message);
    } finally {
      setSaving(false);
    }
  };

  if (!user) return null;

  const displaySrc =
    previewUrl ||
    (!removePhoto && user.profileImageUrl ? getImageUrl(user.profileImageUrl) : null);
  const initial = (user.fullName || user.email || "?").charAt(0).toUpperCase();
  const hasUnsavedChanges =
    fullName.trim() !== (user.fullName || "").trim() || Boolean(file) || removePhoto;

  const handleCancel = () => {
    if (hasUnsavedChanges) {
      setShowDiscardModal(true);
      return;
    }
    navigate(settingsPath);
  };

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-3xl items-center justify-center overflow-hidden px-4 sm:px-0">
      <div className="w-full overflow-hidden rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-900 sm:p-6">
        <h1 className="mb-5 text-xl font-bold text-navy-950 dark:text-white">Edit profile</h1>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="flex flex-col items-center gap-3">
            <div className="relative">
              {displaySrc ? (
                <img
                  src={displaySrc}
                  alt=""
                  className="h-28 w-28 rounded-full object-cover ring-4 ring-navy-200 dark:ring-navy-600"
                />
              ) : (
                <div className="flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-navy-600 to-navy-800 text-3xl font-bold text-white ring-4 ring-navy-200 dark:ring-navy-600">
                  {initial}
                </div>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={handlePickFile}
                className="inline-flex items-center gap-2 rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm font-medium text-navy-800 hover:bg-navy-50 dark:border-navy-600 dark:bg-navy-800 dark:text-navy-200 dark:hover:bg-navy-700"
              >
                <Camera size={16} />
                {user.profileImageUrl || file ? "Change photo" : "Add photo"}
              </button>
              {(user.profileImageUrl || file) && !removePhoto && (
                <button
                  type="button"
                  onClick={handleRemovePhotoClick}
                  className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:bg-navy-800 dark:text-red-400 dark:hover:bg-red-950/30"
                >
                  <Trash2 size={16} />
                  Remove
                </button>
              )}
            </div>
            <p className="text-center text-xs text-navy-500 dark:text-navy-400">
              JPG, PNG, or WebP · max 5 MB
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-navy-700 dark:text-navy-300">
              Full name
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              autoComplete="name"
              className="w-full rounded-lg border border-navy-200 bg-white px-4 py-2.5 text-navy-900 placeholder-navy-400 focus:border-navy-500 focus:outline-none focus:ring-2 focus:ring-navy-500/20 dark:border-navy-700 dark:bg-navy-800 dark:text-white dark:placeholder-navy-500"
              placeholder="Your full name"
            />
          </div>

          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={handleCancel}
              className="flex-1 rounded-lg border border-navy-200 bg-white px-4 py-2.5 text-sm font-medium text-navy-700 hover:bg-navy-50 dark:border-navy-700 dark:bg-navy-800 dark:text-navy-300 dark:hover:bg-navy-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-navy-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-navy-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-navy-500 dark:hover:bg-navy-400"
            >
              {saving ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Saving...
                </>
              ) : (
                "Save"
              )}
            </button>
          </div>
        </form>
      </div>

      {showDiscardModal && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-navy-950/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-navy-200 bg-white p-5 shadow-soft dark:border-navy-700 dark:bg-navy-800">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-navy-950 dark:text-white">Discard Changes</h2>
              <button
                type="button"
                onClick={() => setShowDiscardModal(false)}
                className="rounded-lg p-1 text-navy-700 hover:bg-navy-100 dark:text-navy-400 dark:hover:bg-navy-700"
                aria-label="Close discard dialog"
              >
                <X size={18} />
              </button>
            </div>
            <p className="text-sm text-navy-800 dark:text-navy-300">
              Are you sure you want to discard your changes?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDiscardModal(false)}
                className="rounded-lg border border-navy-200 bg-white px-4 py-2 text-sm font-semibold text-navy-900 hover:bg-navy-50 dark:border-navy-600 dark:bg-navy-700 dark:text-navy-100 dark:hover:bg-navy-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => navigate(settingsPath)}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Discard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
