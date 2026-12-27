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

export default function CoordinatorOverviewPage() {
  const { user } = useAppSelector((state) => state.auth);
  const firstName = user?.fullName?.split(" ")[0] ?? "Coordinator";

  const totalTeams = 0;
  const totalPlayers = 0;
  const upcomingMatches: DashboardMatchItem[] = [];
  const liveMatches: DashboardMatchItem[] = [];
  const recentActivity: DashboardActivityItem[] = [];

  const summaryCards = [
    { label: "Total Teams", value: totalTeams, note: "No teams loaded yet" },
    { label: "Total Players", value: totalPlayers, note: "No players loaded yet" },
    { label: "Upcoming Matches", value: upcomingMatches.length, note: "No scheduled fixtures" },
    { label: "Live Matches", value: liveMatches.length, note: "None in progress", live: liveMatches.length > 0 },
  ];

  const quickActions = [
    { label: "Create Match", to: "/coordinator/create-match", primary: true },
    { label: "Schedule Match", to: "/coordinator/create-match" },
    { label: "Open Live Scoring", to: "/coordinator/live-scoring" },
    { label: "Manage Teams & Players", to: "/coordinator/teams" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[30px] font-extrabold tracking-tight text-ink max-md:text-[25px]">
            Welcome back, {firstName}
          </h1>
          <p className="mt-1 text-secondary">
            Manage cricket fixtures, squads, and ball-by-ball live scoring.
          </p>
        </div>
        {liveMatches.length > 0 && (
          <Link
            to="/coordinator/live-scoring"
            className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3.5 py-2 text-[13.5px] font-bold text-ink transition hover:bg-subtle"
          >
            <span className="dash-live-dot h-2 w-2 rounded-full bg-live" />
            {liveMatches.length} live match in progress
          </Link>
        )}
      </div>

      {/* Summary Cards */}
      <section className="grid grid-cols-4 gap-4 max-lg:grid-cols-2 max-sm:grid-cols-1">
        {summaryCards.map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-line bg-white p-5"
          >
            <p className="text-xs font-extrabold uppercase tracking-[.08em] text-muted">
              {item.label}
            </p>
            <p className="mt-2 font-display text-3xl font-extrabold text-ink">
              {item.value}
            </p>
            <p className={`mt-1 text-xs font-semibold ${item.live ? "text-live" : "text-secondary"}`}>
              {item.note}
            </p>
          </div>
        ))}
      </section>

      {/* Quick Actions */}
      <section className="rounded-2xl border border-line bg-white p-[22px]">
        <h2 className="mb-3.5 font-display text-base font-bold text-ink">
          Quick actions
        </h2>
        <div className="flex flex-wrap gap-2.5">
          {quickActions.map((action) => (
            <Link
              key={action.label}
              to={action.to}
              className={`btn !px-4 !py-2.5 !text-sm ${
                action.primary ? "btn-primary" : "btn-outline"
              }`}
            >
              {action.label}
            </Link>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-[1.55fr_1fr] gap-[18px] max-lg:grid-cols-1">
        <div className="space-y-[18px]">
          {/* Live Matches Highlight */}
          <section className="rounded-2xl border border-line bg-white p-[22px]">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-ink">
                Live matches
              </h2>
              <Link
                to="/coordinator/matches"
                className="text-xs font-bold text-primary hover:text-primary-hover"
              >
                View all matches &rarr;
              </Link>
            </div>

            {liveMatches.length === 0 ? (
              <p className="text-sm text-secondary">
                No cricket matches are live right now.
              </p>
            ) : (
              <div className="space-y-3">
                {liveMatches.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-subtle p-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="chip chip-live">● LIVE</span>
                        <span className="text-xs font-semibold text-secondary">
                          {m.tournamentName}
                        </span>
                      </div>
                      <p className="mt-2 font-display text-base font-bold text-ink">
                        {m.teamAName} vs {m.teamBName}
                      </p>
                      {m.scoreSummary && (
                        <p className="mt-0.5 text-sm font-semibold text-body">
                          {m.scoreSummary.battingTeamName}:{" "}
                          <span className="font-display text-ink">
                            {m.scoreSummary.runs}/{m.scoreSummary.wickets}
                          </span>{" "}
                          ({m.scoreSummary.overs} ov) · {m.venue}
                        </p>
                      )}
                    </div>
                    <Link
                      to={`/coordinator/live-scoring?matchId=${m.id}`}
                      className="btn btn-primary !px-4 !py-2.5 !text-sm"
                    >
                      Open Live Scoring
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Upcoming Matches */}
          <section className="rounded-2xl border border-line bg-white p-[22px]">
            <h2 className="mb-3.5 font-display text-base font-bold text-ink">
              Upcoming matches
            </h2>
            {upcomingMatches.length === 0 ? (
              <p className="text-sm text-secondary">
                No upcoming matches scheduled. Create a match to add a fixture.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-line text-xs font-extrabold uppercase tracking-wider text-muted">
                      <th className="pb-2.5 pr-3">Teams</th>
                      <th className="pb-2.5 pr-3">Date &amp; Time</th>
                      <th className="pb-2.5 pr-3">Venue</th>
                      <th className="pb-2.5">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {upcomingMatches.map((m) => (
                      <tr key={m.id} className="border-b border-line last:border-0">
                        <td className="py-3 pr-3">
                          <span className="block font-bold text-ink">
                            {m.teamAName} vs {m.teamBName}
                          </span>
                          <span className="text-xs text-secondary">
                            {m.tournamentName}
                          </span>
                        </td>
                        <td className="py-3 pr-3 text-body">
                          {m.scheduledDate} · {m.scheduledTime}
                        </td>
                        <td className="py-3 pr-3 text-secondary">{m.venue}</td>
                        <td className="py-3">
                          <span className="chip">{m.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Recent Activity */}
        <section className="rounded-2xl border border-line bg-white p-[22px] self-start">
          <h2 className="mb-3.5 font-display text-base font-bold text-ink">
            Recent activity
          </h2>
          {recentActivity.length === 0 ? (
            <p className="text-sm text-secondary">
              No recent coordinator activity yet.
            </p>
          ) : (
            <div className="divide-y divide-line">
              {recentActivity.map((act) => (
                <div key={act.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-ink">{act.title}</p>
                    <span className="text-xs text-muted">{act.timeAgo}</span>
                  </div>
                  <p className="mt-0.5 text-sm text-secondary">{act.detail}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
