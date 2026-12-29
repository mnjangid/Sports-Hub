import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  fetchAdminSports,
  fetchAdminTournaments,
  fetchCoordinatorAssignments,
  getAdminApiError,
} from "../../services/adminService";
import { useAppSelector } from "../../store/hooks";

function formatDate(iso: string | null) {
  if (!iso) return "Dates TBD";
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function AdminDashboardPage() {
  const { user } = useAppSelector((state) => state.auth);
  const universityId = user?.universityId ?? "";
  const firstName = user?.fullName?.split(" ")[0] ?? "Admin";

  const tournamentsQuery = useQuery({
    queryKey: ["admin-tournaments", universityId],
    queryFn: () => fetchAdminTournaments(universityId),
    enabled: Boolean(universityId),
  });

  const sportsQuery = useQuery({
    queryKey: ["admin-sports", universityId],
    queryFn: () => fetchAdminSports(universityId),
    enabled: Boolean(universityId),
  });

  const assignmentsQuery = useQuery({
    queryKey: ["admin-coordinator-assignments", universityId],
    queryFn: fetchCoordinatorAssignments,
    enabled: Boolean(universityId),
  });

  const tournaments = tournamentsQuery.data ?? [];
  const sports = sportsQuery.data ?? [];
  const assignments = assignmentsQuery.data ?? [];

  const activeOrUpcoming = tournaments.filter(
    (t) =>
      t.status === "IN_PROGRESS" ||
      t.status === "PUBLISHED" ||
      t.status === "DRAFT",
  );

  const recentTournaments = tournaments.slice(0, 5);
  const upcomingTournaments = tournaments
    .filter((t) => t.status === "PUBLISHED" || t.status === "DRAFT")
    .slice(0, 4);

  const summaryCards = [
    {
      label: "Total Tournaments",
      value: tournamentsQuery.isLoading ? "…" : tournaments.length,
      note: "University tournaments",
    },
    {
      label: "Active / Upcoming",
      value: tournamentsQuery.isLoading ? "…" : activeOrUpcoming.length,
      note: "Draft, published & live",
    },
    {
      label: "Available Sports",
      value: sportsQuery.isLoading ? "…" : sports.length,
      note: "Active campus sports",
    },
    {
      label: "Assigned Coordinators",
      value: assignmentsQuery.isLoading ? "…" : assignments.length,
      note: "Active sport assignments",
    },
  ];

  const isLoading = tournamentsQuery.isLoading || sportsQuery.isLoading;
  const hasError =
    tournamentsQuery.isError || sportsQuery.isError || assignmentsQuery.isError;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[30px] font-extrabold tracking-tight text-ink max-md:text-[25px]">
            Welcome back, {firstName}
          </h1>
          <p className="mt-1 text-secondary">
            Manage university tournaments, sports, and sport coordinators.
          </p>
        </div>
        <Link
          to="/admin/tournaments"
          className="btn btn-primary !px-5 !py-2.5 !text-sm"
        >
          + Create Tournament
        </Link>
      </div>

      {hasError && (
        <div
          role="alert"
          className="rounded-xl border border-live/20 bg-[#FDECEA] px-4 py-3 text-sm font-semibold text-live"
        >
          {getAdminApiError(
            tournamentsQuery.error ??
              sportsQuery.error ??
              assignmentsQuery.error,
            "Unable to load university overview data.",
          )}
        </div>
      )}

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
            <p className="mt-1 text-xs font-semibold text-secondary">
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
          <Link
            to="/admin/tournaments"
            className="btn btn-primary !px-4 !py-2.5 !text-sm"
          >
            Manage Tournaments
          </Link>
          <Link
            to="/admin/coordinators"
            className="btn btn-outline !px-4 !py-2.5 !text-sm"
          >
            Assign Coordinator
          </Link>
        </div>
      </section>

      <div className="grid grid-cols-[1.55fr_1fr] gap-[18px] max-lg:grid-cols-1">
        <div className="space-y-[18px]">
          {/* Recently Created Tournaments */}
          <section className="rounded-2xl border border-line bg-white p-[22px]">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-ink">
                Recently created tournaments
              </h2>
              <Link
                to="/admin/tournaments"
                className="text-xs font-bold text-primary hover:text-primary-hover"
              >
                View all &rarr;
              </Link>
            </div>

            {isLoading ? (
              <p className="text-sm text-secondary">Loading tournaments…</p>
            ) : recentTournaments.length === 0 ? (
              <p className="text-sm text-secondary">
                No tournaments created yet. Create your first tournament to get started.
              </p>
            ) : (
              <div className="divide-y divide-line">
                {recentTournaments.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="font-display text-[15px] font-bold text-ink">
                        {t.name}
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-secondary">
                        {t.format.replaceAll("_", " ")} ·{" "}
                        {formatDate(t.startDate)}
                        {t.endDate ? ` – ${formatDate(t.endDate)}` : ""}
                      </p>
                      {t.tournamentSports.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {t.tournamentSports.map((ts) => (
                            <span
                              key={ts.id}
                              className="rounded-full bg-soft px-2.5 py-0.5 text-[11px] font-extrabold text-primary"
                            >
                              {ts.sport.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="rounded-full bg-subtle px-2.5 py-1 text-xs font-extrabold text-secondary">
                      {t.status.replaceAll("_", " ")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Upcoming Tournaments */}
          <section className="rounded-2xl border border-line bg-white p-[22px]">
            <h2 className="mb-3.5 font-display text-base font-bold text-ink">
              Upcoming tournaments
            </h2>
            {isLoading ? (
              <p className="text-sm text-secondary">Loading upcoming tournaments…</p>
            ) : upcomingTournaments.length === 0 ? (
              <p className="text-sm text-secondary">
                No upcoming tournaments scheduled.
              </p>
            ) : (
              <div className="divide-y divide-line">
                {upcomingTournaments.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="text-sm font-bold text-ink">{t.name}</p>
                      <p className="text-xs text-secondary">
                        Starts {formatDate(t.startDate)}
                      </p>
                    </div>
                    <span className="chip">{t.status}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right column: Sports & Coordinator Assignments */}
        <div className="space-y-[18px]">
          <section className="rounded-2xl border border-line bg-white p-[22px]">
            <h2 className="mb-3.5 font-display text-base font-bold text-ink">
              University sports
            </h2>
            {sportsQuery.isLoading ? (
              <p className="text-sm text-secondary">Loading sports…</p>
            ) : sports.length === 0 ? (
              <p className="text-sm text-secondary">
                No active sports configured for this university yet.
              </p>
            ) : (
              <div className="divide-y divide-line">
                {sports.map((sport) => (
                  <div
                    key={sport.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <span className="text-sm font-bold text-ink">
                      {sport.name}
                    </span>
                    <span className="chip">{sport.status}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-line bg-white p-[22px]">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-ink">
                Recent coordinator assignments
              </h2>
              <Link
                to="/admin/coordinators"
                className="text-xs font-bold text-primary hover:text-primary-hover"
              >
                Manage &rarr;
              </Link>
            </div>
            {assignmentsQuery.isLoading ? (
              <p className="text-sm text-secondary">Loading assignments…</p>
            ) : assignments.length === 0 ? (
              <p className="text-sm text-secondary">
                No active coordinator assignments yet.
              </p>
            ) : (
              <div className="divide-y divide-line">
                {assignments.slice(0, 5).map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ink">
                        {a.coordinator.fullName}
                      </p>
                      <p className="truncate text-xs text-secondary">
                        {a.coordinator.email}
                      </p>
                    </div>
                    <span className="chip shrink-0">{a.sport.name}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
