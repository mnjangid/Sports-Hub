export interface InningsSummary {
  id: string;
  inningsNumber: number;
  battingTeamId: string;
  bowlingTeamId: string;
  totalRuns: number;
  wickets: number;
  totalBalls: number;
  status: string;
}

export interface MatchSummary {
  id: string;
  status: "SCHEDULED" | "LIVE" | "COMPLETED" | "POSTPONED" | "CANCELLED" | "ABANDONED";
  venue: string | null;
  scheduledAt: string | null;
  resultDescription: string | null;
  teamAId: string;
  teamBId: string;
  tournament?: { id: string; name: string };
  tournamentSport?: { id: string; sport?: { id: string; name: string } };
  teamA?: { id: string; name: string };
  teamB?: { id: string; name: string };
  innings?: InningsSummary[];
}

export interface TeamSummary {
  id: string;
  name: string;
  tournamentId: string;
}

export interface TournamentSummary {
  id: string;
  name: string;
  status: string;
  format: string;
}
