import { Link } from "react-router-dom";
import FaqAccordion from "../components/UI/FaqAccordion";
import { aboutFaqs, aboutProblems, aboutRoles } from "../data/about";

export default function AboutPage() {
  return (
    <main className="mx-auto max-w-[900px] px-6 pb-24 pt-[130px] max-md:px-4">
      <p className="text-[13px] font-extrabold uppercase tracking-[0.14em] text-primary">
        About SportsHub
      </p>
      <h1 className="mt-3 font-display text-[44px] font-extrabold leading-[1.08] tracking-tight text-ink max-md:text-[32px]">
        A scorebook became a system.
      </h1>
      <p className="mt-5 max-w-[680px] text-[17px] leading-relaxed text-secondary">
        Campus sport runs on WhatsApp forwards and paper scorebooks — then the
        fest ends and the records vanish. SportsHub keeps the whole story:
        tournaments, teams, fixtures and live ball-by-ball scoring in one
        proper platform, for every sport on campus.
      </p>

      <section className="mt-14">
        <h2 className="font-display text-[28px] font-extrabold tracking-tight text-ink">
          The problem we are solving
        </h2>
        <div className="mt-6 grid grid-cols-2 gap-4 max-md:grid-cols-1">
          {aboutProblems.map((item) => (
            <article
              key={item.title}
              className="rounded-2xl border border-line bg-white p-6"
            >
              <h3 className="font-display text-[17px] font-extrabold text-ink">
                {item.title}
              </h3>
              <p className="mt-2 text-[15px] leading-relaxed text-secondary">
                {item.text}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-14 rounded-[20px] bg-night p-8 text-white max-md:p-6">
        <p className="text-[13px] font-extrabold uppercase tracking-[0.14em] text-hero-accent">
          Our vision
        </p>
        <h2 className="mt-3 font-display text-[30px] font-extrabold leading-tight max-md:text-[24px]">
          Every campus sport. Every student. One proper platform.
        </h2>
        <p className="mt-4 max-w-[640px] leading-relaxed text-night-body">
          We believe a university match deserves the same respect as a
          professional one — scored live, followed by anyone, and remembered
          forever. Cricket is where we start. Every ground on campus is where
          we are going.
        </p>
      </section>

      <section className="mt-14">
        <h2 className="font-display text-[28px] font-extrabold tracking-tight text-ink">
          Different role, different ecosystem
        </h2>
        <div className="mt-6 grid grid-cols-2 gap-4 max-md:grid-cols-1">
          {aboutRoles.map((role) => (
            <article
              key={role.title}
              className="rounded-2xl border border-line bg-white p-6"
            >
              <h3 className="font-display text-[17px] font-extrabold text-primary">
                {role.title}
              </h3>
              <p className="mt-2 text-[15px] leading-relaxed text-secondary">
                {role.text}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-10">
        <FaqAccordion items={aboutFaqs} />
      </section>

      
    </main>
  );
}