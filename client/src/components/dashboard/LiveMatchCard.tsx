import { Link } from "react-router-dom";
import type { MatchSummary } from "../../types/dashboard.ts";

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

  return (
    <section className="rounded-2xl bg-gradient-to-br from-deep to-primary p-[22px] text-[#DCE8FF]">
      <h2 className="mb-3.5 flex items-center gap-2.5 font-display text-base font-bold text-white">
        <span className="rounded-full bg-live px-2.5 py-[3px] text-[11px] font-extrabold tracking-[.1em]">LIVE</span>
        {match.tournament?.name ?? "Live match"}
      </h2>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3.5">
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
          <p className="mt-2.5 text-center font-bold text-white">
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
      <Link to="/live" className="btn mt-4 !bg-white !text-deep hover:!bg-soft">
        Follow live score
      </Link>
    </section>
  );
}
