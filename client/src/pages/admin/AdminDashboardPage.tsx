import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  fetchAdminSports,
  fetchAdminTournaments,
  fetchCoordinatorAssignments,
  getAdminApiError,
} from "../../services/adminService";
import { useAppSelector } from "../../store/hooks";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";
const BUTTON = `inline-flex h-9 items-center justify-center rounded-lg px-3.5 text-[13px] font-bold transition-colors ${FOCUS}`;

const formatDate = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "Dates TBD";

const label = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replaceAll("_", " ");

function Panel({ title, to, action, children }: {
  title: ReactNode;
  to: string;
  action: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl bg-white p-4 sm:p-5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        {title}
        <Link to={to} className={`rounded text-[13px] font-bold text-primary hover:underline ${FOCUS}`}>{action} →</Link>
      </div>
      {children}
    </section>
  );
}

const Note = ({ children }: { children: ReactNode }) => (
  <p className="py-6 text-center text-sm text-secondary">{children}</p>
);

export default function AdminDashboardPage() {
  const { user } = useAppSelector((state) => state.auth);
  const universityId = user?.universityId ?? "";
  const firstName = user?.fullName?.split(" ")[0] ?? "Admin";
  const [view, setView] = useState<"recent" | "upcoming">("recent");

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
  const upcoming = tournaments.filter((t) => t.status === "PUBLISHED" || t.status === "DRAFT");
  const active = upcoming.length + tournaments.filter((t) => t.status === "IN_PROGRESS").length;
  const list = view === "recent" ? tournaments.slice(0, 5) : upcoming.slice(0, 5);
  const failed = [tournamentsQuery, sportsQuery, assignmentsQuery].filter((q) => q.isError);

  const stat = (q: { isLoading: boolean; isError: boolean }, value: number) =>
    q.isLoading ? "…" : q.isError ? "–" : value;

  const stats = [
    { name: "Tournaments", value: stat(tournamentsQuery, tournaments.length), to: "/admin/tournaments" },
    { name: "Active and upcoming", value: stat(tournamentsQuery, active), to: "/admin/tournaments" },
    { name: "Sports", value: stat(sportsQuery, sports.length) },
    { name: "Coordinators", value: stat(assignmentsQuery, assignments.length), to: "/admin/coordinators" },
  ];

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[clamp(22px,3.5vw,30px)] font-extrabold tracking-tight text-ink">Welcome back, {firstName}</h1>
          <p className="text-sm text-secondary">Your university sports at a glance.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/admin/coordinators" className={`${BUTTON} bg-white text-ink hover:text-primary`}>Assign coordinator</Link>
          <Link to="/admin/tournaments" className={`${BUTTON} bg-primary text-white hover:opacity-90`}>Create tournament</Link>
        </div>
      </header>

      {failed.length > 0 && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FDECEA] px-4 py-2.5 text-sm font-semibold text-live">
          {getAdminApiError(failed[0].error, "Unable to load university overview data.")}
          <button type="button" onClick={() => failed.forEach((q) => q.refetch())} className="cursor-pointer underline">Try again</button>
        </div>
      )}

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => {
          const body = (
            <>
              <p className="text-[13px] font-semibold text-secondary">{s.name}</p>
              <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-ink">{s.value}</p>
            </>
          );
          return s.to ? (
            <Link key={s.name} to={s.to} className={`rounded-2xl bg-white p-4 transition-colors hover:bg-soft ${FOCUS}`}>{body}</Link>
          ) : (
            <div key={s.name} className="rounded-2xl bg-white p-4">{body}</div>
          );
        })}
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
        <Panel
          to="/admin/tournaments"
          action="View all"
          title={
            <div role="group" aria-label="Tournament list" className="flex gap-1 rounded-lg bg-subtle p-0.5">
              {(["recent", "upcoming"] as const).map((v) => (
                <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`h-8 cursor-pointer rounded-md px-3 text-[13px] font-bold capitalize ${FOCUS} ${view === v ? "bg-white text-ink" : "text-secondary"}`}>
                  {v}
                </button>
              ))}
            </div>
          }
        >
          {tournamentsQuery.isLoading ? (
            <Note>Loading tournaments…</Note>
          ) : tournamentsQuery.isError ? (
            <Note>Tournaments couldn't be loaded.</Note>
          ) : list.length === 0 ? (
            <Note>{view === "recent" ? "No tournaments created yet." : "No upcoming tournaments."}</Note>
          ) : (
            <ul className="divide-y divide-line">
              {list.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">{t.name}</p>
                    <p className="text-xs text-secondary">
                      {label(t.format)} · {formatDate(t.startDate)}
                      {t.endDate ? ` to ${formatDate(t.endDate)}` : ""}
                    </p>
                    <p className="truncate text-xs text-secondary">{t.tournamentSports.map((ts) => ts.sport.name).join(", ")}</p>
                  </div>
                  <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-bold ${t.status === "IN_PROGRESS" ? "bg-[#FDECEA] text-live" : "bg-soft text-primary"}`}>{label(t.status)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <div className="min-w-0 space-y-4">
          <Panel to="/admin/coordinators" action="Manage" title={<h2 className="font-display text-base font-bold text-ink">Coordinators</h2>}>
            {assignmentsQuery.isLoading ? (
              <Note>Loading assignments…</Note>
            ) : assignmentsQuery.isError ? (
              <Note>Assignments couldn't be loaded.</Note>
            ) : assignments.length === 0 ? (
              <Note>No active coordinators yet.</Note>
            ) : (
              <ul className="divide-y divide-line">
                {assignments.slice(0, 4).map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-ink">{a.coordinator.fullName}</p>
                      <p className="truncate text-xs text-secondary">{a.coordinator.email}</p>
                    </div>
                    <span className="shrink-0 rounded-md bg-subtle px-2 py-0.5 text-xs font-bold text-secondary">{a.sport.name}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <section className="rounded-2xl bg-white p-4 sm:p-5">
            <h2 className="mb-3 font-display text-base font-bold text-ink">University sports</h2>
            {sportsQuery.isLoading ? (
              <Note>Loading sports…</Note>
            ) : sportsQuery.isError ? (
              <Note>Sports couldn't be loaded.</Note>
            ) : sports.length === 0 ? (
              <Note>No active sports configured yet.</Note>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {sports.map((s) => (
                  <li key={s.id} className="rounded-lg bg-subtle px-2.5 py-1 text-[13px] font-semibold text-ink">{s.name}</li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}