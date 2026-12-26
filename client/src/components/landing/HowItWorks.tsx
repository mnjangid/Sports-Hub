import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { howSteps } from "../../data/landing";

gsap.registerPlugin(ScrollTrigger);

// Sticky stage with GSAP-scrubbed crossfade: every scroll tick moves the
// steps/panels continuously (opacity + rise), nothing snaps on/off.
export default function HowItWorks() {
  const ref = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(0); // 0..3 across the 4 steps

  useEffect(() => {
    const st = ScrollTrigger.create({
      trigger: ref.current, start: "top top", end: "bottom bottom", scrub: 0.6,
      onUpdate: (self) => setProgress(self.progress * (howSteps.length - 1)),
    });
    return () => st.kill();
  }, []);

  // Each step is fully visible at its integer position and crossfades
  // smoothly into the next as progress moves between integers.
  const styleFor = (i: number): React.CSSProperties => {
    const d = i - progress;
    const ad = Math.abs(d);
    const opacity = Math.max(0, 1 - ad * 1.6);
    return {
      opacity,
      transform: `translateY(${d * 46}px)`,
      pointerEvents: ad < 0.5 ? "auto" : "none",
      visibility: opacity <= 0.01 ? "hidden" : "visible",
    };
  };

  return (
    <section id="journey" ref={ref} className="h-[420vh]">
      <div className="sticky top-0 flex h-[100svh] min-h-[640px] items-center overflow-hidden">
        <div className="wrap grid w-full grid-cols-2 items-center gap-16 max-md:grid-cols-1 max-md:gap-7">
          <div>
            <h2 className="mb-9 font-display text-[clamp(30px,3.4vw,44px)] font-extrabold text-ink">
              One thing <em className="text-primary">led to another.</em>
            </h2>
            <div className="relative min-h-[300px] max-md:min-h-[230px]">
              {howSteps.map((s, i) => (
                <div key={s.no} className="absolute inset-0 will-change-[opacity,transform]" style={styleFor(i)}>
                  <span className="text-[13px] font-extrabold tracking-[.14em] text-primary">{s.no}</span>
                  <h3 className="my-3.5 font-display text-[clamp(34px,4vw,52px)] font-extrabold leading-[1.08] text-ink">{s.title}</h3>
                  <p className="max-w-[460px] text-lg leading-relaxed text-secondary max-md:text-base">{s.text}</p>
                </div>
              ))}
            </div>
            <div className="mt-8 flex gap-2">
              {howSteps.map((s, i) => (
                <i key={s.no} className="h-1 w-[34px] overflow-hidden rounded-full bg-progress-track">
                  <i className="block h-full rounded-full bg-primary"
                    style={{ width: `${Math.min(1, Math.max(0, progress - i + 1)) * 100}%` }} />
                </i>
              ))}
            </div>
          </div>

          <div className="relative min-h-[380px] max-md:min-h-[300px]">
            {howSteps.map((s, i) => {
              const d = i - progress, ad = Math.abs(d);
              return (
                <div key={s.no}
                  className="absolute inset-0 rounded-[20px] border border-line bg-white p-[30px] will-change-[opacity,transform]"
                  style={{
                    opacity: Math.max(0, 1 - ad * 1.6),
                    transform: `translateY(${d * 56}px) scale(${1 - Math.min(ad, 1) * 0.03})`,
                    visibility: ad > 0.65 ? "hidden" : "visible",
                  }}>
                  {s.panel.map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between gap-3.5 border-b border-line py-[15px] last:border-0">
                      <span className="text-body">{label}</span>
                      <b className={value.includes("LIVE") ? "text-live" : "text-ink"}>{value}</b>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
