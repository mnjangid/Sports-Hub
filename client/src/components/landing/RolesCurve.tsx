import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { roles } from "../../data/landing";
import { scrollToTarget } from "../../hooks/useLenis";

gsap.registerPlugin(ScrollTrigger);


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
          const oldHeight = sec.offsetHeight;
          const y = window.scrollY;
          setCollapsed(true);
          requestAnimationFrame(() => {
            const removed = oldHeight - sec.offsetHeight;
            ScrollTrigger.refresh();
            // Keep whatever is on screen exactly where it is.
            scrollToTarget(Math.max(0, y - removed), true);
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
      <div className={`relative overflow-hidden ${
        collapsed ? "min-h-[min(860px,100svh)]" : "sticky top-0 h-[100svh] min-h-[620px]"}`}>
        <h2 className="pointer-events-none relative z-20 px-5 pt-[110px] text-center font-display text-[clamp(30px,4vw,50px)] font-extrabold text-ink max-md:pt-[96px]">
          Different role, <em className="text-primary">different ecosystem.</em>
        </h2>

        <div className="absolute bottom-0 left-1/2 z-[3] h-[38%] w-[170%] -translate-x-1/2 rounded-t-[50%] bg-night max-md:w-[240%]" />

        {roles.map((role, i) => {
          const d = i - p, ad = Math.abs(d);
          const x = d * Math.min(330, window.innerWidth * 0.24);
          const scale = Math.max(0.68, 1.12 - ad * 0.24);
          return (
            <button key={role.name} aria-label={role.name} onClick={() => tap(i)}
              className="absolute bottom-[31%] left-1/2 flex h-[min(400px,44svh)] cursor-pointer items-end justify-center max-md:h-[min(300px,40svh)]"
              style={{
                transform: `translate(calc(-50% + ${x}px), ${ad * ad * 30}px) scale(${scale})`,
                transformOrigin: "bottom center",
                opacity: Math.max(0.4, 1 - ad * 0.28),
                zIndex: 10 - Math.round(ad * 2),
              }}>
              <img src={role.img} alt={role.name}
                className="h-full w-auto max-w-none object-contain object-bottom" />
            </button>
          );
        })}

        <div key={current} className="absolute inset-x-0 bottom-[8%] z-[5] text-center text-white">
          <h3 className="font-display text-[clamp(28px,3.4vw,42px)] font-extrabold text-white">{roles[current].name}</h3>
          <p className="mt-2 px-6 text-[17px] text-night-soft">{roles[current].desc}</p>
        </div>
      </div>
    </section>
  );
}
