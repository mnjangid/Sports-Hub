import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { roles } from "../../data/landing";
import { scrollToTarget } from "../../hooks/useLenis";

gsap.registerPlugin(ScrollTrigger);

// Plays once on first scroll-through, then collapses to normal height:
// no blank spacer on scroll-up, no repeated scroll-trap. Tapping a role
// afterwards animates it to the centre in place.
export default function RolesCurve() {
  const secRef = useRef<HTMLElement>(null);
  const pos = useRef({ v: 0 });
  const done = useRef(false);
  const [p, setP] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const current = Math.round(p);

  useEffect(() => {
    const st = ScrollTrigger.create({
      trigger: secRef.current, start: "top top", end: "bottom bottom", scrub: true,
      onUpdate: (self) => {
        if (done.current) return;
        pos.current.v = self.progress * (roles.length - 1);
        setP(pos.current.v);
        if (self.progress >= 0.999) {
          done.current = true;
          pos.current.v = roles.length - 1;
          setP(pos.current.v);
          const sec = secRef.current!;
          const top = sec.offsetTop;
          setCollapsed(true);
          requestAnimationFrame(() => {
            ScrollTrigger.refresh();
            scrollToTarget(top + sec.offsetHeight - window.innerHeight);
          });
        }
      },
    });
    return () => st.kill();
  }, []);

  const tap = (i: number) => {
    if (done.current) {
      gsap.to(pos.current, { v: i, duration: 0.9, ease: "power3.inOut",
        onUpdate: () => setP(pos.current.v) });
    } else if (secRef.current) {
      const sec = secRef.current;
      scrollToTarget(sec.offsetTop + (i / (roles.length - 1)) * (sec.offsetHeight - window.innerHeight));
    }
  };

  return (
    <section id="roles" ref={secRef} className={collapsed ? "" : "h-[320vh]"}>
      <div className={`relative overflow-hidden pt-[104px] ${
        collapsed ? "min-h-[min(980px,100svh)]" : "sticky top-0 h-[100svh] min-h-[640px]"}`}>
        <h2 className="relative z-[4] px-5 text-center font-display text-[clamp(30px,4vw,50px)] font-extrabold text-ink">
          Different role, <em className="text-primary">different ecosystem.</em>
        </h2>

        <div className="absolute bottom-0 left-1/2 h-[46%] w-[170%] -translate-x-1/2 rounded-t-[50%] bg-night max-md:w-[240%]" />

        {roles.map((role, i) => {
          const d = i - p, ad = Math.abs(d);
          const x = d * Math.min(360, window.innerWidth * 0.25);
          return (
            <button key={role.name} aria-label={role.name} onClick={() => tap(i)}
              className="absolute bottom-[30%] left-1/2 z-[2] w-[clamp(150px,20vw,270px)] cursor-pointer"
              style={{
                transform: `translate(calc(-50% + ${x}px), ${ad * ad * 44}px) scale(${Math.max(0.6, 1.32 - ad * 0.34)})`,
                opacity: Math.max(0.42, 1 - ad * 0.26),
                zIndex: 10 - Math.round(ad * 2),
              }}>
              <img src={role.img} alt={role.name} className="w-full" />
            </button>
          );
        })}

        <div key={current} className="absolute inset-x-0 bottom-[9%] z-[5] text-center text-white">
          <h3 className="font-display text-[clamp(28px,3.4vw,42px)] font-extrabold">{roles[current].name}</h3>
          <p className="mt-2 px-6 text-[17px] text-night-soft">{roles[current].desc}</p>
        </div>
      </div>
    </section>
  );
}
