import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { collageImages } from "../../data/landing.ts";

gsap.registerPlugin(ScrollTrigger);

// 10 photos framing all four edges; sizes are vw-based so they shrink with the screen.
const spots = [
  "left-[-2%] top-[3%] -rotate-2", "left-[26%] top-[-3%] rotate-1",
  "left-[53%] top-[2%] -rotate-1", "right-[-2%] top-[3%] rotate-2",
  "left-[-6%] top-[42%] rotate-1 max-md:left-[-17%]",
  "right-[-6%] top-[42%] -rotate-1 max-md:right-[-17%]",
  "left-[-2%] bottom-[3%] rotate-1", "left-[26%] bottom-[-3%] -rotate-1 max-md:hidden",
  "left-[53%] bottom-[2%] rotate-2 max-md:left-[35%] max-md:bottom-[-2%]",
  "right-[-2%] bottom-[3%] -rotate-2",
];

export default function Collage() {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(".collage-img",
        { opacity: 0, scale: 0.82, y: 50 },
        { opacity: 1, scale: 1, y: 0, duration: 1, ease: "power3.out", stagger: 0.09,
          scrollTrigger: { trigger: ref.current, start: "top 72%", once: true } });
    }, ref);
    return () => ctx.revert();
  }, []);

  return (
    <section id="collage" ref={ref} className="relative overflow-hidden">
      <div className="relative flex min-h-[min(860px,100svh)] items-center justify-center px-4 py-[70px]">
        {collageImages.map((src, i) => (
          <img key={src + i} src={src} alt="Campus sport"
            className={`collage-img absolute z-[1] aspect-[4/3] w-[clamp(104px,22vw,330px)] border-8 border-white object-cover shadow-card max-md:w-[clamp(92px,30vw,210px)] max-md:border-4 ${spots[i]}`} />
        ))}
        <div className="relative z-[2] max-w-[min(720px,54vw)] px-10 py-8 text-center max-md:max-w-[72vw]">
          <h2 className="font-display text-[clamp(26px,4.2vw,52px)] font-extrabold leading-[1.12] text-ink [text-shadow:0_0_20px_rgba(255,255,255,1),0_0_40px_rgba(255,255,255,0.9)]">
            Every campus sport. Every student.{" "}
            <em className="text-primary">One proper platform.</em>
          </h2>
        </div>
      </div>
    </section>
  );
}
