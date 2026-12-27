import { api } from "../lib/api";
import type { MatchSummary, TeamSummary, TournamentSummary } from "../types/dashboard";

interface ApiResponse<T> { success: boolean; data: T }

export async function fetchMatches(universityId: string): Promise<MatchSummary[]> {
  const { data } = await api.get<ApiResponse<MatchSummary[]>>("/matches", {
    params: { universityId },
  });
  const list = data.data ?? [];
  // List endpoint has no teams/innings; detail endpoint does.
  const details = await Promise.all(
    list.slice(0, 12).map(async (m) => {
      try {
        const res = await api.get<ApiResponse<MatchSummary>>(`/matches/${m.id}`, {
          params: { universityId },
        });
        return res.data.data;
      } catch {
        return m;
      }
    }),
  );
  return details;
}

export async function fetchMyTeam(
  universityId: string,
  userId: string,
): Promise<{ team: TeamSummary; memberCount: number } | null> {
  const { data } = await api.get<ApiResponse<Array<{ teamId: string }>>>(
    "/team-memberships",
    { params: { universityId, userId, status: "ACTIVE" } },
  );
  const membership = data.data?.[0];
  if (!membership) return null;
  const teamRes = await api.get<ApiResponse<TeamSummary>>(`/teams/${membership.teamId}`, {
    params: { universityId },
  });
  const membersRes = await api.get<ApiResponse<unknown[]>>("/team-memberships", {
    params: { universityId, teamId: membership.teamId, status: "ACTIVE" },
  });
  return { team: teamRes.data.data, memberCount: membersRes.data.data?.length ?? 0 };
}

export async function fetchTournaments(universityId: string): Promise<TournamentSummary[]> {
  const { data } = await api.get<ApiResponse<TournamentSummary[]>>("/tournaments", {
    params: { universityId },
  });
  return data.data ?? [];
}
