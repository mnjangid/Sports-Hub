import { useState } from "react";
import { Link } from "react-router-dom";
import FaqAccordion from "../components/UI/FaqAccordion";
import { aboutFaqs, aboutProblems, aboutRoles } from "../data/about";

const over = ["1", "4", "0", "2", "W", "6"];
const heading =
  "text-balance font-display text-[clamp(28px,3.6vw,44px)] font-extrabold leading-[1.1] tracking-tight text-ink";

export default function AboutPage() {
  const [active, setActive] = useState(0);
  const role = aboutRoles[active];

  return (
    <main className="pb-24 pt-[140px] max-md:pt-[112px]">
      <div className="mx-auto max-w-[1120px] px-6 max-md:px-4">
        {/* Hero */}
        <header>
          <h1 className="max-w-[900px] text-balance font-display text-[clamp(40px,7.5vw,92px)] font-extrabold leading-[1] tracking-[-0.035em] text-ink">
            A scorebook became a system.
          </h1>
          <div className="mt-10 grid grid-cols-[1.2fr_.8fr] items-end gap-12 max-md:mt-7 max-md:grid-cols-1 max-md:gap-8">
            <p className="max-w-[580px] text-pretty text-[19px] leading-relaxed text-secondary max-md:text-[16px]">
              Campus sport runs on WhatsApp forwards and paper scorebooks — then the
              fest ends and the records vanish. SportsHub keeps the whole story:
              tournaments, teams, fixtures and live ball-by-ball scoring in one
              proper platform, for every sport on campus.
            </p>
            <Link
              to="/"
              className="justify-self-end rounded-full bg-ink px-7 py-3.5 text-[15px] font-bold text-white transition-colors hover:bg-primary max-md:justify-self-start"
            >
              Explore SportsHub
            </Link>
          </div>

          {/* One over, as it appears on the platform */}
          {/* <figure className="mt-14 rounded-[28px] bg-night px-8 py-10 max-md:mt-10 max-md:px-4 max-md:py-7">
            <div className="flex justify-between gap-2">
              {over.map((ball, i) => (
                <span
                  key={i}
                  className={`grid aspect-square w-full max-w-[104px] place-items-center rounded-full font-display text-[clamp(16px,3.4vw,36px)] font-extrabold text-white ${
                    ball === "W" ? "bg-live" : ball === "4" || ball === "6" ? "bg-primary" : "border border-white/20"
                  }`}
                >
                  {ball}
                </span>
              ))}
            </div>
            <figcaption className="mt-6 text-center text-[14px] text-night-soft">
              A sample over: every ball recorded, and kept.
            </figcaption>
          </figure> */}
        </header>

        {/* Problems */}
        <section className="mt-28 grid grid-cols-[.8fr_1.2fr] gap-12 max-md:mt-16 max-md:grid-cols-1 max-md:gap-6">
          <h2 className={`${heading} self-start md:sticky md:top-[120px]`}>
            The problem we are solving
          </h2>
          <div className="border-t border-line">
            {aboutProblems.map((item) => (
              <article key={item.title} className="group border-b border-line py-8 max-md:py-6">
                <h3 className="font-display text-[22px] font-extrabold tracking-tight text-ink transition-colors group-hover:text-primary max-md:text-[19px]">
                  {item.title}
                </h3>
                <p className="mt-2.5 max-w-[560px] text-[16px] leading-relaxed text-secondary">
                  {item.text}
                </p>
              </article>
            ))}
          </div>
        </section>
      </div>

      {/* Vision */}
      <section className="mt-28 bg-night py-28 text-white max-md:mt-16 max-md:py-16">
        <div className="mx-auto max-w-[1120px] px-6 max-md:px-4">
          <p className="text-[15px] font-bold text-hero-accent">Our vision</p>
          <h2 className="mt-5 max-w-[920px] text-balance font-display text-[clamp(32px,5.4vw,68px)] font-extrabold leading-[1.06] tracking-[-0.03em] text-white">
            Every campus sport. Every student. One proper platform.
          </h2>
          <p className="mt-8 max-w-[600px] text-[17px] leading-relaxed text-night-body">
            We believe a university match deserves the same respect as a
            professional one — scored live, followed by anyone, and remembered
            forever. Cricket is where we start. Every ground on campus is where
            we are going.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-[1120px] px-6 max-md:px-4">
        {/* Roles */}
        <section className="mt-28 max-md:mt-16">
          <h2 className={heading}>Different role, different ecosystem</h2>
          <div className="mt-10 grid grid-cols-[.8fr_1.2fr] gap-12 max-md:mt-6 max-md:grid-cols-1 max-md:gap-4">
            <div className="flex flex-col gap-1 max-md:flex-row max-md:flex-wrap max-md:gap-2">
              {aboutRoles.map((r, i) => (
                <button
                  key={r.title}
                  type="button"
                  aria-pressed={i === active}
                  onClick={() => setActive(i)}
                  className={`cursor-pointer rounded-full px-6 py-3.5 text-left font-display text-[17px] font-extrabold transition-colors max-md:px-4 max-md:py-2 max-md:text-[14px] ${
                    i === active ? "bg-ink text-white" : "text-muted hover:bg-subtle hover:text-ink"
                  }`}
                >
                  {r.title}
                </button>
              ))}
            </div>
            <article
              aria-live="polite"
              className="flex min-h-[300px] flex-col justify-end rounded-[28px] bg-soft p-10 max-md:min-h-[220px] max-md:p-6"
            >
              <h3 className="font-display text-[clamp(28px,4vw,48px)] font-extrabold tracking-tight text-primary">
                {role.title}
              </h3>
              <p className="mt-4 max-w-[520px] text-[19px] leading-relaxed text-ink max-md:text-[16px]">
                {role.text}
              </p>
            </article>
          </div>
        </section>

        <section className="mx-auto mt-28 max-w-[820px] max-md:mt-16">
          <FaqAccordion items={aboutFaqs} />
        </section>
      </div>
    </main>
  );
}