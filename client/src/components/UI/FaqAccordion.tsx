import { useState } from "react";
import type { FaqItem } from "../../data/about";

interface FaqAccordionProps {
  items: FaqItem[];
  title?: string;
}

export default function FaqAccordion({
  items,
  title = "Frequently asked questions",
}: FaqAccordionProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  return (
    <div className="relative mx-auto w-full max-w-3xl py-8">
      {title && (
        <h2 className="mb-10 text-center font-display text-2xl font-extrabold text-ink md:text-3xl">
          {title}
        </h2>
      )}

      <ul className="mx-auto flex w-full list-none flex-col p-0">
        {items.map((item, index) => {
          const isActive = activeIndex === index;
          return (
            <li
              key={item.question}
              className="relative w-full border-b-2 border-line transition-all duration-300 last:border-b-0"
            >
              <button
                type="button"
                onClick={() => setActiveIndex(isActive ? null : index)}
                aria-expanded={isActive}
                className={`relative m-0 flex min-h-[60px] w-full cursor-pointer flex-row items-center justify-start border-l-[6px] py-4 pl-14 pr-4 text-left text-base outline-none transition-colors duration-200 md:border-l-[10px] md:text-lg ${
                  isActive
                    ? "border-l-primary bg-soft/60 font-semibold text-ink"
                    : "border-l-line bg-transparent text-secondary hover:border-l-primary/60 hover:bg-subtle hover:text-ink"
                }`}
              >
                <span
                  className={`absolute left-4 top-1/2 -translate-y-1/2 font-normal leading-none transition-all duration-200 md:left-5 ${
                    isActive
                      ? "text-[32px] text-primary md:text-[40px]"
                      : "text-[24px] text-muted md:text-[30px]"
                  }`}
                >
                  {isActive ? "-" : "+"}
                </span>

                <span className="pr-8">{item.question}</span>

                <span
                  className={`absolute right-6 block h-2 w-2 border-r-[3px] border-t-[3px] transition-transform duration-200 ease-in-out ${
                    isActive
                      ? "-rotate-45 border-primary"
                      : "rotate-[133deg] border-muted"
                  }`}
                />
              </button>

              <div
                className={`grid w-full border-l-[6px] transition-all duration-300 ease-in-out md:border-l-[10px] ${
                  isActive
                    ? "grid-rows-[1fr] border-l-primary bg-soft/60"
                    : "grid-rows-[0fr] border-l-line bg-transparent"
                }`}
              >
                <div className="overflow-hidden">
                  <div className="flex w-full flex-row items-start justify-start px-4 pb-6 pl-14 pt-2 text-base font-normal text-body md:text-lg">
                    <span className="opacity-90">{item.answer}</span>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}