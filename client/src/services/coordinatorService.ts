import axios from "axios";
import { api } from "../lib/api";

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export interface TournamentSportOption {
  id: string;
  status: string;
  sport: { id: string; name: string; status: string };
}

export interface TournamentOption {
  id: string;
  name: string;
  status: string;
  tournamentSports: TournamentSportOption[];
}

export interface TeamOption {
  id: string;
  name: string;
  tournamentSportId: string;
}

export interface CreatedMatch {
  id: string;
  status: string;
  venue?: string | null;
  scheduledAt?: string | null;
  tournament: { id: string; name: string };
  tournamentSport: { id: string; sport: { id: string; name: string } };
}

export async function fetchTournaments(
  universityId: string,
): Promise<TournamentOption[]> {
  const { data } = await api.get<ApiResponse<TournamentOption[]>>(
    "/tournaments",
    { params: { universityId } },
  );
  return data.data ?? [];
}

export async function fetchTeams(
  universityId: string,
  tournamentSportId: string,
): Promise<TeamOption[]> {
  const { data } = await api.get<ApiResponse<TeamOption[]>>("/teams", {
    params: { universityId, tournamentSportId },
  });
  return data.data ?? [];
}

export async function createMatch(input: {
  tournamentId: string;
  tournamentSportId: string;
  teamAId: string;
  teamBId: string;
  venue?: string;
  scheduledAt?: string;
}): Promise<CreatedMatch> {
  const { data } = await api.post<ApiResponse<CreatedMatch>>("/matches", input);
  return data.data;
}

export interface MyAssignment {
  id: string;
  sportId: string;
  status: string;
  sport: { id: string; name: string };
}

export async function fetchMyAssignments(): Promise<MyAssignment[]> {
  const { data } = await api.get<ApiResponse<MyAssignment[]>>(
    "/coordinator-assignments/me",
  );
  return data.data ?? [];
}


export interface SquadPlayer {
  userId: string;
  user: { id: string; fullName: string };
}

export async function fetchSquad(
  universityId: string,
  teamId: string,
): Promise<SquadPlayer[]> {
  const { data } = await api.get<ApiResponse<SquadPlayer[]>>(
    "/team-memberships",
    { params: { universityId, teamId, status: "ACTIVE" } },
  );
  return data.data ?? [];
}

export async function updateMatch(
  matchId: string,
  input: Record<string, unknown>,
) {
  const { data } = await api.patch(`/matches/${matchId}`, input);
  return data.data;
}

export async function createInnings(input: {
  matchId: string;
  inningsNumber: number;
  battingTeamId: string;
  bowlingTeamId: string;
}) {
  const { data } = await api.post("/innings", input);
  return data.data;
}

export async function updateInningsStatus(inningsId: string, status: string) {
  const { data } = await api.patch(`/innings/${inningsId}`, { status });
  return data.data;
}

export async function createScoreEvent(input: Record<string, unknown>) {
  const { data } = await api.post("/score-events", input);
  return data.data;
}

export type TeamRoleType = "MEMBER" | "CAPTAIN" | "VICE_CAPTAIN";

export interface CoordinatorTeam {
  id: string;
  tournamentId: string;
  tournamentSportId: string;
  name: string;
  logoUrl: string | null;
  createdAt: string;
  tournament: { id: string; name: string };
  tournamentSport: {
    id: string;
    sport: { id: string; name: string };
  };
}

export interface CoordinatorTeamMember {
  id: string;
  teamId: string;
  tournamentId: string;
  tournamentSportId: string;
  userId: string;
  teamRole: TeamRoleType;
  status: "ACTIVE" | "LEFT" | "REMOVED";
  joinedAt: string;
  team: { id: string; name: string };
  user: { id: string; fullName: string };
  tournamentSport: {
    id: string;
    sport: { id: string; name: string };
  };
}

export interface CoordinatorStudentSearchItem {
  id: string;
  fullName: string;
  email: string;
  rollNumber: string | null;
  department: string | null;
  academicYear: string | null;
}

export async function fetchAllUniversityTeams(
  universityId: string,
): Promise<CoordinatorTeam[]> {
  const { data } = await api.get<ApiResponse<CoordinatorTeam[]>>("/teams", {
    params: { universityId },
  });
  return data.data ?? [];
}

export async function createTeam(input: {
  tournamentId: string;
  tournamentSportId: string;
  name: string;
}): Promise<CoordinatorTeam> {
  const { data } = await api.post<ApiResponse<CoordinatorTeam>>(
    "/teams",
    input,
  );
  return data.data;
}

export async function deleteTeam(teamId: string): Promise<void> {
  await api.delete(`/teams/${teamId}`);
}

export interface TeamMatchStatusSummary {
  id: string;
  teamAId: string;
  teamBId: string;
  status: string;
}

export async function fetchUniversityMatchStatuses(
  universityId: string,
): Promise<TeamMatchStatusSummary[]> {
  const { data } = await api.get<ApiResponse<TeamMatchStatusSummary[]>>(
    "/matches",
    { params: { universityId } },
  );
  return data.data ?? [];
}

export async function fetchAllActiveMemberships(
  universityId: string,
  teamId?: string,
): Promise<CoordinatorTeamMember[]> {
  const { data } = await api.get<ApiResponse<CoordinatorTeamMember[]>>(
    "/team-memberships",
    {
      params: {
        universityId,
        status: "ACTIVE",
        ...(teamId ? { teamId } : {}),
      },
    },
  );
  return data.data ?? [];
}

export async function addTeamMember(input: {
  teamId: string;
  userId: string;
  teamRole?: TeamRoleType;
}): Promise<CoordinatorTeamMember> {
  const { data } = await api.post<ApiResponse<CoordinatorTeamMember>>(
    "/team-memberships",
    input,
  );
  return data.data;
}

export async function updateTeamMemberRole(
  membershipId: string,
  teamRole: TeamRoleType,
): Promise<CoordinatorTeamMember> {
  const { data } = await api.patch<ApiResponse<CoordinatorTeamMember>>(
    `/team-memberships/${membershipId}`,
    { teamRole },
  );
  return data.data;
}

export async function removeTeamMember(
  membershipId: string,
): Promise<CoordinatorTeamMember> {
  const { data } = await api.delete<ApiResponse<CoordinatorTeamMember>>(
    `/team-memberships/${membershipId}`,
  );
  return data.data;
}

export async function searchStudentsForTeam(
  search: string,
  page = 1,
  limit = 10,
): Promise<CoordinatorStudentSearchItem[]> {
  const { data } = await api.get<ApiResponse<CoordinatorStudentSearchItem[]>>(
    "/users",
    {
      params: {
        ...(search.trim() ? { search: search.trim() } : {}),
        page,
        limit,
      },
    },
  );
  return data.data ?? [];
}

export function getCoordinatorApiError(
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