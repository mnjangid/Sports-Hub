export type UserRoleName = "STUDENT" | "COORDINATOR" | "ADMIN" | "SUPER_ADMIN";

export interface AuthUser {
  id: string;
  universityId: string | null;
  fullName: string;
  email: string;
  status: "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
  roles: string[];
  rollNumber?: string | null;
  department?: string | null;
  academicYear?: string | null;
  phoneNumber?: string | null;
  gender?: string | null;
  age?: number | null;
  profilePhotoUrl?: string | null;
  createdAt?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  password: string;
  universityId: string;
}

export interface RegisteredUser {
  id: string;
  universityId: string | null;
  fullName: string;
  email: string;
  status: "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
  createdAt: string;
}

export interface RegisterResponse {
  success: boolean;
  message: string;
  data: {
    user: RegisteredUser;
  };
}

export interface LoginResponse {
  success: boolean;
  message: string;
  data: {
    token: string;
    user: AuthUser;
  };
}

export interface MeResponse {
  success: boolean;
  data: {
    user: AuthUser;
  };
}

export interface ApiErrorResponse {
  success: false;
  message?: string;
}
