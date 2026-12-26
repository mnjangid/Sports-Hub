import { useEffect, useRef, useState } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import gsap from "gsap";
import { howSteps } from "../../data/landing.ts";

gsap.registerPlugin(ScrollTrigger);

// Sticky stage: steps change one by one as the user scrolls.
export default function HowItWorks() {
  const ref = useRef<HTMLElement>(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const st = ScrollTrigger.create({
      trigger: ref.current, start: "top top", end: "bottom bottom", scrub: true,
      onUpdate: (self) =>
        setStep(Math.min(howSteps.length - 1, Math.floor(self.progress * howSteps.length))),
    });
    return () => st.kill();
  }, []);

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
                <div key={s.no}
                  className={`absolute inset-0 transition-all duration-500 ${
                    i === step ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-9 opacity-0"}`}>
                  <span className="text-[13px] font-extrabold tracking-[.14em] text-primary">{s.no}</span>
                  <h3 className="my-3.5 font-display text-[clamp(34px,4vw,52px)] font-extrabold leading-[1.08] text-ink">{s.title}</h3>
                  <p className="max-w-[460px] text-lg leading-relaxed text-secondary max-md:text-base">{s.text}</p>
                </div>
              ))}
            </div>
            <div className="mt-8 flex gap-2">
              {howSteps.map((s, i) => (
                <i key={s.no} className={`h-1 w-[34px] rounded-full transition-colors ${i <= step ? "bg-primary" : "bg-progress-track"}`} />
              ))}
            </div>
          </div>

          <div className="relative min-h-[380px] max-md:min-h-[300px]">
            {howSteps.map((s, i) => (
              <div key={s.no}
                className={`absolute inset-0 rounded-[20px] border border-line bg-white p-[30px] transition-all duration-500 ${
                  i === step ? "translate-y-0 scale-100 opacity-100" : "pointer-events-none translate-y-9 scale-[.98] opacity-0"}`}>
                {s.panel.map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-3.5 border-b border-line py-[15px] last:border-0">
                    <span className="text-body">{label}</span>
                    <b className={value.includes("LIVE") ? "text-live" : "text-ink"}>{value}</b>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
