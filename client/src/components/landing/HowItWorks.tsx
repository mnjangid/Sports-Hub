import { useEffect, useRef, useState, type ReactNode } from "react";
import { scrollToTarget } from "../../hooks/useLenis";

interface Step {
  no: string;
  title: string;
  text: string;
  screen: ReactNode;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-line py-2 text-[14px] last:border-0 max-md:py-1.5 max-md:text-xs">
      <span className="text-muted">{label}</span>
      <b className="font-display text-ink">{value}</b>
    </div>
  );
}

const eyebrow =
  "text-[11px] font-extrabold uppercase tracking-[.16em] text-primary max-md:text-[9px]";
const screenTitle =
  "mb-1 mt-1.5 font-display text-[26px] font-extrabold leading-tight tracking-tight text-ink max-md:text-base";
const screenSub = "mb-3 text-sm text-muted max-md:mb-1.5 max-md:text-xs";
const bigNumber =
  "mt-1.5 font-display text-[56px] font-extrabold leading-none tracking-tight text-ink tabular-nums max-md:text-[32px]";

const steps: Step[] = [
  {
    no: "CREATE",
    title: "Create the tournament.",
    text: "Admin sets up the tournament, adds sports, and assigns a coordinator to each one. No spreadsheets, no group-chat chaos.",
    screen: (
      <>
        <p className={eyebrow}>Tournament</p>
        <h4 className={screenTitle}>Inter-Department Cricket Cup</h4>
        <p className={screenSub}>IIT Jodhpur · 2027 season</p>
        <Row label="Sport" value="Cricket" />
        <Row label="Coordinator" value="Assigned ✓" />
        <Row label="Teams registered" value="8" />
      </>
    ),
  },
  {
    no: "TEAMS",
    title: "Build the teams.",
    text: "Coordinators create teams, search students and build squads with captains — every player linked to their real profile.",
    screen: (
      <>
        <p className={eyebrow}>Squad</p>
        <h4 className={screenTitle}>CSE Titans</h4>
        <p className={screenSub}>15 players · Captain assigned</p>
        <div className="mb-2 flex">
          {["SS", "MJ", "AK", "RP", "+11"].map((a) => (
            <span
              key={a}
              className="-ml-2 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-soft text-xs font-extrabold text-primary first:ml-0 max-md:h-6 max-md:w-6 max-md:text-[10px]"
            >
              {a}
            </span>
          ))}
        </div>
        <Row label="Opening pair" value="Set" />
        <Row label="Next match" value="Sat · 9:00 AM" />
      </>
    ),
  },
  {
    no: "LIVE",
    title: "Score it live.",
    text: "Ball by ball from the boundary. Every run, wicket and extra updates on every phone in the university, instantly.",
    screen: (
      <>
        <p className="flex items-center text-[11px] font-extrabold uppercase tracking-[.16em] text-live max-md:text-[9px]">
          <span className="mr-2 inline-block h-2 w-2 animate-pulse rounded-full bg-live" />
          Live now
        </p>
        <div className={bigNumber}>
          186<span className="text-muted">/4</span>
        </div>
        <p className="mb-3 mt-1.5 text-sm text-muted max-md:mb-1.5 max-md:text-xs">
          CSE Titans need <b className="text-ink">24 off 18</b> balls
        </p>
        <div className="mb-2 flex gap-2">
          {["1", "4", "0", "2", "W", "6"].map((b, i) => (
            <span
              key={i}
              className={`flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-extrabold max-md:h-6 max-md:w-6 max-md:text-[11px] ${
                b === "4" ? "bg-primary text-white" : b === "W" ? "bg-live text-white" : "bg-subtle text-ink"
              }`}
            >
              {b}
            </span>
          ))}
        </div>
        <Row label="Striker" value="54* (31)" />
      </>
    ),
  },
  {
    no: "FOREVER",
    title: "Records stay forever.",
    text: "Results, scorecards and player records stay on SportsHub season after season — not lost in a paper scorebook.",
    screen: (
      <>
        <p className={eyebrow}>Season archive</p>
        <div className={bigNumber}>128</div>
        <p className="mb-3 mt-1.5 text-sm text-muted max-md:mb-1.5 max-md:text-xs">
          matches recorded this season
        </p>
        <div className="mb-2 h-2 overflow-hidden rounded-full bg-subtle">
          <i className="block h-full w-[82%] rounded-full bg-gradient-to-r from-primary to-[#7FB0FF]" />
        </div>
        <Row label="Top scorer" value="412 runs" />
        <Row label="Best bowling" value="5/18" />
      </>
    ),
  },
];

const N = steps.length;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/* Direct children of the active layer rise in one after another (about 1s in total). */
const css = `
@keyframes hiw-rise { from { opacity: 0; transform: translateY(10px); } }
.hiw-on > * { animation: hiw-rise .6s cubic-bezier(.22,1,.36,1) backwards; }
.hiw-on > :nth-child(2) { animation-delay: 80ms; }
.hiw-on > :nth-child(3) { animation-delay: 160ms; }
.hiw-on > :nth-child(n+4) { animation-delay: 240ms; }
@media (prefers-reduced-motion: reduce) { .hiw-on > * { animation: none; } }
`;

/* Old layer leaves fast, new one follows, so two texts never sit on top of each other. */
const layer = (on: boolean) =>
  `absolute inset-0 transition-[opacity,visibility] motion-reduce:transition-none ${
    on ? "hiw-on visible opacity-100 delay-200 duration-[400ms]" : "invisible opacity-0 duration-200"
  }`;

export default function HowItWorks() {
  const ref = useRef<HTMLElement>(null);
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const [active, setActive] = useState(0);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const total = el.offsetHeight - window.innerHeight;
      const p = clamp01(-el.getBoundingClientRect().top / total) * N;
      bars.current.forEach((bar, i) => {
        if (bar) bar.style.transform = `scaleX(${clamp01(p - i)})`;
      });
      setActive(Math.min(N - 1, Math.floor(p)));
    };
    // Runs only when something moves, at most once per frame.
    const request = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", request);
    };
  }, []);

  const goTo = (i: number) => {
    const el = ref.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    scrollToTarget(top + ((i + 0.5) / N) * (el.offsetHeight - window.innerHeight));
  };

  return (
    <section id="journey" ref={ref} className="h-[280vh]">
      <style>{css}</style>
      <div className="sticky top-0 flex h-[100svh] items-center overflow-hidden max-md:items-start">
        <div className="wrap grid w-full grid-cols-[.8fr_1.2fr] items-center gap-9 max-md:h-full max-md:grid-cols-1 max-md:content-start max-md:gap-3.5 max-md:pt-[22px]">
          <div>
            <h2 className="mb-7 font-display text-[clamp(30px,3.4vw,44px)] font-extrabold text-ink max-md:mb-3.5">
              One thing <em className="text-primary">led to another.</em>
            </h2>
            <div className="relative min-h-[260px] max-md:min-h-[190px]">
              {steps.map((s, i) => (
                <div key={s.no} className={layer(i === active)}>
                  <span className="block text-[13px] font-extrabold tracking-[.14em] text-primary">
                    {s.no}
                  </span>
                  <h3 className="my-3 text-balance font-display text-[clamp(28px,3.4vw,46px)] font-extrabold leading-[1.08] tracking-tight text-ink">
                    {s.title}
                  </h3>
                  <p className="max-w-[430px] text-pretty text-[17px] leading-relaxed text-secondary max-md:text-[15px]">
                    {s.text}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-5 flex gap-2 max-md:mt-1">
              {steps.map((s, i) => (
                <button
                  key={s.no}
                  type="button"
                  onClick={() => goTo(i)}
                  aria-label={s.title}
                  aria-current={i === active ? "step" : undefined}
                  className="cursor-pointer py-3"
                >
                  <span className="block h-1 w-[44px] overflow-hidden rounded-full bg-progress-track">
                    <span
                      ref={(el) => {
                        bars.current[i] = el;
                      }}
                      className="block h-full origin-left rounded-full bg-primary [transform:scaleX(0)]"
                    />
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="relative aspect-[1830/1088] w-full max-md:-ml-[6%] max-md:w-[112%]">
            <img
              src="/images/updated-phonebg.webp"
              alt="Player standing beside a giant phone showing SportsHub"
              className="h-full w-full object-cover"
              loading="lazy"
            />
            <div className="absolute left-[9.5%] top-[25.4%] h-[61.8%] w-[66.8%] overflow-hidden rounded-[20px] bg-gradient-to-br from-white to-[#F2F7FF] ring-1 ring-black/5 max-md:rounded-[12px]">
              {steps.map((s, i) => (
                <div key={s.no} className={`${layer(i === active)} p-[4%]`}>
                  {s.screen}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}