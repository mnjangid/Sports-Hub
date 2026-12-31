import axios from "axios";
import { api } from "../lib/api";
import type {
  ApiErrorResponse,
  AuthUser,
  LoginRequest,
  LoginResponse,
  MeResponse,
  RegisteredUser,
  RegisterRequest,
  RegisterResponse,
} from "../types/auth";

export async function register(
  payload: RegisterRequest,
): Promise<RegisteredUser> {
  const response = await api.post<RegisterResponse>("/auth/register", payload);
  return response.data.data.user;
}

export async function login(
  payload: LoginRequest,
): Promise<{ token: string; user: AuthUser }> {
  const response = await api.post<LoginResponse>("/auth/login", payload);
  return response.data.data;
}

export interface UpdateProfilePayload {
  fullName: string;
  gender: string | null;
  age: number | null;
  department: string | null;
  academicYear: string | null;
  rollNumber: string | null;
  phoneNumber: string | null;
}

export async function updateProfile(
  payload: UpdateProfilePayload,
): Promise<AuthUser> {
  const response = await api.patch<MeResponse>("/auth/me", payload);
  return response.data.data.user;
}

export async function getMe(): Promise<AuthUser> {
  const response = await api.get<MeResponse>("/auth/me");
  return response.data.data.user;
}

export function getAuthErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again.",
): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    const serverMessage = error.response?.data?.message;
    if (typeof serverMessage === "string" && serverMessage.trim()) {
      return serverMessage;
    }
    if (!error.response) {
      return "Unable to reach the server. Please check your connection and try again.";
    }
  }
  return fallback;
}
