import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppSelector } from "../../store/hooks";
import { fetchMatches } from "../../services/dashboardService";
import {
  createInnings,
  createScoreEvent,
  fetchInningsScoringState,
  fetchMatchPlayingXI,
  fetchMyAssignments,
  fetchSquad,
  getCoordinatorApiError,
  retireHurtBatter,
  setMatchPlayingXI,
  undoLastScoreEvent,
  updateBattingPair,
  updateBowler,
  updateInningsLimits,
  updateInningsStatus,
  updateMatch,
} from "../../services/coordinatorService";
import { useMatchSocket } from "../../hooks/useMatchSocket";
import PremiumSelect from "../../components/UI/PremiumSelect";
import type { PlayingXIPlayer, ScoringEventItem } from "../../types/dashboard";

type DeliveryExtraMode = "NORMAL" | "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE";
type ActivePadPanel =
  | "WIDE"
  | "NO_BALL"
  | "BYE"
  | "LEG_BYE"
  | "PENALTY"
  | "WICKET"
  | null;
type ActiveControlPanel =
  | "SWAP_PAIR"
  | "RETIRED_HURT"
  | "REPLACE_BOWLER"
  | "LIMITS"
  | "UNDO"
  | "END_INNINGS"
  | "ABANDON"
  | null;

type DismissalType =
  | "BOWLED"
  | "CAUGHT"
  | "LBW"
  | "RUN_OUT"
  | "STUMPED"
  | "HIT_WICKET"
  | "HIT_BALL_TWICE"
  | "OBSTRUCTING_FIELD";

const DISMISSALS_BY_DELIVERY: Record<DeliveryExtraMode, DismissalType[]> = {
  NORMAL: [
    "BOWLED",
    "CAUGHT",
    "LBW",
    "RUN_OUT",
    "STUMPED",
    "HIT_WICKET",
    "HIT_BALL_TWICE",
    "OBSTRUCTING_FIELD",
  ],
  WIDE: ["RUN_OUT", "STUMPED", "HIT_WICKET", "OBSTRUCTING_FIELD"],
  NO_BALL: ["RUN_OUT", "HIT_BALL_TWICE", "OBSTRUCTING_FIELD"],
  BYE: ["RUN_OUT", "OBSTRUCTING_FIELD"],
  LEG_BYE: ["RUN_OUT", "OBSTRUCTING_FIELD"],
};

function overs(balls: number) {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function defaultMaxOversPerBowler(totalOvers: number, playersPerSide: number) {
  if (totalOvers <= 0 || playersPerSide <= 0) return "";
  return String(
    Math.max(Math.ceil(totalOvers / 5), Math.ceil(totalOvers / playersPerSide)),
  );
}

function formatOverEventChip(ev: ScoringEventItem): {
  label: string;
  tone: "wicket" | "boundary" | "extra" | "normal";
} {
  if (ev.eventType === "PENALTY_RUNS") {
    return { label: `P+${ev.extras}`, tone: "extra" };
  }
  if (ev.eventType === "RETIRED_HURT") {
    return { label: "RH", tone: "extra" };
  }
  if (ev.dismissedPlayerId) {
    const total = ev.runsOffBat + ev.extras;
    return { label: total > 0 ? `W+${total}` : "W", tone: "wicket" };
  }
  if (ev.extraType === "WIDE") {
    const add = ev.extras - 1;
    return { label: add > 0 ? `Wd+${add}` : "Wd", tone: "extra" };
  }
  if (ev.extraType === "NO_BALL") {
    const add = ev.runsOffBat + ev.extras - 1;
    return { label: add > 0 ? `Nb+${add}` : "Nb", tone: "extra" };
  }
  if (ev.extraType === "BYE") {
    return { label: `B${ev.extras}`, tone: "extra" };
  }
  if (ev.extraType === "LEG_BYE") {
    return { label: `Lb${ev.extras}`, tone: "extra" };
  }
  return {
    label: String(ev.runsOffBat),
    tone: ev.runsOffBat === 4 || ev.runsOffBat === 6 ? "boundary" : "normal",
  };
}

function describeScoreEvent(ev: ScoringEventItem | undefined): string {
  if (!ev) return "Last recorded event";
  const chip = formatOverEventChip(ev).label;
  if (ev.eventType === "PENALTY_RUNS") return `${chip} (Penalty runs)`;
  if (ev.eventType === "RETIRED_HURT") return "Retired hurt";
  if (ev.dismissedPlayerId) {
    return `${chip} (${ev.dismissalType?.replaceAll("_", " ") ?? "Wicket"})`;
  }
  if (ev.extraType) {
    return `${chip} (${ev.extraType.replaceAll("_", " ")})`;
  }
  return `${ev.runsOffBat} run${ev.runsOffBat === 1 ? "" : "s"}`;
}

export default function CoordinatorLiveScoringPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const matchId = searchParams.get("matchId") ?? "";
  const user = useAppSelector((state) => state.auth.user);
  const universityId = user?.universityId ?? "";

  const [tossWinnerId, setTossWinnerId] = useState("");
  const [decision, setDecision] = useState<"BAT" | "BOWL">("BAT");
  const [totalOvers, setTotalOvers] = useState("20");
  const [playersPerSide, setPlayersPerSide] = useState("11");
  const [maxOversPerBowler, setMaxOversPerBowler] = useState("");

  const [teamAXiIds, setTeamAXiIds] = useState<string[]>([]);
  const [teamBXiIds, setTeamBXiIds] = useState<string[]>([]);

  const [strikerId, setStrikerId] = useState("");
  const [nonStrikerId, setNonStrikerId] = useState("");
  const [bowlerId, setBowlerId] = useState("");

  // Stage 5C ball pad & wicket sheet state
  const [activePanel, setActivePanel] = useState<ActivePadPanel>(null);
  const [extraRuns, setExtraRuns] = useState(0);
  const [noBallBatRuns, setNoBallBatRuns] = useState(0);
  const [noBallExtraRuns, setNoBallExtraRuns] = useState(0);
  const [penaltyRuns, setPenaltyRuns] = useState(5);

  const [wicketDelivery, setWicketDelivery] =
    useState<DeliveryExtraMode>("NORMAL");
  const [dismissalType, setDismissalType] = useState<DismissalType>("BOWLED");
  const [dismissedPlayerId, setDismissedPlayerId] = useState("");
  const [incomingBatterId, setIncomingBatterId] = useState("");
  const [fielderId, setFielderId] = useState("");
  const [assistFielderId, setAssistFielderId] = useState("");
  const [wicketCompletedRuns, setWicketCompletedRuns] = useState(0);
  const [wicketNoBallBatRuns, setWicketNoBallBatRuns] = useState(0);

  // Stage 5D controls sheet state
  const [controlPanel, setControlPanel] = useState<ActiveControlPanel>(null);
  const [swapStrikerId, setSwapStrikerId] = useState("");
  const [swapNonStrikerId, setSwapNonStrikerId] = useState("");
  const [retiringBatterId, setRetiringBatterId] = useState("");
  const [replacementBatterId, setReplacementBatterId] = useState("");
  const [replaceBowlerId, setReplaceBowlerId] = useState("");
  const [limitOvers, setLimitOvers] = useState("");
  const [limitMaxBowler, setLimitMaxBowler] = useState("");
  const [limitRevisedTarget, setLimitRevisedTarget] = useState("");
  const [undoReason, setUndoReason] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const assignmentsQuery = useQuery({
    queryKey: ["my-assignments"],
    queryFn: fetchMyAssignments,
  });
  const mySport = assignmentsQuery.data?.[0]?.sport;

  const matchesQuery = useQuery({
    queryKey: ["matches", universityId],
    queryFn: () => fetchMatches(universityId),
    enabled: Boolean(universityId),
  });

  const selectable = useMemo(
    () =>
      (matchesQuery.data ?? []).filter(
        (m) =>
          m.tournamentSport?.sport?.id === mySport?.id &&
          (m.status === "SCHEDULED" || m.status === "LIVE"),
      ),
    [matchesQuery.data, mySport?.id],
  );

  const match = matchesQuery.data?.find((m) => m.id === matchId);
  const innings = match?.innings ?? [];
  const current = innings[innings.length - 1];
  const inningsStarted = innings.some((inn) => inn.status !== "NOT_STARTED");

  const playingXIQuery = useQuery({
    queryKey: ["playing-xi", matchId, universityId],
    queryFn: () => fetchMatchPlayingXI(matchId, universityId),
    enabled: Boolean(matchId && universityId && match),
  });

  const teamASquadQuery = useQuery({
    queryKey: ["squad", match?.teamAId],
    queryFn: () => fetchSquad(universityId, match!.teamAId),
    enabled: Boolean(universityId && match?.teamAId && !inningsStarted),
  });

  const teamBSquadQuery = useQuery({
    queryKey: ["squad", match?.teamBId],
    queryFn: () => fetchSquad(universityId, match!.teamBId),
    enabled: Boolean(universityId && match?.teamBId && !inningsStarted),
  });

  const scoringStateQuery = useQuery({
    queryKey: ["scoring-state", current?.id, universityId],
    queryFn: () => fetchInningsScoringState(current!.id, universityId),
    enabled: Boolean(
      universityId && current?.id && current.status !== "NOT_STARTED",
    ),
  });

  const currentBowlingSquadQuery = useQuery({
    queryKey: ["squad", scoringStateQuery.data?.innings.bowlingTeamId],
    queryFn: () =>
      fetchSquad(universityId, scoringStateQuery.data!.innings.bowlingTeamId),
    enabled: Boolean(
      universityId && scoringStateQuery.data?.innings.bowlingTeamId,
    ),
  });

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["matches", universityId] });
    if (matchId) {
      void queryClient.invalidateQueries({
        queryKey: ["playing-xi", matchId, universityId],
      });
    }
    if (current?.id) {
      void queryClient.invalidateQueries({
        queryKey: ["scoring-state", current.id, universityId],
      });
    }
  };

  useMatchSocket(matchId ? [matchId] : [], refreshAll);

  useEffect(() => {
    if (!match) return;
    setTossWinnerId(match.tossWinnerTeamId ?? "");
    setDecision(match.tossDecision === "BOWL" ? "BOWL" : "BAT");
    setTotalOvers(match.totalOvers ? String(match.totalOvers) : "20");
    setPlayersPerSide(String(match.playersPerSide ?? 11));
    setMaxOversPerBowler(
      match.maxOversPerBowler ? String(match.maxOversPerBowler) : "",
    );
  }, [
    match?.id,
    match?.tossWinnerTeamId,
    match?.tossDecision,
    match?.totalOvers,
    match?.playersPerSide,
    match?.maxOversPerBowler,
  ]);

  useEffect(() => {
    const xi = playingXIQuery.data;
    if (!xi) return;
    setTeamAXiIds(xi.teamA.players.map((p) => p.id));
    setTeamBXiIds(xi.teamB.players.map((p) => p.id));
  }, [playingXIQuery.data]);

  useEffect(() => {
    setStrikerId("");
    setNonStrikerId("");
    setBowlerId("");
    setActivePanel(null);
    setControlPanel(null);
    setError(null);
    setNotice(null);
  }, [matchId, current?.id]);

  const handleError = (err: unknown, fallback: string) => {
    setNotice(null);
    setError(getCoordinatorApiError(err, fallback));
    const status = (err as { response?: { status?: number } })?.response
      ?.status;
    if (status === 409) {
      refreshAll();
    }
  };

  const setupMutation = useMutation({
    retry: false,
    mutationFn: async () => {
      if (!match) throw new Error("Select a match first.");
      const oversNum = Number(totalOvers);
      const ppsNum = Number(playersPerSide);
      const maxBowlerNum = maxOversPerBowler.trim()
        ? Number(maxOversPerBowler)
        : undefined;

      await updateMatch(match.id, {
        tossWinnerTeamId: tossWinnerId,
        tossDecision: decision,
        totalOvers: oversNum,
        playersPerSide: ppsNum,
        ...(maxBowlerNum !== undefined ? { maxOversPerBowler: maxBowlerNum } : {}),
      });
    },
    onSuccess: () => {
      setError(null);
      setNotice("Match setup saved.");
      refreshAll();
    },
    onError: (err) => handleError(err, "Unable to save match setup."),
  });

  const saveXiMutation = useMutation({
    retry: false,
    mutationFn: async ({
      teamId,
      playerIds,
    }: {
      teamId: string;
      playerIds: string[];
    }) => {
      if (!match) throw new Error("Select a match first.");
      return setMatchPlayingXI(match.id, { teamId, playerIds });
    },
    onSuccess: () => {
      setError(null);
      setNotice("Playing XI saved.");
      refreshAll();
    },
    onError: (err) => handleError(err, "Unable to save playing XI."),
  });

  const startInningsMutation = useMutation({
    retry: false,
    mutationFn: async (inningsNumber: 1 | 2) => {
      if (!match) throw new Error("Select a match first.");
      if (match.status !== "LIVE") {
        await updateMatch(match.id, { status: "LIVE" });
      }

      const existing = innings.find((i) => i.inningsNumber === inningsNumber);
      let targetInningsId = existing?.id ?? "";

      if (!targetInningsId) {
        let battingTeamId = "";
        let bowlingTeamId = "";
        if (inningsNumber === 1) {
          battingTeamId =
            match.tossDecision === "BAT"
              ? match.tossWinnerTeamId ?? ""
              : match.tossWinnerTeamId === match.teamAId
                ? match.teamBId
                : match.teamAId;
          bowlingTeamId =
            battingTeamId === match.teamAId ? match.teamBId : match.teamAId;
        } else {
          const first = innings[0];
          battingTeamId = first.bowlingTeamId;
          bowlingTeamId = first.battingTeamId;
        }

        const created = await createInnings({
          matchId: match.id,
          inningsNumber,
          battingTeamId,
          bowlingTeamId,
        });
        targetInningsId = created.id;
      }

      if (existing?.status !== "IN_PROGRESS") {
        await updateInningsStatus(targetInningsId, "IN_PROGRESS");
      }
    },
    onSuccess: () => {
      setError(null);
      setNotice("Innings started.");
      refreshAll();
    },
    onError: (err) => handleError(err, "Unable to start innings."),
  });

  const battingPairMutation = useMutation({
    retry: false,
    mutationFn: async (pair?: { striker: string; nonStriker: string }) => {
      const state = scoringStateQuery.data;
      if (!current || !state) throw new Error("Scoring state unavailable.");
      return updateBattingPair(current.id, {
        strikerId: pair ? pair.striker : strikerId,
        nonStrikerId: pair ? pair.nonStriker : nonStrikerId,
        expectedStrikerId: state.innings.currentStrikerId,
        expectedNonStrikerId: state.innings.currentNonStrikerId,
      });
    },
    onSuccess: () => {
      setError(null);
      setNotice("Batting pair updated.");
      setStrikerId("");
      setNonStrikerId("");
      setControlPanel(null);
      refreshAll();
    },
    onError: (err) => handleError(err, "Unable to update batting pair."),
  });

  const bowlerMutation = useMutation({
    retry: false,
    mutationFn: async (nextBowlerId?: string) => {
      const state = scoringStateQuery.data;
      if (!current || !state) throw new Error("Scoring state unavailable.");
      return updateBowler(current.id, {
        bowlerId: nextBowlerId ?? bowlerId,
        expectedBowlerId: state.innings.currentBowlerId,
      });
    },
    onSuccess: () => {
      setError(null);
      setNotice("Bowler updated.");
      setBowlerId("");
      setReplaceBowlerId("");
      setControlPanel(null);
      refreshAll();
    },
    onError: (err) => handleError(err, "Unable to update bowler."),
  });

  const scoreMutation = useMutation({
    retry: false,
    mutationFn: (payload: Record<string, unknown>) => createScoreEvent(payload),
    onSuccess: () => {
      setError(null);
      setNotice(null);
      setActivePanel(null);
      setExtraRuns(0);
      setNoBallBatRuns(0);
      setNoBallExtraRuns(0);
      setIncomingBatterId("");
      setFielderId("");
      setAssistFielderId("");
      setWicketCompletedRuns(0);
      setWicketNoBallBatRuns(0);
      refreshAll();
    },
    onError: (err) => handleError(err, "Unable to record score event."),
  });

  const retireHurtMutation = useMutation({
    retry: false,
    mutationFn: async () => {
      const state = scoringStateQuery.data;
      if (!current || !state) throw new Error("Scoring state unavailable.");
      return retireHurtBatter(current.id, {
        retiredBatterId: retiringBatterId,
        replacementBatterId,
        expectedStrikerId: state.innings.currentStrikerId,
        expectedNonStrikerId: state.innings.currentNonStrikerId,
      });
    },
    onSuccess: () => {
      setError(null);
      setNotice("Batter retired hurt and replaced.");
      setControlPanel(null);
      setRetiringBatterId("");
      setReplacementBatterId("");
      refreshAll();
    },
    onError: (err) => handleError(err, "Unable to record retired hurt."),
  });

  const limitsMutation = useMutation({
    retry: false,
    mutationFn: async () => {
      const state = scoringStateQuery.data;
      if (!current || !state) throw new Error("Scoring state unavailable.");
      return updateInningsLimits(current.id, {
        ...(limitOvers.trim() ? { oversLimit: Number(limitOvers) } : {}),
        ...(limitMaxBowler.trim()
          ? { maxOversPerBowler: Number(limitMaxBowler) }
          : {}),
        ...(state.innings.inningsNumber === 2 && limitRevisedTarget.trim()
          ? { revisedTarget: Number(limitRevisedTarget) }
          : {}),
        expectedOversLimit: state.innings.oversLimit,
        expectedMaxOversPerBowler: state.innings.maxOversPerBowler,
        expectedRevisedTarget: state.innings.revisedTarget,
      });
    },
    onSuccess: () => {
      setError(null);
      setNotice("Innings limits updated.");
      setControlPanel(null);
      refreshAll();
    },
    onError: (err) => handleError(err, "Unable to update innings limits."),
  });

  const undoMutation = useMutation({
    retry: false,
    mutationFn: async () => {
      const state = scoringStateQuery.data;
      if (!current || !state?.lastActiveEventId) {
        throw new Error("No active event to undo.");
      }
      return undoLastScoreEvent(current.id, {
        expectedLastEventId: state.lastActiveEventId,
        ...(undoReason.trim() ? { reason: undoReason.trim() } : {}),
      });
    },
    onSuccess: () => {
      setError(null);
      setNotice("Last event undone.");
      setControlPanel(null);
      setUndoReason("");
      refreshAll();
    },
    onError: (err) => handleError(err, "Unable to undo last event."),
  });

  const endInnings1Mutation = useMutation({
    retry: false,
    mutationFn: async () => {
      if (!current || current.inningsNumber !== 1) {
        throw new Error("Only innings 1 can be ended manually.");
      }
      return updateInningsStatus(current.id, "COMPLETED");
    },
    onSuccess: () => {
      setError(null);
      setNotice("Innings 1 ended.");
      setControlPanel(null);
      refreshAll();
    },
    onError: (err) => handleError(err, "Unable to end innings 1."),
  });

  const abandonMatchMutation = useMutation({
    retry: false,
    mutationFn: async () => {
      if (!match) throw new Error("Select a match first.");
      return updateMatch(match.id, { status: "ABANDONED" });
    },
    onSuccess: () => {
      setError(null);
      setNotice("Match abandoned.");
      setControlPanel(null);
      refreshAll();
    },
    onError: (err) => handleError(err, "Unable to abandon match."),
  });

  const isSaving =
    setupMutation.isPending ||
    saveXiMutation.isPending ||
    startInningsMutation.isPending ||
    battingPairMutation.isPending ||
    bowlerMutation.isPending ||
    scoreMutation.isPending ||
    retireHurtMutation.isPending ||
    limitsMutation.isPending ||
    undoMutation.isPending ||
    endInnings1Mutation.isPending ||
    abandonMatchMutation.isPending;

  const teamName = (id?: string | null) =>
    id === match?.teamAId
      ? match?.teamA?.name ?? "Team A"
      : id === match?.teamBId
        ? match?.teamB?.name ?? "Team B"
        : "";

  const serverPlayersPerSide = match?.playersPerSide ?? 11;
  const setupComplete = Boolean(
    match?.tossWinnerTeamId &&
      match?.tossDecision &&
      match?.totalOvers &&
      match.totalOvers > 0,
  );
  const xiData = playingXIQuery.data;
  const xiTeamACount = xiData?.teamA.players.length ?? 0;
  const xiTeamBCount = xiData?.teamB.players.length ?? 0;
  const bothXIsReady =
    Boolean(xiData) &&
    xiTeamACount === serverPlayersPerSide &&
    xiTeamBCount === serverPlayersPerSide;

  const canStartInnings1 =
    Boolean(match) &&
    match?.status !== "COMPLETED" &&
    match?.status !== "ABANDONED" &&
    setupComplete &&
    bothXIsReady &&
    (innings.length === 0 ||
      (innings.length === 1 && innings[0].status === "NOT_STARTED"));

  const innings1Completed =
    Boolean(match) &&
    match?.status === "LIVE" &&
    innings.length === 1 &&
    (innings[0].status === "COMPLETED" || innings[0].status === "DECLARED");

  const canStartInnings2 =
    Boolean(match) &&
    match?.status === "LIVE" &&
    (innings1Completed ||
      (innings.length === 2 && innings[1].status === "NOT_STARTED"));

  const scoringState = scoringStateQuery.data;
  const needsBattingPair =
    current?.status === "IN_PROGRESS" &&
    Boolean(scoringState) &&
    (!scoringState?.innings.currentStrikerId ||
      !scoringState?.innings.currentNonStrikerId);
  const needsBowler =
    current?.status === "IN_PROGRESS" &&
    Boolean(scoringState) &&
    !scoringState?.innings.currentBowlerId;

  const battingXIPlayers: PlayingXIPlayer[] = useMemo(() => {
    if (!xiData || !scoringState) return [];
    return scoringState.innings.battingTeamId === xiData.teamA.teamId
      ? xiData.teamA.players
      : xiData.teamB.players;
  }, [xiData, scoringState]);

  const bowlingXIPlayers: PlayingXIPlayer[] = useMemo(() => {
    if (!xiData || !scoringState) return [];
    return scoringState.innings.bowlingTeamId === xiData.teamA.teamId
      ? xiData.teamA.players
      : xiData.teamB.players;
  }, [xiData, scoringState]);

  const bowlingSquadPlayers: PlayingXIPlayer[] = useMemo(() => {
    const squad = currentBowlingSquadQuery.data ?? [];
    if (squad.length > 0) {
      return squad.map((m) => ({
        id: m.user.id,
        fullName: m.user.fullName,
        rollNumber: null,
      }));
    }
    return bowlingXIPlayers;
  }, [currentBowlingSquadQuery.data, bowlingXIPlayers]);

  const playerName = (id: string | null | undefined) => {
    if (!id) return "—";
    const all = [
      ...(xiData?.teamA.players ?? []),
      ...(xiData?.teamB.players ?? []),
      ...bowlingSquadPlayers,
    ];
    return all.find((p) => p.id === id)?.fullName ?? id;
  };

  const toggleXiPlayer = (
    list: string[],
    setList: (next: string[]) => void,
    playerId: string,
  ) => {
    if (list.includes(playerId)) {
      setList(list.filter((id) => id !== playerId));
      return;
    }
    if (list.length >= serverPlayersPerSide) return;
    setList([...list, playerId]);
  };

  const computedOversHint = defaultMaxOversPerBowler(
    Number(totalOvers) || 0,
    Number(playersPerSide) || 11,
  );

  // Scoring helpers
  const submitNormalRuns = (runs: number) => {
    if (!scoringState) return;
    scoreMutation.mutate({
      inningsId: scoringState.innings.id,
      eventType: "DELIVERY",
      bowlerId: scoringState.innings.currentBowlerId,
      extraType: null,
      runsOffBat: runs,
      extras: 0,
      completedRuns: runs === 4 || runs === 6 ? 0 : runs,
    });
  };

  const openPanel = (panel: ActivePadPanel) => {
    setControlPanel(null);
    if (activePanel === panel) {
      setActivePanel(null);
      return;
    }
    setActivePanel(panel);
    if (panel === "WIDE" || panel === "NO_BALL") {
      setExtraRuns(0);
      setNoBallBatRuns(0);
      setNoBallExtraRuns(0);
    } else if (panel === "BYE" || panel === "LEG_BYE") {
      setExtraRuns(1);
    } else if (panel === "PENALTY") {
      setPenaltyRuns(5);
    } else if (panel === "WICKET" && scoringState) {
      setWicketDelivery("NORMAL");
      setDismissalType("BOWLED");
      setDismissedPlayerId(scoringState.innings.currentStrikerId ?? "");
      setIncomingBatterId("");
      setFielderId("");
      setAssistFielderId("");
      setWicketCompletedRuns(0);
      setWicketNoBallBatRuns(0);
    }
  };

  const openControlPanel = (panel: ActiveControlPanel) => {
    setActivePanel(null);
    if (controlPanel === panel) {
      setControlPanel(null);
      return;
    }
    setControlPanel(panel);
    if (panel === "SWAP_PAIR" && scoringState) {
      setSwapStrikerId(scoringState.innings.currentStrikerId ?? "");
      setSwapNonStrikerId(scoringState.innings.currentNonStrikerId ?? "");
    } else if (panel === "RETIRED_HURT" && scoringState) {
      setRetiringBatterId(scoringState.innings.currentStrikerId ?? "");
      setReplacementBatterId("");
    } else if (panel === "REPLACE_BOWLER") {
      setReplaceBowlerId("");
    } else if (panel === "LIMITS" && scoringState) {
      setLimitOvers(
        String(
          scoringState.innings.oversLimit ??
            scoringState.innings.effectiveOversLimit ??
            "",
        ),
      );
      setLimitMaxBowler(
        String(
          scoringState.innings.maxOversPerBowler ??
            scoringState.innings.effectiveMaxOversPerBowler ??
            "",
        ),
      );
      setLimitRevisedTarget(
        scoringState.innings.revisedTarget !== null
          ? String(scoringState.innings.revisedTarget)
          : scoringState.innings.targetRuns !== null
            ? String(scoringState.innings.targetRuns)
            : "",
      );
    } else if (panel === "UNDO") {
      setUndoReason("");
    }
  };

  const onWicketDeliveryChange = (mode: DeliveryExtraMode) => {
    setWicketDelivery(mode);
    const allowed = DISMISSALS_BY_DELIVERY[mode];
    const nextDismissal = allowed.includes(dismissalType)
      ? dismissalType
      : allowed[0];
    setDismissalType(nextDismissal);
    if (
      nextDismissal !== "RUN_OUT" &&
      nextDismissal !== "OBSTRUCTING_FIELD" &&
      scoringState?.innings.currentStrikerId
    ) {
      setDismissedPlayerId(scoringState.innings.currentStrikerId);
      setWicketCompletedRuns(0);
      setWicketNoBallBatRuns(0);
    } else if (
      (mode === "BYE" || mode === "LEG_BYE") &&
      wicketCompletedRuns < 1
    ) {
      setWicketCompletedRuns(1);
    }
  };

  const onDismissalTypeChange = (next: DismissalType) => {
    setDismissalType(next);
    setFielderId("");
    setAssistFielderId("");
    if (
      next !== "RUN_OUT" &&
      next !== "OBSTRUCTING_FIELD" &&
      scoringState?.innings.currentStrikerId
    ) {
      setDismissedPlayerId(scoringState.innings.currentStrikerId);
      setWicketCompletedRuns(0);
      setWicketNoBallBatRuns(0);
    }
  };

  const isRunOutOrObstruct =
    dismissalType === "RUN_OUT" || dismissalType === "OBSTRUCTING_FIELD";
  const isFinalWicket = Boolean(
    scoringState &&
      scoringState.innings.wickets + 1 >= scoringState.match.playersPerSide - 1,
  );
  const isWicketLegalBall =
    wicketDelivery === "NORMAL" ||
    wicketDelivery === "BYE" ||
    wicketDelivery === "LEG_BYE";
  const isFinalLegalBall = Boolean(
    scoringState &&
      isWicketLegalBall &&
      scoringState.innings.effectiveOversLimit !== null &&
      scoringState.innings.totalBalls + 1 >=
        scoringState.innings.effectiveOversLimit * 6,
  );
  const needsIncomingBatter = !isFinalWicket && !isFinalLegalBall;

  const fielderRequired =
    dismissalType === "CAUGHT" || dismissalType === "STUMPED";
  const showFielderPicker =
    dismissalType === "CAUGHT" ||
    dismissalType === "STUMPED" ||
    dismissalType === "RUN_OUT";

  const fielderOptions = useMemo(() => {
    if (!scoringState) return [];
    if (dismissalType === "STUMPED") {
      return bowlingXIPlayers
        .filter((p) => p.id !== scoringState.innings.currentBowlerId)
        .map((p) => ({ value: p.id, label: p.fullName }));
    }
    return bowlingSquadPlayers.map((p) => ({
      value: p.id,
      label:
        p.id === scoringState.innings.currentBowlerId
          ? `${p.fullName} (Bowler)`
          : p.fullName,
    }));
  }, [dismissalType, bowlingXIPlayers, bowlingSquadPlayers, scoringState]);

  // Retired-hurt batters MUST be selectable again; dismissed batters must not.
  const incomingBatterOptions = useMemo(() => {
    if (!scoringState) return [];
    return battingXIPlayers
      .filter(
        (p) =>
          p.id !== scoringState.innings.currentStrikerId &&
          p.id !== scoringState.innings.currentNonStrikerId &&
          !scoringState.dismissedPlayerIds.includes(p.id),
      )
      .map((p) => ({
        value: p.id,
        label: scoringState.retiredHurtPlayerIds.includes(p.id)
          ? `${p.fullName} (Retired hurt)`
          : p.fullName,
      }));
  }, [battingXIPlayers, scoringState]);

  const eligibleBattingPairPlayers = useMemo(() => {
    if (!scoringState) return [];
    return battingXIPlayers.filter(
      (p) => !scoringState.dismissedPlayerIds.includes(p.id),
    );
  }, [battingXIPlayers, scoringState]);

  const lastActiveEvent = useMemo(() => {
    if (!scoringState?.lastActiveEventId) return undefined;
    return (
      scoringState.currentOverEvents.find(
        (e) => e.id === scoringState.lastActiveEventId,
      ) ??
      scoringState.currentOverEvents[scoringState.currentOverEvents.length - 1]
    );
  }, [scoringState]);

  const canConfirmWicket =
    Boolean(scoringState) &&
    Boolean(dismissedPlayerId) &&
    (!needsIncomingBatter || Boolean(incomingBatterId)) &&
    (!fielderRequired || Boolean(fielderId)) &&
    !(
      (wicketDelivery === "BYE" || wicketDelivery === "LEG_BYE") &&
      wicketCompletedRuns < 1
    );

  const submitWicket = () => {
    if (!scoringState || !canConfirmWicket) return;
    const extraType = wicketDelivery === "NORMAL" ? null : wicketDelivery;
    const penalty =
      wicketDelivery === "WIDE" || wicketDelivery === "NO_BALL" ? 1 : 0;

    let runsOffBat = 0;
    let extras = penalty;
    let completedRuns = 0;

    if (isRunOutOrObstruct) {
      completedRuns = wicketCompletedRuns;
      if (wicketDelivery === "NORMAL") {
        runsOffBat = completedRuns;
        extras = 0;
      } else if (wicketDelivery === "WIDE") {
        runsOffBat = 0;
        extras = 1 + completedRuns;
      } else if (wicketDelivery === "NO_BALL") {
        runsOffBat = Math.min(wicketNoBallBatRuns, completedRuns);
        extras = 1 + Math.max(0, completedRuns - runsOffBat);
      } else {
        runsOffBat = 0;
        extras = completedRuns;
      }
    }

    scoreMutation.mutate({
      inningsId: scoringState.innings.id,
      eventType: "DELIVERY",
      bowlerId: scoringState.innings.currentBowlerId,
      extraType,
      runsOffBat,
      extras,
      completedRuns,
      dismissedPlayerId,
      dismissalType,
      incomingBatterId: needsIncomingBatter ? incomingBatterId : null,
      ...(fielderId ? { fielderId } : {}),
      ...(dismissalType === "RUN_OUT" && assistFielderId
        ? { assistFielderId }
        : {}),
    });
  };

  const renderUndoConfirmation = () => (
    <div className="rounded-2xl border border-live/25 bg-[#FFF5F4] p-4 text-left">
      <p className="font-display text-base font-extrabold text-ink">
        Confirm undo last event
      </p>
      <p className="mt-1 text-sm font-semibold text-secondary">
        Last event: <span className="text-ink">{describeScoreEvent(lastActiveEvent)}</span>
      </p>
      <div className="mt-3">
        <label htmlFor="undo-reason" className="label">
          Reason (optional)
        </label>
        <input
          id="undo-reason"
          type="text"
          disabled={isSaving}
          placeholder="Scoring correction"
          value={undoReason}
          onChange={(e) => setUndoReason(e.target.value)}
          className="input w-full"
        />
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={isSaving || !scoringState?.lastActiveEventId}
          onClick={() => undoMutation.mutate()}
          className="min-h-[44px] rounded-full bg-live px-6 py-2 text-sm font-extrabold text-white disabled:opacity-50"
        >
          {undoMutation.isPending ? "Undoing…" : "Confirm undo"}
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={() => setControlPanel(null)}
          className="min-h-[44px] rounded-full border border-line bg-white px-5 py-2 text-sm font-extrabold text-ink"
        >
          Cancel
        </button>
      </div>
    </div>
  );

  const renderAbandonConfirmation = () => (
    <div className="rounded-2xl border border-live/25 bg-[#FFF5F4] p-4 text-left">
      <p className="font-display text-base font-extrabold text-ink">
        Abandon match?
      </p>
      <p className="mt-1 text-sm text-secondary">
        This will mark the match as ABANDONED and cannot be undone.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={isSaving}
          onClick={() => abandonMatchMutation.mutate()}
          className="min-h-[44px] rounded-full bg-live px-6 py-2 text-sm font-extrabold text-white disabled:opacity-50"
        >
          {abandonMatchMutation.isPending ? "Abandoning…" : "Confirm abandon"}
        </button>
        <button
          type="button"
          disabled={isSaving}
          onClick={() => setControlPanel(null)}
          className="min-h-[44px] rounded-full border border-line bg-white px-5 py-2 text-sm font-extrabold text-ink"
        >
          Cancel
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[30px] font-extrabold tracking-tight text-ink max-md:text-[25px]">
          Live Scoring
        </h1>
        <p className="mt-1 text-sm text-secondary">
          {mySport
            ? `Score your ${mySport.name} matches ball by ball.`
            : "Loading your assigned sport…"}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="max-w-[760px] rounded-xl border border-live/20 bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-live"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="max-w-[760px] rounded-xl border border-primary/20 bg-soft px-4 py-3 text-sm font-semibold text-primary"
        >
          {notice}
        </div>
      )}

      <div className="max-w-[760px]">
        <label htmlFor="match" className="label">
          Match
        </label>
        <PremiumSelect
          id="match"
          value={matchId}
          placeholder="Select a created match"
          options={selectable.map((m) => ({
            value: m.id,
            label: `${m.teamA?.name ?? "Team A"} vs ${m.teamB?.name ?? "Team B"}`,
            hint: `${m.tournament?.name ?? ""} · ${m.status}`,
          }))}
          onChange={(value) => setSearchParams({ matchId: value })}
        />
      </div>

      {match &&
        !inningsStarted &&
        match.status !== "COMPLETED" &&
        match.status !== "ABANDONED" && (
          <section className="max-w-[760px] space-y-6">
            <div className="rounded-2xl border border-line bg-white p-6 max-md:p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl font-extrabold text-ink">
                  1. Match setup &amp; toss
                </h2>
                {setupComplete && (
                  <span className="rounded-full bg-soft px-3 py-1 text-xs font-extrabold text-primary">
                    Saved
                  </span>
                )}
              </div>

              <p className="label mt-5">Who won the toss?</p>
              <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
                {[match.teamA, match.teamB].map((team) => (
                  <button
                    key={team?.id}
                    type="button"
                    disabled={isSaving}
                    onClick={() => setTossWinnerId(team?.id ?? "")}
                    className={`min-h-[48px] rounded-xl border px-4 py-3 font-extrabold transition disabled:opacity-50 ${
                      tossWinnerId === team?.id
                        ? "border-primary bg-soft text-primary"
                        : "border-line text-ink hover:border-primary/50"
                    }`}
                  >
                    {team?.name}
                  </button>
                ))}
              </div>

              <p className="label mt-5">Toss winner chose to</p>
              <div className="grid grid-cols-2 gap-3">
                {(["BAT", "BOWL"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    disabled={isSaving}
                    onClick={() => setDecision(item)}
                    className={`min-h-[48px] rounded-xl border px-4 py-3 font-extrabold transition disabled:opacity-50 ${
                      decision === item
                        ? "border-primary bg-soft text-primary"
                        : "border-line text-ink hover:border-primary/50"
                    }`}
                  >
                    {item === "BAT" ? "Bat first" : "Bowl first"}
                  </button>
                ))}
              </div>

              <div className="mt-5 grid grid-cols-3 gap-4 max-md:grid-cols-1">
                <div>
                  <label htmlFor="overs" className="label">
                    Total overs
                  </label>
                  <input
                    id="overs"
                    type="number"
                    min={1}
                    max={50}
                    disabled={isSaving}
                    value={totalOvers}
                    onChange={(e) => setTotalOvers(e.target.value)}
                    className="input w-full"
                  />
                </div>
                <div>
                  <label htmlFor="players-per-side" className="label">
                    Players per side (2–11)
                  </label>
                  <input
                    id="players-per-side"
                    type="number"
                    min={2}
                    max={11}
                    disabled={isSaving}
                    value={playersPerSide}
                    onChange={(e) => setPlayersPerSide(e.target.value)}
                    className="input w-full"
                  />
                </div>
                <div>
                  <label htmlFor="max-bowler-overs" className="label">
                    Max overs / bowler
                  </label>
                  <input
                    id="max-bowler-overs"
                    type="number"
                    min={1}
                    max={50}
                    disabled={isSaving}
                    placeholder={
                      computedOversHint ? `Auto (${computedOversHint})` : "Auto"
                    }
                    value={maxOversPerBowler}
                    onChange={(e) => setMaxOversPerBowler(e.target.value)}
                    className="input w-full"
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={
                  isSaving ||
                  !tossWinnerId ||
                  !(Number(totalOvers) >= 1) ||
                  Number(playersPerSide) < 2 ||
                  Number(playersPerSide) > 11
                }
                onClick={() => setupMutation.mutate()}
                className="mt-5 min-h-[44px] rounded-full bg-primary px-6 py-2.5 text-sm font-extrabold text-white transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {setupMutation.isPending ? "Saving…" : "Save match setup"}
              </button>
            </div>

            <div className="rounded-2xl border border-line bg-white p-6 max-md:p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-xl font-extrabold text-ink">
                  2. Playing XIs ({serverPlayersPerSide} players each)
                </h2>
                {bothXIsReady && (
                  <span className="rounded-full bg-soft px-3 py-1 text-xs font-extrabold text-primary">
                    Ready
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs font-semibold text-secondary">
                Save match setup first if you changed players per side.
              </p>

              <div className="mt-5 grid grid-cols-2 gap-5 max-md:grid-cols-1">
                {[
                  {
                    teamId: match.teamAId,
                    name: match.teamA?.name ?? "Team A",
                    squad: teamASquadQuery.data ?? [],
                    selectedIds: teamAXiIds,
                    setSelectedIds: setTeamAXiIds,
                    savedCount: xiTeamACount,
                  },
                  {
                    teamId: match.teamBId,
                    name: match.teamB?.name ?? "Team B",
                    squad: teamBSquadQuery.data ?? [],
                    selectedIds: teamBXiIds,
                    setSelectedIds: setTeamBXiIds,
                    savedCount: xiTeamBCount,
                  },
                ].map((team) => (
                  <div
                    key={team.teamId}
                    className="rounded-xl border border-line p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-extrabold text-ink">
                        {team.name}
                      </h3>
                      <span className="text-xs font-bold text-secondary">
                        {team.selectedIds.length}/{serverPlayersPerSide} selected
                        {team.savedCount === serverPlayersPerSide ? " · Saved" : ""}
                      </span>
                    </div>

                    <div className="mt-3 max-h-60 space-y-2 overflow-y-auto pr-1">
                      {team.squad.length === 0 ? (
                        <p className="text-xs text-secondary">
                          No active squad players found.
                        </p>
                      ) : (
                        team.squad.map((member) => {
                          const checked = team.selectedIds.includes(
                            member.user.id,
                          );
                          const atLimit =
                            !checked &&
                            team.selectedIds.length >= serverPlayersPerSide;
                          return (
                            <button
                              key={member.user.id}
                              type="button"
                              disabled={isSaving || atLimit}
                              onClick={() =>
                                toggleXiPlayer(
                                  team.selectedIds,
                                  team.setSelectedIds,
                                  member.user.id,
                                )
                              }
                              className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm font-semibold transition disabled:opacity-45 ${
                                checked
                                  ? "border-primary bg-soft text-primary"
                                  : "border-line text-ink hover:border-primary/40"
                              }`}
                            >
                              <span>{member.user.fullName}</span>
                              <span className="text-xs">
                                {checked ? "Selected" : "Select"}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={
                        isSaving ||
                        team.selectedIds.length !== serverPlayersPerSide
                      }
                      onClick={() =>
                        saveXiMutation.mutate({
                          teamId: team.teamId,
                          playerIds: team.selectedIds,
                        })
                      }
                      className="mt-3 min-h-[40px] w-full rounded-full border border-primary bg-white px-4 py-2 text-xs font-extrabold text-primary transition hover:bg-soft disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {saveXiMutation.isPending
                        ? "Saving…"
                        : `Save ${team.name} XI`}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-white p-6 max-md:p-4">
              <h2 className="font-display text-xl font-extrabold text-ink">
                3. Start match &amp; innings 1
              </h2>
              <p className="mt-1 text-sm text-secondary">
                {canStartInnings1
                  ? "Toss, overs, and both playing XIs are ready."
                  : "Complete match setup and both playing XIs to start."}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={isSaving || !canStartInnings1}
                  onClick={() => startInningsMutation.mutate(1)}
                  className="min-h-[48px] rounded-full bg-live px-7 py-3 font-extrabold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {startInningsMutation.isPending
                    ? "Starting…"
                    : "● Start match & innings 1"}
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => openControlPanel("ABANDON")}
                  className="min-h-[48px] rounded-full border border-line bg-white px-5 py-3 text-sm font-extrabold text-live"
                >
                  Abandon match
                </button>
              </div>
              {controlPanel === "ABANDON" && (
                <div className="mt-4">{renderAbandonConfirmation()}</div>
              )}
            </div>
          </section>
        )}

      {canStartInnings2 && (
        <section className="max-w-[760px] space-y-4">
          <div className="rounded-2xl border border-line bg-white p-6 max-md:p-4">
            <p className="text-xs font-extrabold uppercase tracking-wide text-secondary">
              Innings 1 {innings[0].status.toLowerCase()}
            </p>
            <h2 className="mt-1 font-display text-2xl font-extrabold text-ink">
              {teamName(innings[0].battingTeamId)} {innings[0].totalRuns}/
              {innings[0].wickets}{" "}
              <span className="text-base font-bold text-secondary">
                ({overs(innings[0].totalBalls)} overs)
              </span>
            </h2>
            <p className="mt-2 text-sm font-semibold text-secondary">
              {teamName(innings[0].bowlingTeamId)} need{" "}
              {innings[0].totalRuns + 1} runs to win.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => startInningsMutation.mutate(2)}
                className="min-h-[48px] rounded-full bg-live px-7 py-3 font-extrabold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {startInningsMutation.isPending
                  ? "Starting…"
                  : "● Start innings 2"}
              </button>
              {innings[0].status === "COMPLETED" &&
                scoringState?.lastActiveEventId && (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => openControlPanel("UNDO")}
                    className="min-h-[48px] rounded-full border border-line bg-white px-5 py-3 text-sm font-extrabold text-ink"
                  >
                    Undo last event
                  </button>
                )}
              <button
                type="button"
                disabled={isSaving}
                onClick={() => openControlPanel("ABANDON")}
                className="min-h-[48px] rounded-full border border-line bg-white px-5 py-3 text-sm font-extrabold text-live"
              >
                Abandon match
              </button>
            </div>
            {controlPanel === "UNDO" && (
              <div className="mt-4">{renderUndoConfirmation()}</div>
            )}
            {controlPanel === "ABANDON" && (
              <div className="mt-4">{renderAbandonConfirmation()}</div>
            )}
          </div>
        </section>
      )}

      {match?.status === "LIVE" &&
        current?.status === "IN_PROGRESS" &&
        scoringState && (
          <section className="max-w-[760px] space-y-4">
            <div className="rounded-2xl bg-deep p-6 text-white max-md:p-4">
              <p className="text-[13px] font-extrabold uppercase tracking-wide text-white/70">
                {teamName(scoringState.innings.battingTeamId)} batting · Innings{" "}
                {scoringState.innings.inningsNumber}
                {scoringState.innings.targetRuns
                  ? ` · Target ${scoringState.innings.targetRuns}`
                  : ""}
              </p>
              <p className="mt-1 font-display text-[40px] font-extrabold leading-none max-md:text-[32px]">
                {scoringState.innings.totalRuns}/{scoringState.innings.wickets}
                <span className="ml-3 text-[18px] font-bold text-white/70">
                  {overs(scoringState.innings.totalBalls)} /{" "}
                  {scoringState.innings.effectiveOversLimit ?? "—"} overs
                </span>
              </p>
              {scoringState.innings.targetRuns !== null && (
                <p className="mt-2 text-sm font-bold text-white/80">
                  Need{" "}
                  {Math.max(
                    0,
                    scoringState.innings.targetRuns -
                      scoringState.innings.totalRuns,
                  )}{" "}
                  more runs
                </p>
              )}

              <div className="mt-4 grid grid-cols-3 gap-3 text-sm max-md:grid-cols-1">
                <div>
                  <span className="text-white/60">Striker: </span>
                  <span className="font-bold">
                    {playerName(scoringState.innings.currentStrikerId)}*
                  </span>
                </div>
                <div>
                  <span className="text-white/60">Non-striker: </span>
                  <span className="font-bold">
                    {playerName(scoringState.innings.currentNonStrikerId)}
                  </span>
                </div>
                <div>
                  <span className="text-white/60">Bowler: </span>
                  <span className="font-bold">
                    {playerName(scoringState.innings.currentBowlerId)}
                  </span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs font-bold uppercase tracking-wide text-white/60">
                  This over:
                </span>
                {scoringState.currentOverEvents.length === 0 ? (
                  <span className="text-sm font-semibold text-white/60">—</span>
                ) : (
                  scoringState.currentOverEvents.map((ev) => {
                    const chip = formatOverEventChip(ev);
                    return (
                      <span
                        key={ev.id}
                        className={`flex h-8 min-w-8 items-center justify-center rounded-full px-2 text-[12px] font-extrabold ${
                          chip.tone === "wicket"
                            ? "bg-live text-white"
                            : chip.tone === "boundary"
                              ? "bg-primary text-white"
                              : "bg-white/15 text-white"
                        }`}
                      >
                        {chip.label}
                      </span>
                    );
                  })
                )}
              </div>
            </div>

            {needsBattingPair && (
              <div className="rounded-2xl border border-line bg-white p-6 max-md:p-4">
                <h2 className="font-display text-xl font-extrabold text-ink">
                  Select opening batters
                </h2>
                <div className="mt-4 grid grid-cols-2 gap-4 max-md:grid-cols-1">
                  <div>
                    <label htmlFor="opening-striker" className="label">
                      Striker
                    </label>
                    <PremiumSelect
                      id="opening-striker"
                      value={strikerId}
                      placeholder="Select striker"
                      options={eligibleBattingPairPlayers.map((p) => ({
                        value: p.id,
                        label: scoringState.retiredHurtPlayerIds.includes(p.id)
                          ? `${p.fullName} (Retired hurt)`
                          : p.fullName,
                        disabled: p.id === nonStrikerId,
                      }))}
                      onChange={setStrikerId}
                    />
                  </div>
                  <div>
                    <label htmlFor="opening-non-striker" className="label">
                      Non-striker
                    </label>
                    <PremiumSelect
                      id="opening-non-striker"
                      value={nonStrikerId}
                      placeholder="Select non-striker"
                      options={eligibleBattingPairPlayers.map((p) => ({
                        value: p.id,
                        label: scoringState.retiredHurtPlayerIds.includes(p.id)
                          ? `${p.fullName} (Retired hurt)`
                          : p.fullName,
                        disabled: p.id === strikerId,
                      }))}
                      onChange={setNonStrikerId}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={
                    isSaving ||
                    !strikerId ||
                    !nonStrikerId ||
                    strikerId === nonStrikerId
                  }
                  onClick={() => battingPairMutation.mutate(undefined)}
                  className="mt-4 min-h-[44px] rounded-full bg-primary px-6 py-2.5 text-sm font-extrabold text-white transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {battingPairMutation.isPending
                    ? "Saving…"
                    : "Save batting pair"}
                </button>
              </div>
            )}

            {needsBowler && (
              <div className="rounded-2xl border border-line bg-white p-6 max-md:p-4">
                <h2 className="font-display text-xl font-extrabold text-ink">
                  {scoringState.innings.totalBalls === 0
                    ? "Select opening bowler"
                    : "Over complete — select next bowler"}
                </h2>
                <div className="mt-4 max-w-[360px]">
                  <label htmlFor="next-bowler" className="label">
                    Bowler
                  </label>
                  <PremiumSelect
                    id="next-bowler"
                    value={bowlerId}
                    placeholder="Select bowler"
                    options={bowlingXIPlayers.map((p) => {
                      const prev = scoringState.previousOverBowlerIds.includes(
                        p.id,
                      );
                      const bowled = scoringState.bowlerOverCounts[p.id] ?? 0;
                      const limit =
                        scoringState.innings.effectiveMaxOversPerBowler;
                      const maxed = limit !== null && bowled >= limit;
                      return {
                        value: p.id,
                        label: p.fullName,
                        disabled: prev || maxed,
                        hint: prev
                          ? "Bowled previous over"
                          : limit !== null
                            ? `${bowled}/${limit} overs`
                            : undefined,
                      };
                    })}
                    onChange={setBowlerId}
                  />
                </div>
                <button
                  type="button"
                  disabled={isSaving || !bowlerId}
                  onClick={() => bowlerMutation.mutate(undefined)}
                  className="mt-4 min-h-[44px] rounded-full bg-primary px-6 py-2.5 text-sm font-extrabold text-white transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {bowlerMutation.isPending ? "Saving…" : "Save bowler"}
                </button>
              </div>
            )}

            {!needsBattingPair && !needsBowler && (
              <div className="rounded-2xl border border-line bg-white p-5 max-md:p-4">
                <div className="grid grid-cols-4 gap-3 max-sm:grid-cols-3">
                  {[0, 1, 2, 3, 4, 6].map((runs) => (
                    <button
                      key={runs}
                      type="button"
                      disabled={isSaving}
                      onClick={() => submitNormalRuns(runs)}
                      className={`min-h-[58px] rounded-2xl font-display text-[22px] font-extrabold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                        runs === 4 || runs === 6
                          ? "bg-primary text-white hover:bg-primary-hover"
                          : "bg-subtle text-ink hover:bg-soft"
                      }`}
                    >
                      {runs}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => openPanel("WICKET")}
                    className={`col-span-2 min-h-[58px] rounded-2xl font-display text-[20px] font-extrabold transition disabled:cursor-not-allowed disabled:opacity-50 max-sm:col-span-3 ${
                      activePanel === "WICKET"
                        ? "bg-ink text-white"
                        : "bg-live text-white hover:opacity-90"
                    }`}
                  >
                    WICKET
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-5 gap-2.5 max-sm:grid-cols-2">
                  {(
                    [
                      ["WIDE", "Wide"],
                      ["NO_BALL", "No ball"],
                      ["BYE", "Bye"],
                      ["LEG_BYE", "Leg bye"],
                      ["PENALTY", "Penalty"],
                    ] as const
                  ).map(([panel, label]) => (
                    <button
                      key={panel}
                      type="button"
                      disabled={isSaving}
                      onClick={() => openPanel(panel)}
                      className={`min-h-[48px] rounded-xl border text-sm font-extrabold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                        activePanel === panel
                          ? "border-primary bg-soft text-primary"
                          : "border-line text-ink hover:border-primary/50"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {activePanel === "WIDE" && (
                  <div className="mt-4 rounded-2xl border border-line bg-subtle p-4">
                    <p className="font-display text-base font-extrabold text-ink">
                      Wide + additional runs
                    </p>
                    <p className="mt-0.5 text-xs text-secondary">
                      Total credited: {1 + extraRuns} ({extraRuns} completed)
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {[0, 1, 2, 3, 4].map((add) => (
                        <button
                          key={add}
                          type="button"
                          disabled={isSaving}
                          onClick={() => setExtraRuns(add)}
                          className={`min-h-[44px] min-w-[48px] rounded-xl border px-3 font-extrabold ${
                            extraRuns === add
                              ? "border-primary bg-soft text-primary"
                              : "border-line bg-white text-ink"
                          }`}
                        >
                          +{add}
                        </button>
                      ))}
                    </div>
                    <div className="mt-4 flex gap-3">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() =>
                          scoreMutation.mutate({
                            inningsId: scoringState.innings.id,
                            eventType: "DELIVERY",
                            bowlerId: scoringState.innings.currentBowlerId,
                            extraType: "WIDE",
                            runsOffBat: 0,
                            extras: 1 + extraRuns,
                            completedRuns: extraRuns,
                          })
                        }
                        className="min-h-[44px] rounded-full bg-primary px-6 py-2 text-sm font-extrabold text-white disabled:opacity-50"
                      >
                        {scoreMutation.isPending ? "Saving…" : "Record wide"}
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => setActivePanel(null)}
                        className="min-h-[44px] rounded-full border border-line bg-white px-5 py-2 text-sm font-extrabold text-ink"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {activePanel === "NO_BALL" && (
                  <div className="mt-4 rounded-2xl border border-line bg-subtle p-4">
                    <p className="font-display text-base font-extrabold text-ink">
                      No-ball runs
                    </p>
                    <p className="mt-0.5 text-xs text-secondary">
                      Total credited: {1 + noBallBatRuns + noBallExtraRuns}
                    </p>

                    <p className="label mt-3">Runs off bat</p>
                    <div className="flex flex-wrap gap-2">
                      {[0, 1, 2, 3, 4, 6].map((r) => (
                        <button
                          key={r}
                          type="button"
                          disabled={isSaving}
                          onClick={() => setNoBallBatRuns(r)}
                          className={`min-h-[44px] min-w-[46px] rounded-xl border px-3 font-extrabold ${
                            noBallBatRuns === r
                              ? "border-primary bg-soft text-primary"
                              : "border-line bg-white text-ink"
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>

                    <p className="label mt-3">
                      Additional extras (byes/leg-byes)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {[0, 1, 2, 3, 4].map((r) => (
                        <button
                          key={r}
                          type="button"
                          disabled={isSaving}
                          onClick={() => setNoBallExtraRuns(r)}
                          className={`min-h-[44px] min-w-[46px] rounded-xl border px-3 font-extrabold ${
                            noBallExtraRuns === r
                              ? "border-primary bg-soft text-primary"
                              : "border-line bg-white text-ink"
                          }`}
                        >
                          +{r}
                        </button>
                      ))}
                    </div>

                    <div className="mt-4 flex gap-3">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => {
                          const completed =
                            noBallBatRuns === 4 || noBallBatRuns === 6
                              ? noBallExtraRuns
                              : noBallBatRuns + noBallExtraRuns;
                          scoreMutation.mutate({
                            inningsId: scoringState.innings.id,
                            eventType: "DELIVERY",
                            bowlerId: scoringState.innings.currentBowlerId,
                            extraType: "NO_BALL",
                            runsOffBat: noBallBatRuns,
                            extras: 1 + noBallExtraRuns,
                            completedRuns: completed,
                          });
                        }}
                        className="min-h-[44px] rounded-full bg-primary px-6 py-2 text-sm font-extrabold text-white disabled:opacity-50"
                      >
                        {scoreMutation.isPending ? "Saving…" : "Record no-ball"}
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => setActivePanel(null)}
                        className="min-h-[44px] rounded-full border border-line bg-white px-5 py-2 text-sm font-extrabold text-ink"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {(activePanel === "BYE" || activePanel === "LEG_BYE") && (
                  <div className="mt-4 rounded-2xl border border-line bg-subtle p-4">
                    <p className="font-display text-base font-extrabold text-ink">
                      {activePanel === "BYE" ? "Bye runs" : "Leg-bye runs"}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {[1, 2, 3, 4, 5].map((r) => (
                        <button
                          key={r}
                          type="button"
                          disabled={isSaving}
                          onClick={() => setExtraRuns(r)}
                          className={`min-h-[44px] min-w-[48px] rounded-xl border px-3 font-extrabold ${
                            extraRuns === r
                              ? "border-primary bg-soft text-primary"
                              : "border-line bg-white text-ink"
                          }`}
                        >
                          {r}
                        </button>
                      ))}
                    </div>
                    <div className="mt-4 flex gap-3">
                      <button
                        type="button"
                        disabled={isSaving || extraRuns < 1}
                        onClick={() =>
                          scoreMutation.mutate({
                            inningsId: scoringState.innings.id,
                            eventType: "DELIVERY",
                            bowlerId: scoringState.innings.currentBowlerId,
                            extraType: activePanel,
                            runsOffBat: 0,
                            extras: extraRuns,
                            completedRuns: extraRuns === 4 ? 0 : extraRuns,
                          })
                        }
                        className="min-h-[44px] rounded-full bg-primary px-6 py-2 text-sm font-extrabold text-white disabled:opacity-50"
                      >
                        {scoreMutation.isPending
                          ? "Saving…"
                          : activePanel === "BYE"
                            ? "Record bye"
                            : "Record leg-bye"}
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => setActivePanel(null)}
                        className="min-h-[44px] rounded-full border border-line bg-white px-5 py-2 text-sm font-extrabold text-ink"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {activePanel === "PENALTY" && (
                  <div className="mt-4 rounded-2xl border border-line bg-subtle p-4">
                    <p className="font-display text-base font-extrabold text-ink">
                      Penalty runs (awarded to batting team)
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {[5, 1, 2, 3, 4].map((r) => (
                        <button
                          key={r}
                          type="button"
                          disabled={isSaving}
                          onClick={() => setPenaltyRuns(r)}
                          className={`min-h-[44px] min-w-[48px] rounded-xl border px-3 font-extrabold ${
                            penaltyRuns === r
                              ? "border-primary bg-soft text-primary"
                              : "border-line bg-white text-ink"
                          }`}
                        >
                          +{r}
                        </button>
                      ))}
                    </div>
                    <div className="mt-4 flex gap-3">
                      <button
                        type="button"
                        disabled={isSaving || penaltyRuns < 1}
                        onClick={() =>
                          scoreMutation.mutate({
                            inningsId: scoringState.innings.id,
                            eventType: "PENALTY_RUNS",
                            extraType: "PENALTY",
                            runsOffBat: 0,
                            extras: penaltyRuns,
                            completedRuns: 0,
                          })
                        }
                        className="min-h-[44px] rounded-full bg-primary px-6 py-2 text-sm font-extrabold text-white disabled:opacity-50"
                      >
                        {scoreMutation.isPending ? "Saving…" : "Record penalty"}
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => setActivePanel(null)}
                        className="min-h-[44px] rounded-full border border-line bg-white px-5 py-2 text-sm font-extrabold text-ink"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {activePanel === "WICKET" && (
                  <div className="mt-4 rounded-2xl border border-live/25 bg-[#FFF5F4] p-4">
                    <p className="font-display text-lg font-extrabold text-ink">
                      Wicket details
                    </p>

                    <div className="mt-3 grid grid-cols-2 gap-3 max-md:grid-cols-1">
                      <div>
                        <label htmlFor="wicket-delivery" className="label">
                          Delivery type
                        </label>
                        <PremiumSelect
                          id="wicket-delivery"
                          value={wicketDelivery}
                          placeholder="Delivery type"
                          options={[
                            { value: "NORMAL", label: "Normal delivery" },
                            { value: "WIDE", label: "Wide" },
                            { value: "NO_BALL", label: "No-ball" },
                            { value: "BYE", label: "Bye" },
                            { value: "LEG_BYE", label: "Leg-bye" },
                          ]}
                          onChange={(val) =>
                            onWicketDeliveryChange(val as DeliveryExtraMode)
                          }
                        />
                      </div>
                      <div>
                        <label htmlFor="wicket-dismissal" className="label">
                          Dismissal type
                        </label>
                        <PremiumSelect
                          id="wicket-dismissal"
                          value={dismissalType}
                          placeholder="Dismissal"
                          options={DISMISSALS_BY_DELIVERY[wicketDelivery].map(
                            (d) => ({
                              value: d,
                              label: d.replaceAll("_", " "),
                            }),
                          )}
                          onChange={(val) =>
                            onDismissalTypeChange(val as DismissalType)
                          }
                        />
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3 max-md:grid-cols-1">
                      <div>
                        <label htmlFor="wicket-out" className="label">
                          Dismissed batter
                        </label>
                        <PremiumSelect
                          id="wicket-out"
                          value={dismissedPlayerId}
                          placeholder="Batter out"
                          options={[
                            ...(scoringState.innings.currentStrikerId
                              ? [
                                  {
                                    value:
                                      scoringState.innings.currentStrikerId,
                                    label: `${playerName(
                                      scoringState.innings.currentStrikerId,
                                    )} (Striker)`,
                                  },
                                ]
                              : []),
                            ...(isRunOutOrObstruct &&
                            scoringState.innings.currentNonStrikerId
                              ? [
                                  {
                                    value:
                                      scoringState.innings.currentNonStrikerId,
                                    label: `${playerName(
                                      scoringState.innings.currentNonStrikerId,
                                    )} (Non-striker)`,
                                  },
                                ]
                              : []),
                          ]}
                          onChange={setDismissedPlayerId}
                        />
                      </div>

                      {needsIncomingBatter ? (
                        <div>
                          <label htmlFor="wicket-incoming" className="label">
                            Incoming batter
                          </label>
                          <PremiumSelect
                            id="wicket-incoming"
                            value={incomingBatterId}
                            placeholder="Select incoming batter"
                            options={incomingBatterOptions}
                            onChange={setIncomingBatterId}
                          />
                        </div>
                      ) : (
                        <div className="flex items-end">
                          <p className="rounded-xl border border-line bg-white px-3 py-2.5 text-xs font-semibold text-secondary">
                            {isFinalWicket
                              ? "Final wicket — no incoming batter needed."
                              : "Final ball of innings — no incoming batter needed."}
                          </p>
                        </div>
                      )}
                    </div>

                    {showFielderPicker && (
                      <div className="mt-3 grid grid-cols-2 gap-3 max-md:grid-cols-1">
                        <div>
                          <label htmlFor="wicket-fielder" className="label">
                            Fielder {fielderRequired ? "*" : "(optional)"}
                          </label>
                          <PremiumSelect
                            id="wicket-fielder"
                            value={fielderId}
                            placeholder="Select fielder"
                            options={fielderOptions}
                            onChange={(val) => {
                              setFielderId(val);
                              if (val === assistFielderId) {
                                setAssistFielderId("");
                              }
                            }}
                          />
                        </div>
                        {dismissalType === "RUN_OUT" && (
                          <div>
                            <label htmlFor="wicket-assist" className="label">
                              Assist fielder (optional)
                            </label>
                            <PremiumSelect
                              id="wicket-assist"
                              value={assistFielderId}
                              placeholder="None"
                              options={fielderOptions
                                .filter((o) => o.value !== fielderId)
                                .map((o) => ({
                                  ...o,
                                  disabled: !fielderId,
                                }))}
                              onChange={setAssistFielderId}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {isRunOutOrObstruct && (
                      <div className="mt-3 space-y-3">
                        <div>
                          <p className="label">Completed runs</p>
                          <div className="flex flex-wrap gap-2">
                            {(wicketDelivery === "BYE" ||
                            wicketDelivery === "LEG_BYE"
                              ? [1, 2, 3]
                              : [0, 1, 2, 3]
                            ).map((r) => (
                              <button
                                key={r}
                                type="button"
                                disabled={isSaving}
                                onClick={() => {
                                  setWicketCompletedRuns(r);
                                  if (wicketNoBallBatRuns > r) {
                                    setWicketNoBallBatRuns(r);
                                  }
                                }}
                                className={`min-h-[42px] min-w-[46px] rounded-xl border px-3 font-extrabold ${
                                  wicketCompletedRuns === r
                                    ? "border-primary bg-soft text-primary"
                                    : "border-line bg-white text-ink"
                                }`}
                              >
                                {r}
                              </button>
                            ))}
                          </div>
                        </div>

                        {wicketDelivery === "NO_BALL" &&
                          wicketCompletedRuns > 0 && (
                            <div>
                              <p className="label">
                                Runs off bat (of {wicketCompletedRuns})
                              </p>
                              <div className="flex flex-wrap gap-2">
                                {Array.from(
                                  { length: wicketCompletedRuns + 1 },
                                  (_, idx) => idx,
                                ).map((r) => (
                                  <button
                                    key={r}
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() => setWicketNoBallBatRuns(r)}
                                    className={`min-h-[42px] min-w-[46px] rounded-xl border px-3 font-extrabold ${
                                      wicketNoBallBatRuns === r
                                        ? "border-primary bg-soft text-primary"
                                        : "border-line bg-white text-ink"
                                    }`}
                                  >
                                    {r}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                      </div>
                    )}

                    <div className="mt-4 flex gap-3">
                      <button
                        type="button"
                        disabled={isSaving || !canConfirmWicket}
                        onClick={submitWicket}
                        className="min-h-[44px] rounded-full bg-live px-6 py-2.5 text-sm font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {scoreMutation.isPending
                          ? "Saving…"
                          : "Confirm wicket"}
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => setActivePanel(null)}
                        className="min-h-[44px] rounded-full border border-line bg-white px-5 py-2.5 text-sm font-extrabold text-ink"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Stage 5D Controls Sheet */}
            <div className="rounded-2xl border border-line bg-white p-5 max-md:p-4">
              <p className="text-xs font-extrabold uppercase tracking-wide text-secondary">
                Match &amp; innings controls
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2.5 max-sm:grid-cols-2">
                <button
                  type="button"
                  disabled={isSaving || !scoringState.lastActiveEventId}
                  onClick={() => openControlPanel("UNDO")}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs font-extrabold transition disabled:opacity-45 ${
                    controlPanel === "UNDO"
                      ? "border-primary bg-soft text-primary"
                      : "border-line text-ink hover:border-primary/50"
                  }`}
                >
                  Undo last
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => openControlPanel("SWAP_PAIR")}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs font-extrabold transition disabled:opacity-45 ${
                    controlPanel === "SWAP_PAIR"
                      ? "border-primary bg-soft text-primary"
                      : "border-line text-ink hover:border-primary/50"
                  }`}
                >
                  Swap / batters
                </button>
                <button
                  type="button"
                  disabled={
                    isSaving ||
                    !scoringState.innings.currentStrikerId ||
                    !scoringState.innings.currentNonStrikerId
                  }
                  onClick={() => openControlPanel("RETIRED_HURT")}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs font-extrabold transition disabled:opacity-45 ${
                    controlPanel === "RETIRED_HURT"
                      ? "border-primary bg-soft text-primary"
                      : "border-line text-ink hover:border-primary/50"
                  }`}
                >
                  Retired hurt
                </button>
                <button
                  type="button"
                  disabled={isSaving || !scoringState.innings.currentBowlerId}
                  onClick={() => openControlPanel("REPLACE_BOWLER")}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs font-extrabold transition disabled:opacity-45 ${
                    controlPanel === "REPLACE_BOWLER"
                      ? "border-primary bg-soft text-primary"
                      : "border-line text-ink hover:border-primary/50"
                  }`}
                >
                  Replace bowler
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => openControlPanel("LIMITS")}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs font-extrabold transition disabled:opacity-45 ${
                    controlPanel === "LIMITS"
                      ? "border-primary bg-soft text-primary"
                      : "border-line text-ink hover:border-primary/50"
                  }`}
                >
                  Overs / target
                </button>
                {scoringState.innings.inningsNumber === 1 && (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => openControlPanel("END_INNINGS")}
                    className={`min-h-[44px] rounded-xl border px-3 text-xs font-extrabold transition disabled:opacity-45 ${
                      controlPanel === "END_INNINGS"
                        ? "border-live bg-[#FDECEA] text-live"
                        : "border-line text-ink hover:border-live/50"
                    }`}
                  >
                    End innings 1
                  </button>
                )}
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => openControlPanel("ABANDON")}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs font-extrabold transition disabled:opacity-45 ${
                    controlPanel === "ABANDON"
                      ? "border-live bg-[#FDECEA] text-live"
                      : "border-line text-live hover:border-live/50"
                  }`}
                >
                  Abandon match
                </button>
              </div>

              {controlPanel === "UNDO" && (
                <div className="mt-4">{renderUndoConfirmation()}</div>
              )}

              {controlPanel === "SWAP_PAIR" && (
                <div className="mt-4 rounded-2xl border border-line bg-subtle p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-display text-base font-extrabold text-ink">
                      Swap or change batting pair
                    </p>
                    {scoringState.innings.currentStrikerId &&
                      scoringState.innings.currentNonStrikerId && (
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            battingPairMutation.mutate({
                              striker: scoringState.innings.currentNonStrikerId!,
                              nonStriker: scoringState.innings.currentStrikerId!,
                            })
                          }
                          className="min-h-[38px] rounded-full border border-primary bg-white px-4 py-1.5 text-xs font-extrabold text-primary disabled:opacity-50"
                        >
                          Quick swap ends
                        </button>
                      )}
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3 max-md:grid-cols-1">
                    <div>
                      <label htmlFor="swap-striker" className="label">
                        Striker
                      </label>
                      <PremiumSelect
                        id="swap-striker"
                        value={swapStrikerId}
                        placeholder="Select striker"
                        options={eligibleBattingPairPlayers.map((p) => ({
                          value: p.id,
                          label: scoringState.retiredHurtPlayerIds.includes(p.id)
                            ? `${p.fullName} (Retired hurt)`
                            : p.fullName,
                          disabled: p.id === swapNonStrikerId,
                        }))}
                        onChange={setSwapStrikerId}
                      />
                    </div>
                    <div>
                      <label htmlFor="swap-non-striker" className="label">
                        Non-striker
                      </label>
                      <PremiumSelect
                        id="swap-non-striker"
                        value={swapNonStrikerId}
                        placeholder="Select non-striker"
                        options={eligibleBattingPairPlayers.map((p) => ({
                          value: p.id,
                          label: scoringState.retiredHurtPlayerIds.includes(p.id)
                            ? `${p.fullName} (Retired hurt)`
                            : p.fullName,
                          disabled: p.id === swapStrikerId,
                        }))}
                        onChange={setSwapNonStrikerId}
                      />
                    </div>
                  </div>
                  <div className="mt-4 flex gap-3">
                    <button
                      type="button"
                      disabled={
                        isSaving ||
                        !swapStrikerId ||
                        !swapNonStrikerId ||
                        swapStrikerId === swapNonStrikerId
                      }
                      onClick={() =>
                        battingPairMutation.mutate({
                          striker: swapStrikerId,
                          nonStriker: swapNonStrikerId,
                        })
                      }
                      className="min-h-[44px] rounded-full bg-primary px-6 py-2 text-sm font-extrabold text-white disabled:opacity-50"
                    >
                      {battingPairMutation.isPending
                        ? "Saving…"
                        : "Save batting pair"}
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => setControlPanel(null)}
                      className="min-h-[44px] rounded-full border border-line bg-white px-5 py-2 text-sm font-extrabold text-ink"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {controlPanel === "RETIRED_HURT" && (
                <div className="mt-4 rounded-2xl border border-line bg-subtle p-4">
                  <p className="font-display text-base font-extrabold text-ink">
                    Record retired hurt
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-3 max-md:grid-cols-1">
                    <div>
                      <label htmlFor="retiring-batter" className="label">
                        Retiring batter
                      </label>
                      <PremiumSelect
                        id="retiring-batter"
                        value={retiringBatterId}
                        placeholder="Select batter"
                        options={[
                          ...(scoringState.innings.currentStrikerId
                            ? [
                                {
                                  value: scoringState.innings.currentStrikerId,
                                  label: `${playerName(
                                    scoringState.innings.currentStrikerId,
                                  )} (Striker)`,
                                },
                              ]
                            : []),
                          ...(scoringState.innings.currentNonStrikerId
                            ? [
                                {
                                  value:
                                    scoringState.innings.currentNonStrikerId,
                                  label: `${playerName(
                                    scoringState.innings.currentNonStrikerId,
                                  )} (Non-striker)`,
                                },
                              ]
                            : []),
                        ]}
                        onChange={setRetiringBatterId}
                      />
                    </div>
                    <div>
                      <label htmlFor="replacement-batter" className="label">
                        Replacement batter
                      </label>
                      <PremiumSelect
                        id="replacement-batter"
                        value={replacementBatterId}
                        placeholder="Select replacement"
                        options={incomingBatterOptions}
                        onChange={setReplacementBatterId}
                      />
                    </div>
                  </div>
                  <div className="mt-4 flex gap-3">
                    <button
                      type="button"
                      disabled={
                        isSaving || !retiringBatterId || !replacementBatterId
                      }
                      onClick={() => retireHurtMutation.mutate()}
                      className="min-h-[44px] rounded-full bg-primary px-6 py-2 text-sm font-extrabold text-white disabled:opacity-50"
                    >
                      {retireHurtMutation.isPending
                        ? "Saving…"
                        : "Confirm retired hurt"}
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => setControlPanel(null)}
                      className="min-h-[44px] rounded-full border border-line bg-white px-5 py-2 text-sm font-extrabold text-ink"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {controlPanel === "REPLACE_BOWLER" && (
                <div className="mt-4 rounded-2xl border border-line bg-subtle p-4">
                  <p className="font-display text-base font-extrabold text-ink">
                    Replace current bowler
                  </p>
                  <div className="mt-3 max-w-[360px]">
                    <label htmlFor="replace-bowler-select" className="label">
                      New bowler
                    </label>
                    <PremiumSelect
                      id="replace-bowler-select"
                      value={replaceBowlerId}
                      placeholder="Select replacement bowler"
                      options={bowlingXIPlayers.map((p) => {
                        const prev =
                          scoringState.previousOverBowlerIds.includes(p.id);
                        const isCurr =
                          p.id === scoringState.innings.currentBowlerId;
                        const bowled =
                          scoringState.bowlerOverCounts[p.id] ?? 0;
                        const limit =
                          scoringState.innings.effectiveMaxOversPerBowler;
                        const maxed = limit !== null && bowled >= limit;
                        return {
                          value: p.id,
                          label: p.fullName,
                          disabled: isCurr || prev || maxed,
                          hint: isCurr
                            ? "Current bowler"
                            : prev
                              ? "Bowled previous over"
                              : limit !== null
                                ? `${bowled}/${limit} overs`
                                : undefined,
                        };
                      })}
                      onChange={setReplaceBowlerId}
                    />
                  </div>
                  <div className="mt-4 flex gap-3">
                    <button
                      type="button"
                      disabled={isSaving || !replaceBowlerId}
                      onClick={() => bowlerMutation.mutate(replaceBowlerId)}
                      className="min-h-[44px] rounded-full bg-primary px-6 py-2 text-sm font-extrabold text-white disabled:opacity-50"
                    >
                      {bowlerMutation.isPending ? "Saving…" : "Save bowler"}
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => setControlPanel(null)}
                      className="min-h-[44px] rounded-full border border-line bg-white px-5 py-2 text-sm font-extrabold text-ink"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {controlPanel === "LIMITS" && (
                <div className="mt-4 rounded-2xl border border-line bg-subtle p-4">
                  <p className="font-display text-base font-extrabold text-ink">
                    Reduce overs / bowler limit
                    {scoringState.innings.inningsNumber === 2
                      ? " / revised target"
                      : ""}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-live">
                    Warning: Reducing overs or setting a revised target may
                    immediately end the innings
                    {scoringState.innings.inningsNumber === 2
                      ? " and the match"
                      : ""}
                    .
                  </p>
                  <div className="mt-3 grid grid-cols-3 gap-3 max-md:grid-cols-1">
                    <div>
                      <label htmlFor="limit-overs" className="label">
                        Overs limit
                      </label>
                      <input
                        id="limit-overs"
                        type="number"
                        min={1}
                        max={
                          scoringState.innings.effectiveOversLimit ?? undefined
                        }
                        disabled={isSaving}
                        value={limitOvers}
                        onChange={(e) => setLimitOvers(e.target.value)}
                        className="input w-full"
                      />
                    </div>
                    <div>
                      <label htmlFor="limit-bowler" className="label">
                        Max overs / bowler
                      </label>
                      <input
                        id="limit-bowler"
                        type="number"
                        min={1}
                        disabled={isSaving}
                        value={limitMaxBowler}
                        onChange={(e) => setLimitMaxBowler(e.target.value)}
                        className="input w-full"
                      />
                    </div>
                    {scoringState.innings.inningsNumber === 2 && (
                      <div>
                        <label htmlFor="limit-target" className="label">
                          Revised target
                        </label>
                        <input
                          id="limit-target"
                          type="number"
                          min={scoringState.innings.totalRuns + 1}
                          disabled={isSaving}
                          value={limitRevisedTarget}
                          onChange={(e) =>
                            setLimitRevisedTarget(e.target.value)
                          }
                          className="input w-full"
                        />
                      </div>
                    )}
                  </div>
                  <div className="mt-4 flex gap-3">
                    <button
                      type="button"
                      disabled={isSaving || !limitOvers.trim()}
                      onClick={() => limitsMutation.mutate()}
                      className="min-h-[44px] rounded-full bg-primary px-6 py-2 text-sm font-extrabold text-white disabled:opacity-50"
                    >
                      {limitsMutation.isPending ? "Saving…" : "Apply limits"}
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => setControlPanel(null)}
                      className="min-h-[44px] rounded-full border border-line bg-white px-5 py-2 text-sm font-extrabold text-ink"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {controlPanel === "END_INNINGS" &&
                scoringState.innings.inningsNumber === 1 && (
                  <div className="mt-4 rounded-2xl border border-live/25 bg-[#FFF5F4] p-4">
                    <p className="font-display text-base font-extrabold text-ink">
                      End innings 1?
                    </p>
                    <p className="mt-1 text-sm text-secondary">
                      This will mark innings 1 as COMPLETED and cannot be undone.
                    </p>
                    <div className="mt-4 flex gap-3">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => endInnings1Mutation.mutate()}
                        className="min-h-[44px] rounded-full bg-live px-6 py-2 text-sm font-extrabold text-white disabled:opacity-50"
                      >
                        {endInnings1Mutation.isPending
                          ? "Ending…"
                          : "Confirm end innings 1"}
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => setControlPanel(null)}
                        className="min-h-[44px] rounded-full border border-line bg-white px-5 py-2 text-sm font-extrabold text-ink"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

              {controlPanel === "ABANDON" && (
                <div className="mt-4">{renderAbandonConfirmation()}</div>
              )}
            </div>
          </section>
        )}

      {(match?.status === "COMPLETED" || match?.status === "ABANDONED") && (
        <section className="max-w-[760px] rounded-2xl border border-line bg-white p-8 text-center max-md:p-5">
          <p className="text-xs font-extrabold uppercase tracking-wide text-primary">
            {match.status === "ABANDONED" ? "Match abandoned" : "Match completed"}
          </p>
          <h2 className="mt-1 font-display text-2xl font-extrabold text-ink">
            {match.resultDescription ??
              (match.status === "ABANDONED"
                ? "Match abandoned"
                : "Match completed")}
          </h2>
          {innings.length > 0 && (
            <div className="mt-4 flex flex-wrap justify-center gap-4 text-sm font-bold text-secondary">
              {innings.map((inn) => (
                <span key={inn.id}>
                  {teamName(inn.battingTeamId)} {inn.totalRuns}/{inn.wickets} (
                  {overs(inn.totalBalls)})
                </span>
              ))}
            </div>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {match.status === "COMPLETED" &&
              current?.status === "COMPLETED" &&
              scoringState?.lastActiveEventId && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => openControlPanel("UNDO")}
                  className="min-h-[44px] rounded-full border border-line bg-white px-6 py-2.5 text-sm font-extrabold text-ink"
                >
                  Undo last event
                </button>
              )}
            <Link
              to="/coordinator/matches"
              className="inline-block rounded-full bg-primary px-6 py-2.5 font-extrabold text-white"
            >
              Back to matches
            </Link>
          </div>
          {controlPanel === "UNDO" && (
            <div className="mt-5">{renderUndoConfirmation()}</div>
          )}
        </section>
      )}
    </div>
  );
}
