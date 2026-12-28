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