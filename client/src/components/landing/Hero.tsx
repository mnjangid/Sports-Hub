import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { heroSlides } from "../../data/landing";
import { scrollToTarget } from "../../hooks/useLenis.ts";
import RotatingWord from "./RotatingWord";

function ScrollHint() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onScroll = () => {
      if (window.scrollY > 80) {
        if (timer) clearTimeout(timer);
        timer = null;
        setVisible(false);
      } else if (!timer) {
        timer = setTimeout(() => setVisible(true), 5000);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (timer) clearTimeout(timer);
    };
  }, []);

  return (
    <button
      type="button"
      aria-label="Scroll to explore more"
      onClick={() => scrollToTarget("#collage")}
      className={`absolute bottom-[34px] left-1/2 z-[3] flex -translate-x-1/2 flex-col items-center gap-1.5 text-white transition-all duration-700 max-md:bottom-[24px] ${
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3.5 opacity-0"
      }`}
    >
      <span className="text-[12.5px] font-semibold lowercase tracking-[.14em] opacity-90">
        SCROLL TO EXPLORE
      </span>
      <svg
        viewBox="0 0 24 24"
        className="hero-scroll-arrow h-6 w-6 stroke-current drop-shadow-[0_4px_10px_rgba(0,0,0,.35)]"
        fill="none"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
    </button>
  );
}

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
      <div className="relative z-[3] px-6 pt-24 text-center max-md:px-5 max-md:pt-20">
        <h1 className="mx-auto max-w-[820px] font-display text-[clamp(30px,4.6vw,65px)] font-extrabold leading-[1.12] text-white max-md:max-w-[340px] max-md:text-[32px] max-md:leading-[1.18]">
          Making campus sport organisation <RotatingWord /> <br/>than ever before.
        </h1>
        <div className="mt-8 flex flex-wrap justify-center gap-3.5 max-md:mt-7 max-md:gap-3">
          <Link to="/register" className="btn btn-white">Start Journey</Link>
          <Link to="/live" className="btn btn-outline-w">See Live Scores</Link>
          {/* <button className="btn btn-outline-w" onClick={() => scrollToTarget("/live")}>
            See Live Scores
          </button> */}
        </div>
      </div>
      <ScrollHint />
    </section>
  );
}