import { api } from "./api";

export const ACTIVITY_LOG_KEY = "dict_admin_activity_log";
const MAX_ACTIVITY_ENTRIES = 100;

export interface ActivityLogEntry {
  id: string;
  action: string;
  timestamp: string;
  user?: string;
  employeeNo?: string;
  branch?: string;
  ipAddress?: string;
}

function generateId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
  } catch {
    // ignore
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

export function loadActivityLog(): ActivityLogEntry[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const raw = localStorage.getItem(ACTIVITY_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ActivityLogEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveActivityLog(entries: ActivityLogEntry[]): void {
  try {
    if (typeof localStorage === "undefined") return;
    const trimmed = entries.slice(-MAX_ACTIVITY_ENTRIES);
    localStorage.setItem(ACTIVITY_LOG_KEY, JSON.stringify(trimmed));
  } catch {
    // e.g. quota exceeded or private mode
  }
}

/** Never throws – safe to call after API success so it cannot trigger "Failed" UI. */
export function addActivityLog(action: string, user?: string): void {
  try {
    // Try to read current admin profile so we can attach ID and location
    let employeeNo: string | undefined;
    let branch: string | undefined;
    try {
      const rawProfile = typeof localStorage !== "undefined" ? localStorage.getItem("dict_profile") : null;
      if (rawProfile) {
        const parsed = JSON.parse(rawProfile) as { employeeNo?: string; branch?: string } | null;
        if (parsed && typeof parsed === "object") {
          if (parsed.employeeNo) employeeNo = String(parsed.employeeNo);
          if (parsed.branch) branch = String(parsed.branch);
        }
      }
    } catch {
      // ignore profile parsing errors
    }

    const entry: ActivityLogEntry = {
      id: generateId(),
      action: String(action),
      timestamp: new Date().toISOString(),
      user: user != null && user !== "" ? String(user) : "Admin",
      employeeNo,
      branch,
    };
    const nextLog = [...loadActivityLog(), entry];
    saveActivityLog(nextLog);

    // Also persist to backend so all admins can see a shared log
    try {
      void api.post("/admin/activity-log", { action });
    } catch {
      // ignore network/server errors – local log still works
    }
    try {
      if (typeof window !== "undefined" && window.dispatchEvent) {
        window.dispatchEvent(new CustomEvent("dict-activity-log-updated"));
      }
    } catch {
      // ignore
    }
  } catch {
    // never propagate – activity log must not break create/delete/update
  }
}

export function formatActivityTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso || "—";
    const dateStr = d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const timeStr = d.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    });
    return `${dateStr}, ${timeStr}`;
  } catch {
    return iso || "—";
  }
}
