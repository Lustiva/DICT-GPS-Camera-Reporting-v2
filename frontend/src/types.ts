export type Role = "ADMIN" | "EMPLOYEE";

export interface UserProfile {
  id: string;
  role: Role;
  employeeNo: string;
  fullName: string;
  email: string;
  cpNumber?: string;
  position?: string;
}

export interface EmployeeProfile {
  id: string;
  role: Role;
  employeeNo: string;
  fullName: string;
  email: string;
  cpNumber?: string;
  position?: string;
  projects?: string;
  branch?: string;
  createdAt?: string;
}

export interface Report {
  id: string;
  employee: EmployeeProfile | string;
  eventType: string;
  description?: string;
  imageUrl: string;
  lat: number;
  lng: number;
  address: string;
  capturedAt: string;
  createdAt?: string;
}

export const PROJECT_BRANCHES = [
  "DICT Cauayan",
  "DICT Santiago",
  "DICT Tuguegarao",
] as const;

export type ProjectBranch = (typeof PROJECT_BRANCHES)[number];

export interface Project {
  id: string;
  name: string;
  branch?: ProjectBranch;
  createdAt?: string;
}

