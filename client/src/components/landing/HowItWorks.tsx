import { useEffect, useRef, useState, type ReactNode } from "react";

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

const steps: Step[] = [
  {
    no: "01 — CREATE",
    title: "Create the tournament.",
    text: "Admin sets up the tournament, adds sports, and assigns a coordinator to each one. No spreadsheets, no group-chat chaos.",
    screen: (
      <>
        <p className="text-[11px] font-extrabold uppercase tracking-[.16em] text-primary max-md:text-[9px]">
          Tournament
        </p>
        <h4 className="mb-1 mt-1.5 font-display text-[26px] font-extrabold leading-tight tracking-tight text-ink max-md:text-base">
          Inter-Department Cricket Cup
        </h4>
        <p className="mb-3 text-sm text-muted max-md:mb-1.5 max-md:text-xs">
          MBM University · 2027 season
        </p>
        <Row label="Sport" value="Cricket" />
        <Row label="Coordinator" value="Assigned ✓" />
        <Row label="Teams registered" value="8" />
      </>
    ),
  },
  {
    no: "02 — TEAMS",
    title: "Build the teams.",
    text: "Coordinators create teams, search students and build squads with captains — every player linked to their real profile.",
    screen: (
      <>
        <p className="text-[11px] font-extrabold uppercase tracking-[.16em] text-primary max-md:text-[9px]">
          Squad
        </p>
        <h4 className="mb-1 mt-1.5 font-display text-[26px] font-extrabold leading-tight tracking-tight text-ink max-md:text-base">
          CSE Titans
        </h4>
        <p className="mb-3 text-sm text-muted max-md:mb-1.5 max-md:text-xs">
          15 players · Captain assigned
        </p>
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
    no: "03 — LIVE",
    title: "Score it live.",
    text: "Ball by ball from the boundary. Every run, wicket and extra updates on every phone in the university, instantly.",
    screen: (
      <>
        <p className="flex items-center text-[11px] font-extrabold uppercase tracking-[.16em] text-live max-md:text-[9px]">
          <span className="mr-2 inline-block h-2 w-2 animate-pulse rounded-full bg-live" />
          Live now
        </p>
        <div className="mt-1.5 font-display text-[56px] font-extrabold leading-none tracking-tight text-ink max-md:text-[32px]">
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
                b === "4"
                  ? "bg-primary text-white"
                  : b === "W"
                    ? "bg-live text-white"
                    : "bg-subtle text-ink"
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
    no: "04 — FOREVER",
    title: "Records stay forever.",
    text: "Results, scorecards and player records stay on SportsHub season after season — not lost in a paper scorebook.",
    screen: (
      <>
        <p className="text-[11px] font-extrabold uppercase tracking-[.16em] text-primary max-md:text-[9px]">
          Season archive
        </p>
        <div className="mt-1.5 font-display text-[56px] font-extrabold leading-none tracking-tight text-ink max-md:text-[32px]">
          128
        </div>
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

export default function HowItWorks() {
  const ref = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let raf = 0;
    let current = 0;
    const loop = () => {
      const el = ref.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        const total = el.offsetHeight - window.innerHeight;
        const target =
          Math.min(1, Math.max(0, -rect.top / total)) * (steps.length - 1);
        current += (target - current) * 0.22;
        if (Math.abs(target - current) < 0.0005) current = target;
        setProgress(current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const textStyle = (i: number): React.CSSProperties => {
    const d = i - progress;
    const ad = Math.abs(d);
    const opacity = Math.max(0, 1 - ad * 2.2);
    return {
      opacity,
      transform: `translateY(${d * 36}px)`,
      visibility: opacity <= 0.01 ? "hidden" : "visible",
    };
  };

  const screenStyle = (i: number): React.CSSProperties => {
    const d = i - progress;
    const ad = Math.abs(d);
    const opacity = Math.max(0, 1 - ad * 2.2);
    return {
      opacity,
      transform: `translateY(${d * 56}px)`,
      visibility: opacity <= 0.01 ? "hidden" : "visible",
    };
  };

  return (
    <section id="journey" ref={ref} className="h-[260vh]">
      <div className="sticky top-0 flex h-[100svh] items-center overflow-hidden max-md:items-start">
        <div className="wrap grid w-full grid-cols-[.8fr_1.2fr] items-center gap-9 max-md:h-full max-md:grid-cols-1 max-md:content-start max-md:gap-3.5 max-md:pt-[22px]">
          <div>
            <h2 className="mb-7 font-display text-[clamp(30px,3.4vw,44px)] font-extrabold text-ink max-md:mb-3.5">
              One thing <em className="text-primary">led to another.</em>
            </h2>
            <div className="relative min-h-[260px] max-md:min-h-[170px]">
              {steps.map((s, i) => (
                <div
                  key={s.no}
                  className="absolute inset-0 will-change-[opacity,transform]"
                  style={textStyle(i)}
                >
                  <span className="text-[13px] font-extrabold tracking-[.14em] text-primary">
                    {s.no}
                  </span>
                  <h3 className="my-3 font-display text-[clamp(30px,3.4vw,46px)] font-extrabold leading-[1.08] text-ink">
                    {s.title}
                  </h3>
                  <p className="max-w-[430px] text-[17px] leading-relaxed text-secondary max-md:text-[15px]">
                    {s.text}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-7 flex gap-2 max-md:mt-4">
              {steps.map((s, i) => (
                <i
                  key={s.no}
                  className="h-1 w-[34px] overflow-hidden rounded-full bg-progress-track"
                >
                  <i
                    className="block h-full rounded-full bg-black"
                    style={{
                      width: `${Math.min(1, Math.max(0, progress - i + 1)) * 100}%`,
                    }}
                  />
                </i>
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
            <div className="absolute left-[9.5%] top-[25.4%] h-[61.8%] w-[66.8%] overflow-hidden rounded-[20px] max-md:rounded-[12px]">
              {steps.map((s, i) => (
                <div
                  key={s.no}
                  className="absolute inset-0 bg-gradient-to-br from-white to-[#F2F7FF] p-[4%] will-change-[opacity,transform]"
                  style={screenStyle(i)}
                >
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