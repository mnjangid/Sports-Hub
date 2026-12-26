import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { heroSlides } from "../../data/landing.ts";
import { scrollToTarget } from "../../hooks/useLenis.ts";

export default function Hero() {
  const [active, setActive] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setActive((a) => (a + 1) % heroSlides.length), 4500);
    return () => clearInterval(id);
  }, []);

  return (
    <section className="relative flex min-h-[min(920px,100svh)] items-center justify-center overflow-hidden bg-ink">
      {heroSlides.map((src, i) => (
        <img key={src} src={src} alt="" aria-hidden
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-[1600ms] ${
            i === active ? "scale-105 opacity-100" : "opacity-0"}`}
          style={{ transitionProperty: "opacity, transform", transitionDuration: "1600ms, 6000ms" }} />
      ))}
      <div className="absolute inset-0 bg-gradient-to-b from-ink/55 via-ink/35 to-ink/65" />
      <div className="relative z-10 px-6 pt-24 text-center">
        <h1 className="mx-auto max-w-[900px] text-white text-[clamp(38px,6vw,76px)] font-extrabold leading-[1.05] ">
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
