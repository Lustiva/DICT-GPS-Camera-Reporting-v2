import type { UserProfile } from "../types";

/** Full access to all projects and global admin actions. */
export function isSystemAdmin(user: UserProfile | null | undefined): boolean {
  return Boolean(user?.role === "ADMIN" && user.adminScope !== "PROJECT");
}
