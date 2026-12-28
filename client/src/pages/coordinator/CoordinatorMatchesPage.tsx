import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAppSelector } from "../../store/hooks";
import { fetchMatches } from "../../services/dashboardService";
import { fetchMyAssignments } from "../../services/coordinatorService";
import type { MatchSummary } from "../../types/dashboard";

const TABS = ["ALL", "LIVE", "SCHEDULED", "COMPLETED"] as const;
type Tab = (typeof TABS)[number];

function overs(balls: number) {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

function statusPill(status: MatchSummary["status"]) {
  if (status === "LIVE")
    return "bg-[#FDECEA] text-live";
  if (status === "COMPLETED") return "bg-subtle text-secondary";
  if (status === "SCHEDULED") return "bg-soft text-primary";
  return "bg-subtle text-muted";
}

function MatchRow({ match }: { match: MatchSummary }) {
  const innings = match.innings ?? [];
  const scoreLine = innings
    .map((item) => `${item.totalRuns}/${item.wickets} (${overs(item.totalBalls)} ov)`)
    .join("  ·  ");

  return (
    <article className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-white p-5 max-md:p-4">
      <div className="min-w-[220px] flex-1">
        <p className="font-display text-[17px] font-extrabold text-ink">
          {match.teamA?.name ?? "Team A"}{" "}
          <span className="font-bold text-muted">vs</span>{" "}
          {match.teamB?.name ?? "Team B"}
        </p>
        <p className="mt-1 text-[13px] font-semibold text-secondary">
          {match.tournament?.name}
          {match.venue ? ` · ${match.venue}` : ""}
          {match.scheduledAt
            ? ` · ${new Date(match.scheduledAt).toLocaleString("en-IN", {
                day: "numeric",
                month: "short",
                hour: "numeric",
                minute: "2-digit",
              })}`
            : ""}
        </p>
        {scoreLine && (
          <p className="mt-1 text-[13px] font-extrabold text-ink">{scoreLine}</p>
        )}
        {match.resultDescription && (
          <p className="mt-1 text-[13px] font-semibold text-secondary">
            {match.resultDescription}
          </p>
        )}
      </div>

      <span
        className={`rounded-full px-3 py-1 text-xs font-extrabold ${statusPill(match.status)}`}
      >
        {match.status === "LIVE" ? "● LIVE" : match.status}
      </span>

      {(match.status === "SCHEDULED" || match.status === "LIVE") && (
        <Link
          to={`/coordinator/live-scoring?matchId=${match.id}`}
          className={`rounded-full px-5 py-2.5 text-sm font-extrabold transition ${
            match.status === "LIVE"
              ? "bg-live text-white hover:opacity-90"
              : "bg-primary text-white hover:bg-primary-hover"
          }`}
        >
          {match.status === "LIVE" ? "Continue scoring" : "Start live"}
        </Link>
      )}
    </article>
  );
}

export default function CoordinatorMatchesPage() {
  const user = useAppSelector((state) => state.auth.user);
  const universityId = user?.universityId ?? "";
  const [tab, setTab] = useState<Tab>("ALL");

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

  const myMatches = useMemo(
    () =>
      (matchesQuery.data ?? []).filter(
        (match) => match.tournamentSport?.sport?.id === mySport?.id,
      ),
    [matchesQuery.data, mySport?.id],
  );

  const visible = useMemo(() => {
    const order = { LIVE: 0, SCHEDULED: 1, COMPLETED: 2, POSTPONED: 3, CANCELLED: 4, ABANDONED: 5 };
    return myMatches
      .filter((match) => tab === "ALL" || match.status === tab)
      .sort((a, b) => order[a.status] - order[b.status]);
  }, [myMatches, tab]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[30px] font-extrabold tracking-tight text-ink max-md:text-[25px]">
            Matches
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-secondary">
            {mySport ? (
              <>
                Your
                <span className="rounded-full bg-soft px-3 py-1 text-[13px] font-extrabold text-primary">
                  {mySport.name}
                </span>
                matches
              </>
            ) : (
              "Loading your assigned sport…"
            )}
          </p>
        </div>
        <Link
          to="/coordinator/create-match"
          className="rounded-full bg-primary px-5 py-2.5 text-sm font-extrabold text-white transition hover:bg-primary-hover"
        >
          + Create match
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            className={`rounded-full px-4 py-2 text-sm font-extrabold transition ${
              tab === item
                ? "bg-ink text-white"
                : "border border-line bg-white text-secondary hover:text-ink"
            }`}
          >
            {item === "ALL" ? "All" : item.charAt(0) + item.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {matchesQuery.isLoading || assignmentsQuery.isLoading ? (
        <p className="text-sm font-semibold text-secondary">Loading matches…</p>
      ) : visible.length === 0 ? (
        <section className="rounded-2xl border border-line bg-white p-10 text-center">
          <h2 className="font-display text-2xl font-extrabold text-ink">
            No matches here yet
          </h2>
          <p className="mx-auto mt-2 max-w-[460px] text-sm leading-relaxed text-secondary">
            Create your first {mySport?.name ?? ""} match and it will appear
            here, ready to go live.
          </p>
          <Link
            to="/coordinator/create-match"
            className="mt-5 inline-block rounded-full bg-primary px-6 py-2.5 font-extrabold text-white transition hover:bg-primary-hover"
          >
            Create match
          </Link>
        </section>
      ) : (
        <div className="space-y-3">
          {visible.map((match) => (
            <MatchRow key={match.id} match={match} />
          ))}
        </div>
      )}
    </div>
  );
}