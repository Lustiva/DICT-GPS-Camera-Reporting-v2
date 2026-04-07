import type { Project } from "../types";

/** Normalize Mongo/JSON id values for comparison. */
export function projectIdKey(id: unknown): string {
  if (id == null) return "";
  if (typeof id === "object" && id !== null && "$oid" in id) {
    return String((id as { $oid: string }).$oid);
  }
  return String(id);
}

/**
 * One picker row per project name (case-insensitive). Prefers the document whose id
 * appears in preferredIds so stored adminProjectIds still match the UI after dedupe.
 */
export function dedupeProjectsByName(projects: Project[], preferredIds: string[]): Project[] {
  const pref = new Set(preferredIds.map(projectIdKey));
  const byLower = new Map<string, Project[]>();
  for (const p of projects) {
    const name = (p.name || "").trim();
    if (!name) continue;
    const k = name.toLowerCase();
    const arr = byLower.get(k) ?? [];
    arr.push(p);
    byLower.set(k, arr);
  }
  const out: Project[] = [];
  for (const group of byLower.values()) {
    const chosen =
      group.find((p) => pref.has(projectIdKey(p.id))) ||
      [...group].sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        if (ta !== tb) return ta - tb;
        return projectIdKey(a.id).localeCompare(projectIdKey(b.id));
      })[0];
    out.push(chosen);
  }
  out.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  return out;
}

/** Map stored admin project ids to canonical ids (one per name group). */
export function reconcileAdminProjectIds(
  storedIds: string[] | undefined,
  allProjects: Project[],
): string[] {
  if (!storedIds?.length || !allProjects.length) return [];
  const deduped = dedupeProjectsByName(allProjects, storedIds);
  const canonByLower = new Map(
    deduped.map((p) => [p.name.trim().toLowerCase(), projectIdKey(p.id)]),
  );
  const seen = new Set<string>();
  const result: string[] = [];
  for (const sid of storedIds) {
    const p = allProjects.find((x) => projectIdKey(x.id) === projectIdKey(sid));
    if (!p) continue;
    const canon = canonByLower.get(p.name.trim().toLowerCase());
    if (canon && !seen.has(canon)) {
      seen.add(canon);
      result.push(canon);
    }
  }
  return result;
}

export function isProjectGroupSelected(
  selectedIds: string[],
  rowProject: Project,
  allProjects: Project[],
): boolean {
  const nameKey = rowProject.name.trim().toLowerCase();
  const groupIds = allProjects
    .filter((x) => x.name.trim().toLowerCase() === nameKey)
    .map((x) => projectIdKey(x.id));
  return selectedIds.some((id) => groupIds.includes(projectIdKey(id)));
}

export function toggleAdminProjectSelection(
  prevIds: string[],
  rowProject: Project,
  checked: boolean,
  allProjects: Project[],
): string[] {
  const deduped = dedupeProjectsByName(allProjects, prevIds);
  const row = deduped.find((p) => projectIdKey(p.id) === projectIdKey(rowProject.id));
  if (!row) return prevIds;
  const nameKey = row.name.trim().toLowerCase();
  const idsInSameName = new Set(
    allProjects.filter((p) => p.name.trim().toLowerCase() === nameKey).map((p) => projectIdKey(p.id)),
  );
  const withoutGroup = prevIds.filter((id) => !idsInSameName.has(projectIdKey(id)));
  if (checked) {
    return [...withoutGroup, projectIdKey(row.id)];
  }
  return withoutGroup;
}
