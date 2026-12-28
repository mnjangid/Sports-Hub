import { useEffect, useMemo, useRef, useState } from "react";

interface DatePickerProps {
  id: string;
  value: string; // yyyy-mm-dd
  onChange: (value: string) => void;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function toKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export default function DatePicker({ id, value, onChange }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const today = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const cells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const start = new Date(viewYear, viewMonth, 1 - first.getDay());
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return date;
    });
  }, [viewYear, viewMonth]);

  const moveMonth = (step: number) => {
    const next = new Date(viewYear, viewMonth + step, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const label = value
    ? new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "Select date";

  return (
    <div ref={ref} className="relative">
      <button
        id={id}
        type="button"
        onClick={() => {
          if (!open && ref.current) {
            const rect = ref.current.getBoundingClientRect();
            const spaceBelow = window.innerHeight - rect.bottom;
            setOpenUp(spaceBelow < 380 && rect.top > spaceBelow);
          }
          setOpen((current) => !current);
        }}
        className={`flex w-full items-center justify-between gap-3 rounded-xl border bg-white px-4 py-3 text-left text-[15px] font-semibold transition ${
          open
            ? "border-primary shadow-[0_0_0_4px_rgba(21,94,239,.12)]"
            : "border-line hover:border-primary/50"
        } ${value ? "text-ink" : "text-muted"}`}
      >
        <span>{label}</span>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className="h-5 w-5 shrink-0 text-primary"
        >
          <rect x="3" y="5" width="18" height="16" rx="3" />
          <path d="M3 10h18M8 3v4M16 3v4" />
        </svg>
      </button>

      {open && (
        <div
          className={`absolute left-0 z-30 w-[300px] max-w-[calc(100vw-48px)] rounded-2xl border border-line bg-white p-4 shadow-menu ${
            openUp ? "bottom-[calc(100%+8px)]" : "top-[calc(100%+8px)]"
          }`}
        >
          <div className="flex items-center justify-between">
            <p className="font-display text-[15px] font-extrabold text-ink">
              {MONTHS[viewMonth]} {viewYear}
            </p>
            <div className="flex gap-1">
              {[-1, 1].map((step) => (
                <button
                  key={step}
                  type="button"
                  aria-label={step < 0 ? "Previous month" : "Next month"}
                  onClick={() => moveMonth(step)}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition hover:bg-subtle hover:text-ink"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4"
                  >
                    <path d={step < 0 ? "m15 6-6 6 6 6" : "m9 6 6 6-6 6"} />
                  </svg>
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-7 text-center text-[11px] font-extrabold uppercase tracking-wide text-muted">
            {DAYS.map((day) => (
              <span key={day} className="py-1">
                {day}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((date) => {
              const key = toKey(date);
              const inMonth = date.getMonth() === viewMonth;
              const isToday = key === toKey(today);
              const isSelected = key === value;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    onChange(key);
                    setOpen(false);
                  }}
                  className={`flex h-9 items-center justify-center rounded-full text-sm font-bold transition ${
                    isSelected
                      ? "bg-primary text-white shadow-[0_6px_16px_rgba(21,94,239,.35)]"
                      : inMonth
                        ? "text-ink hover:bg-soft hover:text-primary"
                        : "text-muted/50 hover:bg-subtle"
                  } ${isToday && !isSelected ? "ring-1 ring-primary/50" : ""}`}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              onChange(toKey(today));
              setViewYear(today.getFullYear());
              setViewMonth(today.getMonth());
              setOpen(false);
            }}
            className="mt-3 w-full rounded-full bg-subtle py-2 text-sm font-extrabold text-primary transition hover:bg-soft"
          >
            Today
          </button>
        </div>
      )}
    </div>
  );
}