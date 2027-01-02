import { useState } from "react";
import { Link } from "react-router-dom";
import { useAppSelector } from "../../store/hooks";

interface DashboardMatchItem {
  id: string;
  tournamentName: string;
  teamAName: string;
  teamBName: string;
  scheduledDate: string;
  scheduledTime: string;
  venue: string;
  status: string;
  scoreSummary?: {
    battingTeamName: string;
    runs: number;
    wickets: number;
    overs: string;
  };
}

interface DashboardActivityItem {
  id: string;
  title: string;
  detail: string;
  timeAgo: string;
}

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const BUTTON = `inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg px-3.5 text-[13px] font-bold transition-colors ${FOCUS}`;
const PRIMARY = `${BUTTON} bg-primary text-white hover:opacity-90`;
const SECONDARY = `${BUTTON} bg-white text-ink hover:text-primary`;

export default function CoordinatorOverviewPage() {
  const { user } = useAppSelector((state) => state.auth);
  const firstName = user?.fullName?.split(" ")[0] ?? "Coordinator";

  const totalTeams: number = 0;
  const totalPlayers: number = 0;
  const upcomingMatches: DashboardMatchItem[] = [];
  const liveMatches: DashboardMatchItem[] = [];
  const recentActivity: DashboardActivityItem[] = [];

  const [view, setView] = useState<"live" | "upcoming">(liveMatches.length ? "live" : "upcoming");
  const matches = view === "live" ? liveMatches : upcomingMatches;

  const stats = [
    { name: "Teams", value: totalTeams, to: "/coordinator/teams" },
    { name: "Players", value: totalPlayers, to: "/coordinator/teams" },
    { name: "Upcoming matches", value: upcomingMatches.length, to: "/coordinator/matches" },
    { name: "Live matches", value: liveMatches.length, to: "/coordinator/live-scoring" },
  ];

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <h1 className="font-display text-[clamp(22px,3.5vw,30px)] font-extrabold tracking-tight text-ink">Welcome back, {firstName}</h1>
          <p className="text-sm text-secondary">Fixtures, squads and ball-by-ball scoring.</p>
        </div>
        <nav aria-label="Quick actions" className="flex flex-wrap gap-2">
          <Link to="/coordinator/teams" className={SECONDARY}>Teams &amp; players</Link>
          <Link to="/coordinator/live-scoring" className={SECONDARY}>
            {liveMatches.length > 0 && <span className="dash-live-dot mr-2 h-2 w-2 rounded-full bg-live" />}
            Live scoring
          </Link>
          <Link to="/coordinator/create-match" className={PRIMARY}>Create match</Link>
        </nav>
      </header>

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Link key={s.name} to={s.to} className={`rounded-2xl bg-white p-4 transition-colors hover:bg-soft ${FOCUS}`}>
            <p className="text-[13px] font-semibold text-secondary">{s.name}</p>
            <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-ink">{s.value}</p>
          </Link>
        ))}
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="min-w-0 rounded-2xl bg-white p-4 sm:p-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div role="group" aria-label="Match list" className="relative grid grid-cols-2 rounded-lg bg-subtle p-0.5">
              <span aria-hidden className={`absolute inset-y-0.5 left-0.5 w-[calc(50%-2px)] rounded-md bg-white transition-transform duration-300 ease-out motion-reduce:transition-none ${view === "live" ? "translate-x-full" : ""}`} />
              {(["upcoming", "live"] as const).map((v) => (
                <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`relative h-8 cursor-pointer rounded-md px-4 text-[13px] font-bold capitalize transition-colors duration-300 ${FOCUS} ${view === v ? "text-ink" : "text-secondary"}`}>
                  {v}
                </button>
              ))}
            </div>
            <Link to="/coordinator/matches" className={`rounded text-[13px] font-bold text-primary hover:underline ${FOCUS}`}>View all →</Link>
          </div>

          <style>{`
            @media (prefers-reduced-motion: no-preference) {
              .match-view { animation: match-in .3s ease-out; }
            }
            @keyframes match-in { from { opacity: 0; transform: translateY(6px); } }
          `}</style>
          <div key={view} className="match-view">
          {matches.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-bold text-ink">{view === "live" ? "No live matches right now" : "No upcoming matches"}</p>
              <p className="mt-1 text-sm text-secondary">
                {view === "live" ? "Matches appear here once scoring starts." : "Create a match to add a fixture."}
              </p>
              {view === "upcoming" && <Link to="/coordinator/create-match" className={`${PRIMARY} mt-3`}>Create match</Link>}
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {matches.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-bold text-ink">{m.teamAName} vs {m.teamBName}</p>
                    <p className="text-xs text-secondary">{m.tournamentName} · {m.venue}</p>
                    <p className="text-xs text-secondary">
                      {view === "live" && m.scoreSummary
                        ? `${m.scoreSummary.battingTeamName}: ${m.scoreSummary.runs}/${m.scoreSummary.wickets} (${m.scoreSummary.overs} ov)`
                        : `${m.scheduledDate} · ${m.scheduledTime}`}
                    </p>
                  </div>
                  {view === "live" ? (
                    <Link to={`/coordinator/live-scoring?matchId=${m.id}`} className={PRIMARY}>Score</Link>
                  ) : (
                    <span className="rounded-md bg-soft px-2 py-0.5 text-xs font-bold text-primary">{m.status}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          </div>
        </section>

        <section className="min-w-0 rounded-2xl bg-white p-4 sm:p-5">
          <h2 className="mb-2 font-display text-base font-bold text-ink">Recent activity</h2>
          {recentActivity.length === 0 ? (
            <p className="py-10 text-center text-sm text-secondary">Your actions will show up here.</p>
          ) : (
            <ul className="divide-y divide-line">
              {recentActivity.map((act) => (
                <li key={act.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-ink">{act.title}</p>
                    <span className="shrink-0 text-xs text-muted">{act.timeAgo}</span>
                  </div>
                  <p className="text-sm text-secondary">{act.detail}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}