/** Matches server clamp for `/admin/reports` and `/admin/activity-log`. */
export const MIN_TABLE_PAGE_SIZE = 1;
export const MAX_TABLE_PAGE_SIZE = 100;
export const DEFAULT_TABLE_PAGE_SIZE = 20;

export function clampTablePageSize(n: number): number {
  if (typeof n !== "number" || !Number.isFinite(n) || Number.isNaN(n)) {
    return DEFAULT_TABLE_PAGE_SIZE;
  }
  return Math.min(
    MAX_TABLE_PAGE_SIZE,
    Math.max(MIN_TABLE_PAGE_SIZE, Math.round(n)),
  );
}

export function readStoredTablePageSize(storageKey: string): number {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw == null || raw === "") return DEFAULT_TABLE_PAGE_SIZE;
    return clampTablePageSize(parseInt(raw, 10));
  } catch {
    return DEFAULT_TABLE_PAGE_SIZE;
  }
}

export function writeStoredTablePageSize(storageKey: string, size: number): void {
  try {
    localStorage.setItem(storageKey, String(clampTablePageSize(size)));
  } catch {
    // ignore
  }
}
