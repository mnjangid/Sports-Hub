import type { MatchSummary } from "../../types/dashboard";
import {ExternalLinkIcon} from "../UI/external-link-icon";

const overs = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;

export default function LiveMatchCard({ match }: { match: MatchSummary }) {
  const innings = match.innings ?? [];
  const first = innings[0];
  const second = innings[1];
  const teamName = (id: string) =>
    id === match.teamAId ? match.teamA?.name ?? "Team A" : match.teamB?.name ?? "Team B";
  const chase = first && second ? first.totalRuns + 1 - second.totalRuns : null;
  const progress =
    first && second && first.totalRuns > 0
      ? Math.min(100, Math.round((second.totalRuns / (first.totalRuns + 1)) * 100))
      : 0;

  const sport = match.tournamentSport?.sport?.name?.toLowerCase() ?? "cricket";
  const shade = ["cricket", "football", "basketball", "kabaddi"].includes(sport)
    ? `/images/shade-${sport}.webp`
    : "/images/shade-cricket.webp";

  return (
    <section className="relative flex min-h-[240px] flex-col overflow-hidden rounded-2xl bg-[#071A45] p-[22px] text-[#DCE8FF]">
      <img src={shade} alt="" className="absolute inset-0 h-full w-full object-cover object-right" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#051438]/90 via-[#072052]/55 to-[#0B3B91]/10" />
      <div className="relative flex flex-1 flex-col">
        <h2 className="mb-3.5 flex items-center gap-2.5 font-display text-base font-bold text-white">
          <span className="rounded-full bg-live px-2.5 py-[3px] text-[11px] font-extrabold tracking-[.1em]">LIVE</span>
          {match.tournament?.name ?? "Live match"}
        </h2>
        <div className="mt-auto grid max-w-[520px] grid-cols-[1fr_auto_1fr] items-center gap-3.5">
          {[first, second].map((inn, i) => (
            <div key={i} className={i === 0 ? "text-center" : "order-3 text-center"}>
              <div className="text-[15px] font-bold text-white">
                {inn ? teamName(inn.battingTeamId) : i === 0 ? match.teamA?.name : match.teamB?.name}
              </div>
              <div className="font-display text-[34px] font-extrabold leading-tight text-white max-md:text-[28px]">
                {inn ? `${inn.totalRuns}/${inn.wickets}` : "Yet to bat"}
              </div>
              <div className="text-[13px] text-[#B9CFF5]">{inn ? `${overs(inn.totalBalls)} overs` : ""}</div>
            </div>
          ))}
          <div className="order-2 font-display font-extrabold text-[#8FB2F2]">VS</div>
        </div>
        {chase !== null && chase > 0 && (
          <>
            <p className="mt-2.5 max-w-[520px] text-center font-bold text-white">
              {teamName(second.battingTeamId)} need {chase} runs to win
            </p>
            <div className="mb-1.5 mt-3.5 h-[7px] overflow-hidden rounded-full bg-white/20">
              <i className="block h-full rounded-full bg-white" style={{ width: `${progress}%` }} />
            </div>
          </>
        )}
        <div className="flex justify-between text-[12.5px] text-[#B9CFF5]">
          <span>{match.venue ?? ""}</span>
          <span>{second ? "Chase in progress" : "First innings"}</span>
        </div>
        <div className="mt-4 flex items-center justify-between">
          <button
            type="button"
            aria-label="Get notified about this match"
            title="Get notified about the result"
            className="flex h-10 w-10 items-center justify-center rounded-full text-white transition hover:bg-white/15"
            onClick={() => {
              // Match notifications come later.
            }}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 stroke-current" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" />
              <path d="M10.3 21a2 2 0 0 0 3.4 0" />
            </svg>
          </button>
          <button
            type="button"
            className="group flex items-center gap-1.5 text-[15px] font-bold text-white transition
             cursor-pointer"
            onClick={() => {
              // Match detail page comes later.
            }}
          >
            Details
            {/* <svg viewBox="0 0 24 24" className="h-4 w-4 stroke-current" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg> */}
            <ExternalLinkIcon size={16} />
          </button>
        </div>
      </div>
    </section>
  );
}