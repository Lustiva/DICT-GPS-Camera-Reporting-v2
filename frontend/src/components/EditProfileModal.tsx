import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, Trash2, X } from "lucide-react";
import axios from "axios";
import { useAuth } from "../context/AuthContext";
import { api, getImageUrl } from "../lib/api";

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function EditProfileModal({ open, onClose }: Props) {
  const { user, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const blobUrlRef = useRef<string | null>(null);

  const revokeBlob = () => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  };

  useEffect(() => {
    if (!open || !user) return;
    revokeBlob();
    setFullName(user.fullName || "");
    setFile(null);
    setPreviewUrl(null);
    setRemovePhoto(false);
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, [open, user]);

  useEffect(() => () => revokeBlob(), []);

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
      onClose();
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

  if (!open || !user) return null;

  const displaySrc =
    previewUrl ||
    (!removePhoto && user.profileImageUrl ? getImageUrl(user.profileImageUrl) : null);

  const initial = (user.fullName || user.email || "?").charAt(0).toUpperCase();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-navy-200 bg-white p-6 shadow-xl dark:border-navy-700 dark:bg-navy-900">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-navy-950 dark:text-white">Edit profile</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-navy-500 hover:bg-navy-100 dark:text-navy-400 dark:hover:bg-navy-800"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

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
            <p className="text-center text-xs text-navy-500 dark:text-navy-400">JPG, PNG, or WebP · max 5 MB</p>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-navy-700 dark:text-navy-300">Full name</label>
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
              onClick={onClose}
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
                  Saving…
                </>
              ) : (
                "Save"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
