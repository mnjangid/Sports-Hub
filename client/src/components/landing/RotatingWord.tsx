import { useEffect, useRef, useState } from "react";

const words = ["simpler", "easier", "faster", "organised", "live"];

export default function RotatingWord() {
  const [index, setIndex] = useState(0);
  const [width, setWidth] = useState<number | undefined>(undefined);
  const measureRefs = useRef<(HTMLSpanElement | null)[]>([]);

  useEffect(() => {
    const id = setInterval(
      () => setIndex((i) => (i + 1) % words.length),
      3000,
    );
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const measure = () => {
      const el = measureRefs.current[index];
      if (el) setWidth(el.offsetWidth);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [index]);

  return (
    <span
      className="relative inline-block overflow-hidden align-bottom text-blue-400 transition-[width] duration-700 [transition-timing-function:cubic-bezier(.16,1,.3,1)]"
      style={{ width }}
    >
      {/* hidden copies used only to measure each word's real width */}
      <span aria-hidden className="invisible absolute left-0 top-0 whitespace-nowrap">
        {words.map((word, i) => (
          <span
            key={word}
            ref={(el) => {
              measureRefs.current[i] = el;
            }}
            className="absolute left-0 top-0"
          >
            {word}
          </span>
        ))}
        {words[index]}
      </span>
      {words.map((word, i) => {
        const state =
          i === index
            ? "translate-y-0 opacity-100"
            : i === (index - 1 + words.length) % words.length
              ? "-translate-y-full opacity-0"
              : "translate-y-full opacity-0";
        return (
          <span
            key={word}
            aria-hidden={i !== index}
            className={`absolute inset-0 flex items-center justify-center whitespace-nowrap transition-all duration-700 [transition-timing-function:cubic-bezier(.16,1,.3,1)] ${state}`}
          >
            {word}
          </span>
        );
      })}
      <span className="invisible">{words[index]}</span>
    </span>
  );
}