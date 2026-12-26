import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { heroSlides } from "../../data/landing";
import { scrollToTarget } from "../../hooks/useLenis.ts";

export default function Hero() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    heroSlides.forEach((src) => { const img = new Image(); img.src = src; });
    const id = setInterval(() => setActive((a) => (a + 1) % heroSlides.length), 5000);
    return () => clearInterval(id);
  }, []);

  return (
    <section className="relative flex min-h-[min(920px,100svh)] items-center justify-center overflow-hidden bg-ink">
      {heroSlides.map((src, i) => (
        <img
          key={src}
          src={src}
          alt=""
          aria-hidden
          fetchPriority={i === 0 ? "high" : "low"}
          className="absolute inset-0 h-full w-full object-cover will-change-[opacity,transform]"
          style={{
            opacity: i === active ? 1 : 0,
            transform: i === active ? "scale(1.08)" : "scale(1)",
            transition: "opacity 1600ms ease-in-out, transform 7000ms linear",
            zIndex: i === active ? 1 : 0,
          }}
        />
      ))}
      <div className="absolute inset-0 z-[2] bg-gradient-to-b from-ink/55 via-ink/35 to-ink/65" />
      <div className="relative z-[3] px-6 pt-24 text-center">
        <h1 className="mx-auto max-w-[900px] font-display text-[clamp(38px,6vw,76px)] font-extrabold leading-[1.05] text-white">
          Making campus sport organisation{" "}
          <em className="text-hero-accent">simpler</em> than ever before.
        </h1>
        <div className="mt-9 flex flex-wrap justify-center gap-3.5">
          <Link to="/live" className="btn btn-white">Watch live</Link>
          <button className="btn btn-outline-w" onClick={() => scrollToTarget("#journey")}>
            See how it works
          </button>
        </div>
      </div>
    </section>
  );
}
