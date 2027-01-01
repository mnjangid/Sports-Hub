import { useEffect, useRef, useState } from "react";
import { andBoxes } from "../../data/landing";

const boxImages = [
  "/images/and-live.webp",
  "/images/and-home.webp",
  "/images/and-roles.webp",
  "/images/and-sports.webp",
];

export default function AndSection() {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.15 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const reveal = (delay: number): React.CSSProperties => ({
    opacity: shown ? 1 : 0,
    transform: shown ? "translateY(0)" : "translateY(24px)",
    transition: `opacity 1.1s cubic-bezier(.16,1,.3,1) ${delay}ms, transform 1.1s cubic-bezier(.16,1,.3,1) ${delay}ms`,
    willChange: "opacity, transform",
  });

  return (
    <section ref={ref} className="bg-night py-24 max-md:py-16">
      <div className="wrap">
        <div
          className="font-display text-2xl font-extrabold text-white"
          style={reveal(0)}
        >
          And…
        </div>
        <h2
          className="mt-3 max-w-[760px] font-display text-[clamp(32px,4.4vw,54px)] font-extrabold leading-[1.08] text-white"
          style={reveal(100)}
        >
          A <em className="text-primary">scorebook</em> became a{" "}
          <em className="text-primary">system</em>.
        </h2>
        <p
          className="mt-5 max-w-[640px] text-[17px] leading-relaxed text-night-text"
          style={reveal(200)}
        >
          Campus sport runs on WhatsApp forwards and paper scorebooks — then the
          fest ends and the records vanish. SportsHub keeps the whole story.
        </p>
        <div className="mt-12 grid grid-cols-4 gap-4 max-lg:grid-cols-2 max-md:mt-9 max-md:gap-3">
          {andBoxes.map((b, i) => (
            <div
              key={b.title}
              className="relative min-h-[250px] overflow-hidden rounded-2xl bg-white max-md:min-h-[210px]"
              style={reveal(320 + i * 100)}
            >
              <img
                src={boxImages[i]}
                alt=""
                aria-hidden="true"
                loading="lazy"
                className="absolute inset-x-0 bottom-0 h-[58%] w-full object-cover object-bottom mix-blend-multiply"
              />
              <div className="relative p-7 max-md:p-4">
                <div className="font-display text-[30px] font-extrabold text-black max-md:text-[20px]">
                  {b.title}
                </div>
                <p className="mt-2 leading-relaxed text-box-text max-md:mt-1.5 max-md:text-[13px] max-md:leading-snug">
                  {b.text}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}