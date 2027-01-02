import axios from "axios";
import { api } from "../lib/api";
import type {
  InningsScoringState,
  MatchPlayingXI,
  PlayingXIPlayer,
} from "../types/dashboard";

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

export async function fetchInningsScoringState(
  inningsId: string,
  universityId: string,
): Promise<InningsScoringState> {
  const { data } = await api.get<ApiResponse<InningsScoringState>>(
    `/innings/${inningsId}/scoring-state`,
    { params: { universityId } },
  );
  return data.data;
}

export async function fetchMatchPlayingXI(
  matchId: string,
  universityId: string,
): Promise<MatchPlayingXI> {
  const { data } = await api.get<ApiResponse<MatchPlayingXI>>(
    `/matches/${matchId}/playing-xi`,
    { params: { universityId } },
  );
  return data.data;
}

export async function setMatchPlayingXI(
  matchId: string,
  input: { teamId: string; playerIds: string[] },
): Promise<{ matchId: string; teamId: string; players: PlayingXIPlayer[] }> {
  const { data } = await api.patch<
    ApiResponse<{ matchId: string; teamId: string; players: PlayingXIPlayer[] }>
  >(`/matches/${matchId}/playing-xi`, input);
  return data.data;
}

export async function updateBattingPair(
  inningsId: string,
  input: {
    strikerId: string;
    nonStrikerId: string;
    expectedStrikerId: string | null;
    expectedNonStrikerId: string | null;
  },
) {
  const { data } = await api.patch(`/innings/${inningsId}/batting-pair`, input);
  return data.data;
}

export async function updateBowler(
  inningsId: string,
  input: {
    bowlerId: string;
    expectedBowlerId: string | null;
  },
) {
  const { data } = await api.patch(`/innings/${inningsId}/bowler`, input);
  return data.data;
}

export async function retireHurtBatter(
  inningsId: string,
  input: {
    retiredBatterId: string;
    replacementBatterId: string;
    expectedStrikerId: string | null;
    expectedNonStrikerId: string | null;
  },
) {
  const { data } = await api.patch(`/innings/${inningsId}/retired-hurt`, input);
  return data.data;
}

export async function updateInningsLimits(
  inningsId: string,
  input: {
    oversLimit?: number;
    maxOversPerBowler?: number;
    revisedTarget?: number;
    expectedOversLimit: number | null;
    expectedMaxOversPerBowler: number | null;
    expectedRevisedTarget: number | null;
  },
) {
  const { data } = await api.patch(`/innings/${inningsId}/limits`, input);
  return data.data;
}

export async function undoLastScoreEvent(
  inningsId: string,
  input: {
    expectedLastEventId: string;
    reason?: string;
  },
) {
  const { data } = await api.post(`/innings/${inningsId}/undo`, input);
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