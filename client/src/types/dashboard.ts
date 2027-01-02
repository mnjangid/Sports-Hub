export interface InningsSummary {
  id: string;
  matchId?: string;
  inningsNumber: number;
  battingTeamId: string;
  bowlingTeamId: string;
  totalRuns: number;
  wickets: number;
  totalBalls: number;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "DECLARED" | string;
  currentStrikerId?: string | null;
  currentNonStrikerId?: string | null;
  currentBowlerId?: string | null;
  oversLimit?: number | null;
  maxOversPerBowler?: number | null;
  revisedTarget?: number | null;
  targetRuns?: number | null;
}

export interface MatchSummary {
  id: string;
  status: "SCHEDULED" | "LIVE" | "COMPLETED" | "POSTPONED" | "CANCELLED" | "ABANDONED";
  venue: string | null;
  scheduledAt: string | null;
  winnerTeamId?: string | null;
  resultDescription: string | null;
  tossWinnerTeamId?: string | null;
  tossDecision?: "BAT" | "BOWL" | string | null;
  totalOvers?: number | null;
  playersPerSide?: number;
  maxOversPerBowler?: number | null;
  targetRuns?: number | null;
  teamAId: string;
  teamBId: string;
  tournament?: { id: string; name: string };
  tournamentSport?: { id: string; sport?: { id: string; name: string } };
  teamA?: { id: string; name: string };
  teamB?: { id: string; name: string };
  innings?: InningsSummary[];
}

export interface ScoringEventItem {
  id: string;
  sequenceNumber: number;
  eventType: "DELIVERY" | "PENALTY_RUNS" | "RETIRED_HURT";
  strikerId: string | null;
  nonStrikerId: string | null;
  bowlerId: string | null;
  runsOffBat: number;
  extras: number;
  completedRuns: number;
  extraType: "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE" | "PENALTY" | null;
  isLegalDelivery: boolean;
  dismissedPlayerId: string | null;
  dismissalType:
    | "BOWLED"
    | "CAUGHT"
    | "LBW"
    | "RUN_OUT"
    | "STUMPED"
    | "HIT_WICKET"
    | "HIT_BALL_TWICE"
    | "OBSTRUCTING_FIELD"
    | "TIMED_OUT"
    | "RETIRED_OUT"
    | "OTHER"
    | null;
  fielderId: string | null;
  assistFielderId: string | null;
  createdAt: string;
}

export interface InningsScoringState {
  innings: {
    id: string;
    matchId: string;
    inningsNumber: number;
    battingTeamId: string;
    bowlingTeamId: string;
    status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "DECLARED";
    totalRuns: number;
    wickets: number;
    totalBalls: number;
    currentStrikerId: string | null;
    currentNonStrikerId: string | null;
    currentBowlerId: string | null;
    oversLimit: number | null;
    maxOversPerBowler: number | null;
    revisedTarget: number | null;
    effectiveOversLimit: number | null;
    effectiveMaxOversPerBowler: number | null;
    targetRuns: number | null;
  };
  match: {
    id: string;
    status: MatchSummary["status"];
    winnerTeamId: string | null;
    resultDescription: string | null;
    playersPerSide: number;
    totalOvers: number | null;
    maxOversPerBowler: number | null;
  };
  lastActiveEventId: string | null;
  currentOverEvents: ScoringEventItem[];
  dismissedPlayerIds: string[];
  retiredHurtPlayerIds: string[];
  bowlerOverCounts: Record<string, number>;
  previousOverBowlerIds: string[];
}

export interface PlayingXIPlayer {
  id: string;
  fullName: string;
  rollNumber: string | null;
}

export interface MatchPlayingXI {
  matchId: string;
  playersPerSide: number;
  teamA: {
    teamId: string;
    players: PlayingXIPlayer[];
  };
  teamB: {
    teamId: string;
    players: PlayingXIPlayer[];
  };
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
