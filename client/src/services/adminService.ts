import axios from "axios";
import { api } from "../lib/api";

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export interface AdminSport {
  id: string;
  universityId: string;
  name: string;
  description: string | null;
  status: "ACTIVE" | "INACTIVE";
}

export interface AdminTournamentSport {
  id: string;
  sportId: string;
  status: "ACTIVE" | "INACTIVE";
  sport: {
    id: string;
    name: string;
    status: "ACTIVE" | "INACTIVE";
  };
}

export type TournamentFormat =
  | "LEAGUE"
  | "KNOCKOUT"
  | "GROUP_STAGE"
  | "LEAGUE_AND_KNOCKOUT"
  | "CUSTOM";

export interface AdminTournament {
  id: string;
  universityId: string;
  name: string;
  description: string | null;
  format: TournamentFormat;
  startDate: string | null;
  endDate: string | null;
  status: "DRAFT" | "PUBLISHED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  createdAt: string;
  tournamentSports: AdminTournamentSport[];
}

export interface CreateTournamentPayload {
  name: string;
  description?: string;
  sportIds: string[];
  format?: TournamentFormat;
  startDate?: string;
  endDate?: string;
}

export interface UpdateTournamentPayload {
  name?: string;
  description?: string | null;
  format?: TournamentFormat;
  startDate?: string | null;
  endDate?: string | null;
  sportIds?: string[];
}

export interface CoordinatorAssignmentRecord {
  id: string;
  userId: string;
  sportId: string;
  assignedBy: string;
  assignedAt: string;
  status: "ACTIVE" | "INACTIVE";
}

export interface StudentSearchUser {
  id: string;
  fullName: string;
  email: string;
  rollNumber: string | null;
  department: string | null;
  academicYear: string | null;
  profilePhotoUrl: string | null;
  gender: string | null;
  age: number | null;
  phoneNumber: string | null;
}

export interface UniversityCoordinatorAssignment {
  id: string;
  userId: string;
  sportId: string;
  assignedBy: string;
  assignedAt: string;
  status: "ACTIVE" | "INACTIVE";
  coordinator: {
    id: string;
    fullName: string;
    email: string;
    status: "ACTIVE" | "SUSPENDED" | "DEACTIVATED";
    rollNumber: string | null;
    department: string | null;
    academicYear: string | null;
    gender: string | null;
    age: number | null;
    phoneNumber: string | null;
    profilePhotoUrl: string | null;
  };
  sport: {
    id: string;
    name: string;
  };
}

export async function fetchAdminSports(
  universityId: string,
): Promise<AdminSport[]> {
  const { data } = await api.get<ApiResponse<AdminSport[]>>("/sports", {
    params: { universityId, status: "ACTIVE" },
  });
  return data.data ?? [];
}

export async function fetchAdminTournaments(
  universityId: string,
): Promise<AdminTournament[]> {
  const { data } = await api.get<ApiResponse<AdminTournament[]>>(
    "/tournaments",
    { params: { universityId } },
  );
  return data.data ?? [];
}

export async function createAdminTournament(
  payload: CreateTournamentPayload,
): Promise<AdminTournament> {
  const { data } = await api.post<ApiResponse<AdminTournament>>(
    "/tournaments",
    payload,
  );
  return data.data;
}

export async function updateTournament(
  id: string,
  payload: UpdateTournamentPayload,
): Promise<AdminTournament> {
  const { data } = await api.patch<ApiResponse<AdminTournament>>(
    `/tournaments/${id}`,
    payload,
  );
  return data.data;
}

export async function deleteTournament(id: string): Promise<AdminTournament> {
  const { data } = await api.delete<ApiResponse<AdminTournament>>(
    `/tournaments/${id}`,
  );
  return data.data;
}

export async function assignSportCoordinator(payload: {
  userId: string;
  sportId: string;
}): Promise<CoordinatorAssignmentRecord> {
  const { data } = await api.post<ApiResponse<CoordinatorAssignmentRecord>>(
    "/coordinator-assignments",
    payload,
  );
  return data.data;
}

export async function searchUniversityStudents(
  search: string,
  page = 1,
  limit = 10,
): Promise<StudentSearchUser[]> {
  const { data } = await api.get<ApiResponse<StudentSearchUser[]>>("/users", {
    params: {
      ...(search.trim() ? { search: search.trim() } : {}),
      page,
      limit,
    },
  });
  return data.data ?? [];
}

export async function fetchCoordinatorAssignments(): Promise<
  UniversityCoordinatorAssignment[]
> {
  const { data } = await api.get<
    ApiResponse<UniversityCoordinatorAssignment[]>
  >("/coordinator-assignments");
  return data.data ?? [];
}

export async function deactivateCoordinatorAssignment(
  assignmentId: string,
): Promise<CoordinatorAssignmentRecord> {
  const { data } = await api.delete<ApiResponse<CoordinatorAssignmentRecord>>(
    `/coordinator-assignments/${assignmentId}`,
  );
  return data.data;
}

export function getAdminApiError(
  error: unknown,
  fallback = "Something went wrong. Please try again.",
): string {
  if (axios.isAxiosError<{ message?: string }>(error)) {
    const message = error.response?.data?.message;
    if (typeof message === "string" && message.trim()) {
      return message;
    }
    if (!error.response) {
      return "Unable to reach the server. Please check your connection.";
    }
  }
  return fallback;
}
