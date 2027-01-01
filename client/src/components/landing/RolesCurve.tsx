import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { roles } from "../../data/landing";

const N = roles.length;
const GAP = 12;
const AUTOPLAY_MS = 3500;

const mod = (v: number) => ((v % N) + N) % N;
/** Shortest signed distance on the loop, in the range [-N/2, N/2). */
const wrap = (v: number) => mod(v + N / 2) - N / 2;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export default function RolesCurve() {
  const stageRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const pos = useRef({ v: 0 });
  const size = useRef({ w: 0, h: 0, slot: 0, small: false });
  const drag = useRef({ active: false, moved: false, x: 0, start: 0 });
  const textRef = useRef<HTMLDivElement>(null);
  const prev = useRef(0);

  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(false);

  /** Writes positions straight to the DOM, so animation never re-renders React. */
  const render = useCallback(() => {
    const { w, h, slot, small } = size.current;
    if (!w) return;

    // How far from the centre a card stays visible. Never beyond the wrap point.
    const edge = Math.min(small ? 1.6 : 2.6, N / 2);
    const step1 = slot * 0.86 + GAP; // centre -> 1st neighbour
    const step2 = slot * 0.64 + GAP; // 1st -> 2nd neighbour and beyond

    // Same half-ellipse as the dome (170%/240% wide, 38% tall).
    const a = w * (w < 768 ? 1.2 : 0.85);
    const b = h * 0.19;

    itemRefs.current.forEach((el, i) => {
      if (!el) return;
      const d = wrap(i - pos.current.v);
      const ad = Math.abs(d);
      const x = Math.sign(d) * (ad <= 1 ? ad * step1 : step1 + (ad - 1) * step2);
      const y = b * (1 - Math.sqrt(1 - Math.min(1, (x / a) ** 2)));
      const scale = ad <= 1 ? 1 - 0.28 * ad : 0.72 - 0.16 * Math.min(ad - 1, 1);
      const opacity = clamp((edge - ad) / 0.6, 0, 1) * (1 - 0.18 * Math.min(ad, 2));

      el.style.width = `${slot}px`;
      el.style.transform = `translate3d(calc(-50% + ${x}px), ${y}px, 0) scale(${scale})`;
      el.style.opacity = String(opacity);
      el.style.visibility = opacity < 0.02 ? "hidden" : "visible";
      el.style.zIndex = String(100 - Math.round(ad * 10));
    });

    setCurrent(mod(Math.round(pos.current.v))); // React skips if unchanged
  }, []);

  // Re-measure on every size change, in both directions.
  useLayoutEffect(() => {
    const stage = stageRef.current!;
    const measure = () => {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      const small = w < 640;
      size.current = { w, h, small, slot: small ? w * 0.52 : Math.min(300, w * 0.26) };
      render();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [render]);

  const animateTo = useCallback((target: number) => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gsap.to(pos.current, {
      v: target,
      duration: reduce ? 0 : 0.8,
      ease: "power3.out",
      overwrite: true,
      onUpdate: render,
      onComplete: render,
    });
  }, [render]);

  const step = useCallback((dir: number) => animateTo(Math.round(pos.current.v) + dir), [animateTo]);
  const goTo = (i: number) => animateTo(pos.current.v + wrap(i - pos.current.v));

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.4 });
    io.observe(stageRef.current!);
    const proxy = pos.current;
    return () => {
      io.disconnect();
      gsap.killTweensOf(proxy);
    };
  }, []);

  // Text reveal: the name rises out of a mask, then the description follows.
  useLayoutEffect(() => {
    const dir = wrap(current - prev.current) < 0 ? -1 : 1;
    prev.current = current;
    if (!inView || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const [title, desc] = textRef.current!.querySelectorAll("[data-reveal]");
    const tl = gsap
      .timeline()
      .fromTo(
        title,
        { yPercent: 110, xPercent: 6 * dir, opacity: 0 },
        { yPercent: 0, xPercent: 0, opacity: 1, duration: 0.7, ease: "expo.out" },
      )
      .fromTo(
        desc,
        { y: 14, opacity: 0, filter: "blur(6px)" },
        { y: 0, opacity: 1, filter: "blur(0px)", duration: 0.6, ease: "power3.out", clearProps: "filter" },
        0.12,
      );
    return () => {
      tl.kill();
    };
  }, [current, inView]);

  // Autoplay loop. The timer restarts whenever the active card changes.
  useEffect(() => {
    if (!inView || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setTimeout(() => step(1), AUTOPLAY_MS);
    return () => window.clearTimeout(id);
  }, [current, inView, paused, step]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    gsap.killTweensOf(pos.current);
    drag.current = { active: true, moved: false, x: e.clientX, start: pos.current.v };
    setPaused(true);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const g = drag.current;
    if (!g.active) return;
    const dx = e.clientX - g.x;
    if (!g.moved && Math.abs(dx) < 6) return;
    if (!g.moved) e.currentTarget.setPointerCapture(e.pointerId);
    g.moved = true;
    pos.current.v = g.start - dx / (size.current.slot * 0.86 + GAP);
    render();
  };

  const onPointerEnd = (e: React.PointerEvent) => {
    const g = drag.current;
    if (!g.active) return;
    g.active = false;
    setPaused(false);

    const dx = e.clientX - g.x;
    let target = Math.round(pos.current.v);
    // A short swipe still advances one card.
    if (e.type === "pointerup" && g.moved && target === Math.round(g.start) && Math.abs(dx) > 40) {
      target -= Math.sign(dx);
    }
    animateTo(target);
  };

  // Pause only while the mouse rests on something clickable, not the whole section.
  const hoverPause = {
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === "mouse" && setPaused(true),
    onPointerLeave: () => setPaused(false),
  };

  const arrow =
    "grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-white/25 text-xl text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white";

  return (
    <section id="roles" aria-roledescription="carousel" aria-label="Roles">
      <div
        ref={stageRef}
        className="relative h-[100svh] max-h-[900px] min-h-[620px] touch-pan-y select-none overflow-hidden"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onPointerLeave={onPointerEnd}
        onFocus={(e) => e.target.matches(":focus-visible") && setPaused(true)}
        onBlur={() => setPaused(false)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") step(-1);
          if (e.key === "ArrowRight") step(1);
        }}
      >
        <h2 className="pointer-events-none relative z-20 px-5 pt-[110px] text-center font-display text-[clamp(30px,4vw,50px)] font-extrabold text-ink max-md:pt-[96px]">
          Different role, <em className="text-primary">different ecosystem.</em>
        </h2>

        <div className="absolute bottom-0 left-1/2 z-[3] h-[38%] w-[170%] -translate-x-1/2 rounded-t-[50%] bg-night max-md:w-[240%]" />

        {/* isolate keeps card z-indexes inside this layer */}
        <div className="pointer-events-none absolute inset-0 z-[4] isolate">
          {roles.map((role, i) => (
            <button
              key={role.name}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              type="button"
              {...hoverPause}
              aria-label={role.name}
              aria-current={i === current}
              onClick={() => !drag.current.moved && goTo(i)}
              className="pointer-events-auto absolute bottom-[31%] left-1/2 h-[min(400px,42%)] origin-bottom cursor-pointer will-change-transform"
            >
              <img
                src={role.img}
                alt=""
                draggable={false}
                decoding="async"
                className="h-full w-full object-contain object-bottom"
              />
            </button>
          ))}
        </div>

        <div className="absolute inset-x-0 bottom-[5%] z-[5] mx-auto flex max-w-[640px] items-center gap-3 px-4 text-center text-white">
          <button type="button" className={arrow} onClick={() => step(-1)} aria-label="Previous role" {...hoverPause}>
            ‹
          </button>
          <div ref={textRef} className="min-h-[104px] min-w-0 flex-1" aria-live={paused ? "polite" : "off"}>
            <div className="overflow-hidden pb-1">
              <h3 data-reveal className="font-display text-[clamp(24px,3.4vw,42px)] font-extrabold text-white">
                {roles[current].name}
              </h3>
            </div>
            <p data-reveal className="mt-1 text-[15px] text-night-soft md:text-[17px]">
              {roles[current].desc}
            </p>
          </div>
          <button type="button" className={arrow} onClick={() => step(1)} aria-label="Next role" {...hoverPause}>
            ›
          </button>
        </div>
      </div>
    </section>
  );
}