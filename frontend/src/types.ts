export type Role = "ADMIN" | "EMPLOYEE";

export type UserStatus = "ACTIVE" | "INACTIVE";

export type Theme = "light" | "dark";

export interface UserProfile {
  id: string;
  role: Role;
  employeeNo: string;
  fullName: string;
  email: string;
  cpNumber?: string;
  position?: string;
  projects?: string;
  branch?: string;
  profileImageUrl?: string;
  status?: UserStatus;
  theme?: Theme;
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
  profileImageUrl?: string;
  status?: UserStatus;
  createdAt?: string;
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
  createdAt?: string;
}

export interface Designation {
  id: string;
  name: string;
  createdAt?: string;
}

