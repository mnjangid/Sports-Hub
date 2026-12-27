import type { MatchSummary, TeamSummary, TournamentSummary } from "../../types/dashboard.ts";

const card = "rounded-2xl border border-line bg-white p-[22px]";
const heading = "mb-3.5 font-display text-base font-bold text-ink";
const pill = "whitespace-nowrap rounded-full bg-soft px-2.5 py-1 text-xs font-extrabold text-primary";
const pillGrey = "whitespace-nowrap rounded-full bg-subtle px-2.5 py-1 text-xs font-extrabold text-secondary";

function Row({ title, sub, badge, grey }: { title: string; sub: string; badge: string; grey?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line py-[13px] last:border-0 last:pb-0.5">
      <div>
        <b className="text-[15px] text-ink">{title}</b>
        <span className="mt-0.5 block text-[13px] text-secondary">{sub}</span>
      </div>
      <span className={grey ? pillGrey : pill}>{badge}</span>
    </div>
  );
}

const matchTitle = (m: MatchSummary) => `${m.teamA?.name ?? "Team A"} vs ${m.teamB?.name ?? "Team B"}`;
const when = (m: MatchSummary) =>
  m.scheduledAt
    ? new Date(m.scheduledAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
    : "";

export function ComingUp({ matches, myTeamId }: { matches: MatchSummary[]; myTeamId?: string }) {
  const upcoming = matches.filter((m) => m.status === "SCHEDULED").slice(0, 2);
  const results = matches.filter((m) => m.status === "COMPLETED").slice(0, 1);
  return (
    <section className={card}>
      <h2 className={heading}>Coming up for you</h2>
      {upcoming.length === 0 && results.length === 0 && (
        <p className="text-sm text-secondary">No fixtures yet. New matches will appear here.</p>
      )}
      {upcoming.map((m) => (
        <Row
          key={m.id}
          title={matchTitle(m)}
          sub={`${when(m)}${m.venue ? ` · ${m.venue}` : ""} · ${m.tournament?.name ?? ""}`}
          badge={myTeamId && (m.teamAId === myTeamId || m.teamBId === myTeamId) ? "Your match" : "Fixture"}
        />
      ))}
      {results.map((m) => (
        <Row key={m.id} title={matchTitle(m)} sub={m.resultDescription ?? "Completed"} badge="Result" grey />
      ))}
    </section>
  );
}

export function NoticesCard() {
  // Needs a notices API on the backend (Notice model exists, no route yet).
  return (
    <section className={card}>
      <h2 className={heading}>Notices</h2>
      <p className="text-sm leading-relaxed text-secondary">
        University and tournament notices will appear here once the notices API is live.
      </p>
    </section>
  );
}

export function MyTeamCard({
  team, memberCount, liveCount, upcomingCount,
}: {
  team: TeamSummary | null; memberCount: number; liveCount: number; upcomingCount: number;
}) {
  if (!team) {
    return (
      <section className={card}>
        <h2 className={heading}>My team</h2>
        <p className="text-sm leading-relaxed text-secondary">
          You are not in a team yet. When a coordinator adds you to a squad, it will show here.
        </p>
      </section>
    );
  }
  const crest = team.name.split(" ")[0].slice(0, 3).toUpperCase();
  return (
    <section className={card}>
      <p className="text-[11.5px] font-extrabold uppercase tracking-[.12em] text-muted">My team</p>
      <div className="mt-2.5 flex items-center gap-3.5">
        <span className="flex h-12 w-12 items-center justify-center rounded-[13px] bg-soft font-display font-extrabold text-primary">
          {crest}
        </span>
        <div>
          <h2 className="font-display text-base font-bold text-ink">{team.name}</h2>
          <span className="text-[13.5px] text-secondary">Cricket · {memberCount} players</span>
        </div>
      </div>
      <div className="mt-3.5 grid grid-cols-3 gap-2.5">
        {[
          [String(liveCount), "Playing now"],
          [String(upcomingCount), "Upcoming"],
          ["—", "Position"],
        ].map(([value, label]) => (
          <div key={label} className="rounded-xl bg-subtle p-3 text-center">
            <b className="block font-display text-xl text-ink">{value}</b>
            <span className="text-xs font-bold text-muted">{label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function TournamentSnapshot({ tournaments }: { tournaments: TournamentSummary[] }) {
  const soon = ["Football", "Basketball", "Kabaddi"];
  return (
    <section className={card}>
      <h2 className={heading}>Tournament snapshot</h2>
      {tournaments.slice(0, 3).map((t) => (
        <Row
          key={t.id}
          title={t.name}
          sub={`${t.format.replaceAll("_", " ")} · ${t.status.replaceAll("_", " ")}`}
          badge={t.status === "IN_PROGRESS" ? "Live" : t.status}
          grey={t.status !== "IN_PROGRESS"}
        />
      ))}
      {soon.map((sport) => (
        <Row key={sport} title={sport} sub="Coming soon" badge="Soon" grey />
      ))}
    </section>
  );
}

export function RecordCard() {
  return (
    <section className={card}>
      <h2 className={heading}>Your record</h2>
      <p className="text-sm leading-relaxed text-secondary">
        Your batting and bowling numbers will build up here as matches are scored — every
        innings, kept for good.
      </p>
    </section>
  );
}
