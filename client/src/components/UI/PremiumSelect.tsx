import { useEffect, useRef, useState } from "react";

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

interface PremiumSelectProps {
  id: string;
  value: string;
  placeholder: string;
  options: SelectOption[];
  disabled?: boolean;
  onChange: (value: string) => void;
}

export default function PremiumSelect({
  id,
  value,
  placeholder,
  options,
  disabled,
  onChange,
}: PremiumSelectProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
        className={`flex w-full items-center justify-between gap-3 rounded-xl border bg-white px-4 py-3 text-left text-[15px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
          open
            ? "border-primary shadow-[0_0_0_4px_rgba(21,94,239,.12)]"
            : "border-line hover:border-primary/50"
        } ${selected ? "text-ink" : "text-muted"}`}
      >
        <span className="truncate">{selected?.label ?? placeholder}</span>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`h-[18px] w-[18px] shrink-0 text-muted transition-transform duration-300 ${
            open ? "rotate-180" : ""
          }`}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div
            data-lenis-prevent
            className="absolute left-0 right-0 top-[calc(100%+8px)] z-30 max-h-[260px] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-white p-1.5 shadow-menu"
          >
          {options.length === 0 ? (
            <p className="px-3 py-2.5 text-sm font-semibold text-muted">
              Nothing to select yet
            </p>
          ) : (
            options.map((option) => (
              <button
                key={option.value}
                type="button"
                disabled={option.disabled}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${
                  option.value === value
                    ? "bg-soft text-primary"
                    : "text-ink hover:bg-subtle"
                }`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-bold">
                    {option.label}
                  </span>
                  {option.hint && (
                    <span className="block text-xs font-semibold text-muted">
                      {option.hint}
                    </span>
                  )}
                </span>
                {option.value === value && (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-[18px] w-[18px] shrink-0"
                  >
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                )}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}