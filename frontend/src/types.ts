export type Role = "ADMIN" | "EMPLOYEE";

export type AdminScope = "SYSTEM" | "PROJECT";

export type UserStatus = "ACTIVE" | "INACTIVE";

export type Theme = "light" | "dark";

export interface UserProfile {
  id: string;
  role: Role;
  employeeNo: string;
  fullName: string;
  email: string;
  /** Server path e.g. /uploads/profile-....jpg */
  profileImageUrl?: string;
  cpNumber?: string;
  position?: string;
  projects?: string;
  branch?: string;
  status?: UserStatus;
  theme?: Theme;
  /** Present for admins. `PROJECT` = restricted to assigned projects. */
  adminScope?: AdminScope;
  /** Populated for project-scoped admins (id + name). */
  assignedProjects?: { id: string; name: string }[];
}

export interface EmployeeProfile {
  id: string;
  role: Role;
  employeeNo: string;
  fullName: string;
  email: string;
  /** Server path e.g. /uploads/employee-....jpg */
  profileImageUrl?: string;
  cpNumber?: string;
  position?: string;
  projects?: string;
  branch?: string;
  status?: UserStatus;
  createdAt?: string;
  adminScope?: AdminScope;
  adminProjectIds?: string[];
}

export interface Report {
  id: string;
  employee: EmployeeProfile | string;
  projectId?: string;
  projectName?: string;
  imageUrl: string;
  lat: number;
  lng: number;
  address: string;
  capturedAt: string;
  createdAt?: string;
}

export interface Project {
  id: string;
  name: string;
  autoSendReport?: boolean;
  createdAt?: string;
  lastUpdated?: string;
  totalEmployees?: number;
  employees?: { fullName: string; profileImageUrl?: string }[];
}

export interface Designation {
  id: string;
  name: string;
  createdAt?: string;
}

