import { Link } from "react-router-dom";

export default function JoinCta() {
  return (
    <section className="pb-24">
      <div className="wrap">
        <div className="rounded-3xl bg-night px-10 py-[72px] text-center max-md:px-6 max-md:py-[52px]">
          <h2 className="font-display text-[clamp(34px,4.4vw,56px)] font-extrabold leading-[1.08] text-white">
            Join this long <em className="text-night-accent">journey.</em>
          </h2>
          <p className="mx-auto mb-[34px] mt-5 max-w-[540px] text-[17px] leading-relaxed text-night-body">
            From a paper scorebook to a system for every campus sport — be part of
            where SportsHub goes next. Log in and bring your tournament with you.
          </p>
          <div className="flex flex-wrap justify-center gap-3.5">
            <Link to="/login" className="btn btn-white">Log in</Link>
            <Link to="/register" className="btn btn-outline-w">Create account</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
