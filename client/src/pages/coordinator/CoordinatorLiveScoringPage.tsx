import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppSelector } from "../../store/hooks";
import { fetchMatches } from "../../services/dashboardService";
import {
  createInnings,
  fetchInningsScoringState,
  fetchMatchPlayingXI,
  fetchMyAssignments,
  fetchSquad,
  getCoordinatorApiError,
  setMatchPlayingXI,
  updateBattingPair,
  updateBowler,
  updateInningsStatus,
  updateMatch,
} from "../../services/coordinatorService";
import { useMatchSocket } from "../../hooks/useMatchSocket";
import PremiumSelect from "../../components/UI/PremiumSelect";
import type { PlayingXIPlayer } from "../../types/dashboard";

function overs(balls: number) {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function defaultMaxOversPerBowler(totalOvers: number, playersPerSide: number) {
  if (totalOvers <= 0 || playersPerSide <= 0) return "";
  return String(
    Math.max(Math.ceil(totalOvers / 5), Math.ceil(totalOvers / playersPerSide)),
  );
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
      universityId && current?.id && current.status === "IN_PROGRESS",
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

  // Sync setup inputs from server match data when match changes or updates
  useEffect(() => {
    if (!match) return;
    setTossWinnerId(match.tossWinnerTeamId ?? "");
    setDecision(
      match.tossDecision === "BOWL" ? "BOWL" : "BAT",
    );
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

  // Sync playing XI selections from server data
  useEffect(() => {
    const xi = playingXIQuery.data;
    if (!xi) return;
    setTeamAXiIds(xi.teamA.players.map((p) => p.id));
    setTeamBXiIds(xi.teamB.players.map((p) => p.id));
  }, [playingXIQuery.data]);

  // Clear local pair/bowler picks when innings changes
  useEffect(() => {
    setStrikerId("");
    setNonStrikerId("");
    setBowlerId("");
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
    mutationFn: async () => {
      const state = scoringStateQuery.data;
      if (!current || !state) throw new Error("Scoring state unavailable.");
      return updateBattingPair(current.id, {
        strikerId,
        nonStrikerId,
        expectedStrikerId: state.innings.currentStrikerId,
        expectedNonStrikerId: state.innings.currentNonStrikerId,
      });
    },
    onSuccess: () => {
      setError(null);
      setNotice("Opening batters saved.");
      setStrikerId("");
      setNonStrikerId("");
      refreshAll();
    },
    onError: (err) => handleError(err, "Unable to save batting pair."),
  });

  const bowlerMutation = useMutation({
    mutationFn: async () => {
      const state = scoringStateQuery.data;
      if (!current || !state) throw new Error("Scoring state unavailable.");
      return updateBowler(current.id, {
        bowlerId,
        expectedBowlerId: state.innings.currentBowlerId,
      });
    },
    onSuccess: () => {
      setError(null);
      setNotice("Bowler saved.");
      setBowlerId("");
      refreshAll();
    },
    onError: (err) => handleError(err, "Unable to save bowler."),
  });

  const isSaving =
    setupMutation.isPending ||
    saveXiMutation.isPending ||
    startInningsMutation.isPending ||
    battingPairMutation.isPending ||
    bowlerMutation.isPending;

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
    setupComplete &&
    bothXIsReady &&
    (innings.length === 0 ||
      (innings.length === 1 && innings[0].status === "NOT_STARTED"));

  const canStartInnings2 =
    Boolean(match) &&
    match?.status === "LIVE" &&
    ((innings.length === 1 &&
      (innings[0].status === "COMPLETED" || innings[0].status === "DECLARED")) ||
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

  const playerName = (id: string | null | undefined) => {
    if (!id) return "—";
    const all = [
      ...(xiData?.teamA.players ?? []),
      ...(xiData?.teamB.players ?? []),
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[30px] font-extrabold tracking-tight text-ink max-md:text-[25px]">
          Live Scoring
        </h1>
        <p className="mt-1 text-sm text-secondary">
          {mySport
            ? `Match setup, playing XIs, and innings start for ${mySport.name}.`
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

      {match && !inningsStarted && match.status !== "COMPLETED" && (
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
                  placeholder={computedOversHint ? `Auto (${computedOversHint})` : "Auto"}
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
                        const checked = team.selectedIds.includes(member.user.id);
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
                      isSaving || team.selectedIds.length !== serverPlayersPerSide
                    }
                    onClick={() =>
                      saveXiMutation.mutate({
                        teamId: team.teamId,
                        playerIds: team.selectedIds,
                      })
                    }
                    className="mt-3 min-h-[40px] w-full rounded-full border border-primary bg-white px-4 py-2 text-xs font-extrabold text-primary transition hover:bg-soft disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saveXiMutation.isPending ? "Saving…" : `Save ${team.name} XI`}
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
            <button
              type="button"
              disabled={isSaving || !canStartInnings1}
              onClick={() => startInningsMutation.mutate(1)}
              className="mt-4 min-h-[48px] rounded-full bg-live px-7 py-3 font-extrabold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {startInningsMutation.isPending
                ? "Starting…"
                : "● Start match & innings 1"}
            </button>
          </div>
        </section>
      )}

      {canStartInnings2 && (
        <section className="max-w-[760px] rounded-2xl border border-line bg-white p-6 max-md:p-4">
          <h2 className="font-display text-xl font-extrabold text-ink">
            Start second innings
          </h2>
          <p className="mt-1 text-sm text-secondary">
            {teamName(innings[0].bowlingTeamId)} will bat · Target{" "}
            {innings[0].totalRuns + 1}
          </p>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => startInningsMutation.mutate(2)}
            className="mt-4 min-h-[48px] rounded-full bg-live px-7 py-3 font-extrabold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {startInningsMutation.isPending
              ? "Starting…"
              : "● Start innings 2"}
          </button>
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
              <div className="mt-4 grid grid-cols-3 gap-3 text-sm max-md:grid-cols-1">
                <div>
                  <span className="text-white/60">Striker: </span>
                  <span className="font-bold">
                    {playerName(scoringState.innings.currentStrikerId)}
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
                      options={battingXIPlayers
                        .filter(
                          (p) =>
                            !scoringState.dismissedPlayerIds.includes(p.id) &&
                            !scoringState.retiredHurtPlayerIds.includes(p.id),
                        )
                        .map((p) => ({
                          value: p.id,
                          label: p.fullName,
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
                      options={battingXIPlayers
                        .filter(
                          (p) =>
                            !scoringState.dismissedPlayerIds.includes(p.id) &&
                            !scoringState.retiredHurtPlayerIds.includes(p.id),
                        )
                        .map((p) => ({
                          value: p.id,
                          label: p.fullName,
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
                  onClick={() => battingPairMutation.mutate()}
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
                  Select opening bowler
                </h2>
                <div className="mt-4 max-w-[360px]">
                  <label htmlFor="opening-bowler" className="label">
                    Bowler
                  </label>
                  <PremiumSelect
                    id="opening-bowler"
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
                  onClick={() => bowlerMutation.mutate()}
                  className="mt-4 min-h-[44px] rounded-full bg-primary px-6 py-2.5 text-sm font-extrabold text-white transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {bowlerMutation.isPending ? "Saving…" : "Save bowler"}
                </button>
              </div>
            )}

            {!needsBattingPair && !needsBowler && (
              <div className="rounded-2xl border border-line bg-white p-6 max-md:p-4">
                <h2 className="font-display text-lg font-extrabold text-ink">
                  Innings ready for live scoring
                </h2>
                <p className="mt-1 text-sm text-secondary">
                  Opening batters and bowler are set on the server. Ball-by-ball
                  scoring controls will be added in Stage 5C.
                </p>
              </div>
            )}
          </section>
        )}

      {match?.status === "COMPLETED" && (
        <section className="max-w-[760px] rounded-2xl border border-line bg-white p-8 text-center max-md:p-5">
          <h2 className="font-display text-2xl font-extrabold text-ink">
            {match.resultDescription ?? "Match completed"}
          </h2>
          <Link
            to="/coordinator/matches"
            className="mt-5 inline-block rounded-full bg-primary px-6 py-2.5 font-extrabold text-white"
          >
            Back to matches
          </Link>
        </section>
      )}
    </div>
  );
}
