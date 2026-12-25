const placeholderTournaments = [
  {
    id: "placeholder-1",
    title: "Inter-Department Cricket Championship",
    sport: "Cricket",
    format: "League & Knockout",
    status: "Upcoming",
  },
  {
    id: "placeholder-2",
    title: "Annual University Sports Fest",
    sport: "Cricket • Football • Basketball",
    format: "Multi-Sport",
    status: "Scheduled",
  },
  {
    id: "placeholder-3",
    title: "Spring T20 Varsity Cup",
    sport: "Cricket",
    format: "Group Stage",
    status: "Draft",
  },
];

export function HomePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      {/* Welcome Hero */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-10">
        <div className="max-w-3xl">
          <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold tracking-wide text-emerald-800 uppercase">
            Multi-University Sports Platform
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            University Tournaments &amp; Live Cricket Scoring, Built for Campus Athletics
          </h1>
          <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
            Welcome to Sports-Hub. Organize multi-sport university tournaments,
            manage team rosters cleanly across sports, and follow ball-by-ball
            Cricket matches with verified scorecards.
          </p>

          <div className="mt-8 grid gap-4 border-t border-slate-100 pt-6 sm:grid-cols-3">
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Multi-Sport Ready
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Run multiple sports inside a single university tournament.
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Cricket-First Live Scoring
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Ball-by-ball deliveries, extras, dismissals, and audit history.
              </p>
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                University Scoped
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Dedicated schedules, teams, and rosters per campus.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Upcoming Tournaments Placeholder */}
      <section id="upcoming-tournaments" className="mt-10">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Upcoming Tournaments
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Published university tournaments and match schedules will appear here.
            </p>
          </div>
          <span className="inline-flex w-fit items-center rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600">
            Preview Layout
          </span>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {placeholderTournaments.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                    {item.sport}
                  </span>
                  <span className="text-xs font-semibold text-emerald-700">
                    {item.status}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-semibold text-slate-900">
                  {item.title}
                </h3>
                <p className="mt-1 text-sm text-slate-500">{item.format}</p>
              </div>

              <div className="mt-5 border-t border-slate-100 pt-3 text-xs font-medium text-slate-400">
                Tournament directory connecting in next step
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
