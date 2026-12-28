import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAppSelector } from "../store/hooks";
import DashboardNav from "../components/dashboard/DashboardNav";
import LiveMatchCard from "../components/dashboard/LiveMatchCard";
import {
  MatchList, MyTeamCard, NoticesCard, RecordCard, TournamentSnapshot,
} from "../components/dashboard/DashboardCards";
import { fetchMatches, fetchMyTeam, fetchTournaments } from "../services/dashboardService";
import { useMatchSocket } from "../hooks/useMatchSocket";

export default function StudentDashboardPage() {
  const { user } = useAppSelector((state) => state.auth);
  const universityId = user?.universityId ?? "";
  const queryClient = useQueryClient();

  const matchesQuery = useQuery({
    queryKey: ["dashboard-matches", universityId],
    queryFn: () => fetchMatches(universityId),
    enabled: Boolean(universityId),
    refetchInterval: 30000,
  });
  const teamQuery = useQuery({
    queryKey: ["dashboard-my-team", universityId, user?.id],
    queryFn: () => fetchMyTeam(universityId, user!.id),
    enabled: Boolean(universityId && user?.id),
  });
  const tournamentsQuery = useQuery({
    queryKey: ["dashboard-tournaments", universityId],
    queryFn: () => fetchTournaments(universityId),
    enabled: Boolean(universityId),
  });

  useMatchSocket(
    (matchesQuery.data ?? [])
      .filter((m) => m.status === "LIVE")
      .map((m) => m.id),
    () =>
      queryClient.invalidateQueries({
        queryKey: ["dashboard-matches", universityId],
      }),
  );

  const matches = matchesQuery.data ?? [];
  const myTeam = teamQuery.data?.team ?? null;
  const isMine = (m: (typeof matches)[number]) =>
    Boolean(myTeam && (m.teamAId === myTeam.id || m.teamBId === myTeam.id));
  const myMatches = matches.filter(isMine);
  const universityMatches = matches.filter((m) => !isMine(m));
  const liveMatch =
    myMatches.find((m) => m.status === "LIVE") ?? matches.find((m) => m.status === "LIVE");
  const firstName = user?.fullName?.split(" ")[0] ?? "there";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div className="min-h-screen bg-paper pt-[86px] max-md:pt-0">
      <DashboardNav />
      <main className="mx-auto w-full max-w-[1180px] px-[34px] pb-[60px] pt-[30px] max-md:px-4 max-md:pb-24 max-md:pt-5">
        <div className="mb-[22px] flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[30px] font-extrabold tracking-tight text-ink max-md:text-[25px]">
              {greeting}, {firstName}
            </h1>
            <p className="mt-1 text-secondary">
              {liveMatch && isMine(liveMatch)
                ? "Your team is playing right now."
                : "Here is what is happening in campus sport."}
            </p>
          </div>
          {liveMatch && (
            <span className="inline-flex items-center gap-[7px] rounded-full border border-line bg-white px-3.5 py-2 text-[13.5px] font-bold text-ink">
              <span className="dash-live-dot h-2 w-2 rounded-full bg-live" />1 match live
            </span>
          )}
        </div>

        {matchesQuery.isLoading ? (
          <p className="text-secondary">Loading your dashboard…</p>
        ) : matchesQuery.isError ? (
          <p className="text-secondary">
            Could not load matches. Check the server is running, then refresh.
          </p>
        ) : (
          <div className="grid grid-cols-[1.65fr_1fr] gap-[18px] max-md:grid-cols-1">
            <div className="flex flex-col gap-[18px]">
              {liveMatch ? (
                <LiveMatchCard match={liveMatch} />
              ) : (
                <section className="rounded-2xl border border-line bg-white p-[22px]">
                  <h2 className="mb-2 font-display text-base font-bold text-ink">No live match right now</h2>
                  <p className="text-sm text-secondary">When a match goes live, the score will appear here.</p>
                </section>
              )}
              {myTeam && myMatches.length > 0 && (
                <MatchList
                  title="Your matches"
                  matches={myMatches.filter((m) => m.id !== liveMatch?.id)}
                  myTeamId={myTeam.id}
                  emptyText="No other matches for your team yet."
                />
              )}
              <MatchList
                title="Around the university"
                matches={universityMatches.filter((m) => m.id !== liveMatch?.id)}
                emptyText="No other matches in the university right now."
              />
              <NoticesCard />
            </div>
            <div className="flex flex-col gap-[18px]">
              <MyTeamCard
                team={myTeam}
                memberCount={teamQuery.data?.memberCount ?? 0}
                liveCount={matches.filter((m) => m.status === "LIVE" && myTeam && (m.teamAId === myTeam.id || m.teamBId === myTeam.id)).length}
                upcomingCount={matches.filter((m) => m.status === "SCHEDULED" && myTeam && (m.teamAId === myTeam.id || m.teamBId === myTeam.id)).length}
              />
              <TournamentSnapshot tournaments={tournamentsQuery.data ?? []} />
              <RecordCard />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}