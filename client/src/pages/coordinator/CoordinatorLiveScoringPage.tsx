import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppSelector } from "../../store/hooks";
import { fetchMatches } from "../../services/dashboardService";
import {
  createInnings,
  createScoreEvent,
  fetchMyAssignments,
  fetchSquad,
  updateInningsStatus,
  updateMatch,
} from "../../services/coordinatorService";
import PremiumSelect from "../../components/UI/PremiumSelect";

const DISMISSALS = [
  "BOWLED", "CAUGHT", "LBW", "RUN_OUT", "STUMPED",
  "HIT_WICKET", "RETIRED_OUT", "OTHER",
];

function overs(balls: number) {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function errorText(error: unknown): string {
  return (
    (error as { response?: { data?: { message?: string } } })?.response?.data
      ?.message ?? "Something went wrong. Please try again."
  );
}

export default function CoordinatorLiveScoringPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const matchId = searchParams.get("matchId") ?? "";
  const user = useAppSelector((state) => state.auth.user);
  const universityId = user?.universityId ?? "";

  const [tossWinnerId, setTossWinnerId] = useState("");
  const [decision, setDecision] = useState<"BAT" | "BOWL">("BAT");
  const [totalOvers, setTotalOvers] = useState("20");
  const [strikerId, setStrikerId] = useState("");
  const [nonStrikerId, setNonStrikerId] = useState("");
  const [bowlerId, setBowlerId] = useState("");
  const [wicketOpen, setWicketOpen] = useState(false);
  const [dismissal, setDismissal] = useState("BOWLED");
  const [outId, setOutId] = useState("");
  const [nextBatterId, setNextBatterId] = useState("");
  const [thisOver, setThisOver] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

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
  const needsSetup = Boolean(match) && innings.length === 0;
  const needsSecondInnings =
    Boolean(match) &&
    innings.length === 1 &&
    current?.status === "COMPLETED" &&
    match?.status === "LIVE";

  const battingFirstId =
    tossWinnerId && match
      ? decision === "BAT"
        ? tossWinnerId
        : tossWinnerId === match.teamAId
          ? match.teamBId
          : match.teamAId
      : "";
  const setupBattingId = needsSecondInnings
    ? current?.bowlingTeamId ?? ""
    : battingFirstId;
  const setupBowlingId =
    match && setupBattingId
      ? setupBattingId === match.teamAId
        ? match.teamBId
        : match.teamAId
      : "";

  const battingTeamId = current?.battingTeamId ?? setupBattingId;
  const bowlingTeamId = current?.bowlingTeamId ?? setupBowlingId;

  const battingSquad = useQuery({
    queryKey: ["squad", battingTeamId],
    queryFn: () => fetchSquad(universityId, battingTeamId),
    enabled: Boolean(universityId && battingTeamId),
  });
  const bowlingSquad = useQuery({
    queryKey: ["squad", bowlingTeamId],
    queryFn: () => fetchSquad(universityId, bowlingTeamId),
    enabled: Boolean(universityId && bowlingTeamId),
  });

  const battingPlayers = battingSquad.data ?? [];
  const bowlingPlayers = bowlingSquad.data ?? [];
  const playerOptions = (players: typeof battingPlayers, exclude?: string) =>
    players.map((p) => ({
      value: p.user.id,
      label: p.user.fullName,
      disabled: p.user.id === exclude,
    }));

  useEffect(() => {
    if (!strikerId && battingPlayers[0]) setStrikerId(battingPlayers[0].user.id);
    if (!nonStrikerId && battingPlayers[1])
      setNonStrikerId(battingPlayers[1].user.id);
    if (!bowlerId && bowlingPlayers[0]) setBowlerId(bowlingPlayers[0].user.id);
  }, [battingPlayers, bowlingPlayers, strikerId, nonStrikerId, bowlerId]);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["matches", universityId] });

  const startMutation = useMutation({
    mutationFn: async () => {
      if (!match) throw new Error("Select a match first.");
      if (needsSetup) {
        await updateMatch(match.id, {
          status: "LIVE",
          tossWinnerTeamId: tossWinnerId,
          tossDecision: decision,
          totalOvers: Number(totalOvers) || null,
        });
      }
      const created = await createInnings({
        matchId: match.id,
        inningsNumber: innings.length + 1,
        battingTeamId: setupBattingId,
        bowlingTeamId: setupBowlingId,
      });
      await updateInningsStatus(created.id, "IN_PROGRESS");
    },
    onSuccess: () => {
      setError(null);
      setThisOver([]);
      refresh();
    },
    onError: (e) => setError(errorText(e)),
  });

  const ballMutation = useMutation({
    mutationFn: (input: Record<string, unknown>) =>
      createScoreEvent({
        inningsId: current?.id,
        strikerId: strikerId || null,
        nonStrikerId: nonStrikerId || null,
        bowlerId: bowlerId || null,
        ...input,
      }),
    onSuccess: (data: {
      nextBattingPair?: { strikerId: string; nonStrikerId: string } | null;
    }) => {
      setError(null);
      setWicketOpen(false);
      if (data?.nextBattingPair) {
        setStrikerId(data.nextBattingPair.strikerId);
        setNonStrikerId(data.nextBattingPair.nonStrikerId);
      }
      refresh();
    },
    onError: (e) => setError(errorText(e)),
  });

  const endInningsMutation = useMutation({
    mutationFn: async () => {
      if (!match || !current) return;
      await updateInningsStatus(current.id, "COMPLETED");
      if (innings.length === 2) {
        const [first, second] = innings;
        const firstTeam =
          first.battingTeamId === match.teamAId ? match.teamA : match.teamB;
        const secondTeam =
          second.battingTeamId === match.teamAId ? match.teamA : match.teamB;
        let winnerTeamId: string | null = null;
        let resultDescription = "Match tied";
        if (second.totalRuns > first.totalRuns) {
          winnerTeamId = second.battingTeamId;
          resultDescription = `${secondTeam?.name} won by ${10 - second.wickets} wickets`;
        } else if (first.totalRuns > second.totalRuns) {
          winnerTeamId = first.battingTeamId;
          resultDescription = `${firstTeam?.name} won by ${first.totalRuns - second.totalRuns} runs`;
        }
        await updateMatch(match.id, {
          status: "COMPLETED",
          winnerTeamId,
          resultDescription,
        });
      }
    },
    onSuccess: () => {
      setError(null);
      setStrikerId("");
      setNonStrikerId("");
      setBowlerId("");
      setThisOver([]);
      refresh();
      if (innings.length === 2) navigate("/coordinator/matches");
    },
    onError: (e) => setError(errorText(e)),
  });

  const ball = (label: string, input: Record<string, unknown>) => {
    setThisOver((prev) => [...prev, label]);
    ballMutation.mutate(input);
  };

  const teamName = (id?: string) =>
    id === match?.teamAId ? match?.teamA?.name : match?.teamB?.name;

  const target =
    innings.length === 2 ? innings[0].totalRuns + 1 : null;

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

      {match && (needsSetup || needsSecondInnings) && (
        <section className="max-w-[760px] rounded-2xl border border-line bg-white p-6 max-md:p-5">
          <h2 className="font-display text-xl font-extrabold text-ink">
            {needsSetup ? "Match setup" : "Second innings setup"}
          </h2>

          {needsSetup && (
            <>
              <p className="label mt-5">Who won the toss?</p>
              <div className="grid grid-cols-2 gap-3">
                {[match.teamA, match.teamB].map((team) => (
                  <button
                    key={team?.id}
                    type="button"
                    onClick={() => setTossWinnerId(team?.id ?? "")}
                    className={`rounded-xl border px-4 py-3 font-extrabold transition ${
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
                    onClick={() => setDecision(item)}
                    className={`rounded-xl border px-4 py-3 font-extrabold transition ${
                      decision === item
                        ? "border-primary bg-soft text-primary"
                        : "border-line text-ink hover:border-primary/50"
                    }`}
                  >
                    {item === "BAT" ? "Bat first" : "Bowl first"}
                  </button>
              ))}
              </div>

              <div className="mt-5 max-w-[220px]">
                <label htmlFor="overs" className="label">
                  Total overs
                </label>
                <input
                  id="overs"
                  type="number"
                  min={1}
                  max={50}
                  value={totalOvers}
                  onChange={(e) => setTotalOvers(e.target.value)}
                  className="input w-full"
                />
              </div>
            </>
          )}

          {setupBattingId && (
            <p className="mt-5 text-sm font-bold text-secondary">
              {teamName(setupBattingId)} batting · {teamName(setupBowlingId)}{" "}
              bowling
            </p>
          )}

          <div className="mt-4 grid grid-cols-3 gap-4 max-md:grid-cols-1">
            <div>
              <label htmlFor="striker" className="label">
                Striker
              </label>
              <PremiumSelect
                id="striker"
                value={strikerId}
                placeholder="Select striker"
                options={playerOptions(battingPlayers, nonStrikerId)}
                onChange={setStrikerId}
              />
            </div>
            <div>
              <label htmlFor="non-striker" className="label">
                Non-striker
              </label>
              <PremiumSelect
                id="non-striker"
                value={nonStrikerId}
                placeholder="Select non-striker"
                options={playerOptions(battingPlayers, strikerId)}
                onChange={setNonStrikerId}
              />
            </div>
            <div>
              <label htmlFor="bowler" className="label">
                Bowler
              </label>
              <PremiumSelect
                id="bowler"
                value={bowlerId}
                placeholder="Select bowler"
                options={playerOptions(bowlingPlayers)}
                onChange={setBowlerId}
              />
            </div>
          </div>

          <button
            type="button"
            disabled={
              startMutation.isPending ||
              !setupBattingId ||
              !strikerId ||
              !nonStrikerId ||
              !bowlerId
            }
            onClick={() => startMutation.mutate()}
            className="mt-6 rounded-full bg-live px-7 py-3 font-extrabold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {startMutation.isPending
              ? "Starting…"
              : needsSetup
                ? "● Start live"
                : "Start second innings"}
          </button>
        </section>
      )}

      {match && current && !needsSecondInnings && match.status === "LIVE" && (
        <section className="max-w-[760px] space-y-4">
          <div className="rounded-2xl bg-deep p-6 text-white max-md:p-5">
            <p className="text-[13px] font-extrabold uppercase tracking-wide text-white/70">
              {teamName(current.battingTeamId)} batting · Innings{" "}
              {current.inningsNumber}
              {target ? ` · Target ${target}` : ""}
            </p>
            <p className="mt-1 font-display text-[44px] font-extrabold leading-none">
              {current.totalRuns}/{current.wickets}
              <span className="ml-3 text-[20px] font-bold text-white/70">
                {overs(current.totalBalls)} overs
              </span>
            </p>
            {innings.length === 2 && (
              <p className="mt-2 text-sm font-bold text-white/80">
                {teamName(innings[0].battingTeamId)} {innings[0].totalRuns}/
                {innings[0].wickets} · Need{" "}
                {Math.max(0, (target ?? 0) - current.totalRuns)} more
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-1.5">
              {thisOver.length === 0 ? (
                <span className="text-sm font-semibold text-white/60">
                  This over: —
                </span>
              ) : (
                thisOver.map((item, index) => (
                  <span
                    key={index}
                    className={`flex h-8 min-w-8 items-center justify-center rounded-full px-1 text-[13px] font-extrabold ${
                      item === "W"
                        ? "bg-live text-white"
                        : item === "4" || item === "6"
                          ? "bg-primary text-white"
                          : "bg-white/15 text-white"
                    }`}
                  >
                    {item}
                  </span>
                ))
              )}
              <button
                type="button"
                onClick={() => setThisOver([])}
                className="ml-2 text-[13px] font-bold text-white/70 underline"
              >
                New over
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4 rounded-2xl border border-line bg-white p-5 max-md:grid-cols-1">
            <div>
              <label htmlFor="c-striker" className="label">
                Striker *
              </label>
              <PremiumSelect
                id="c-striker"
                value={strikerId}
                placeholder="Striker"
                options={playerOptions(battingPlayers, nonStrikerId)}
                onChange={setStrikerId}
              />
            </div>
            <div>
              <label htmlFor="c-non" className="label">
                Non-striker
              </label>
              <PremiumSelect
                id="c-non"
                value={nonStrikerId}
                placeholder="Non-striker"
                options={playerOptions(battingPlayers, strikerId)}
                onChange={setNonStrikerId}
              />
            </div>
            <div>
              <label htmlFor="c-bowler" className="label">
                Bowler
              </label>
              <PremiumSelect
                id="c-bowler"
                value={bowlerId}
                placeholder="Bowler"
                options={playerOptions(bowlingPlayers)}
                onChange={setBowlerId}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-white p-5">
            <div className="grid grid-cols-4 gap-3">
              {[0, 1, 2, 3, 4, 6].map((runs) => (
                <button
                  key={runs}
                  type="button"
                  disabled={ballMutation.isPending}
                  onClick={() =>
                    ball(String(runs), { runsOffBat: runs, extras: 0 })
                  }
                  className={`min-h-[60px] rounded-2xl font-display text-[22px] font-extrabold transition disabled:opacity-50 ${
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
                disabled={ballMutation.isPending}
                onClick={() => {
                  setOutId(strikerId);
                  setWicketOpen(true);
                }}
                className="col-span-2 min-h-[60px] rounded-2xl bg-live font-display text-[20px] font-extrabold text-white transition hover:opacity-90 disabled:opacity-50"
              >
                WICKET
              </button>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-3 max-md:grid-cols-2">
              {(
                [
                  ["Wide", "Wd", { runsOffBat: 0, extras: 1, extraType: "WIDE" }],
                  ["No ball", "Nb", { runsOffBat: 0, extras: 1, extraType: "NO_BALL" }],
                  ["Bye", "B", { runsOffBat: 0, extras: 1, extraType: "BYE" }],
                  ["Leg bye", "Lb", { runsOffBat: 0, extras: 1, extraType: "LEG_BYE" }],
                ] as const
              ).map(([label, short, input]) => (
                <button
                  key={label}
                  type="button"
                  disabled={ballMutation.isPending}
                  onClick={() => ball(short, { ...input })}
                  className="min-h-[52px] rounded-2xl border border-line font-extrabold text-ink transition hover:border-primary/50 hover:bg-soft disabled:opacity-50"
                >
                  {label}
                </button>
              ))}
            </div>

            {wicketOpen && (
              <div className="mt-4 rounded-2xl border border-live/25 bg-[#FFF5F4] p-4">
                <p className="font-display text-lg font-extrabold text-ink">
                  Wicket details
                </p>
                <div className="mt-3 grid grid-cols-3 gap-3 max-md:grid-cols-1">
                  <div>
                    <label htmlFor="dismissal" className="label">
                      Dismissal
                    </label>
                    <PremiumSelect
                      id="dismissal"
                      value={dismissal}
                      placeholder="Dismissal"
                      options={DISMISSALS.map((d) => ({
                        value: d,
                        label: d.replaceAll("_", " "),
                      }))}
                      onChange={setDismissal}
                    />
                  </div>
                  <div>
                    <label htmlFor="out" className="label">
                      Who is out?
                    </label>
                    <PremiumSelect
                      id="out"
                      value={outId}
                      placeholder="Player out"
                      options={battingPlayers
                        .filter(
                          (p) =>
                            p.user.id === strikerId ||
                            p.user.id === nonStrikerId,
                        )
                        .map((p) => ({
                          value: p.user.id,
                          label: p.user.fullName,
                        }))}
                      onChange={setOutId}
                    />
                  </div>
                  <div>
                    <label htmlFor="next" className="label">
                      Next batter
                    </label>
                    <PremiumSelect
                      id="next"
                      value={nextBatterId}
                      placeholder="Next batter"
                      options={battingPlayers
                        .filter(
                          (p) =>
                            p.user.id !== strikerId &&
                            p.user.id !== nonStrikerId,
                        )
                        .map((p) => ({
                          value: p.user.id,
                          label: p.user.fullName,
                        }))}
                      onChange={setNextBatterId}
                    />
                  </div>
                </div>
                <div className="mt-4 flex gap-3">
                  <button
                    type="button"
                    disabled={!outId || ballMutation.isPending}
                    onClick={() =>
                      ball("W", {
                        runsOffBat: 0,
                        extras: 0,
                        dismissedPlayerId: outId,
                        dismissalType: dismissal,
                        incomingBatterId: nextBatterId || null,
                      })
                    }
                    className="rounded-full bg-live px-6 py-2.5 font-extrabold text-white disabled:opacity-50"
                  >
                    Confirm wicket
                  </button>
                  <button
                    type="button"
                    onClick={() => setWicketOpen(false)}
                    className="rounded-full border border-line bg-white px-6 py-2.5 font-extrabold text-ink"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={endInningsMutation.isPending}
              onClick={() => endInningsMutation.mutate()}
              className="rounded-full bg-ink px-6 py-3 font-extrabold text-white transition hover:opacity-90 disabled:opacity-50"
            >
              {innings.length === 1 ? "End innings" : "Finish match"}
            </button>
            <Link
              to="/coordinator/matches"
              className="rounded-full border border-line bg-white px-6 py-3 font-extrabold text-ink"
            >
              Back to matches
            </Link>
          </div>
        </section>
      )}

      {match?.status === "COMPLETED" && (
        <section className="max-w-[760px] rounded-2xl border border-line bg-white p-10 text-center">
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