import { useMemo } from "react";
import { useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listUniversities } from "../services/universityService";
import { fetchMatches } from "../services/dashboardService";
import { useMatchSocket } from "../hooks/useMatchSocket";
import { useAppSelector } from "../store/hooks";
import DashboardNav from "../components/dashboard/DashboardNav";
import LiveMatchCard from "../components/dashboard/LiveMatchCard";

export default function LivePage() {
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  const isStudent = pathname.startsWith("/student");
  const user = useAppSelector((state) => state.auth.user);

  const universitiesQuery = useQuery({
    queryKey: ["universities"],
    queryFn: listUniversities,
    enabled: !isStudent,
  });
  const universityId = isStudent
    ? user?.universityId ?? ""
    : universitiesQuery.data?.[0]?.id ?? "";

  const matchesQuery = useQuery({
    queryKey: ["live-matches", universityId],
    queryFn: () => fetchMatches(universityId),
    enabled: Boolean(universityId),
    refetchInterval: 30000,
  });

  const liveMatches = useMemo(
    () => (matchesQuery.data ?? []).filter((m) => m.status === "LIVE"),
    [matchesQuery.data],
  );
  const upcoming = useMemo(
    () => (matchesQuery.data ?? []).filter((m) => m.status === "SCHEDULED"),
    [matchesQuery.data],
  );

  useMatchSocket(
    liveMatches.map((m) => m.id),
    () =>
      queryClient.invalidateQueries({ queryKey: ["live-matches", universityId] }),
  );

  return (
    <div className={isStudent ? "min-h-screen bg-paper pt-[86px] max-md:pt-0" : ""}>
      {isStudent && <DashboardNav />}
      <main
        className={`mx-auto max-w-[900px] px-6 pb-24 max-md:px-4 ${
          isStudent ? "pt-[30px] max-md:pb-24 max-md:pt-5" : "pt-[130px]"
        }`}
      >
        <h2 className="mb-2 font-display text-4xl font-extrabold text-ink max-md:text-[28px]">
          Live now
        </h2>
        <p className="mb-7 text-secondary">
          Real matches, updated ball by ball.
        </p>

        {matchesQuery.isLoading ? (
          <p className="font-semibold text-secondary">Loading live matches…</p>
        ) : liveMatches.length === 0 ? (
          <section className="rounded-[20px] border border-line bg-white p-10 text-center">
            <h3 className="font-display text-2xl font-extrabold text-ink">
              Nothing live right now
            </h3>
            <p className="mx-auto mt-2 max-w-[440px] text-sm leading-relaxed text-secondary">
              {upcoming[0]
                ? `Next up: ${upcoming[0].teamA?.name} vs ${upcoming[0].teamB?.name}${
                    upcoming[0].venue ? ` at ${upcoming[0].venue}` : ""
                  }.`
                : "When a coordinator starts a match, it will appear here instantly."}
            </p>
          </section>
        ) : (
          <div className="space-y-5">
            {liveMatches.map((match) => (
              <LiveMatchCard key={match.id} match={match} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}